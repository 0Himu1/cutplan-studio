import * as THREE from 'three';
import type {Calculation,Panel} from '../../lib/furniture/cabinet.ts';
import {ALU_PROFILE,GROOVED_FACE,MIRROR,WOOD_FRAME} from '../../lib/furniture/purchased.ts';
import {HINGE,hingePositions,LED_STRIP} from '../../lib/furniture/construction-rules.ts';

/**
 * Presentation-only geometry for parts that are not sheet panels: glazed doors and glass shelves,
 * hinges, lift stays, handles and shaker face frames. Nothing here feeds cutting, nesting or CNC.
 * Positions come from the calculator (boring points, purchased-item positions), so the model shows
 * the same hardware the schedules list. Coordinates are millimetres in the cabinet frame.
 */
export type HardwareMaterials={metal:THREE.MeshStandardMaterial;dark:THREE.MeshStandardMaterial;glass:THREE.MeshPhysicalMaterial;alu:THREE.MeshStandardMaterial;mirror:THREE.MeshStandardMaterial};

export function hardwareMaterials():HardwareMaterials{
 return {
  metal:new THREE.MeshStandardMaterial({name:'Hardware steel',color:0xc9ccd1,metalness:.9,roughness:.28}),
  dark:new THREE.MeshStandardMaterial({name:'Recessed pull',color:0x2b2d31,metalness:.6,roughness:.45}),
  mirror:new THREE.MeshStandardMaterial({name:'Mirror',color:0xe8edf0,metalness:1,roughness:.03}),
  alu:new THREE.MeshStandardMaterial({name:'Aluminium profile',color:0xb4b8bd,metalness:.85,roughness:.35}),
  glass:new THREE.MeshPhysicalMaterial({name:'Clear glass',color:0xdcefe9,metalness:0,roughness:.04,transparent:true,opacity:.22,reflectivity:.6,clearcoat:1,clearcoatRoughness:.05,depthWrite:false,side:THREE.DoubleSide}),
 };
}

const box=(w:number,h:number,d:number,material:THREE.Material,x=0,y=0,z=0)=>{const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;return mesh;};

/** A glazed door (frame plus pane) or a glass shelf, centred like a panel box so presentation poses apply. */
export function glassPartObject(part:Panel,frameMaterial:THREE.Material,m:HardwareMaterials):THREE.Group{
 const group=new THREE.Group(),w=part.widthMm,h=part.heightMm,t=part.thicknessMm;
 group.userData.panelId=part.panelId;group.userData.panel=part;
 if(part.glazing==='glass-shelf'){
  const pane=box(w,h,t,m.glass);pane.castShadow=false;group.add(pane);
  // Polished edges read as a faint green line in real toughened glass.
  group.add(new THREE.LineSegments(new THREE.EdgesGeometry(pane.geometry),new THREE.LineBasicMaterial({color:0x9fc7bb,transparent:true,opacity:.7})));
  return group;
 }
 const alu=part.glazing==='alu-frame',face=alu?ALU_PROFILE.faceMm:WOOD_FRAME.faceMm,material=alu?m.alu:frameMaterial;
 group.add(box(face,h,t,material,-w/2+face/2),box(face,h,t,material,w/2-face/2),box(w-2*face,face,t,material,0,h/2-face/2),box(w-2*face,face,t,material,0,-h/2+face/2));
 const pane=box(w-2*face+16,h-2*face+16,alu?ALU_PROFILE.glassMm:WOOD_FRAME.glassMm,m.glass);pane.castShadow=false;group.add(pane);
 // Timber glazing bars split the pane into rows (faceDivisions) and columns (faceColumns).
 const rows=alu?1:part.faceDivisions??1,cols=alu?1:part.faceColumns??1,bar=Math.min(30,face*.5),iw=w-2*face,ih=h-2*face;
 for(let i=1;i<rows;i++)group.add(box(iw,bar,t*.6,material,0,-ih/2+i*ih/rows,0));
 for(let i=1;i<cols;i++)group.add(box(bar,ih,t*.6,material,-iw/2+i*iw/cols,0,0));
 return group;
}

