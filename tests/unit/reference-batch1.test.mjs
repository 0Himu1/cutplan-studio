import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_CABINET} from '../../src/lib/furniture/editor.ts';
import {calculateCabinet} from '../../src/lib/furniture/cabinet.ts';
import {cabinetInterior,validCompartments} from '../../src/lib/furniture/compartments.ts';
import {panelPresentation} from '../../src/lib/furniture/presentation.ts';

// Reference study batch 1 (docs/reference-study/tracker.md): stacked leaves, lift-up flaps, shaker fronts.
const S=(id,type,o={})=>({id,heightMm:0,type,shelfCount:0,shelfMode:'fixed',external:false,rodOffsetMm:50,slideClearanceMm:12.7,drawers:[],children:[],...o});
const single=(comp,extra={})=>{
 const c={...DEFAULT_CABINET,doorPosition:'overlay',compartmentMode:'manual',...extra};
 return {...c,compartments:[{id:'main',widthMm:cabinetInterior(c).width,...comp}]};
};
const doors=r=>[...r.panels,...(r.glassParts??[])].filter(p=>p.role==='door');

test('doorBreak splits a column into stacked leaves meeting over the separator (bookcase with glazed doors)',()=>{
 const c=single({doorCount:2,doorType:'glass-wood',sections:[S('low','shelf',{heightMm:800,shelfCount:2}),S('high','shelf',{shelfCount:3,doorBreak:true})]},{widthMm:800,heightMm:2020,depthMm:300});
 const r=calculateCabinet(c);
 assert.deepEqual(r.blockingErrors,[]);
 const leaves=doors(r);
 assert.equal(leaves.length,4,'two columns × two stacked leaves');
 const inner=cabinetInterior(c),split=inner.y+800+c.bodyThicknessMm/2;
 const lower=leaves.filter(p=>p.pose.positionMm[1]<split),upper=leaves.filter(p=>p.pose.positionMm[1]>split);
 assert.equal(lower.length,2);assert.equal(upper.length,2);
 for(const p of lower)assert.ok(Math.abs(p.pose.positionMm[1]+p.heightMm/2-(split-c.doorGapMm))<.01);
 for(const p of upper)assert.ok(Math.abs(p.pose.positionMm[1]-p.heightMm/2-(split+c.doorGapMm))<.01);
 assert.ok(r.purchased.some(i=>i.category==='hinge'));
});

test('doorBreak is ignored on the lowest section and rejected on nested sections',()=>{
 const r=calculateCabinet(single({doorCount:1,sections:[S('only','shelf',{shelfCount:1,doorBreak:true})]}));
 assert.deepEqual(r.blockingErrors,[]);assert.equal(doors(r).length,1);
 assert.equal(validCompartments([{id:'a',widthMm:500,doorCount:0,sections:[S('d','divider',{children:[{id:'x',widthMm:241,doorCount:0,sections:[S('s','open',{doorBreak:true})]},{id:'y',widthMm:241,doorCount:0,sections:[S('s','open')]}]})]}]),false);
});

test('lift-up flap: one top-hinged leaf with a stay, no side hinges, opens upward',()=>{
 const c=single({doorCount:1,doorKind:'lift-up',handleType:'bar',sections:[S('s','open')]},{widthMm:800,heightMm:400,depthMm:370,mounting:'wall',elevationMm:1450});
 const r=calculateCabinet(c);
 assert.deepEqual(r.blockingErrors,[]);
 const [flap]=doors(r);
 assert.equal(flap.doorKind,'lift-up');assert.equal(flap.hingeSide,undefined);
 assert.ok(r.purchased.some(i=>i.label==='Lift-up flap stay'));
 assert.ok(!r.purchased.some(i=>/concealed hinge, soft-close/.test(i.label)));
 assert.ok(!r.warnings.some(w=>/sag and strain the hinges/.test(w)),'wide flaps are not side-hinged leaves');
 const handle=r.purchased.find(i=>i.category==='handle');
 assert.ok(handle.positionMm[1]<flap.pose.positionMm[1],'pull sits near the bottom edge');
 const open=panelPresentation(flap,[400,200,185],0,1);
 assert.ok(open.position[1]>flap.pose.positionMm[1],'flap rises');assert.ok(open.position[2]>flap.pose.positionMm[2],'and swings forward');
 const top=flap.pose.positionMm[1]+flap.heightMm/2;
 assert.ok(Math.abs(open.position[1]-top)<flap.heightMm/2+.01,'rotates about its top edge');
});

