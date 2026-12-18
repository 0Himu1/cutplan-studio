import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateCabinet} from '../../src/lib/furniture/cabinet.ts';
import {CABINET_FIXTURES} from '../../src/lib/furniture/cabinet-fixtures.ts';
import {calculateFurniture,furnitureInput,defaultFurniture} from '../../src/lib/furniture/families.ts';
import {cabinetInput} from '../../src/lib/furniture/editor.ts';
import {validCompartments} from '../../src/lib/furniture/compartments.ts';
import {panelPresentation} from '../../src/lib/furniture/presentation.ts';
import {CABINET_PRESETS,cabinetPreset,ROD_HEIGHT_MM} from '../../src/lib/furniture/presets.ts';
import {hingeCount,glassPane,scheduleTotals,SLIDING,ALU_PROFILE} from '../../src/lib/furniture/purchased.ts';
import {designSnapshot,saveInput} from '../../src/lib/projects/contracts.ts';

const base=CABINET_FIXTURES[0].input;
const section=(id,type,o={})=>({id,heightMm:0,type,shelfCount:0,shelfMode:'fixed',external:false,rodOffsetMm:50,slideClearanceMm:12.7,drawers:[],children:[],...o});
const manual=(compartments,o={})=>({...base,doorCount:0,shelfCount:0,compartmentMode:'manual',compartments,...o});
const one=(o={},s={})=>manual([{id:'c1',widthMm:764,doorCount:2,sections:[section('s1','shelf',{shelfCount:2,...s})],...o}]);
const near=(a,b,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,`${a} != ${b}`);

test('old fixtures and saved inputs are unchanged by P1 options',()=>{
 for(const fixture of CABINET_FIXTURES){
  const result=calculateCabinet(fixture.input);
  assert.equal(result.glassParts,undefined);
  assert.ok(result.panels.every(p=>p.doorKind===undefined&&p.slideMm===undefined&&p.glazing===undefined));
  assert.equal(result.hardware,undefined);
  const saved=cabinetInput(fixture.input);
  if(saved)assert.deepEqual(Object.keys(saved).sort(),Object.keys(fixture.input).sort());
 }
 // Legacy doors keep their automatic hinge side (no field) and now list hinges only.
 const legacy=calculateCabinet(base);
 assert.ok(legacy.panels.filter(p=>p.role==='door').every(p=>p.hingeSide===undefined));
 assert.deepEqual(legacy.purchased.filter(i=>i.category==='hinge').map(i=>[i.category,i.quantity]),[['hinge',3],['hinge',3]]);
 // The fastener schedule adds carcass cam fittings and back fixings only.
 assert.deepEqual(legacy.purchased.filter(i=>i.category!=='hinge').map(i=>i.id),['cabinet/fittings/cams','cabinet/fittings/back']);
 for(const shape of [defaultFurniture('shoe_rack'),defaultFurniture('bookshelf'),defaultFurniture('table')])assert.deepEqual(calculateFurniture(shape).blockingErrors,[]);
 // Compartment trees saved before P1 still validate and keep their keys.
 const old=one();assert.ok(validCompartments(old.compartments));assert.deepEqual(cabinetInput(old).compartments,old.compartments);
});