/** Raised shaker frame on the front face of a board leaf; the panel face itself reads as the recessed centre. */
export function shakerFrame(panel:Panel,material:THREE.Material):THREE.Group{
 const group=new THREE.Group(),w=panel.widthMm,h=panel.heightMm,rail=Math.min(70,Math.max(40,Math.min(w,h)*.14)),proud=4,z=panel.thicknessMm/2+proud/2;
 group.add(box(rail,h,proud,material,-w/2+rail/2,0,z),box(rail,h,proud,material,w/2-rail/2,0,z),box(w-2*rail,rail,proud,material,0,h/2-rail/2,z),box(w-2*rail,rail,proud,material,0,-h/2+rail/2,z));
 // Stacked panels: equal clear openings separated by mid rails.
 const n=Math.max(1,panel.faceDivisions??1),iw=w-2*rail,open=(h-2*rail-(n-1)*rail)/n,zf=panel.thicknessMm/2+proud+.2,edge=new THREE.LineBasicMaterial({color:0x444455});
 // Side-by-side panels: equal clear widths separated by mullions.
 const cols=Math.max(1,panel.faceColumns??1),pw=(iw-(cols-1)*rail)/cols;
 for(let j=1;j<cols;j++)group.add(box(rail,h-2*rail,proud,material,-iw/2+j*(pw+rail)-rail/2,0,z));
 for(let i=0;i<n;i++){
  const bottom=-h/2+rail+i*(open+rail);
  if(i)group.add(box(iw,rail,proud,material,0,bottom-rail/2,z));
  // The routed step is what reads at a distance: outline the inner edge of each panel.
  for(let j=0;j<cols;j++){
   const l=-iw/2+j*(pw+rail),points=[[l,bottom],[l+pw,bottom],[l+pw,bottom+open],[l,bottom+open],[l,bottom]].map(([x,y])=>new THREE.Vector3(x,y,zf));
   group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),edge));
  }
 }
 group.userData.hardware='shaker';
 return group;
}

/** LED strips (purchased 'lighting' items with a length): a glowing diffuser under the top of each lit section. */
export function lightObjects(calc:Calculation):THREE.Group|null{
 const strips=(calc.purchased??[]).filter(i=>i.category==='lighting'&&i.positionMm&&i.lengthMm);
 if(!strips.length)return null;
 const group=new THREE.Group();group.userData.hardware='lights';
 const glow=new THREE.MeshStandardMaterial({name:'LED diffuser',color:0xfff3d6,emissive:0xffd59a,emissiveIntensity:2.2,roughness:.4});
 // Keep the shader light count bounded even on a full wall of illuminated shelves.
 const [depth,height]=LED_STRIP.profileMm;
 const stride=Math.ceil(strips.length/8);
 for(const [index,item] of strips.entries()){
  const strip=new THREE.Mesh(new THREE.BoxGeometry(item.lengthMm!,height,depth),glow);strip.position.fromArray(item.positionMm!);strip.userData.panelId=item.id;group.add(strip);
  const direction=item.directionMm??[1,0,0];
  strip.rotation.y=-Math.atan2(direction[2],direction[0]);
  if(index%stride)continue;
  // Coordinates are millimetres. Use a finite range with no inverse-square falloff.
  const light=new THREE.PointLight(0xffd9a0,1.1,450,0);light.position.set(0,-30,-60).applyEuler(strip.rotation).add(strip.position);group.add(light);
 }
 return group;
}

/** Cable grommets on the back panel (purchased 'Cable grommet' items), in cabinet coordinates. */
export function grommetObjects(calc:Calculation,m:HardwareMaterials):THREE.Group|null{
 const items=(calc.purchased??[]).filter(i=>i.label==='Cable grommet'&&i.positionMm);
 if(!items.length)return null;
 const group=new THREE.Group();group.userData.hardware='grommets';
 for(const item of items){const ring=new THREE.Mesh(new THREE.TorusGeometry(40,6,10,32),m.dark);ring.position.fromArray(item.positionMm!);ring.position.z+=8;ring.userData.panelId=item.id;group.add(ring);}
 return group;
}