test('lift-up needs exactly one leaf',()=>{
 const r=calculateCabinet(single({doorCount:2,doorKind:'lift-up',sections:[S('s','open')]}));
 assert.ok(r.blockingErrors.some(e=>/lift-up flap is one leaf/.test(e.message)));
});

test('shaker fronts are board leaves marked with a face profile and a workshop note',()=>{
 const r=calculateCabinet(single({doorCount:2,doorType:'shaker',sections:[S('s','shelf',{shelfCount:2})]}));
 assert.deepEqual(r.blockingErrors,[]);
 const leaves=doors(r);
 assert.equal(leaves.length,2);
 for(const p of leaves){assert.equal(p.faceProfile,'shaker');assert.equal(p.materialSlot,'front');assert.equal(p.glazing,undefined);}
 assert.ok(r.warnings.some(w=>/Shaker fronts/.test(w)));
 assert.ok((r.boring??[]).some(o=>o.kind==='hinge-cup'&&o.pointsMm?.length),'hinge points available for the 3D hinges');
});

test('model export carries glazed leaves, hinges and handles, with see-through glass',async()=>{
 const {buildExportModel,toCollada}=await import('../../src/lib/furniture/model-export.ts');
 const c=single({doorCount:2,doorType:'glass-alu',handleType:'bar',sections:[S('s','shelf',{shelfCount:2,shelfMaterial:'glass'})]});
 const model=buildExportModel(c,{items:[],compatibility:[]},{name:'Glass wall unit'});
 const hardware=model.parts.filter(p=>p.role==='hardware');
 assert.ok(hardware.some(p=>/\/hinge-/.test(p.id)),'hinges exported');
 assert.ok(hardware.some(p=>/\/handle-/.test(p.id)),'handles exported');
 const glass=model.materials.findIndex(m=>m.opacity!==undefined&&m.opacity<1);
 assert.ok(glass>=0);
 assert.ok(hardware.filter(p=>p.triangles.some(t=>t.material===glass)).length>=4,'two door panes and two glass shelves');
 for(const p of hardware)assert.ok(p.matrix.every(Number.isFinite));
 assert.match(toCollada(model),/<transparency><float>0\.25<\/float><\/transparency>/);
});

test('legacy single-carcass doors get hinge boring on the animation side, without new blocking errors',()=>{
 const r=calculateCabinet(DEFAULT_CABINET);
 assert.deepEqual(r.blockingErrors,[]);
 const cups=(r.boring??[]).filter(o=>o.kind==='hinge-cup');
 assert.equal(cups.length,r.panels.filter(p=>p.role==='door').length);
 for(const op of cups){
  const door=r.panels.find(p=>p.panelId===op.panelId),left=door.pose.positionMm[0]<=DEFAULT_CABINET.widthMm/2;
  for(const [x] of op.pointsMm)assert.equal(x<door.widthMm/2,left);
 }
});

test('adjustable shelf sections carry System 32 line positions for the 3D pin rows',()=>{
 const c=single({doorCount:0,sections:[S('s','shelf',{shelfCount:2,shelfMode:'adjustable'})]});
 const op=calculateCabinet(c).boring.find(o=>o.kind==='shelf-pin');
 assert.ok(op.linesMm);
 assert.equal(op.count,4*op.linesMm.rows);
 const inner=cabinetInterior(c);
 assert.ok(Math.abs(op.linesMm.x[0]-inner.x)<.01&&Math.abs(op.linesMm.x[1]-(inner.x+inner.width))<.01,'holes on both carrying faces');
 assert.ok(op.linesMm.z[1]>op.linesMm.z[0]);
});
