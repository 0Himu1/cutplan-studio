import * as THREE from 'three';
import type {Calculation} from '../../lib/furniture/cabinet.ts';
import {archOutline,roundedOutline} from '../../lib/furniture/detail-profiles.ts';
import type {HardwareMaterials} from './cabinet-hardware.ts';

function profile(points:[number,number][],width:number,height:number,depth:number){
 const shape=new THREE.Shape(points.map(([x,y])=>new THREE.Vector2(x-width/2,y-height/2)));
 const geo=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:false});
 geo.translate(0,0,-depth/2);
 return geo;
}

/** Finished supplier components in the same coordinates as the cutting model. */
export function cabinetDetails(calc:Calculation,m:HardwareMaterials,finish:THREE.Material){
 const root=new THREE.Group();
 root.userData.hardware='detail';
 for(const item of calc.purchased??[]){
  if(item.category==='handle'&&item.positionMm&&/latch/i.test(item.label)){
   const latch=new THREE.Mesh(new THREE.BoxGeometry(12,12,16),m.dark);
   latch.userData.panelId=item.id;latch.userData.hardware='latch';
   latch.position.fromArray(item.positionMm);
   if(item.id.startsWith('cabinet/return-'))latch.rotation.y=Math.PI/2;
   root.add(latch);
  }
  if(!item.shape||!item.positionMm)continue;
  const w=item.widthMm!,h=item.heightMm!,d=item.thicknessMm!;
  const group=new THREE.Group();
  group.position.fromArray(item.positionMm);
  group.userData.panelId=item.id;
  group.userData.hardware=item.shape;
  const mesh=(g:THREE.BufferGeometry,mat:THREE.Material=finish)=>{
   const obj=new THREE.Mesh(g,mat);obj.castShadow=obj.receiveShadow=true;group.add(obj);return obj;
  };
  switch(item.shape){
   case 'round-left':case 'round-right':
    mesh(profile(roundedOutline(w,d,item.shape==='round-left'),w,d,h)).rotation.x=Math.PI/2;
    break;
   case 'arch':
    mesh(profile(archOutline(w,h),w,h,d));break;
   case 'cornice':{
    for(const [start,end,inset] of [[0,.2,14],[.2,.66,23],[.66,.82,9],[.82,1,0]]){
     const slab=mesh(new THREE.BoxGeometry(w,(end-start)*h,d-inset));
     slab.position.set(0,((start+end)/2-.5)*h,-inset/2);
    }
    break;
   }
   case 'mirror':mesh(new THREE.BoxGeometry(w,h,d),m.mirror);break;
   case 'stone':mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshStandardMaterial({name:'Honed stone',color:0x504f4c,roughness:.32}));break;
   case 'timber':mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshStandardMaterial({name:'Walnut lining',color:0x835b41,roughness:.6}));break;
  }
  root.add(group);
 }
 return root;
}