test('wall mounting adds a hanging rail, hangers and substrate-specific anchors',()=>{
 const input={...base,mounting:'wall',elevationMm:1400,wallSubstrate:'masonry',fixingNotes:'Brick wall, 8 mm plugs'};
 const result=calculateCabinet(input);
 assert.deepEqual(result.blockingErrors,[]);
 const rail=result.hardware.find(h=>h.kind==='hanging-rail');
 assert.equal(rail.lengthMm,764);near(rail.positionMm[1],1200-18-30);
 const items=Object.fromEntries(result.purchased.map(i=>[i.id,i]));
 assert.equal(items['cabinet/mounting/rail'].lengthMm,764);
 assert.equal(items['cabinet/mounting/hangers'].unit,'pair');
 assert.equal(items['cabinet/mounting/anchors'].quantity,4);
 assert.match(items['cabinet/mounting/anchors'].spec,/frame plug/);
 assert.equal(items['cabinet/mounting/bottom-brackets'],undefined);
 assert.equal(calculateCabinet({...input,heightMm:1500,elevationMm:900}).purchased.find(i=>i.id==='cabinet/mounting/bottom-brackets').quantity,2,'tall wall units get anti-tilt brackets');
 assert.ok(result.warnings.some(w=>/installer/.test(w)));
 assert.equal(result.warnings.some(w=>/above the floor/.test(w)),false);
 assert.ok(calculateCabinet({...input,elevationMm:1600}).warnings.some(w=>/2800 mm above the floor/.test(w)));
 assert.deepEqual(cabinetInput(input),{...base,mounting:'wall',elevationMm:1400,wallSubstrate:'masonry',fixingNotes:'Brick wall, 8 mm plugs'});
 // Cabinets are not capped at the bookshelf's 900 × 1200 wall envelope.
 assert.deepEqual(calculateCabinet({...input,widthMm:1800,heightMm:600,stockWidthMm:2440,stockHeightMm:2440}).blockingErrors,[]);
 const fields=value=>calculateCabinet(value).blockingErrors.map(e=>e.field);
 assert.deepEqual(fields({...input,skirtingHeightMm:80}),['skirtingHeightMm']);
 assert.deepEqual(fields({...input,depthMm:700}),['dimensions']);
 assert.deepEqual(fields({...base,elevationMm:300}),['elevationMm']);
 assert.deepEqual(fields({...input,mounting:'ceiling'}),['mounting']);
 assert.deepEqual(fields({...input,wallSubstrate:'glass'}),['wallSubstrate']);
 assert.deepEqual(fields({...input,fixingNotes:'bad\u0007'}),['fixingNotes']);
 const unknown=calculateCabinet({...input,wallSubstrate:'unknown'});
 assert.deepEqual(unknown.blockingErrors,[]);assert.ok(unknown.warnings.some(w=>/substrate is unknown/.test(w)));
});

test('no-back and set-forward back options',()=>{
 const open=calculateCabinet({...base,backPosition:'none'});
 assert.deepEqual(open.blockingErrors,[]);
 assert.equal(open.panels.some(p=>p.role==='back'),false);
 near(open.panels.find(p=>p.componentId==='shelf-1').pose.positionMm[2],(400-0-20-25.4)/2);
 assert.ok(open.warnings.some(w=>/No back panel/.test(w)));
 const set=calculateCabinet({...base,backSetbackMm:50});
 assert.deepEqual(set.blockingErrors,[]);
 near(set.panels.find(p=>p.role==='back').pose.positionMm[2],53);
 near(set.panels.find(p=>p.componentId==='shelf-1').heightMm,400-56-20-25.4);
 assert.deepEqual(calculateCabinet({...base,backPosition:'outside',backSetbackMm:20}).blockingErrors.map(e=>e.field),['backSetbackMm']);
 // Compartment layouts start at the moved back.
 const layout=calculateCabinet({...one(),backSetbackMm:50});
 near(layout.panels.find(p=>p.componentId.endsWith('shelf-1')).pose.positionMm[2],56+(400-56-20-25.4)/2);
 const none=calculateCabinet({...one({doorCount:0}),backPosition:'none'});
 assert.deepEqual(none.blockingErrors,[]);assert.equal(none.panels.some(p=>p.role==='back'),false);
});

