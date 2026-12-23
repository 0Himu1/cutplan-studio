import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateCabinet} from '../../src/lib/furniture/cabinet.ts';
import {cabinetPreset,CABINET_PRESETS} from '../../src/lib/furniture/presets.ts';
import {defaultFurniture,furnitureInput} from '../../src/lib/furniture/families.ts';
import {configurationKey,panelBounds,partsKey} from '../../src/lib/furniture/editor.ts';
import {cuttingJob,defaultCuttingSettings} from '../../src/lib/cutting/workspace.ts';
import * as A from '../../src/lib/furniture/cabinet-actions.ts';
import * as C from '../../src/lib/furniture/contents.ts';
import * as D from '../../src/lib/furniture/drawings.ts';

const base=furnitureInput(defaultFurniture('cabinet'));
const ok=result=>{assert.equal(result.ok,true,result.reason);return result.input;};
const wardrobe=()=>A.starterCabinet(base,{widthMm:1800,heightMm:2200,depthMm:600});
const place=(input,tool)=>ok(A.placePart(input,{tool,spaceId:A.cabinetSpaces(input)[0].id}));
const dress=(input,kind,contents)=>ok(A.setContents(input,[A.cabinetParts(input).find(p=>p.kind===kind)],contents));
const box=item=>{const u=item.outline.map(p=>p[0]),y=item.outline.map(p=>p[1]),a=[Math.min(...u),Math.max(...u)];return {x:item.axis==='x'?[item.from,item.to]:a,y:[Math.min(...y),Math.max(...y)],z:item.axis==='x'?a:[item.from,item.to]};};

test('each kind of contents is drawn in the part it belongs to',()=>{
  for(const [tool,kind,contents] of [['rail','rail','clothes'],['rack','rack','shoes'],['drawer','drawer','organiser'],['shelf','shelf','pillows'],['shelf','shelf','boxes'],['shelf','shelf','folded'],['shelf','shelf','books']]){
    const input=dress(place(wardrobe(),tool),kind,contents),items=C.contentItems(input,calculateCabinet(input));
    assert.ok(items.length>=2,`${contents} ${items.length}`);assert.ok(items.every(i=>i.kind===contents));assert.equal(Boolean(items[0].unit),tool==='drawer');
    assert.deepEqual(C.contentItems(input,calculateCabinet(input)),items);assert.deepEqual(furnitureInput(input),furnitureInput(furnitureInput(input)));
  }
});

test('contents never change the calculation, cut sheets or the key that guards saved sheet work',()=>{
  for(const [tool,kind,contents] of [['rail','rail','clothes'],['drawer','drawer','organiser'],['shelf','shelf','boxes']]){
    const plain=place(wardrobe(),tool),full=dress(plain,kind,contents);
    assert.deepEqual(calculateCabinet(full),calculateCabinet(plain));assert.deepEqual(cuttingJob(full,defaultCuttingSettings),cuttingJob(plain,defaultCuttingSettings));
    assert.equal(partsKey(full),partsKey(plain));assert.notEqual(configurationKey(full),configurationKey(plain));
    assert.equal(partsKey(D.withDrawings(plain,{cutsMm:[300]})),partsKey(plain));
  }
  const plain=wardrobe();assert.equal(partsKey(plain),configurationKey(plain));assert.notEqual(partsKey(place(plain,'shelf')),partsKey(plain));
});

test('on every template, contents stay inside their space and clear of every board',()=>{
  let drawn=0;
  for(const preset of CABINET_PRESETS){
    const input=structuredClone(furnitureInput(cabinetPreset(preset.id)));if(!input.compartmentMode)continue;
    for(let round=0;round<4;round++){
      let changed=false;const walk=comps=>{for(const comp of comps)for(const section of comp.sections){const list=C.contentsFor(section);if(list[round]){section.contents=list[round];changed=true;}walk(section.children??[]);}};
      walk(input.compartments??[]);if(!changed)continue;
      assert.ok(furnitureInput(input),preset.id);const calc=calculateCabinet(input),items=C.contentItems(input,calc),boards=[...calc.panels,...calc.glassParts??[]].map(p=>({id:p.panelId,b:panelBounds(p)}));drawn+=items.length;
      for(const item of items){
        const mine=box(item);assert.ok(Object.values(mine).flat().every(Number.isFinite)&&item.to>item.from,`${preset.id} ${item.id}`);
        for(const {id,b} of boards)assert.ok([mine.x,mine.y,mine.z].some(([low,high],i)=>Math.min(high,b.max[i])-Math.max(low,b.min[i])<1.5),`${preset.id} ${item.id} ${item.kind} meets ${id} ${JSON.stringify(mine)} ${JSON.stringify(b)}`);
      }
    }
  }
  assert.ok(drawn>2000,String(drawn));
});

test('drawings show contents inside, never on closed fronts, and never add dimensions',()=>{
  const plain=place(wardrobe(),'rail'),full=dress(plain,'rail','clothes'),calc=calculateCabinet(full),items=C.contentItems(full,calc),drawn=view=>view.shapes.filter(s=>s.kind==='content');
  const front=D.frontDrawing(full,calc,false,items),bay=D.drawingBays(full,calc)[0],section=D.sectionDrawing(full,calc,bay.x+300,0,items);
  assert.equal(drawn(front).length,items.length);assert.equal(drawn(D.frontDrawing(full,calc,true,items)).length,0);
  assert.ok(drawn(section).length>=1&&drawn(section).length<=2);assert.ok(drawn(section)[0].points.length>10);
  assert.equal(drawn(D.sectionDrawing(full,calc,D.drawingBays(full,calc)[1].x+300,0,items)).length,0);
  assert.deepEqual(front.dimensions,D.frontDrawing(plain,calc,false).dimensions);
});
