import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_CABINET} from '../../src/lib/furniture/editor.ts';
import {calculateCabinet} from '../../src/lib/furniture/cabinet.ts';
import {cabinetInterior,validCompartments} from '../../src/lib/furniture/compartments.ts';
import {panelPresentation} from '../../src/lib/furniture/presentation.ts';
import {cabinetPreset} from '../../src/lib/furniture/presets.ts';
import {CABLE_OUTLET} from '../../src/lib/furniture/purchased.ts';

// Reference study batch 8 (docs/reference-study/tracker.md): TV consoles and TV storage.
const S=(id,type,o={})=>({id,heightMm:0,type,shelfCount:0,shelfMode:'fixed',external:false,rodOffsetMm:50,slideClearanceMm:12.7,drawers:[],children:[],...o});
const bench=(comp,o={})=>{const c={...DEFAULT_CABINET,widthMm:600,heightMm:400,depthMm:420,doorPosition:'overlay',compartmentMode:'manual',...o};
 return {...c,compartments:[{id:'m',widthMm:cabinetInterior(c).width,doorCount:1,sections:[S('s','shelf',{shelfCount:1})],...comp}]};};

test('drop-down flap: one leaf, bottom hinges and stays, pull at the top edge, swings down and forward',()=>{
 const r=calculateCabinet(bench({doorKind:'drop-down',handleType:'knob'}));
 assert.deepEqual(r.blockingErrors,[]);
 const [leaf]=r.panels.filter(p=>p.role==='door');
 assert.equal(leaf.doorKind,'drop-down');
 assert.ok(r.purchased.some(i=>i.label==='Drop-down flap stay')&&r.purchased.some(i=>i.label==='Flap bottom hinges'));
 assert.equal(r.boring.some(op=>op.panelId===leaf.panelId&&op.kind==='hinge-cup'),false,'no side hinge boring');
 assert.ok(r.purchased.find(i=>i.parentId===leaf.panelId&&i.category==='handle').positionMm[1]>leaf.pose.positionMm[1],'pull near the top');
 const open=panelPresentation(leaf,[300,200,210],0,1);
 assert.ok(open.position[1]<leaf.pose.positionMm[1]&&open.position[2]>leaf.pose.positionMm[2]+leaf.heightMm/2-1,'lies forward at the bottom edge');
 assert.ok(calculateCabinet(bench({doorKind:'drop-down',doorCount:2})).blockingErrors.some(e=>/drop-down flap is one leaf/.test(e.message)));
});

test('cable outlet: grommet and back-panel hole near the top of the bay; refused when too small',()=>{
 const r=calculateCabinet(bench({cableOutlet:true}));
 const grommet=r.purchased.find(i=>i.label==='Cable grommet'),hole=r.boring.find(op=>op.kind==='cable');
 assert.equal(hole.panelId,'cabinet/back');assert.equal(hole.diameterMm,CABLE_OUTLET.diameterMm);
 assert.equal(grommet.positionMm[1],400-DEFAULT_CABINET.bodyThicknessMm-CABLE_OUTLET.fromTopMm);
 assert.ok(calculateCabinet(bench({cableOutlet:true},{backPosition:'none'})).warnings.some(w=>/cable outlet is not needed/.test(w)));
 assert.equal(validCompartments([{id:'a',widthMm:500,doorCount:0,cableOutlet:'yes',sections:[S('s','open')]}]),false);
});

test('batch 8 templates build',()=>{
 for(const id of ['tv-cube-staggered','tv-bench-drop-doors','tv-bench-open-drawers','tv-cube-storage','tv-bench-glass-doors'])assert.deepEqual(calculateCabinet(cabinetPreset(id)).blockingErrors,[],id);
 const drop=calculateCabinet(cabinetPreset('tv-bench-drop-doors'));
 assert.ok(drop.panels.filter(p=>p.role==='door').every(p=>p.doorKind==='drop-down'));
 assert.equal(drop.purchased.filter(i=>i.label==='Cable grommet').length,3);
 const glass=calculateCabinet(cabinetPreset('tv-bench-glass-doors'));
 assert.ok(glass.glassParts.filter(g=>g.role==='door').every(g=>g.widthMm<=600));
});
