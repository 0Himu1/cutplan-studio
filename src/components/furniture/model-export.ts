import * as THREE from 'three';
import {applyStudioLighting} from '../three/studio-lighting';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import type {FurnitureInput} from '@/lib/furniture/families';
import type {MaterialCatalog} from '@/lib/furniture/materials';
import {buildExportModel,exportFileBase,exportTextureUrls,toCollada,type ExportModel,type TextureSize} from '@/lib/furniture/model-export';
import {createZip} from '@/lib/zip';

export type ModelFormat='dae'|'glb'|'png';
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
 if(format!=='dae')return {blob:await sceneFile(model,textures,format),fileName:`${base}.${format}`,skippedTextures};
 const files:Record<string,string>={},entries:{name:string;data:Uint8Array}[]=[];
 [...textures].forEach(([url,texture],i)=>{const file=`${base}/texture-${i+1}.${extension(texture.type)}`;files[url]=file;entries.push({name:file,data:texture.bytes});});
 const dae=toCollada(model,files);
 if(!entries.length)return {blob:new Blob([dae],{type:'model/vnd.collada+xml'}),fileName:`${base}.dae`,skippedTextures};
 return {blob:new Blob([createZip([{name:`${base}.dae`,data:new TextEncoder().encode(dae)},...entries]) as BlobPart],{type:'application/zip'}),fileName:`${base}-sketchup.zip`,skippedTextures};
}

async function sceneFile(model:ExportModel,textures:Map<string,LoadedTexture>,format:'glb'|'png'):Promise<Blob>{
 const maps=new Map<string,THREE.Texture>();
 const materials=model.materials.map(source=>{
  const material=new THREE.MeshStandardMaterial({name:source.name,color:source.color,emissive:source.emissive??0,roughness:source.roughness??(source.metal?.25:.64),metalness:source.metal?.85:0,...(source.opacity!==undefined&&source.opacity<1?{transparent:true,depthWrite:false,opacity:source.opacity}:{})});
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
 try{
  if(format==='png')return await renderStudio(root);
  const data=await new GLTFExporter().parseAsync(root,{binary:true}) as ArrayBuffer;
  return new Blob([data],{type:'model/gltf-binary'});
 }
 finally{root.traverse(object=>{if(object instanceof THREE.Mesh)object.geometry.dispose();});materials.forEach(material=>material.dispose());maps.forEach(map=>map.dispose());}
}

/** Fit the actual geometry including handles, wall trim and corner returns. */
async function renderStudio(root:THREE.Group):Promise<Blob>{
 const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
 const scene=new THREE.Scene(),bounds=new THREE.Box3().setFromObject(root);
 const centre=bounds.getCenter(new THREE.Vector3()),size=bounds.getSize(new THREE.Vector3());
 const span=Math.max(size.x,size.y,size.z),aspect=4/3;
 const camera=new THREE.OrthographicCamera(-aspect,aspect,1,-1,.001,span*10);
 camera.position.copy(centre).add(new THREE.Vector3(.49,.32,1).multiplyScalar(span*3));
 camera.lookAt(centre);camera.updateMatrixWorld();
 const frame=bounds.clone().applyMatrix4(camera.matrixWorldInverse).getSize(new THREE.Vector3());
 camera.zoom=1.71/Math.max(frame.x/aspect,frame.y);camera.updateProjectionMatrix();
 scene.background=new THREE.Color(0xf6f4ef);
 const floor=new THREE.Mesh(new THREE.PlaneGeometry(span*15,span*15),new THREE.ShadowMaterial({opacity:.2}));
 floor.rotation.x=-Math.PI/2;floor.position.set(centre.x,bounds.min.y-.001,centre.z);floor.receiveShadow=true;
 const key=new THREE.DirectionalLight(0xfff4df,2.25),rim=new THREE.DirectionalLight(0xe5f0ff,1.05);
 key.position.copy(centre).add(new THREE.Vector3(-1.5,2.8,2).multiplyScalar(span));
 rim.position.copy(centre).add(new THREE.Vector3(2,1,-.8).multiplyScalar(span));
 key.target.position.copy(centre);rim.target.position.copy(centre);
 key.castShadow=true;key.shadow.mapSize.set(2048,2048);key.shadow.normalBias=.00075*span;
 key.shadow.bias=-.00015;key.shadow.radius=9;
 Object.assign(key.shadow.camera,{left:-span,right:span,top:span,bottom:-span,near:span,far:span*6});
 key.shadow.camera.updateProjectionMatrix();
 scene.add(root,floor,key,key.target,rim,rim.target,new THREE.HemisphereLight(0xffffff,0xd2c3ac,.32));
 const strips=root.children.filter(o=>o instanceof THREE.Mesh&&o.material.some((m:THREE.Material)=>m.name==='LED diffuser'));
 const stride=Math.ceil(strips.length/10);
 let count=0;
 root.traverse(o=>{
  if(!(o instanceof THREE.Mesh))return;
  o.castShadow=!o.material.some((m:THREE.Material)=>m.transparent);
  o.receiveShadow=true;
  if(strips.includes(o)&&count++%stride===0){
   const lamp=new THREE.PointLight(0xffce80,1.55,.58,0);
   lamp.position.copy(o.getWorldPosition(new THREE.Vector3()));lamp.position.add(new THREE.Vector3(0,-.06,-.09).applyQuaternion(o.quaternion));
   scene.add(lamp);
  }
 });
 let disposeLighting:(()=>void)|undefined;
 try{
  renderer.setSize(2400,1800,false);renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
  disposeLighting=applyStudioLighting(renderer,scene,.55);
  renderer.render(scene,camera);
  return await new Promise<Blob>((resolve,reject)=>renderer.domElement.toBlob(blob=>blob?resolve(blob):reject(new Error('PNG encoding failed')),'image/png'));
 }finally{
  disposeLighting?.();floor.material.dispose();floor.geometry.dispose();key.shadow.dispose();renderer.dispose();renderer.forceContextLoss();
 }
}
