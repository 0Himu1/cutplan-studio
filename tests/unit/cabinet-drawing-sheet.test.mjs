import test from 'node:test';
import assert from 'node:assert/strict';
import {PDFDocument} from 'pdf-lib';
import {calculateCabinet} from '../../src/lib/furniture/cabinet.ts';
import {cabinetPreset,CABINET_PRESETS} from '../../src/lib/furniture/presets.ts';
import {defaultFurniture,furnitureInput} from '../../src/lib/furniture/families.ts';
import {partsKey} from '../../src/lib/furniture/editor.ts';
import * as A from '../../src/lib/furniture/cabinet-actions.ts';
import {withDrawings} from '../../src/lib/furniture/drawings.ts';
import * as S from '../../src/lib/furniture/drawing-sheet.ts';
import {isometricDrawing} from '../../src/lib/furniture/isometric.ts';
import {sheetPdf} from '../../src/lib/furniture/sheet-pdf.ts';

const base=furnitureInput(defaultFurniture('cabinet')),wardrobe=()=>A.starterCabinet(base,{widthMm:1800,heightMm:2200,depthMm:600});
const sheet=(input,extra={})=>S.drawingSheet(input,calculateCabinet(input),{name:'Test',unit:'mm',...extra});
const view=(page,id)=>page.views.find(v=>v.id===id);
const inside=v=>v.x>=20&&v.y>=10&&v.x+v.width<=410&&v.y+v.height<=287;

test('every template fits one A3 page at a standard scale without overlaps',()=>{
  for(const preset of CABINET_PRESETS){
    const input=furnitureInput(cabinetPreset(preset.id)),page=sheet(input);
    assert.ok(S.SCALES.includes(page.scale),preset.id);assert.equal(page.overlapping,false,preset.id);assert.ok(page.views.every(inside),preset.id);
    assert.ok(page.views.flatMap(v=>v.marks).every(m=>(m.type==='line'?m.points:[m.at]).flat().every(Number.isFinite)),preset.id);
  }
});

test('views are drawn at the stated scale',()=>{
  const input=wardrobe(),page=sheet(input),front=view(page,'front'),faces=front.marks.filter(m=>m.style==='face').flatMap(m=>m.points.map(p=>p[0]));
  assert.ok(Math.abs((Math.max(...faces)-Math.min(...faces))*page.scale-1800)<.01);
  const {drawing}=isometricDrawing(input,calculateCabinet(input)),side=drawing.shapes.filter(s=>s.panelId==='cabinet/side-left'&&s.kind==='edge').map(s=>Math.hypot(s.points[0][0]-s.points[1][0],s.points[0][1]-s.points[1][1]));
  assert.ok(side.some(length=>Math.abs(length-2200)<.01)&&side.some(length=>Math.abs(length-600)<.01));
});

test('a moved view is saved, stays on the page and never changes parts',()=>{
  const input=wardrobe(),page=sheet(input),plan=view(page,'plan'),next=S.moveView(input,plan,200,150),moved=view(sheet(next),'plan');
  assert.ok(Math.abs(moved.x-200)<=.5&&Math.abs(moved.y-150)<=.5&&moved.moved);assert.deepEqual(furnitureInput(next).drawings,next.drawings);
  assert.ok(inside(view(sheet(S.moveView(input,plan,9999,-9999)),'plan')));
  assert.equal(partsKey(next),partsKey(input));assert.deepEqual(calculateCabinet(next).panels,calculateCabinet(input).panels);
  assert.equal(sheet(S.moveView(input,plan,view(page,'front').x,view(page,'front').y)).overlapping,true);
  const reset=S.arrangeViews(next);assert.equal('sheet' in reset.drawings,false);assert.equal(view(sheet(reset),'plan').x,plan.x);
});

test('six section cuts still fit, and a wide run uses a smaller scale',()=>{
  const cuts=sheet(withDrawings(wardrobe(),{cutsMm:[200,400,700,1000,1300,1600]}));assert.equal(cuts.views.length,10);assert.equal(cuts.overlapping,false);assert.ok(cuts.views.every(inside));
  assert.ok(sheet(A.starterCabinet(base,{widthMm:4000,heightMm:2400,depthMm:600})).scale>sheet(wardrobe()).scale);
});

test('nearer boards are drawn after the boards they cover',()=>{
  for(const side of ['left','right']){
    const input=wardrobe(),order=isometricDrawing(input,calculateCabinet(input),side).drawing.shapes.map(s=>s.panelId),last=id=>order.lastIndexOf(id),first=id=>order.indexOf(id);
    assert.ok(first('cabinet/top')>last('cabinet/back-1'));assert.ok(first(`cabinet/side-${side}`)>last('cabinet/bottom'));
  }
  const corner=furnitureInput(cabinetPreset('wardrobe-corner-doors'));assert.equal(S.flipIsometric(corner).drawings.isoSide,'left');assert.equal(S.flipIsometric(wardrobe()).drawings.isoSide,'right');
});

test('the PDF is one A3 page in every unit, and asks for a picture only for text its fonts lack',async()=>{
  const input=wardrobe();
  for(const unit of ['mm','cm','m','inch','ft','in']){
    const pdf=await PDFDocument.load(await sheetPdf(sheet(input,{unit}),async()=>{throw Error('no picture needed for '+unit);}));
    assert.equal(pdf.getPageCount(),1);const {width,height}=pdf.getPage(0).getSize();assert.ok(Math.abs(width/72*25.4-420)<.01&&Math.abs(height/72*25.4-297)<.01);
  }
  const asked=[];await sheetPdf(sheet(input,{name:'আলমারি'}),async text=>{asked.push(text);return null;});assert.deepEqual(asked,['আলমারি']);
});
