import * as THREE from 'three';
import type {Panel} from './cabinet.ts';
import {calculateFurniture,type FurnitureInput} from './families.ts';
import {finishMapping} from './finish-mapping.ts';
import {materialForPanel,previewBoardColor,previewPanelColor,type MaterialCatalog} from './materials.ts';
import {panelGeometry} from '../../components/furniture/panel-geometry.ts';
import {cabinetDetails} from '../../components/three/cabinet-details.ts';
import {applianceObject,attachHardware,glassPartObject,grommetObjects,hardwareMaterials,lightObjects,legObjects,sanitaryObjects} from '../../components/three/cabinet-hardware.ts';

/** Format-neutral furniture model for file export. Lengths are millimetres, Y up, same frame as the 3D viewport. */
/** opacity below 1 marks see-through materials (glass). */
export type ExportMaterial={id:string;name:string;color:string;textureUrl?:string;metal?:boolean;opacity?:number;emissive?:string;roughness?:number};
export type ExportPart={
 id:string;name:string;role:Panel['role']|'hardware';
 /** Names of the groups that hold this part, outermost first. */
 groups?:string[];
 /** Column-major 4x4 local-to-model transform (THREE.Matrix4.elements order). */
 matrix:number[];
 positions:number[];normals:number[];uvs:number[];
 triangles:{material:number;indices:number[]}[];
 /** Pairs of points joined by a line, for a drawing. Only the Collada file has them. */
 lines?:number[];
};
export type ExportModel={name:string;materials:ExportMaterial[];parts:ExportPart[];/** Own axes and zero point of a group, by JSON of its names. Only the .dae file has them. A group inside such a group has none. */places?:Map<string,number[]>};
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
  const matrix=new THREE.Matrix4().compose(new THREE.Vector3(...item.positionMm),new THREE.Quaternion().setFromEuler(item.axis==='z'?new THREE.Euler(Math.PI/2,0,0):new THREE.Euler(0,0,Math.PI/2)),new THREE.Vector3(1,1,1));
  parts.push(partFrom(geometry,{id:item.id,name:item.label,role:'hardware',matrix:matrix.elements.slice()},[metal,metal,metal]));
  geometry.dispose();
 }
 parts.push(...fittingParts(input,catalog,calculation,material));
 return {name:options.name,materials,parts};
}

/** Glazed leaves, glass shelves, hinges, handles and shaker frames: the same objects the 3D view draws, flattened to parts. */
function fittingParts(input:FurnitureInput,catalog:MaterialCatalog,calculation:ReturnType<typeof calculateFurniture>,material:(key:string,make:()=>Omit<ExportMaterial,'id'>)=>number):ExportPart[]{
 const hw=hardwareMaterials(),root=new THREE.Group(),holders=new Map<string,THREE.Object3D>(),owned:THREE.Material[]=Object.values(hw);
 const pose=(object:THREE.Object3D,panel:Panel)=>{object.position.fromArray(panel.pose.positionMm);object.rotation.fromArray([...panel.pose.rotationRad,'XYZ']);object.userData.panel=panel;object.userData.panelId=panel.panelId;root.add(object);holders.set(panel.panelId,object);};
 const colored=(panel:Panel)=>{const m=new THREE.MeshStandardMaterial({color:previewPanelColor(input,panel,catalog,'front')});owned.push(m);return m;};
 for(const panel of calculation.panels)pose(new THREE.Group(),panel);
 for(const part of calculation.glassParts??[])pose(glassPartObject(part,colored(part),hw),part);
 attachHardware(calculation,holders,colored,hw,input.widthMm/2);
 const face=calculation.panels.find(p=>p.materialSlot==='front')??calculation.panels[0];
 root.add(cabinetDetails(calculation,hw,face?colored(face):hw.alu));
 for(const appliance of calculation.appliances??[])root.add(applianceObject(appliance,hw));
 {const side=calculation.panels.find(p=>p.role==='side'),legs=legObjects(calculation,hw,side?colored(side):hw.dark);if(legs)root.add(legs);}
 {const sanitary=sanitaryObjects(calculation,hw);if(sanitary)root.add(sanitary);}
 {const grommets=grommetObjects(calculation,hw);if(grommets)root.add(grommets);}
 {const lights=lightObjects(calculation);if(lights){lights.children.filter(o=>o instanceof THREE.Light).forEach(o=>lights.remove(o));root.add(lights);}}
 root.updateMatrixWorld(true);
 const slotOf=(m:THREE.Material)=>m instanceof THREE.MeshStandardMaterial&&m.name==='LED diffuser'
  ?material('led-diffuser',()=>({name:m.name,color:'#'+m.color.getHexString(),emissive:'#'+m.emissive.getHexString()}))
  :m instanceof THREE.MeshStandardMaterial&&['Honed stone','Walnut lining'].includes(m.name)
  ?material(m.name,()=>({name:m.name,color:'#'+m.color.getHexString(),roughness:m.roughness}))
  :m.name.startsWith('Appliance')?material(`appliance:${m.name}:${(m as THREE.MeshStandardMaterial).color.getHexString()}`,()=>({name:m.name,color:'#'+(m as THREE.MeshStandardMaterial).color.getHexString()})):m===hw.glass?material('glass',()=>({name:'Clear glass',color:'#dcefe9',opacity:.25})):m===hw.metal||m===hw.alu||m===hw.dark||m===hw.mirror?material(`metal:${m.name}`,()=>({name:m.name,color:'#'+(m as THREE.MeshStandardMaterial).color.getHexString(),metal:true,roughness:(m as THREE.MeshStandardMaterial).roughness})):material(`color:${(m as THREE.MeshStandardMaterial).color.getHexString()}`,()=>({name:'Front finish',color:'#'+(m as THREE.MeshStandardMaterial).color.getHexString()}));
 const parts:ExportPart[]=[];let n=0;
 root.traverse(object=>{
  if(!(object instanceof THREE.Mesh))return;
  const owner=(()=>{let at:THREE.Object3D|null=object;while(at&&!at.userData.panelId)at=at.parent;return at?.userData.panelId as string|undefined;})()??'cabinet';
  const kind=object.parent?.userData.hardware??object.userData.hardware??'glazing';
  parts.push(partFrom(object.geometry,{id:`${owner}/${kind}-${++n}`,name:`${kind[0].toUpperCase()}${kind.slice(1)} ${n}`,role:'hardware',matrix:object.matrixWorld.elements.slice()},[slotOf(object.material as THREE.Material)]));
 });
 root.traverse(object=>{if(object instanceof THREE.Mesh||object instanceof THREE.Line){
  object.geometry.dispose();
  if(object.material instanceof THREE.Material&&!owned.includes(object.material))owned.push(object.material);
 }});
 owned.forEach(m=>m.dispose());
 return parts;
}