/** Vertical V-grooves (fluted or beadboard fronts), drawn as shadow lines just proud of the face. */
export function groovedFace(panel:Panel,m:HardwareMaterials):THREE.Group{
 const group=new THREE.Group(),w=panel.widthMm,h=panel.heightMm,n=Math.max(1,Math.round(w/GROOVED_FACE.pitchMm)),pitch=w/n;
 for(let i=1;i<n;i++)group.add(box(GROOVED_FACE.grooveMm,h-2,.6,m.dark,-w/2+i*pitch,0,panel.thicknessMm/2+.3));
 group.userData.hardware='grooves';
 return group;
}

/** One concealed hinge seen from inside: cup in the leaf back, arm and mounting plate towards the hinge edge. */
function hingeObject(side:'left'|'right',m:HardwareMaterials){
 const group=new THREE.Group(),s=side==='left'?-1:1;
 const cup=new THREE.Mesh(new THREE.CylinderGeometry(17.5,17.5,2.5,24),m.metal);cup.rotation.x=Math.PI/2;cup.position.z=-1.25;group.add(cup);
 // The cup sits 21.5 mm from the hinge edge; the carcass face it mounts on is 18 mm in, so the arm runs back into
 // the carcass and the plate lies flat on that face. Nothing reaches past the leaf edge.
 group.add(box(12,14,24,m.metal,s*1,0,-13),box(3,44,40,m.metal,s*2,0,-26));
 group.userData.hardware='hinge';
 return group;
}

/** Positions in the leaf's local frame: x across the width from centre, y up from centre, z out of the front face. */
const local=(panel:Panel,[x,y]:[number,number]):[number,number]=>[x-panel.widthMm/2,y-panel.heightMm/2];

function handleObject(label:string,spec:string,length:number|undefined,horizontal:boolean,m:HardwareMaterials){
 const group=new THREE.Group();group.userData.hardware='handle';
 if(/knob/i.test(label)){
  const stem=new THREE.Mesh(new THREE.CylinderGeometry(5,6,18,16),m.metal);stem.rotation.x=Math.PI/2;stem.position.z=9;
  const head=new THREE.Mesh(new THREE.SphereGeometry(14,20,14),m.metal);head.scale.set(1,1,.7);head.position.z=22;
  group.add(stem,head);
 }else if(/bar/i.test(label)){
  const cc=Number(/(\d+) mm hole centres/.exec(spec)?.[1]??128),bar=new THREE.Mesh(new THREE.CylinderGeometry(6,6,cc+40,16),m.metal);
  bar.position.z=30;if(horizontal)bar.rotation.z=Math.PI/2;group.add(bar);
  for(const sign of [-1,1]){const post=new THREE.Mesh(new THREE.CylinderGeometry(4.5,4.5,30,12),m.metal);post.rotation.x=Math.PI/2;post.position.set(horizontal?sign*cc/2:0,horizontal?0:sign*cc/2,15);group.add(post);}
 }else if(/profile/i.test(label)){
  const l=length??300;group.add(horizontal?box(l,22,24,m.alu,0,0,4):box(22,l,24,m.alu,0,0,4));
 }else if(/flush pull/i.test(label)){
  group.add(box(22,140,3,m.dark,0,0,1));
 }
 return group;
}

/**
 * Attach hinges, handles and shaker frames to the leaf or drawer-face objects that carry them, so they swing
 * and slide with presentation poses. `parts` maps panel ids to the object that represents that panel.
 * Returns the number of hardware pieces placed (for tests and data attributes).
 */