test('glass doors and glass shelves are purchased items, never sheet parts',()=>{
 const alu=calculateCabinet(one({doorType:'glass-alu'},{shelfMaterial:'glass'}));
 assert.deepEqual(alu.blockingErrors,[]);
 assert.equal(alu.panels.some(p=>p.role==='door'||p.role==='shelf'),false);
 const doors=alu.glassParts.filter(p=>p.role==='door'),shelves=alu.glassParts.filter(p=>p.role==='shelf');
 assert.equal(doors.length,2);assert.equal(shelves.length,2);
 assert.ok(doors.every(p=>p.glazing==='alu-frame'&&p.thicknessMm===ALU_PROFILE.depthMm));
 // Leaf = opening minus gaps; glass = leaf minus 2 × (profile face − engagement).
 const leaf=doors[0];near(leaf.widthMm,(764-3*2)/2);near(leaf.heightMm,1164-4);
 const pane=alu.purchased.find(i=>i.id===leaf.panelId+'/glass');
 near(pane.widthMm,leaf.widthMm-28,.05);near(pane.heightMm,leaf.heightMm-28,.05);assert.equal(pane.thicknessMm,5);
 near(alu.purchased.find(i=>i.id===leaf.panelId+'/profile').lengthMm,2*(leaf.widthMm+leaf.heightMm),.05);
 assert.equal(alu.purchased.find(i=>i.id===leaf.panelId+'/hinges').label,'Aluminium-frame hinge');
 const shelfGlass=alu.purchased.filter(i=>i.label==='Glass shelf');
 assert.equal(shelfGlass.length,2);assert.equal(shelfGlass[0].thicknessMm,8);near(shelfGlass[0].widthMm,760);
 assert.equal(alu.purchased.filter(i=>i.category==='support').reduce((n,i)=>n+i.quantity,0),8);
 const wood=calculateCabinet(one({doorType:'glass-wood'}));
 const woodLeaf=wood.glassParts[0],woodPane=wood.purchased.find(i=>i.id===woodLeaf.panelId+'/glass');
 assert.equal(woodLeaf.glazing,'wood-frame');near(woodPane.widthMm,woodLeaf.widthMm-100,.05);
 assert.equal(wood.panels.filter(p=>p.role==='shelf').length,2,'board shelves stay sheet parts');
 // 'none' removes the fronts but keeps the saved door count.
 const none=calculateCabinet(one({doorType:'none'}));
 assert.equal(none.panels.some(p=>p.role==='door'),false);assert.equal(none.glassParts,undefined);
 // Door types apply per span: glass above an external drawer row, slab below.
 const split=calculateCabinet(manual([{id:'c1',widthMm:764,doorCount:2,sections:[section('low','shelf',{heightMm:500,shelfCount:1}),section('row','drawer',{external:true,heightMm:150,drawers:[{id:'d1',heightMm:150,depthMm:0}]}),section('top','shelf',{shelfCount:1,doorType:'glass-alu'})]}],{doorPosition:'overlay'}));
 assert.deepEqual(split.blockingErrors,[]);
 assert.equal(split.panels.filter(p=>p.role==='door').length,2);assert.equal(split.glassParts.length,2);
 assert.ok(split.glassParts.every(g=>g.pose.positionMm[1]>split.panels.find(p=>p.role==='door').pose.positionMm[1]));
 assert.equal(validCompartments([{id:'c1',widthMm:1,doorCount:1,sections:[section('s','open',{doorType:'none'})]}]),false);
 assert.equal(validCompartments([{id:'c1',widthMm:1,doorCount:1,doorType:'mirror',sections:[section('s','open')]}]),false);
});

