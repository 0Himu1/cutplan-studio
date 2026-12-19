import * as THREE from 'three';
import type {Panel} from './cabinet.ts';
import {calculateFurniture,type FurnitureInput} from './families.ts';
import {finishMapping} from './finish-mapping.ts';
import {materialForPanel,previewBoardColor,previewPanelColor,type MaterialCatalog} from './materials.ts';
import {panelGeometry} from '../../components/furniture/panel-geometry.ts';

/** Format-neutral furniture model for file export. Lengths are millimetres, Y up, same frame as the 3D viewport. */
export type ExportMaterial={id:string;name:string;color:string;textureUrl?:string;metal?:boolean};
export type ExportPart={
 id:string;name:string;role:Panel['role']|'hardware';
 /** Column-major 4x4 local-to-model transform (THREE.Matrix4.elements order). */
 matrix:number[];
 positions:number[];normals:number[];uvs:number[];
 triangles:{material:number;indices:number[]}[];
};
export type ExportModel={name:string;materials:ExportMaterial[];parts:ExportPart[]};
export type TextureSize={width:number;height:number};

/** Face material slots used by panelGeometry: right, left, top, bottom edges, then front and back faces. */
const EDGE_SLOTS=['right','left','top','bottom'] as const;
const EDGE_COLOR='#65513d';

const itemName=(catalog:MaterialCatalog,id:string|undefined)=>{const item=catalog.items.find(entry=>entry.id===id) as {name?:unknown}|undefined;return typeof item?.name==='string'&&item.name.trim()?item.name.trim():undefined;};
const textureUrlOf=(catalog:MaterialCatalog,finishId:string|undefined)=>{const url=catalog.items.find(item=>item.id===finishId)?.finish_skus?.texture_url;return typeof url==='string'&&url.startsWith('https://')?url:undefined;};

/** Every https finish texture the export may embed, so callers can load sizes and bytes first. */
export function exportTextureUrls(input:FurnitureInput,catalog:MaterialCatalog):string[]{
 const urls=new Set<string>();
 for(const panel of calculateFurniture(input).panels){const assignment=materialForPanel(input,panel);for(const id of [assignment.frontFinishId,assignment.backFinishId]){const url=textureUrlOf(catalog,id);if(url)urls.add(url);}}
 return [...urls];
}

export function buildExportModel(input:FurnitureInput,catalog:MaterialCatalog,options:{name:string;textureSizes?:Record<string,TextureSize>}):ExportModel{
 const calculation=calculateFurniture(input),materials:ExportMaterial[]=[],index=new Map<string,number>();
 const material=(key:string,make:()=>Omit<ExportMaterial,'id'>)=>{let found=index.get(key);if(found===undefined){found=materials.length;materials.push({id:`material-${found}`,...make()});index.set(key,found);}return found;};
 const parts:ExportPart[]=[];
 for(const panel of calculation.panels){
  const assignment=materialForPanel(input,panel),board=previewBoardColor(input,panel,catalog);
  const boardSlot=material(`board:${assignment.boardId??''}:${board}`,()=>({name:itemName(catalog,assignment.boardId)??'Board',color:board}));
  const slots=EDGE_SLOTS.map(edge=>{const edging=assignment.edges?.[edge];return edging?material(`edge:${edging}`,()=>({name:`Edge band ${itemName(catalog,edging)??edging}`,color:EDGE_COLOR})):boardSlot;});
  let uvTransform:THREE.Matrix3|undefined;
  for(const face of ['front','back'] as const){
   const finishId=face==='front'?assignment.frontFinishId:assignment.backFinishId,url=textureUrlOf(catalog,finishId),size=url?options.textureSizes?.[url]:undefined,color=previewPanelColor(input,panel,catalog,face);
   if(url&&size){
    slots.push(material(`texture:${url}`,()=>({name:itemName(catalog,finishId)??'Finish',color:'#ffffff',textureUrl:url})));
    // Same crop the viewport applies through texture.matrix, baked into UVs so every panel can share one material.
    uvTransform??=new THREE.Matrix3().set(...finishMapping(panel.widthMm,panel.heightMm,size.width,size.height,assignment.stockWidthMm,assignment.stockHeightMm,assignment.grainAxis==='height'));
   }else slots.push(finishId?material(`finish:${finishId}:${color}`,()=>({name:itemName(catalog,finishId)??'Finish',color})):boardSlot);
  }
  const geometry=panelGeometry(panel);
  if(uvTransform){const uv=geometry.getAttribute('uv'),point=new THREE.Vector3();for(let i=0;i<uv.count;i++){point.set(uv.getX(i),uv.getY(i),1).applyMatrix3(uvTransform);uv.setXY(i,point.x,point.y);}}
  const matrix=new THREE.Matrix4().compose(new THREE.Vector3(...panel.pose.positionMm),new THREE.Quaternion().setFromEuler(new THREE.Euler(...panel.pose.rotationRad,'XYZ')),new THREE.Vector3(1,1,1));
  parts.push(partFrom(geometry,{id:panel.panelId,name:panel.label,role:panel.role,matrix:matrix.elements.slice()},slots));
  geometry.dispose();
 }
 const metal=(calculation.hardware??[]).length?material('hardware',()=>({name:'Hardware metal',color:'#b8c2cc',metal:true})):-1;
 for(const item of calculation.hardware??[]){
  const geometry=new THREE.CylinderGeometry(item.diameterMm/2,item.diameterMm/2,item.lengthMm,16);
  const matrix=new THREE.Matrix4().compose(new THREE.Vector3(...item.positionMm),new THREE.Quaternion().setFromEuler(new THREE.Euler(0,0,Math.PI/2)),new THREE.Vector3(1,1,1));
  parts.push(partFrom(geometry,{id:item.id,name:item.label,role:'hardware',matrix:matrix.elements.slice()},[metal,metal,metal]));
  geometry.dispose();
 }
 return {name:options.name,materials,parts};
}