export function attachHardware(calc:Calculation,parts:Map<string,THREE.Object3D>,frontMaterial:(panel:Panel)=>THREE.Material,m:HardwareMaterials,centreX=0){
 let count=0;
 const panelOf=(object:THREE.Object3D)=>object.userData.panel as Panel|undefined;
 const hinged=new Set<string>();
 const place=(object:THREE.Object3D,panel:Panel,side:'left'|'right',points:[number,number][])=>{for(const point of points){const [x,y]=local(panel,point),hinge=hingeObject(side,m);hinge.position.set(x,y,-panel.thicknessMm/2);object.add(hinge);count++;}hinged.add(panel.panelId);};
 for(const op of calc.boring??[]){
  if(op.kind!=='hinge-plate'||!op.pointsMm)continue;
  const object=parts.get(op.panelId),panel=object&&panelOf(object);
  if(!object||!panel||panel.doorKind)continue;
  const x=op.pointsMm[0]?.[0]??0;
  place(object,panel,panel.hingeSide??(x<panel.widthMm/2?'left':'right'),op.pointsMm);
 }
 // Legacy single-carcass doors list hinges without a saved side or boring points: use the same side rule as the
 // door animation and the trade spacing rule, so every listed hinge is visible.
 for(const item of calc.purchased??[]){
  if(item.category!=='hinge'||!item.parentId||hinged.has(item.parentId)||item.label==='Flap top hinges'||item.label==='Lift-up flap stay'||item.label==='Flap bottom hinges'||item.label==='Drop-down flap stay'||item.label==='Tilt-out shoe fitting')continue;
  const object=parts.get(item.parentId),panel=object&&panelOf(object);
  if(!object||!panel||panel.role!=='door'||panel.doorKind)continue;
  const side=panel.hingeSide??(panel.pose.positionMm[0]<=centreX?'left':'right'),x=side==='left'?HINGE.cupEdgeMm+HINGE.cupDiameterMm/2:panel.widthMm-HINGE.cupEdgeMm-HINGE.cupDiameterMm/2;
  place(object,panel,side,hingePositions(panel.heightMm,item.quantity).map(y=>[x,y] as [number,number]));
 }
 for(const item of calc.purchased??[]){
  if(!item.parentId)continue;
  const object=parts.get(item.parentId),panel=object&&panelOf(object);
  // Fronts stand upright: square to the cabinet, or turned about the vertical on a corner return.
  if(!object||!panel||panel.pose.rotationRad[0]!==0||panel.pose.rotationRad[2]!==0)continue;
  const yaw=panel.pose.rotationRad[1];
  if(item.category==='hinge'&&(item.label==='Flap top hinges'||item.label==='Flap bottom hinges')){
   const top=item.label==='Flap top hinges';
   for(let i=0;i<item.quantity;i++){const x=item.quantity===1?0:-panel.widthMm/2+100+i*(panel.widthMm-200)/(item.quantity-1),hinge=hingeObject('left',m);hinge.rotation.z=top?-Math.PI/2:Math.PI/2;hinge.position.set(x,(top?1:-1)*(panel.heightMm/2-30),-panel.thicknessMm/2);object.add(hinge);count++;}
   continue;
  }
  if(item.category!=='handle'||!item.positionMm)continue;
  if(/latch/i.test(item.label)){
   const [px,py,pz]=panel.pose.positionMm,dx=item.positionMm[0]-px,dz=item.positionMm[2]-pz;
   const strike=box(16,16,2,m.metal,dx*Math.cos(yaw)-dz*Math.sin(yaw),item.positionMm[1]-py,-panel.thicknessMm/2-1);
   strike.userData.hardware='strike';object.add(strike);count++;continue;
  }
  const horizontal=panel.role==='drawer'||panel.doorKind==='lift-up'||panel.doorKind==='drop-down'||panel.doorKind==='tilt-out'||/drawer|top edge|bottom edge/i.test(item.spec);
  const handle=handleObject(item.label,item.spec,item.lengthMm,horizontal,m);
  const [px,py,pz]=panel.pose.positionMm,dx=item.positionMm[0]-px,dz=item.positionMm[2]-pz;
  // Edge profiles wrap the opening edge (doors) or top edge (drawers); other handles stand on the face.
  handle.position.set(dx*Math.cos(yaw)-dz*Math.sin(yaw),item.positionMm[1]-py,/profile/i.test(item.label)?panel.thicknessMm/2-12:panel.thicknessMm/2);
  object.add(handle);count++;
 }
 for(const item of calc.purchased??[]){
  if(item.category!=='slide'||!item.parentId)continue;
  for(const side of ['left','right']){
   const obj=parts.get(item.parentId+'/'+side),panel=obj&&panelOf(obj);
   if(!obj||!panel)continue;
   const under=item.spec.includes('undermount'),sign=side==='left'?1:-1;
   const runner=new THREE.Group();runner.userData.hardware='runner';
   runner.position.set(0,under?-panel.heightMm/2+6:0,under?-sign*(panel.thicknessMm/2+5):sign*(panel.thicknessMm/2+3));
   const length=Math.min(panel.widthMm,item.lengthMm??panel.widthMm);
   runner.add(box(length,under?10:28,5,m.metal),box(length-14,under?5:13,6,m.alu));
   obj.add(runner);count++;
  }
 }
 for(const [,object] of parts){
  const panel=panelOf(object);
  if(!panel||panel.role!=='door'||panel.glazing)continue;
  if(panel.faceProfile==='shaker')object.add(shakerFrame(panel,frontMaterial(panel)));
  else if(panel.faceProfile==='grooved')object.add(groovedFace(panel,m));
  else if((panel.faceDivisions??1)>1){
   // Slab leaves with divisions read as aluminium-banded panels (wardrobe sliders).
   const n=panel.faceDivisions!,group=new THREE.Group();group.userData.hardware='bands';
   for(let i=1;i<n;i++)group.add(box(panel.widthMm,10,3,m.alu,0,-panel.heightMm/2+i*panel.heightMm/n,panel.thicknessMm/2+1.5));
   object.add(group);
  }
  if(panel.mirror){
   const mirror=box(panel.widthMm-2*MIRROR.marginMm,panel.heightMm-2*MIRROR.marginMm,MIRROR.glassMm,m.mirror,0,0,panel.thicknessMm/2+MIRROR.glassMm/2+(panel.faceProfile==='shaker'?4:0));
   mirror.userData.hardware='mirror';mirror.castShadow=false;object.add(mirror);count++;
  }
 }
 return count;
}