export function partFrom(geometry:THREE.BufferGeometry,head:Pick<ExportPart,'id'|'name'|'role'|'matrix'|'groups'>,slots:number[]):ExportPart{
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

/** The model is Y up and the Collada file is Z up: (x, y, z) becomes (x, -z, y). */
const zUp=(values:number[])=>values.map((_,i)=>i%3===0?values[i]:i%3===1?-values[i+1]:values[i-1]);
const AXIS=[0,2,1,3],SIGN=[1,-1,1,1];
/** Row-major Z-up matrix from a column-major Y-up one. */
const zUpMatrix=(m:number[])=>SIGN.flatMap((rowSign,r)=>SIGN.map((columnSign,c)=>rowSign*columnSign*m[AXIS[r]+4*AXIS[c]]));
type ExportGroup={name:string;groups:Map<string,ExportGroup>;parts:number[]};

/**
 * Collada 1.4.1 document, which SketchUp (File > Import) and most CAD tools read natively.
 * SketchUp ignores plain nested nodes and melts them into one lump. It keeps only `instance_node`s of `library_nodes`,
 * as components. It also turns the shapes of a Y-up file but not the places of its components, so the file is Z up. So every part and every group is a library node, and the scene and the groups only refer to them.
 * `textureFiles` maps a material's texture URL to its path relative to the .dae file.
 */
export function toCollada(model:ExportModel,textureFiles:Record<string,string>={},created=new Date()):string{
 const stamp=created.toISOString().replace(/\.\d+Z$/,'Z'),out:string[]=[];
 out.push('<?xml version="1.0" encoding="utf-8"?>','<COLLADA xmlns="http://www.collada.org/2005/11/COLLADASchema" version="1.4.1">');
 out.push(`<asset><contributor><authoring_tool>CutPlan Studio</authoring_tool></contributor><created>${stamp}</created><modified>${stamp}</modified><unit name="millimeter" meter="0.001"/><up_axis>Z_UP</up_axis></asset>`);
 const textured=model.materials.map(material=>material.textureUrl?textureFiles[material.textureUrl]:undefined);
 if(textured.some(Boolean)){out.push('<library_images>');textured.forEach((file,i)=>{if(file)out.push(`<image id="image-${i}" name="${xml(model.materials[i].name)}"><init_from>${xml(file)}</init_from></image>`);});out.push('</library_images>');}
 out.push('<library_effects>');
 model.materials.forEach((material,i)=>{
  const file=textured[i];
  out.push(`<effect id="effect-${i}"><profile_COMMON>`);
  if(file)out.push(`<newparam sid="surface-${i}"><surface type="2D"><init_from>image-${i}</init_from></surface></newparam><newparam sid="sampler-${i}"><sampler2D><source>surface-${i}</source></sampler2D></newparam>`);
  const diffuse=file?`<texture texture="sampler-${i}" texcoord="UVSET0"/>`:`<color sid="diffuse">${rgb(material.color)} 1</color>`;
  const emission=material.emissive?`<emission><color>${rgb(material.emissive)} 1</color></emission>`:'';
  const see=material.opacity!==undefined&&material.opacity<1?`<transparent opaque="A_ONE"><color>1 1 1 1</color></transparent><transparency><float>${num(material.opacity)}</float></transparency>`:'';
  out.push(material.metal?`<technique sid="common"><phong><diffuse>${diffuse}</diffuse><specular><color sid="specular">0.8 0.8 0.8 1</color></specular><shininess><float sid="shininess">40</float></shininess></phong></technique>`:`<technique sid="common"><lambert>${emission}<diffuse>${diffuse}</diffuse>${see}</lambert></technique>`);
  out.push('</profile_COMMON></effect>');
 });
 out.push('</library_effects><library_materials>');
 model.materials.forEach((material,i)=>out.push(`<material id="${material.id}" name="${xml(material.name)}"><instance_effect url="#effect-${i}"/></material>`));
 out.push('</library_materials><library_geometries>');
 model.parts.forEach((part,i)=>{
  const id=`geometry-${i}`;
  const source=(suffix:string,values:number[],params:string[])=>`<source id="${id}-${suffix}"><float_array id="${id}-${suffix}-array" count="${values.length}">${values.map(num).join(' ')}</float_array><technique_common><accessor source="#${id}-${suffix}-array" count="${values.length/params.length}" stride="${params.length}">${params.map(param=>`<param name="${param}" type="float"/>`).join('')}</accessor></technique_common></source>`;
  out.push(`<geometry id="${id}" name="${xml(part.name)}"><mesh>`,source('positions',zUp(part.positions),['X','Y','Z']),...(part.triangles.length?[source('normals',zUp(part.normals),['X','Y','Z']),source('uvs',part.uvs,['S','T'])]:[]));
  out.push(`<vertices id="${id}-vertices"><input semantic="POSITION" source="#${id}-positions"/></vertices>`);
  for(const triangles of part.triangles)out.push(`<triangles material="slot-${triangles.material}" count="${triangles.indices.length/3}"><input semantic="VERTEX" source="#${id}-vertices" offset="0"/><input semantic="NORMAL" source="#${id}-normals" offset="0"/><input semantic="TEXCOORD" source="#${id}-uvs" offset="0" set="0"/><p>${triangles.indices.join(' ')}</p></triangles>`);
  if(part.lines?.length)out.push(`<lines count="${part.lines.length/2}"><input semantic="VERTEX" source="#${id}-vertices" offset="0"/><p>${part.lines.join(' ')}</p></lines>`);
  out.push('</mesh></geometry>');
 });
 out.push('</library_geometries>');
 const library:string[]=[],root:ExportGroup={name:model.name,groups:new Map(),parts:[]};
 model.parts.forEach((part,i)=>{
  let at=root;
  for(const name of part.groups??[]){let next=at.groups.get(name);if(!next){next={name,groups:new Map(),parts:[]};at.groups.set(name,next);}at=next;}
  at.parts.push(i);
 });
 const matrixTag=(m:number[])=>`<matrix sid="transform">${zUpMatrix(m).map(num).join(' ')}</matrix>`;
 // A part inside a group with a place of its own is written from there.
 const placed=(i:number,base?:THREE.Matrix4)=>matrixTag(base?base.clone().multiply(new THREE.Matrix4().fromArray(model.parts[i].matrix)).elements:model.parts[i].matrix);
 const shape=(i:number)=>!model.parts[i].triangles.length?`<instance_geometry url="#geometry-${i}"/>`:`<instance_geometry url="#geometry-${i}"><bind_material><technique_common>${model.parts[i].triangles.map(({material})=>`<instance_material symbol="slot-${material}" target="#${model.materials[material].id}"><bind_vertex_input semantic="UVSET0" input_semantic="TEXCOORD" input_set="0"/></instance_material>`).join('')}</technique_common></bind_material></instance_geometry>`;
 let groupCount=0;
 const content=(group:ExportGroup,path:string[],base?:THREE.Matrix4):string=>{
  // A group of one part is that part, so that it opens with one double-click.
  if(path.length&&!group.groups.size&&group.parts.length===1){const i=group.parts[0];return `<node id="part-${i}" name="${xml(model.parts[i].name)}" type="NODE">${placed(i,base)}${shape(i)}</node>`;}
  const groups=[...group.groups.values()].map(child=>{
   const id=`group-${++groupCount}`,own=[...path,child.name],place=model.places?.get(JSON.stringify(own)),inside=content(child,own,place?new THREE.Matrix4().fromArray(place).invert():base);
   library.push(`<node id="${id}-definition" name="${xml(child.name)}" type="NODE">${inside}</node>`);
   return `<node id="${id}" name="${xml(child.name)}" type="NODE">${place?matrixTag(place):''}<instance_node url="#${id}-definition"/></node>`;
  });
  const parts=group.parts.map(i=>{
   const name=xml(model.parts[i].name);
   library.push(`<node id="part-${i}-definition" name="${name}" type="NODE">${shape(i)}</node>`);
   return `<node id="part-${i}" name="${name}" type="NODE">${placed(i,base)}<instance_node url="#part-${i}-definition"/></node>`;
  });
  return [...groups,...parts].join('\n');
 };
 const scene=content(root,[]);
 if(library.length)out.push('<library_nodes>',...library,'</library_nodes>');
 out.push(`<library_visual_scenes><visual_scene id="scene" name="${xml(model.name)}"><node id="model" name="${xml(model.name)}" type="NODE">`,scene);
 out.push('</node></visual_scene></library_visual_scenes><scene><instance_visual_scene url="#scene"/></scene></COLLADA>');
 return out.join('\n');
}

/** The model as three.js objects in metres, grouped and named like the Collada file. */
export function toScene(model:ExportModel,image:(url:string)=>unknown=()=>undefined):{root:THREE.Group;dispose:()=>void}{
 const maps=new Map<string,THREE.Texture>();
 const materials=model.materials.map(source=>{
  const picture=source.textureUrl?image(source.textureUrl):undefined;
  // A picture already has the colour of its finish, so the material under it is white.
  const material=new THREE.MeshStandardMaterial({name:source.name,color:picture?'#ffffff':source.color,emissive:source.emissive??0,roughness:source.roughness??(source.metal?.25:.64),metalness:source.metal?.85:0,...(source.opacity!==undefined&&source.opacity<1?{transparent:true,depthWrite:false,opacity:source.opacity}:{})});
  if(source.textureUrl&&picture){let map=maps.get(source.textureUrl);if(!map){map=new THREE.Texture(picture as HTMLImageElement);map.colorSpace=THREE.SRGBColorSpace;map.wrapS=map.wrapT=THREE.RepeatWrapping;map.needsUpdate=true;maps.set(source.textureUrl,map);}material.map=map;}
  return material;
 });
 // glTF is metres; the model is millimetres.
 const root=new THREE.Group(),holders=new Map<string,THREE.Group>();root.name=model.name;root.scale.setScalar(.001);
 const holder=(groups:string[]):THREE.Group=>{
  if(!groups.length)return root;
  const key=JSON.stringify(groups);let group=holders.get(key);
  if(!group){group=new THREE.Group();group.name=groups[groups.length-1];holders.set(key,group);holder(groups.slice(0,-1)).add(group);}
  return group;
 };
 for(const part of model.parts){
  if(!part.triangles.length)continue;
  const geometry=new THREE.BufferGeometry(),indices:number[]=[],used:THREE.Material[]=[];
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(part.positions,3));geometry.setAttribute('normal',new THREE.Float32BufferAttribute(part.normals,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(part.uvs,2));
  part.triangles.forEach((triangles,i)=>{geometry.addGroup(indices.length,triangles.indices.length,i);indices.push(...triangles.indices);used.push(materials[triangles.material]);});
  geometry.setIndex(indices);
  const mesh=new THREE.Mesh(geometry,used);mesh.name=part.name;mesh.matrixAutoUpdate=false;mesh.matrix.fromArray(part.matrix);mesh.matrix.decompose(mesh.position,mesh.quaternion,mesh.scale);mesh.matrixAutoUpdate=true;
  holder(part.groups??[]).add(mesh);
 }
 return {root,dispose:()=>{root.traverse(object=>{if(object instanceof THREE.Mesh)object.geometry.dispose();});materials.forEach(material=>material.dispose());maps.forEach(map=>map.dispose());}};
}

/** Safe base file name for downloads: letters, digits, dash and underscore only. */
export function exportFileBase(name:string){return name.normalize('NFKD').replace(/[^\w-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,80)||'furniture';}