test('sliding doors use an overlapping two-track layout with a track and slide motion',()=>{
 const result=calculateCabinet(one({doorKind:'sliding'}));
 assert.deepEqual(result.blockingErrors,[]);
 const [rear,front]=result.panels.filter(p=>p.role==='door');
 const span=764,leaf=(span-2*2+SLIDING.overlapMm)/2;
 near(rear.widthMm,leaf);near(front.widthMm,leaf);
 near((rear.pose.positionMm[0]+rear.widthMm/2)-(front.pose.positionMm[0]-front.widthMm/2),SLIDING.overlapMm);
 near(front.pose.positionMm[2]-rear.pose.positionMm[2],18+SLIDING.trackGapMm);
 assert.ok(rear.pose.positionMm[2]>400,'leaves run in front of the carcass');
 assert.equal(rear.hingeSide,undefined);assert.equal(rear.doorKind,'sliding');assert.equal(rear.slideMm,undefined);
 near(front.slideMm,-(leaf-SLIDING.overlapMm));
 // No inset reserve: shelves use the full depth behind sliding leaves.
 near(result.panels.find(p=>p.role==='shelf').heightMm,400-6-25.4);
 const track=result.purchased.find(i=>i.category==='track');
 assert.equal(track.lengthMm,764);assert.equal(result.purchased.filter(i=>i.category==='hinge').length,0);
 const opened=panelPresentation(front,[400,600,200],0,1);
 near(opened.position[0],front.pose.positionMm[0]+front.slideMm);assert.deepEqual(opened.rotation,[0,0,0]);
 assert.deepEqual(panelPresentation(rear,[400,600,200],0,1).position,rear.pose.positionMm);
 // Bar handles would clash on overlapping leaves; flush pulls are listed instead.
 const pulls=calculateCabinet(one({doorKind:'sliding',handleType:'bar'}));
 assert.deepEqual(pulls.purchased.filter(i=>i.category==='handle').map(i=>i.label),['Flush pull (recessed)','Flush pull (recessed)']);
 assert.ok(pulls.warnings.some(w=>/flush pulls/.test(w)));
 assert.match(calculateCabinet(one({doorKind:'sliding',doorCount:1})).blockingErrors[0].message,/two overlapping leaves/);
 // Glass sliding leaves are glass parts that still slide.
 const glass=calculateCabinet(one({doorKind:'sliding',doorType:'glass-alu'}));
 assert.equal(glass.glassParts.filter(p=>p.doorKind==='sliding').length,2);
});

test('hinge side and handle types produce hardware quantities',()=>{
 assert.deepEqual([600,900,901,1500,1501,2000,2001].map(hingeCount),[2,2,3,3,4,4,5]);
 const single=side=>calculateCabinet(manual([{id:'c1',widthMm:764,doorCount:1,hingeSide:side,sections:[section('s1','open')]}]));
 assert.equal(single('left').panels.find(p=>p.role==='door').hingeSide,'left');
 assert.equal(single('right').panels.find(p=>p.role==='door').hingeSide,'right');
 assert.equal(single(undefined).panels.find(p=>p.role==='door').hingeSide,'right','legacy automatic side');
 assert.equal(calculateCabinet({...base,doorCount:1,hingeSide:'right'}).panels.find(p=>p.role==='door').hingeSide,'right');
 const handles=type=>calculateCabinet({...one(),handleType:type}).purchased.filter(i=>i.category==='handle');
 assert.equal(handles('knob').length,2);
 assert.match(handles('bar')[0].spec,/128 mm/);
 assert.equal(handles('profile')[0].lengthMm,1160);
 assert.deepEqual(handles('push').map(i=>i.label),['Push-to-open latch','Push-to-open latch']);
 assert.equal(handles('none').length,0);
 assert.equal(handles(undefined).length,0);
 // Opening-edge handles sit away from the hinge, at about 1050 mm where the door allows.
 const [l,r]=handles('knob');near(l.positionMm[0],400-1-40);near(r.positionMm[0],400+1+40);near(l.positionMm[1],1050);
 // Compartment override, drawer slides and drawer handles.
 const drawers=calculateCabinet(manual([{id:'c1',widthMm:764,doorCount:0,handleType:'bar',sections:[section('d','drawer',{external:true,heightMm:400,drawers:[{id:'d1',heightMm:191,depthMm:0},{id:'d2',heightMm:191,depthMm:0}]})]}],{handleType:'knob'}));
 assert.deepEqual(drawers.blockingErrors,[]);
 assert.equal(drawers.purchased.filter(i=>i.category==='slide').length,2);
 assert.deepEqual(drawers.purchased.filter(i=>i.category==='handle').map(i=>i.label),['Bar handle','Bar handle']);
 assert.equal(calculateCabinet({...base,handleType:'lever'}).blockingErrors[0].field,'handleType');
 assert.equal(calculateCabinet({...base,hingeSide:'top'}).blockingErrors[0].field,'hingeSide');
 // Schedule rows aggregate identical lines.
 const rows=scheduleTotals(calculateCabinet({...one(),handleType:'knob'}).purchased);
 assert.equal(rows.find(r=>r.label==='Cabinet knob').quantity,2);
 assert.deepEqual(rows.filter(r=>r.category==='hinge').map(r=>r.quantity),[3,3],'left- and right-hand hinges are separate rows');
});