/** Shelf-pin hole rows on the carrying faces (System 32), one instanced mesh for the whole cabinet. */
export function shelfPinHoles(calc:Calculation,m:HardwareMaterials):THREE.InstancedMesh|null{
 const lines=(calc.boring??[]).flatMap(op=>op.kind==='shelf-pin'&&op.linesMm?[op.linesMm]:[]);
 const total=lines.reduce((n,l)=>n+4*l.rows,0);
 if(!total)return null;
 const geometry=new THREE.CylinderGeometry(2.5,2.5,1,10);geometry.rotateZ(Math.PI/2);
 const holes=new THREE.InstancedMesh(geometry,m.dark,total),matrix=new THREE.Matrix4();let i=0;
 for(const l of lines)for(const [k,x] of l.x.entries())for(const z of l.z)for(let r=0;r<l.rows;r++){matrix.makeTranslation(x+(k===0?.4:-.4),l.y+r*l.pitchMm,z);holes.setMatrixAt(i++,matrix);}
 holes.userData.hardware='shelf-pins';
 return holes;
}

/** Client-supplied appliance placeholder: body box plus a front that reads as the appliance type. */
export function applianceObject(a:NonNullable<Calculation['appliances']>[number],m:HardwareMaterials):THREE.Group{
 const group=new THREE.Group(),[w,h,d]=a.sizeMm;
 group.position.fromArray(a.positionMm);group.userData.hardware='appliance';group.userData.panelId=a.id;
 const integrated=a.kind==='fridge'||a.kind==='fridge-freezer'||a.kind==='dishwasher';
 const body=new THREE.MeshStandardMaterial({name:'Appliance body',color:integrated?0xe9ebee:0x3a3d42,metalness:integrated?.1:.5,roughness:.5});
 group.add(box(w,h,d-4,body,0,0,-2));
 if(!integrated){
  const glass=new THREE.MeshStandardMaterial({name:'Appliance glass',color:0x101214,metalness:.3,roughness:.08});
  const panel=a.kind==='microwave'?box(w*.68,h*.78,4,glass,-w*.12,0,d/2-2):box(w*.9,h*.62,4,glass,0,-h*.1,d/2-2);
  group.add(panel,box(w-20,h*.14,4,m.metal,0,h/2-h*.07,d/2-2));
  if(a.kind!=='microwave'){const bar=new THREE.Mesh(new THREE.CylinderGeometry(7,7,w*.7,16),m.metal);bar.rotation.z=Math.PI/2;bar.position.set(0,h*.28,d/2+22);group.add(bar);}
  else group.add(box(w*.2,h*.78,4,m.dark,w*.38,0,d/2-2));
 }
 return group;
}

