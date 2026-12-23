import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateCabinet} from '../../src/lib/furniture/cabinet.ts';
import {cabinetPreset,CABINET_PRESETS} from '../../src/lib/furniture/presets.ts';
import {defaultFurniture,furnitureInput} from '../../src/lib/furniture/families.ts';
import {panelBounds} from '../../src/lib/furniture/editor.ts';
import * as A from '../../src/lib/furniture/cabinet-actions.ts';
import * as D from '../../src/lib/furniture/drawings.ts';
import {designWarnings} from '../../src/lib/furniture/design-warnings.ts';

const base=furnitureInput(defaultFurniture('cabinet'));
const wardrobe=(widthMm=1800)=>A.starterCabinet(base,{widthMm,heightMm:2200,depthMm:600});
const ok=result=>{assert.equal(result.ok,true,result.reason);return result.input;};
const place=(input,tool,space=0,extra={})=>ok(A.placePart(input,{tool,spaceId:A.cabinetSpaces(input)[space].id,...extra}));
const size=points=>[0,1].map(i=>Math.max(...points.map(p=>p[i]))-Math.min(...points.map(p=>p[i])));
const presets=CABINET_PRESETS.map(p=>[p.id,furnitureInput(cabinetPreset(p.id))]);

test('front view lists bays, clear heights and overall size, and swaps to door leaves',()=>{
  const input=place(wardrobe(),'drawer'),calc=calculateCabinet(input),front=D.frontDrawing(input,calc,false),doors=D.frontDrawing(input,calc,true);
  const widths=front.dimensions.filter(d=>d.side==='top').map(d=>Math.round(d.to-d.from));assert.deepEqual(widths,[864,864,1800]);
  const chain=front.dimensions.filter(d=>d.id.startsWith('h:layout/comp-1')).map(d=>Math.round(d.to-d.from));
  const spaces=A.cabinetSpaces(input).filter(s=>s.path.startsWith('layout/comp-1')).map(s=>Math.round(s.heightMm));
  assert.equal(chain[0],180);assert.deepEqual(chain.slice(1),spaces);
  assert.equal(doors.dimensions.filter(d=>d.id.startsWith('w:leaf')).length,4);assert.equal(doors.shapes.filter(s=>s.id.startsWith('swing:')).length,4);
  assert.ok(front.shapes.every(s=>!s.id.includes('door-1')));
});

test('a section shows only what is in the cut bay, at true board size',()=>{
  const input=place(wardrobe(),'drawer'),calc=calculateCabinet(input),[left,right]=D.drawingBays(input,calc).map(b=>b.x+b.widthMm/3);
  const a=D.sectionDrawing(input,calc,left),b=D.sectionDrawing(input,calc,right,1);
  assert.ok(a.shapes.some(s=>s.kind==='cut'&&s.id.includes('drawer-1')));assert.ok(!b.shapes.some(s=>s.id.includes('drawer-1')||s.id.includes('comp-1/')&&s.kind==='beyond'));assert.equal(b.title,'Section B');
  const past=a.shapes.filter(s=>s.kind==='beyond').map(s=>s.id);assert.ok(past.indexOf('past:cabinet/side-left')<past.findIndex(id=>id.includes('drawer-1')));
  const door=a.shapes.find(s=>s.kind==='cut'&&/door-\d/.test(s.id)&&!s.id.includes('frame'));assert.equal(Math.round(size(door.points)[0]),input.doorThicknessMm);
  assert.ok(a.max[0]>=input.depthMm-1);
});

test('rails are cut as circles in a section',()=>{
  const input=place(wardrobe(),'rail'),calc=calculateCabinet(input),bay=D.drawingBays(input,calc)[0],rod=D.sectionDrawing(input,calc,bay.x+100).shapes.find(s=>s.kind==='rod');
  assert.equal(rod.points.length,16);const [w,h]=size(rod.points);assert.ok(Math.abs(w-h)<.01);
});

test('the plan is sliced at its height and shows door swings in front',()=>{
  const input=wardrobe(),calc=calculateCabinet(input),plan=D.planDrawing(input,calc,900),swings=plan.shapes.filter(s=>s.id.startsWith('swing:'));
  assert.equal(swings.length,4);for(const s of swings){const [w,d]=size(s.points),leaf=calc.panels.find(p=>'swing:'+p.panelId===s.id).widthMm;assert.ok(Math.abs(w-leaf)<2&&Math.abs(d-leaf)<2,`${w} ${d} ${leaf}`);}
  assert.ok(plan.min[1]<-input.depthMm-300);
  const cut=plan.shapes.filter(s=>s.kind==='cut').map(s=>s.id);assert.ok(cut.some(id=>id.includes('partition')));assert.ok(!cut.some(id=>id.includes('top')));
});

