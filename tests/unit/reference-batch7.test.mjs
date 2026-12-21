import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_CABINET} from '../../src/lib/furniture/editor.ts';
import {calculateCabinet} from '../../src/lib/furniture/cabinet.ts';
import {cabinetInterior,validCompartments} from '../../src/lib/furniture/compartments.ts';
import {cabinetPreset} from '../../src/lib/furniture/presets.ts';

// Reference study batch 7 (docs/reference-study/tracker.md): sideboards and storage cupboards.
const S=(id,type,o={})=>({id,heightMm:0,type,shelfCount:0,shelfMode:'fixed',external:false,rodOffsetMm:50,slideClearanceMm:12.7,drawers:[],children:[],...o});
const unit=(comp,sections=[S('s','shelf',{shelfCount:1})])=>{const c={...DEFAULT_CABINET,widthMm:800,heightMm:900,depthMm:450,doorPosition:'overlay',compartmentMode:'manual'};
 return {...c,compartments:[{id:'m',widthMm:cabinetInterior(c).width,doorCount:2,sections,...comp}]};};
const doors=r=>r.panels.filter(p=>p.role==='door');

test('grooved fronts carry their profile and a workshop note; no stacked panels',()=>{
 const r=calculateCabinet(unit({doorType:'grooved',faceDivisions:3}));
 assert.deepEqual(r.blockingErrors,[]);
 assert.ok(doors(r).every(p=>p.faceProfile==='grooved'&&p.faceDivisions===undefined));
 assert.ok(r.warnings.some(w=>/Grooved fronts/.test(w)));
});

test('panels across: shaker mullions and glazing bars, validated 2-3',()=>{
 const shaker=calculateCabinet(unit({doorType:'shaker',faceDivisions:2,faceColumns:2}));
 assert.ok(doors(shaker).every(p=>p.faceColumns===2&&p.faceDivisions===2));
 const glass=calculateCabinet(unit({doorType:'glass-wood',faceDivisions:2,faceColumns:2}));
 assert.ok(glass.glassParts.filter(g=>g.role==='door').every(g=>g.faceColumns===2&&g.faceDivisions===2));
 assert.ok(glass.warnings.some(w=>/glazing bars/.test(w)));
 assert.equal(calculateCabinet(unit({doorType:'slab',faceColumns:2})).panels.some(p=>p.faceColumns),false,'slab ignores columns');
 const base=[{id:'a',widthMm:500,doorCount:1,sections:[S('s','open')]}];
 assert.equal(validCompartments([{...base[0],faceColumns:4}]),false);
 assert.equal(validCompartments([{...base[0],faceColumns:2}]),true);
});

test('face panels follow the compartment style; a span with its own section style stays plain',()=>{
 const r=calculateCabinet(unit({doorType:'glass-wood',faceDivisions:2,faceColumns:2},[S('low','shelf',{heightMm:300,shelfCount:0,doorType:'shaker'}),S('top','shelf',{shelfCount:1,doorBreak:true})]));
 assert.deepEqual(r.blockingErrors,[]);
 assert.ok(doors(r).every(p=>p.faceProfile==='shaker'&&!p.faceColumns&&!p.faceDivisions));
 assert.ok(r.glassParts.filter(g=>g.role==='door').every(g=>g.faceColumns===2));
});

test('batch 7 templates build',()=>{
 for(const id of ['sideboard-2-door-legs','sideboard-grooved-open','sideboard-4-door-2-drawer','sideboard-doors-drawers','cupboard-2-door','cupboard-with-base','cupboard-glass-hutch'])assert.deepEqual(calculateCabinet(cabinetPreset(id)).blockingErrors,[],id);
 const hutch=calculateCabinet(cabinetPreset('cupboard-glass-hutch'));
 assert.equal(doors(hutch).length,2);assert.equal(hutch.glassParts.filter(g=>g.role==='door').length,2);
 const base=calculateCabinet(cabinetPreset('cupboard-with-base')),plinth=base.panels.find(p=>p.role==='plinth');
 assert.ok(Math.abs(plinth.pose.positionMm[2]+plinth.thicknessMm/2-470)<1e-6,'flush base plinth');
});