/** Legs and stretchers from the purchased list (category 'leg'), in cabinet coordinates. Steel reads as dark metal, timber as the body colour. */
export function legObjects(calc:Calculation,m:HardwareMaterials,timber:THREE.Material):THREE.Group|null{
 const legs=(calc.purchased??[]).filter(i=>i.category==='leg'&&i.positionMm&&i.lengthMm);
 if(!legs.length)return null;
 const group=new THREE.Group();group.userData.hardware='legs';
 for(const item of legs){
  if(/castor/i.test(item.label)){
   // Plate, swivel fork and wheel, standing on the floor.
   const wheel=Number(/^(\d+)/.exec(item.spec)?.[1]??50),h=item.lengthMm!,[x,,z]=item.positionMm!,castor=new THREE.Group();
   const plate=new THREE.Mesh(new THREE.BoxGeometry(wheel*.9,4,wheel*.9),m.metal);plate.position.set(0,h-2,0);
   const fork=new THREE.Mesh(new THREE.BoxGeometry(wheel*.45,Math.max(4,h-wheel/2-4),wheel*.5),m.metal);fork.position.set(0,(h-4+wheel/2)/2,-wheel*.15);
   const tyre=new THREE.Mesh(new THREE.CylinderGeometry(wheel/2,wheel/2,wheel*.35,24),m.dark);tyre.rotation.z=Math.PI/2;tyre.position.set(0,wheel/2,-wheel*.15);
   castor.add(plate,fork,tyre);castor.position.set(x,0,z);castor.userData.panelId=item.id;castor.traverse(o=>{o.castShadow=o.receiveShadow=true;});group.add(castor);continue;
  }
  const steel=/steel/i.test(item.label),material=steel?m.dark:timber,size=Number(/^(\d+)/.exec(item.spec)?.[1]??40),round=/diameter/.test(item.spec);
  const length=item.lengthMm!,geometry=round?new THREE.CylinderGeometry(size/2,size/2*(steel?1:.8),length,20):new THREE.BoxGeometry(size,length,size);
  const mesh=new THREE.Mesh(geometry,material);mesh.position.fromArray(item.positionMm!);
  if(item.directionMm){const [dx,,dz]=item.directionMm;mesh.rotation.set(0,Math.atan2(-dz,dx),Math.PI/2);}
  mesh.userData.panelId=item.id;mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);
 }
 return group;
}

/** Washbasins from the purchased list (category 'sanitary'): a ceramic block with a bowl and tap. */
export function sanitaryObjects(calc:Calculation,m:HardwareMaterials):THREE.Group|null{
 const basins=(calc.purchased??[]).filter(i=>i.category==='sanitary'&&i.positionMm&&i.widthMm&&i.heightMm&&i.thicknessMm);
 if(!basins.length)return null;
 const group=new THREE.Group();group.userData.hardware='sanitary';
 const ceramic=new THREE.MeshStandardMaterial({name:'Appliance ceramic',color:0xf4f5f6,metalness:0,roughness:.18});
 const bowl=new THREE.MeshStandardMaterial({name:'Appliance bowl',color:0xdde1e5,metalness:0,roughness:.12});
 for(const item of basins){
  const w=item.widthMm!,d=item.heightMm!,h=item.thicknessMm!,basin=new THREE.Group();basin.position.fromArray(item.positionMm!);basin.userData.panelId=item.id;
  basin.add(box(w,h,d,ceramic,0,0,0),box(w-80,4,d-110,bowl,0,h/2+.5,12));
  const tap=new THREE.Mesh(new THREE.CylinderGeometry(14,16,120,20),m.metal);tap.position.set(0,h/2+60,-d/2+38);
  const spout=box(18,14,80,m.metal,0,h/2+112,-d/2+70);
  basin.add(tap,spout);
  basin.traverse(o=>{if(o instanceof THREE.Mesh)o.castShadow=o.receiveShadow=true;});
  group.add(basin);
 }
 return group;
}