test('cuts stay inside a bay and default to the first one',()=>{
  const input=wardrobe(),bays=D.drawingBays(input,calculateCabinet(input)),between=bays[1].x-9;
  assert.deepEqual(D.sectionCuts(input,bays),[Math.round((bays[0].x+bays[0].widthMm/3)*10)/10]);
  const fitted=D.fitCut(bays,between,1800);assert.ok(bays.some(b=>fitted>b.x&&fitted<b.x+b.widthMm));
  assert.ok(D.sectionCuts(D.withDrawings(input,{cutsMm:[99999]}),bays)[0]<1800);
});

test('saved cuts and plan height survive validation and change no part',()=>{
  const input=wardrobe(),next=D.withDrawings(input,{cutsMm:[400,1300],planMm:1200});
  assert.deepEqual(furnitureInput(next).drawings,{cutsMm:[400,1300],planMm:1200});
  assert.equal(JSON.stringify(calculateCabinet(next).panels),JSON.stringify(calculateCabinet(input).panels));
});

test('every template draws finite lines, inside the boards they come from, without changing anything',()=>{
  for(const [id,input] of presets){
    const calc=calculateCabinet(input),before=JSON.stringify(calc),bays=D.drawingBays(input,calc),boards=new Map([...calc.panels,...calc.glassParts??[]].map(p=>[p.panelId,panelBounds(p)]));
    const cuts=bays.map(b=>b.x+b.widthMm/2),views=[D.frontDrawing(input,calc,false),D.frontDrawing(input,calc,true),D.planDrawing(input,calc,D.planHeight(input)),...cuts.map((x,i)=>D.sectionDrawing(input,calc,x,i))];
    for(const view of views){
      assert.ok(view.shapes.length>3,`${id} ${view.id}`);assert.ok([...view.shapes.flatMap(s=>s.points.flat()),...view.dimensions.flatMap(d=>[d.from,d.to])].every(Number.isFinite),`${id} ${view.id}`);assert.ok(view.dimensions.every(d=>d.to>d.from),`${id} ${view.id}`);
      if(!view.id.startsWith('section'))continue;
      for(const s of view.shapes)if(s.kind==='cut'){const b=boards.get(s.panelId);for(const [z,y] of s.points)assert.ok(z>=b.min[2]-.1&&z<=b.max[2]+.1&&y>=b.min[1]-.1&&y<=b.max[1]+.1,`${id} ${s.id}`);}
    }
    assert.equal(JSON.stringify(calc),before,id);
  }
});

test('bought-in pieces and legs are drawn where they stand',()=>{
  const ids=(id,view)=>{const input=furnitureInput(cabinetPreset(id)),calc=calculateCabinet(input);return (view==='plan'?D.planDrawing(input,calc,D.planHeight(input)):D.frontDrawing(input,calc,false)).shapes.filter(s=>s.kind==='bought');};
  assert.ok(ids('entry-arch').some(s=>s.points.length>40));assert.ok(ids('wardrobe-kids-legs').length>=4);assert.ok(ids('dressing-mirror-wall').length>0);
});

test('warnings name their bay, and every offered fix clears advice',()=>{
  let located=0,fixes=0;
  for(const [id,input] of presets){
    const calc=calculateCabinet(input),list=designWarnings(input,calc);assert.equal(list.length,(calc.issues??[]).filter(i=>i.severity==='warning').length,id);
    for(const w of list){if(w.bay)located++;if(w.fix){fixes++;assert.equal(calculateCabinet(w.fix.input).blockingErrors.length,0);}}
  }
  assert.ok(located>10,String(located));assert.ok(fixes>5,String(fixes));
  const wide=ok(A.setDoorCount(wardrobe(),undefined,1)),doors=designWarnings(wide,calculateCabinet(wide)).filter(w=>w.fix?.label==='Use two doors');
  assert.deepEqual(doors.map(w=>w.bay),['Compartment 1','Compartment 2']);assert.equal(calculateCabinet(doors[0].fix.input).panels.filter(p=>p.role==='door').length,3);
});
