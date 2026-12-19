import * as THREE from 'three';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import type {FurnitureInput} from '@/lib/furniture/families';
import type {MaterialCatalog} from '@/lib/furniture/materials';
import {buildExportModel,exportFileBase,exportTextureUrls,toCollada,type ExportModel,type TextureSize} from '@/lib/furniture/model-export';
import {createZip} from '@/lib/zip';

export type ModelFormat='dae'|'glb';
export type ModelExport={blob:Blob;fileName:string;skippedTextures:number};

type LoadedTexture={bytes:Uint8Array;type:string;image:HTMLImageElement;size:TextureSize};

async function loadTexture(url:string):Promise<LoadedTexture>{
 const response=await fetch(url,{mode:'cors',credentials:'omit'});if(!response.ok)throw new Error(`Texture ${response.status}`);
 const blob=await response.blob(),image=new Image(),objectUrl=URL.createObjectURL(blob);
 try{image.src=objectUrl;await image.decode();}finally{URL.revokeObjectURL(objectUrl);}
 return {bytes:new Uint8Array(await blob.arrayBuffer()),type:blob.type,image,size:{width:image.naturalWidth,height:image.naturalHeight}};
}

const extension=(type:string)=>type.includes('png')?'png':type.includes('webp')?'webp':'jpg';

/** Builds a SketchUp-ready Collada file (zipped with its textures when it has any) or a binary glTF. */
export async function exportFurnitureModel(format:ModelFormat,input:FurnitureInput,catalog:MaterialCatalog,name:string):Promise<ModelExport>{
 const urls=exportTextureUrls(input,catalog),textures=new Map<string,LoadedTexture>();
 await Promise.all(urls.map(async url=>{try{textures.set(url,await loadTexture(url));}catch{/* Counted below; the part keeps its colour. */}}));
 const model=buildExportModel(input,catalog,{name,textureSizes:Object.fromEntries([...textures].map(([url,texture])=>[url,texture.size]))});
 const base=exportFileBase(name),skippedTextures=urls.length-textures.size;
 if(format==='glb')return {blob:new Blob([await toGlb(model,textures)],{type:'model/gltf-binary'}),fileName:`${base}.glb`,skippedTextures};
 const files:Record<string,string>={},entries:{name:string;data:Uint8Array}[]=[];
 [...textures].forEach(([url,texture],i)=>{const file=`${base}/texture-${i+1}.${extension(texture.type)}`;files[url]=file;entries.push({name:file,data:texture.bytes});});
 const dae=toCollada(model,files);
 if(!entries.length)return {blob:new Blob([dae],{type:'model/vnd.collada+xml'}),fileName:`${base}.dae`,skippedTextures};
 return {blob:new Blob([createZip([{name:`${base}.dae`,data:new TextEncoder().encode(dae)},...entries]) as BlobPart],{type:'application/zip'}),fileName:`${base}-sketchup.zip`,skippedTextures};
}

async function toGlb(model:ExportModel,textures:Map<string,LoadedTexture>):Promise<ArrayBuffer>{
 const maps=new Map<string,THREE.Texture>();
 const materials=model.materials.map(source=>{
  const material=new THREE.MeshStandardMaterial({name:source.name,color:source.color,roughness:source.metal?.25:.8,metalness:source.metal?.85:0});
  const loaded=source.textureUrl?textures.get(source.textureUrl):undefined;
  if(source.textureUrl&&loaded){let map=maps.get(source.textureUrl);if(!map){map=new THREE.Texture(loaded.image);map.colorSpace=THREE.SRGBColorSpace;map.wrapS=map.wrapT=THREE.RepeatWrapping;map.needsUpdate=true;maps.set(source.textureUrl,map);}material.map=map;}
  return material;
 });
 // glTF is metres; the model is millimetres.
 const root=new THREE.Group();root.name=model.name;root.scale.setScalar(.001);
 for(const part of model.parts){
  const geometry=new THREE.BufferGeometry(),indices:number[]=[],used:THREE.Material[]=[];
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(part.positions,3));geometry.setAttribute('normal',new THREE.Float32BufferAttribute(part.normals,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(part.uvs,2));
  part.triangles.forEach((triangles,i)=>{geometry.addGroup(indices.length,triangles.indices.length,i);indices.push(...triangles.indices);used.push(materials[triangles.material]);});
  geometry.setIndex(indices);
  const mesh=new THREE.Mesh(geometry,used);mesh.name=part.name;mesh.matrixAutoUpdate=false;mesh.matrix.fromArray(part.matrix);mesh.matrix.decompose(mesh.position,mesh.quaternion,mesh.scale);mesh.matrixAutoUpdate=true;
  root.add(mesh);
 }
 try{return await new GLTFExporter().parseAsync(root,{binary:true}) as ArrayBuffer;}
 finally{root.traverse(object=>{if(object instanceof THREE.Mesh)object.geometry.dispose();});materials.forEach(material=>material.dispose());maps.forEach(map=>map.dispose());}
}
