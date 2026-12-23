import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateCabinet} from '../../src/lib/furniture/cabinet.ts';
import {cabinetPreset,CABINET_PRESETS} from '../../src/lib/furniture/presets.ts';
import {defaultFurniture,furnitureInput} from '../../src/lib/furniture/families.ts';
import {HANDLE_TYPES} from '../../src/lib/furniture/purchased.ts';
import {panelPresentation} from '../../src/lib/furniture/presentation.ts';
import * as A from '../../src/lib/furniture/cabinet-actions.ts';
import * as O from '../../src/lib/furniture/opening.ts';

const base=furnitureInput(defaultFurniture('cabinet'));
const wardrobe=(widthMm=1800)=>A.starterCabinet(base,{widthMm,heightMm:2400,depthMm:600});
const ok=result=>{assert.equal(result.ok,true,result.reason);assert.equal(calculateCabinet(result.input).blockingErrors.length,0);return result.input;};
const doors=input=>[...calculateCabinet(input).panels,...calculateCabinet(input).glassParts??[]].filter(p=>p.role==='door');
const drawerIn=(input,bay)=>ok(A.placePart(input,{tool:'drawer',spaceId:A.cabinetSpaces(input).filter(s=>s.path.startsWith('layout/'+input.compartments[bay].id))[0].id}));

test('door count changes one bay or all, and can be removed and added back',()=>{
  const input=wardrobe();assert.equal(doors(input).length,4);
  const one=ok(A.setDoorCount(input,['layout/comp-1'],1));assert.deepEqual(A.doorSummary(one).counts,[1,2]);assert.equal(doors(one).length,3);
  const none=ok(A.setDoorCount(input,undefined,0));assert.equal(doors(none).length,0);assert.equal(none.doorCount,0);
  const back=ok(A.setDoorCount(none,undefined));assert.deepEqual(A.doorSummary(back).counts,[2,2]);
  assert.equal(A.setDoorCount(input,undefined,3).ok,false);
});

test('sliding doors run in pairs, explain a refused count, and switch back to hinged',()=>{
  const sliding=ok(A.setDoorKind(ok(A.setDoorCount(wardrobe(),undefined,1)),undefined,'sliding'));
  assert.equal(A.doorSummary(sliding).kind,'sliding');assert.ok(doors(sliding).every(p=>p.doorKind==='sliding'));assert.equal(doors(sliding).length,4);
  const refused=A.setDoorCount(sliding,['layout/comp-2'],1);assert.equal(refused.ok,false);assert.match(refused.reason,/^Compartment 2: sliding doors run in pairs/);
  assert.equal(A.doorSummary(ok(A.setDoorKind(sliding,undefined,'hinged'))).kind,'hinged');
  const narrow=ok(A.setDoorKind(wardrobe(1200),undefined,'sliding'));assert.deepEqual(A.doorSummary(narrow).counts,[2,2]);assert.deepEqual(A.doorSummary(ok(A.setDoorKind(narrow,undefined,'hinged'))).counts,[2,1]);
  assert.equal(A.setDoorKind(ok(A.setDoorCount(wardrobe(),undefined,0)),undefined,'sliding').ok,false);
});

test('a single door can swap its hinge side; a pair cannot',()=>{
  const single=ok(A.setDoorCount(wardrobe(),['layout/comp-1'],1));
  for(const side of ['left','right'])assert.equal(doors(ok(A.setHingeSide(single,['layout/comp-1'],side)))[0].hingeSide,side);
  assert.equal(A.setHingeSide(single,['layout/comp-2'],'left').ok,false);
});

test('one handle choice replaces every bay handle',()=>{
  const mixed=wardrobe();mixed.compartments[0].handleType='knob';mixed.handleType='bar';assert.equal(A.doorSummary(mixed).handle,undefined);
  for(const handle of HANDLE_TYPES){const next=ok(A.setHandle(mixed,handle));assert.equal(A.doorSummary(next).handle,handle);}
});

test('a drawer behind closed doors opens them; hidden doors do not block it',()=>{
  const input=drawerIn(wardrobe(),0),units=O.openUnits(calculateCabinet(input)),drawer=units.find(u=>u.kind==='drawer');
  assert.equal(drawer.behind.length,2);assert.ok(drawer.panelIds.length>4);
  assert.deepEqual(Object.keys(O.toggleOpen(units,{},[drawer.id],true)).sort(),[drawer.id,...drawer.behind].sort());
  assert.deepEqual(O.toggleOpen(units,{},[drawer.id],false),{[drawer.id]:1});
  assert.deepEqual(O.shownOpen(units,{[drawer.id]:1},true),{});assert.deepEqual(O.shownOpen(units,{[drawer.id]:1},false),{[drawer.id]:1});
  const open=O.toggleOpen(units,{},[drawer.id],true);assert.equal(O.toggleOpen(units,open,[drawer.id],true)[drawer.id],undefined);
  const half=O.openDoors(units,open,.5);assert.equal(O.shownOpen(units,half,true)[drawer.id],undefined);
  assert.deepEqual(O.openDoors(units,open,0),{[drawer.id]:1});
});

test('a sliding pair opens as one unit',()=>{
  const units=O.openUnits(calculateCabinet(ok(A.setDoorKind(wardrobe(),undefined,'sliding'))));
  assert.equal(units.length,2);assert.ok(units.every(u=>u.sliding&&u.panelIds.length===2));
});

test('opening every template never changes its calculated parts',()=>{
  for(const preset of CABINET_PRESETS){
    const calculation=calculateCabinet(furnitureInput(cabinetPreset(preset.id))),before=JSON.stringify(calculation),units=O.openUnits(calculation);
    const all=O.toggleOpen(units,{},units.map(u=>u.id),true),shown=O.shownOpen(units,all,true),panels=[...calculation.panels,...calculation.glassParts??[]];
    assert.equal(Object.keys(shown).length,units.length,preset.id);
    for(const panel of panels){const id=O.unitId(panel);if(id){assert.ok(units.some(u=>u.id===id));panelPresentation(panel,[0,0,0],0,shown[id]);}}
    assert.equal(JSON.stringify(calculation),before,preset.id);
  }
});

test('door actions on every template give a valid design or a reason, and never touch the original',()=>{
  let applied=0;
  for(const preset of CABINET_PRESETS){
    const input=furnitureInput(cabinetPreset(preset.id)),before=JSON.stringify(input);
    for(const run of [()=>A.setDoorCount(input,undefined,1),()=>A.setDoorCount(input,undefined,2),()=>A.setDoorCount(input,undefined,0),()=>A.setDoorKind(input,undefined,'sliding'),()=>A.setDoorKind(input,undefined,'hinged'),()=>A.setHandle(input,'bar')]){
      const result=run();if(result.ok){applied++;ok(result);}else assert.ok(result.reason.length>10,preset.id);
    }
    assert.equal(JSON.stringify(input),before,preset.id);
  }
  assert.ok(applied>CABINET_PRESETS.length*3,String(applied));
});
