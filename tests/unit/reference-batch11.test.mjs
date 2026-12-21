import {test} from 'node:test';
import assert from 'node:assert/strict';
import {calculateCabinet,cornerReturnCompartments} from '../../src/lib/furniture/cabinet.ts';
import {validCompartments} from '../../src/lib/furniture/compartments.ts';
import {furnitureInput} from '../../src/lib/furniture/families.ts';
import {CABINET_PRESETS,cabinetPreset} from '../../src/lib/furniture/presets.ts';
import {findPanelClashes} from '../../src/lib/furniture/collisions.ts';
import {LED_STRIP} from '../../src/lib/furniture/construction-rules.ts';
import {buildExportModel,toCollada} from '../../src/lib/furniture/model-export.ts';
import {lightObjects} from '../../src/components/three/cabinet-hardware.ts';

const strips=r=>r.purchased.filter(i=>i.category==='lighting'&&i.lengthMm);
const drivers=r=>r.purchased.filter(i=>i.label==='LED driver');
const faces=r=>r.panels.filter(p=>p.role==='drawer'&&p.panelId.endsWith('/face'));

test('reference audit: every preset builds at combined limits without overlapping panels',()=>{
 for(const {id,limits} of CABINET_PRESETS){
  for(const widthMm of limits.widthMm)for(const heightMm of limits.heightMm)for(const depthMm of limits.depthMm){
   const input=cabinetPreset(id,{widthMm,heightMm,depthMm}),r=calculateCabinet(input);
   const label=[id,widthMm,heightMm,depthMm].join(' ');
   assert.deepEqual(r.blockingErrors,[],label);
   assert.deepEqual(findPanelClashes([...r.panels,...r.glassParts??[]]),{clashes:[],unsupportedPanels:[]},label);
  }
 }
});

test('D23 and D33: centre drawers and separate solid doors above the glass display',()=>{
 const input=cabinetPreset('crockery-wall-loft'),r=calculateCabinet(input);
 assert.equal(faces(r).length,4);
 assert.ok(faces(r).every(p=>p.panelId.includes('bay-2/')));
 assert.equal(r.panels.filter(p=>p.panelId.includes('/loft/door-')).length,3);
 assert.equal(r.glassParts.filter(p=>p.panelId.includes('/display/door-')).length,3);
 assert.equal(strips(r).length,9);
 input.compartments[0].sections.at(-1).doorType='grooved';
 assert.deepEqual(furnitureInput(input),input);
 assert.equal(calculateCabinet(input).panels.find(p=>p.panelId.endsWith('bay-1/loft/door-1')).faceProfile,'grooved');
});

test('D22: shelf profiles rest under each board, are bought once and share a driver',()=>{
 const input=cabinetPreset('display-wall-glass'),r=calculateCabinet(input);
 assert.equal(r.glassParts.length,4);
 assert.equal(strips(r).length,20);
 assert.equal(new Set(strips(r).map(i=>i.id)).size,20);
 assert.equal(drivers(r).length,1);
 assert.match(drivers(r)[0].spec,/85 W, for 20 strips/);
 const shelves=r.panels.filter(p=>p.role==='shelf');
 assert.equal(shelves.length,16);
 for(const p of shelves){
  const strip=strips(r).find(i=>i.id===p.panelId+'/led');
  assert.equal(strip.positionMm[1]+LED_STRIP.profileMm[1]/2,p.pose.positionMm[1]-p.thicknessMm/2);
  assert.ok(strip.positionMm[2]+LED_STRIP.profileMm[0]/2<=p.pose.positionMm[2]+p.heightMm/2);
 }
 for(const bay of input.compartments)delete bay.sections[0].litShelves;
 const original=calculateCabinet(input);
 assert.equal(strips(original).length,4);
 assert.deepEqual(original.panels,r.panels);
 assert.deepEqual(original.boring,r.boring);
});

