import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_CABINET} from '../../src/lib/furniture/editor.ts';
import {calculateCabinet} from '../../src/lib/furniture/cabinet.ts';
import {cabinetInterior,validCompartments} from '../../src/lib/furniture/compartments.ts';
import {cabinetPreset} from '../../src/lib/furniture/presets.ts';
import {LED_STRIP} from '../../src/lib/furniture/construction-rules.ts';

// Reference study batch 10 (docs/reference-study/tracker.md): own renders, crockery walls and display towers.
const S=(id,type,o={})=>({id,heightMm:0,type,shelfCount:0,shelfMode:'fixed',external:false,rodOffsetMm:50,slideClearanceMm:12.7,drawers:[],children:[],...o});
const unit=sections=>{const c={...DEFAULT_CABINET,widthMm:600,heightMm:900,depthMm:400,compartmentMode:'manual'};return {...c,compartments:[{id:'m',widthMm:cabinetInterior(c).width,doorCount:0,sections}]};};

test('LED strip: one per lit section under its top, one driver sized with headroom, and a wiring note',()=>{
 const r=calculateCabinet(unit([S('a','open',{heightMm:400,lit:true}),S('b','open',{lit:true})]));
 assert.deepEqual(r.blockingErrors,[]);
 const strips=r.purchased.filter(i=>i.label==='LED strip in aluminium profile'),driver=r.purchased.find(i=>i.label==='LED driver');
 assert.equal(strips.length,2);
 const bottom=strips.reduce((a,b)=>a.positionMm[1]<b.positionMm[1]?a:b);
 assert.ok(bottom.positionMm[1]>DEFAULT_CABINET.bodyThicknessMm+400-LED_STRIP.profileMm[1]-1&&bottom.positionMm[1]<DEFAULT_CABINET.bodyThicknessMm+400,'under the section top');
 assert.match(driver.spec,/15 W, for 2 strips/);
 assert.ok(r.warnings.some(w=>/LED lighting/.test(w)));
 assert.equal(calculateCabinet(unit([S('a','open')])).purchased.some(i=>i.category==='lighting'),false,'no light unless asked');
 assert.equal(validCompartments([{id:'a',widthMm:500,doorCount:0,sections:[S('s','open',{lit:'yes'})]}]),false);
});

test('batch 10 templates build: lit recess between a counter and glass uppers; a lit display tower',()=>{
 const wall=calculateCabinet(cabinetPreset('crockery-wall-recess'));
 assert.deepEqual(wall.blockingErrors,[]);
 assert.ok(wall.glassParts.filter(g=>g.role==='door').length>=4,'glass upper doors');
 assert.equal(wall.purchased.filter(i=>i.label==='LED strip in aluminium profile').length,6,'recess and upper lit in each of three bays');
 assert.ok(wall.panels.filter(p=>p.role==='door').every(p=>p.pose.positionMm[1]<1000),'solid doors only under the counter');
 const tower=calculateCabinet(cabinetPreset('display-tower-glass'));
 assert.deepEqual(tower.blockingErrors,[]);
 assert.equal(tower.purchased.filter(i=>i.category==='lighting').length,2);
});