function partFrom(geometry:THREE.BufferGeometry,head:Pick<ExportPart,'id'|'name'|'role'|'matrix'>,slots:number[]):ExportPart{
 const position=geometry.getAttribute('position'),normal=geometry.getAttribute('normal'),uv=geometry.getAttribute('uv'),source=geometry.getIndex();
 const positions:number[]=[],normals:number[]=[],uvs:number[]=[];
 for(let i=0;i<position.count;i++){positions.push(position.getX(i),position.getY(i),position.getZ(i));normals.push(normal.getX(i),normal.getY(i),normal.getZ(i));uvs.push(uv?uv.getX(i):0,uv?uv.getY(i):0);}
 const count=source?source.count:position.count,groups=geometry.groups.length?geometry.groups:[{start:0,count,materialIndex:0}];
 const byMaterial=new Map<number,number[]>();
 for(const group of groups){
  const target=slots[group.materialIndex??0]??slots[0],list=byMaterial.get(target)??[];
  for(let i=group.start;i<Math.min(count,group.start+group.count);i++)list.push(source?source.getX(i):i);
  byMaterial.set(target,list);
 }
 return {...head,positions,normals,uvs,triangles:[...byMaterial].filter(([,indices])=>indices.length).map(([material,indices])=>({material,indices}))};
}

const xml=(value:string)=>value.replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'})[char]!);
const num=(value:number)=>{const rounded=Math.round(value*1e4)/1e4;return Object.is(rounded,-0)?'0':String(rounded);};
const rgb=(hex:string)=>{const value=parseInt(hex.replace('#',''),16);return [(value>>16)&255,(value>>8)&255,value&255].map(channel=>num(channel/255)).join(' ');};

/**
 * Collada 1.4.1 document, which SketchUp (File > Import) and most CAD tools read natively.
 * Each part becomes a named node inside one root node, so SketchUp imports a single grouped model.
 * `textureFiles` maps a material's texture URL to its path relative to the .dae file.
 */
