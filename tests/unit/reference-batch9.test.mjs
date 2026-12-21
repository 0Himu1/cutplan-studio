import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_CABINET} from '../../src/lib/furniture/editor.ts';
import {calculateCabinet} from '../../src/lib/furniture/cabinet.ts';
import {cabinetInterior,validCompartments} from '../../src/lib/furniture/compartments.ts';
import {panelPresentation} from '../../src/lib/furniture/presentation.ts';
import {cabinetPreset} from '../../src/lib/furniture/presets.ts';

// Reference study batch 9 (docs/reference-study/tracker.md): office drawer units and shoe cabinets.
const S=(id,type,o={})=>({id,heightMm:0,type,shelfCount:0,shelfMode:'fixed',external:false,rodOffsetMm:50,slideClearanceMm:12.7,drawers:[],children:[],...o});
const box=(o,compartment)=>{const c={...DEFAULT_CABINET,doorPosition:'overlay',compartmentMode:'manual',...o};return {...c,compartments:[{id:'m',widthMm:cabinetInterior(c).width,...compartment}]};};

test('castors: four plate castors, braked at the front; no stretchers; clearance checked',()=>{
 const legs={section:'caster',sizeMm:50,insetMm:20,material:'steel',stretcher:'none'};
 const r=calculateCabinet(box({widthMm:600,heightMm:650,depthMm:480,skirtingHeightMm:70,legs},{doorCount:0,sections:[S('s','open')]}));
 assert.deepEqual(r.blockingErrors,[]);
 const castors=r.purchased.filter(i=>/castor/i.test(i.label));
 assert.equal(castors.length,4);assert.equal(castors.filter(i=>/brake/.test(i.label)).length,2);
 assert.ok(castors.filter(i=>/brake/.test(i.label)).every(i=>i.positionMm[2]>240),'brakes at the front');
 assert.ok(calculateCabinet(box({widthMm:600,heightMm:650,depthMm:480,skirtingHeightMm:70,legs:{...legs,stretcher:'perimeter'}},{doorCount:0,sections:[S('s','open')]})).blockingErrors.some(e=>/no stretchers/.test(e.message)));
 assert.ok(calculateCabinet(box({widthMm:600,heightMm:650,depthMm:480,skirtingHeightMm:60,legs:{...legs,sizeMm:75}},{doorCount:0,sections:[S('s','open')]})).blockingErrors.some(e=>/castor needs at least 90 mm/.test(e.message)));
});

test('suspension files: rails bought, cross rails in narrow boxes, refused in shallow drawers',()=>{
 const unit=(heightMm,widthMm=360)=>box({widthMm,heightMm:700,depthMm:580,skirtingHeightMm:50},{doorCount:0,sections:[S('d','drawer',{external:true,drawers:[{id:'f',heightMm,depthMm:0,files:true},{id:'s',heightMm:600-18-heightMm-18,depthMm:0}]})]});
 const narrow=calculateCabinet(unit(300));
 assert.deepEqual(narrow.blockingErrors,[]);
 assert.match(narrow.purchased.find(i=>i.label==='Suspension file rails').spec,/cross rails/);
 assert.match(calculateCabinet(unit(300,450)).purchased.find(i=>i.label==='Suspension file rails').spec,/along the sides/);
 assert.ok(calculateCabinet(unit(200)).blockingErrors.some(e=>/suspension files need 250 mm/.test(e.message)));
 assert.equal(validCompartments([{id:'a',widthMm:400,doorCount:0,sections:[S('d','drawer',{drawers:[{id:'x',heightMm:200,depthMm:0,files:'yes'}]})]}]),false);
});

test('tilt-out shoe bins: one fitting per bin, pull at the top, tilts about 35 degrees, depth advice',()=>{
 const bins=o=>box({widthMm:600,heightMm:900,depthMm:280,skirtingHeightMm:50,...o},{doorCount:1,doorKind:'tilt-out',handleType:'knob',sections:[S('a','open',{heightMm:400}),S('b','open',{doorBreak:true})]});
 const r=calculateCabinet(bins());
 assert.deepEqual(r.blockingErrors,[]);
 const leaves=r.panels.filter(p=>p.role==='door');
 assert.equal(leaves.length,2);assert.ok(leaves.every(p=>p.doorKind==='tilt-out'));
 assert.equal(r.purchased.filter(i=>i.label==='Tilt-out shoe fitting').length,2);
 assert.ok(leaves.every(p=>r.purchased.find(i=>i.parentId===p.panelId&&i.category==='handle').positionMm[1]>p.pose.positionMm[1]));
 const open=panelPresentation(leaves[0],[300,450,140],0,1);
 assert.ok(Math.abs(open.rotation[0]-35*Math.PI/180)<1e-6);
 assert.ok(calculateCabinet(bins({depthMm:450})).warnings.some(w=>/tilt-out shoe bins suit/.test(w)));
});

test('batch 9 templates build',()=>{
 for(const id of ['pedestal-5-drawer','pedestal-file-drawer','drawer-unit-castors','shoe-cabinet-2-bins','shoe-cabinet-3-bins-open','shoe-cabinet-4-bins-legs','shoe-cabinet-drawer-bins-legs'])assert.deepEqual(calculateCabinet(cabinetPreset(id)).blockingErrors,[],id);
 assert.equal(calculateCabinet(cabinetPreset('shoe-cabinet-4-bins-legs')).purchased.filter(i=>i.label==='Tilt-out shoe fitting').length,4);
});