test('every product preset calculates with no blocking errors and round-trips',()=>{
 assert.ok(CABINET_PRESETS.length>=13);
 for(const preset of CABINET_PRESETS){
  const input=cabinetPreset(preset.id),result=calculateFurniture(input);
  assert.deepEqual(result.blockingErrors,[],preset.id);
  assert.ok(result.panels.length>0,preset.id);
  assert.deepEqual(furnitureInput(input),input,preset.id);
  assert.equal(input.widthMm,preset.widthMm);assert.equal(input.mounting,preset.mounting);
  for(const size of [{widthMm:preset.limits.widthMm[0]},{widthMm:preset.limits.widthMm[1]},{heightMm:preset.limits.heightMm[0]},{heightMm:preset.limits.heightMm[1]},{depthMm:preset.limits.depthMm[0]}])
   assert.deepEqual(calculateFurniture(cabinetPreset(preset.id,size)).blockingErrors,[],preset.id+' '+JSON.stringify(size));
 }
 const snapshot=designSnapshot('Wardrobe',cabinetPreset('wardrobe-3-door'));
 assert.ok(saveInput({operationId:crypto.randomUUID(),sourceDraftId:crypto.randomUUID(),expectedVersion:0,snapshot}));
});

test('preset ergonomics: TV unit, wardrobes, partition, showcase',()=>{
 const tv=calculateFurniture(cabinetPreset('tv-unit'));const tvInput=cabinetPreset('tv-unit');
 assert.equal(tvInput.elevationMm,250);assert.equal(tvInput.backSetbackMm,50);
 assert.ok(tv.hardware.some(h=>h.kind==='hanging-rail'));
 assert.ok(tv.purchased.some(i=>i.label==='Drawer slides, push-to-open'));
 const rods=input=>calculateFurniture(input).hardware.filter(h=>h.kind===undefined).map(h=>h.positionMm[1]).sort((a,b)=>a-b);
 assert.deepEqual(rods(cabinetPreset('wardrobe-2-door')),[ROD_HEIGHT_MM.single]);
 assert.deepEqual(rods(cabinetPreset('wardrobe-3-door')),[ROD_HEIGHT_MM.doubleLower,ROD_HEIGHT_MM.single,ROD_HEIGHT_MM.doubleUpper]);
 assert.deepEqual(rods(cabinetPreset('wardrobe-2-door-sliding')),[ROD_HEIGHT_MM.single]);
 assert.equal(calculateFurniture(cabinetPreset('wardrobe-2-door-sliding')).panels.filter(p=>p.doorKind==='sliding').length,2);
 assert.equal(calculateFurniture(cabinetPreset('partition')).panels.some(p=>p.role==='back'),false);
 const show=calculateFurniture(cabinetPreset('showcase'));
 assert.equal(show.glassParts.filter(p=>p.role==='door').length,2);assert.equal(show.glassParts.filter(p=>p.role==='shelf').length,3);
 assert.equal(show.panels.filter(p=>p.role==='door').length,2);
 assert.ok(glassPane('glass-alu',100,100)===null);
 const study=cabinetPreset('study-unit');assert.ok(study.compartments[0].widthMm>=600);
 const bed=cabinetPreset('bedside-table');assert.deepEqual([bed.widthMm,bed.heightMm,bed.depthMm],[450,500,400]);
});