export function toCollada(model:ExportModel,textureFiles:Record<string,string>={},created=new Date()):string{
 const stamp=created.toISOString().replace(/\.\d+Z$/,'Z'),out:string[]=[];
 out.push('<?xml version="1.0" encoding="utf-8"?>','<COLLADA xmlns="http://www.collada.org/2005/11/COLLADASchema" version="1.4.1">');
 out.push(`<asset><contributor><authoring_tool>CutPlan Studio</authoring_tool></contributor><created>${stamp}</created><modified>${stamp}</modified><unit name="millimeter" meter="0.001"/><up_axis>Y_UP</up_axis></asset>`);
 const textured=model.materials.map(material=>material.textureUrl?textureFiles[material.textureUrl]:undefined);
 if(textured.some(Boolean)){out.push('<library_images>');textured.forEach((file,i)=>{if(file)out.push(`<image id="image-${i}" name="${xml(model.materials[i].name)}"><init_from>${xml(file)}</init_from></image>`);});out.push('</library_images>');}
 out.push('<library_effects>');
 model.materials.forEach((material,i)=>{
  const file=textured[i];
  out.push(`<effect id="effect-${i}"><profile_COMMON>`);
  if(file)out.push(`<newparam sid="surface-${i}"><surface type="2D"><init_from>image-${i}</init_from></surface></newparam><newparam sid="sampler-${i}"><sampler2D><source>surface-${i}</source></sampler2D></newparam>`);
  const diffuse=file?`<texture texture="sampler-${i}" texcoord="UVSET0"/>`:`<color sid="diffuse">${rgb(material.color)} 1</color>`;
  out.push(material.metal?`<technique sid="common"><phong><diffuse>${diffuse}</diffuse><specular><color sid="specular">0.8 0.8 0.8 1</color></specular><shininess><float sid="shininess">40</float></shininess></phong></technique>`:`<technique sid="common"><lambert><diffuse>${diffuse}</diffuse></lambert></technique>`);
  out.push('</profile_COMMON></effect>');
 });
 out.push('</library_effects><library_materials>');
 model.materials.forEach((material,i)=>out.push(`<material id="${material.id}" name="${xml(material.name)}"><instance_effect url="#effect-${i}"/></material>`));
 out.push('</library_materials><library_geometries>');
 model.parts.forEach((part,i)=>{
  const id=`geometry-${i}`;
  const source=(suffix:string,values:number[],params:string[])=>`<source id="${id}-${suffix}"><float_array id="${id}-${suffix}-array" count="${values.length}">${values.map(num).join(' ')}</float_array><technique_common><accessor source="#${id}-${suffix}-array" count="${values.length/params.length}" stride="${params.length}">${params.map(param=>`<param name="${param}" type="float"/>`).join('')}</accessor></technique_common></source>`;
  out.push(`<geometry id="${id}" name="${xml(part.name)}"><mesh>`,source('positions',part.positions,['X','Y','Z']),source('normals',part.normals,['X','Y','Z']),source('uvs',part.uvs,['S','T']));
  out.push(`<vertices id="${id}-vertices"><input semantic="POSITION" source="#${id}-positions"/></vertices>`);
  for(const triangles of part.triangles)out.push(`<triangles material="slot-${triangles.material}" count="${triangles.indices.length/3}"><input semantic="VERTEX" source="#${id}-vertices" offset="0"/><input semantic="NORMAL" source="#${id}-normals" offset="0"/><input semantic="TEXCOORD" source="#${id}-uvs" offset="0" set="0"/><p>${triangles.indices.join(' ')}</p></triangles>`);
  out.push('</mesh></geometry>');
 });
 out.push('</library_geometries>');
 out.push(`<library_visual_scenes><visual_scene id="scene" name="${xml(model.name)}"><node id="model" name="${xml(model.name)}" type="NODE">`);
 model.parts.forEach((part,i)=>{
  const m=part.matrix,rowMajor=[0,4,8,12,1,5,9,13,2,6,10,14,3,7,11,15].map(k=>num(m[k]));
  const bindings=part.triangles.map(({material})=>`<instance_material symbol="slot-${material}" target="#${model.materials[material].id}"><bind_vertex_input semantic="UVSET0" input_semantic="TEXCOORD" input_set="0"/></instance_material>`).join('');
  out.push(`<node id="part-${i}" name="${xml(part.name)}" type="NODE"><matrix sid="transform">${rowMajor.join(' ')}</matrix><instance_geometry url="#geometry-${i}"><bind_material><technique_common>${bindings}</technique_common></bind_material></instance_geometry></node>`);
 });
 out.push('</node></visual_scene></library_visual_scenes><scene><instance_visual_scene url="#scene"/></scene></COLLADA>');
 return out.join('\n');
}

/** Safe base file name for downloads: letters, digits, dash and underscore only. */
export function exportFileBase(name:string){return name.normalize('NFKD').replace(/[^\w-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,80)||'furniture';}