test('D35-D37: open display shelves can be lit independently of the top strip',()=>{
 const input=cabinetPreset('display-niche-drawers'),section=input.compartments[0].sections[1];
 delete section.lit;
 const r=calculateCabinet(input);
 assert.equal(faces(r).length,2);
 assert.equal(strips(r).length,4);
 assert.deepEqual(furnitureInput(input),input);
 for(const patch of [{litShelves:false},{litShelves:'yes'},{shelfMode:'adjustable'},{type:'open'},{shelfCount:0},{shelfMaterial:'glass'}]){
  assert.equal(validCompartments([{...input.compartments[0],sections:[{...section,...patch}]}]),false);
 }
});

test('lit corner returns turn their profiles and share the main driver',()=>{
 const c=cabinetPreset('wardrobe-corner-open');
 c.compartments[0].sections[0].lit=true;
 c.corner.returnCompartments=cornerReturnCompartments(c,c.corner.layout);
 c.corner.returnCompartments[0].sections[0].lit=true;
 const r=calculateCabinet(c);
 assert.deepEqual(r.blockingErrors,[]);
 assert.equal(drivers(r).length,1);
 assert.match(drivers(r)[0].spec,/for 2 strips/);
 assert.deepEqual(strips(r)[1].directionMm,[0,0,-1]);
 assert.equal(r.warnings.filter(w=>w.includes('LED lighting')).length,1);
});

test('display lighting keeps all diffuser meshes and emissive export materials with bounded scene lights',()=>{
 const c=cabinetPreset('display-wall-glass'),g=lightObjects(calculateCabinet(c));
 const meshes=g.children.filter(o=>o.isMesh);
 assert.equal(meshes.length,20);
 assert.ok(g.children.filter(o=>o.isLight).length<=8);
 assert.equal(meshes[0].geometry.parameters.height,LED_STRIP.profileMm[1]);
 assert.equal(meshes[0].geometry.parameters.depth,LED_STRIP.profileMm[0]);
 const model=buildExportModel(c,{items:[],compatibility:[]},{name:'D22'});
 assert.equal(model.parts.filter(p=>p.id.includes('/led/lights-')).length,20);
 assert.match(toCollada(model),/<emission><color>/);
});

// Each room is checked as a set of individual cabinet modules. Room placement,
// finishes and stepped depths are assessed separately in the tracker.
test('D21-D37: each reference has a calculable, saveable set of cabinet modules',()=>{
 const loft='crockery-wall-loft',tower='display-tower-glass',niche='display-niche-drawers';
 const wall='crockery-wall-recess',glass='kitchen-wall-glass',sink='kitchen-sink';
 const wash=[tower,sink,tower],pantry=['tall-pantry',glass,'kitchen-wall','kitchen-base-doors'];
 const references=[
  [wall,tower],['display-wall-glass'],[loft],[loft,...wash],pantry,[wall,niche],
  pantry,[loft],[...wash,loft],wash,[loft],[loft],[loft,...wash],[tower,wall],
  [niche,niche,niche],[niche,niche,niche],[niche,niche],
 ];
 assert.equal(references.length,17);
 references.forEach((modules,i)=>{
  for(const id of modules){
   const input=cabinetPreset(id);
   if(id===loft&&[23,24,28,29,31,32,33].includes(i+21)){
    // These views have four glazed doors with a single solid row above.
    input.compartments[1].doorCount=2;
   }
   if(id===tower&&[24,29,30,33].includes(i+21)){
    const section=input.compartments[0].sections[0];
    input.compartments[0].sections.unshift({...section,id:'base',heightMm:740,shelfMaterial:'board',doorType:'slab',shelfCount:0});
    delete input.compartments[0].sections[0].lit;
    section.doorBreak=true;
   }
   const r=calculateCabinet(input),label='D'+(21+i)+' '+id;
   assert.deepEqual(r.blockingErrors,[],label);
   assert.deepEqual(furnitureInput(input),input,label);
   assert.deepEqual(findPanelClashes([...r.panels,...r.glassParts??[]]).clashes,[],label);
  }
 });
});
