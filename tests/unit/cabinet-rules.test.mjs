import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateCabinet} from '../../src/lib/furniture/cabinet.ts';
import {calculateFurniture} from '../../src/lib/furniture/families.ts';
import {cabinetPreset} from '../../src/lib/furniture/presets.ts';
import {DEFAULT_CABINET} from '../../src/lib/furniture/editor.ts';
import {cabinetInterior,compartmentDefault,sectionDefault} from '../../src/lib/furniture/compartments.ts';
import {nestFurniture} from '../../src/lib/furniture/nesting.ts';
import {GROOVE,HINGE,SLIDE_LENGTHS_MM,UNDERMOUNT,shelfSpanLimitMm} from '../../src/lib/furniture/construction-rules.ts';

const valid=input=>{const r=calculateCabinet(input);assert.deepEqual(r.blockingErrors,[]);return r;};
/** One compartment filling the interior, with the given sections (saved bottom-to-top). */
const single=(sections,{doorCount=0,...more}={})=>{
 const c={...DEFAULT_CABINET,shelfCount:0,doorCount:0,compartmentMode:'manual',...more};
 return {...c,compartments:[{...compartmentDefault('one',cabinetInterior(c).width,doorCount),sections}]};
};
const drawerSection=(o={})=>({...sectionDefault('drawers'),type:'drawer',heightMm:200,drawers:[{id:'d1',heightMm:200,depthMm:0}],...o});
const EDGE_A='11111111-1111-4111-8111-111111111111',EDGE_B='22222222-2222-4222-8222-222222222222';

test('a back wider than the sheet splits at partitions and every piece fits stock',()=>{
 const r=calculateFurniture(cabinetPreset('wardrobe-3-door'));
 assert.deepEqual(r.blockingErrors,[]);
 const backs=r.panels.filter(p=>p.role==='back');
 assert.equal(backs.length,2);
 assert.equal(r.stockIssues,undefined);
 for(const b of backs)assert.ok(b.widthMm<=1219-20||b.heightMm<=1219-20);
 assert.ok(r.warnings.some(w=>w.includes('Every joint lands on a partition')));
});

test('a grooved back is cut larger by twice the groove depth less play, and grooves are listed',()=>{
 const flush=valid(DEFAULT_CABINET),groove=valid({...DEFAULT_CABINET,backFitting:'groove'});
 const a=flush.panels.find(p=>p.role==='back'),b=groove.panels.find(p=>p.role==='back'),extra=2*(GROOVE.depthMm-GROOVE.playMm);
 assert.equal(b.widthMm,a.widthMm+extra);assert.equal(b.heightMm,a.heightMm+extra);
 // The back sits in the groove, offset from the rear edge.
 assert.equal(b.pose.positionMm[2],GROOVE.offsetMm+DEFAULT_CABINET.backThicknessMm/2);
 assert.ok(groove.panels.filter(p=>['side','top','bottom'].includes(p.role)).every(p=>p.machining?.[0]?.kind==='groove'));
 assert.ok(calculateCabinet({...DEFAULT_CABINET,backPosition:'outside',backFitting:'groove'}).blockingErrors.length);
 assert.ok(calculateCabinet({...DEFAULT_CABINET,backFitting:'groove',grooveDepthMm:10}).blockingErrors.length,'groove deeper than half the board fails');
});

test('edge banding is deducted from cut size only when the workshop asks, and is totalled',()=>{
 const overrides={'cabinet/top':{edges:{left:EDGE_A,right:EDGE_A,top:EDGE_B},edgeThicknessMm:{left:1,right:1,top:2}}};
 const plain=valid({...DEFAULT_CABINET,panelOverrides:overrides}),deduct=valid({...DEFAULT_CABINET,panelOverrides:overrides,edgeBandDeduct:true});
 const a=plain.panels.find(p=>p.panelId==='cabinet/top'),b=deduct.panels.find(p=>p.panelId==='cabinet/top');
 assert.equal(a.cutMm,undefined);
 assert.deepEqual(b.cutMm,{width:b.widthMm-2,height:b.heightMm-2});
 assert.equal(b.widthMm,a.widthMm,'finished size is unchanged');
 const line=deduct.edgeBanding.find(l=>l.edgingId===EDGE_A);
 assert.equal(line.edges,2);assert.equal(line.lengthMm,Math.round(2*b.heightMm));
 const placement=nestFurniture({...DEFAULT_CABINET,panelOverrides:overrides,edgeBandDeduct:true}).sheets.flatMap(s=>s.placements).find(p=>p.panelId==='cabinet/top');
 assert.deepEqual([placement.width,placement.height].sort(),[b.cutMm.width,b.cutMm.height].sort());
});

test('drawer boxes match a standard slide length and the slide is listed at that length',()=>{
 const r=valid(single([drawerSection({external:true})]));
 const side=r.panels.find(p=>p.componentId.endsWith('/d1/left')),slide=r.purchased.find(i=>i.category==='slide');
 assert.ok(SLIDE_LENGTHS_MM.includes(side.widthMm));
 assert.equal(slide.lengthMm,side.widthMm);
});

test('undermount runners: inside box width is the opening less 42 mm',()=>{
 const input=single([drawerSection({external:true})],{slideSystem:'undermount'}),r=valid(input);
 const bottom=r.panels.find(p=>p.componentId.endsWith('/d1/bottom'));
 assert.equal(bottom.widthMm,cabinetInterior(input).width-UNDERMOUNT.insideDeductMm);
 assert.match(r.purchased.find(i=>i.category==='slide').spec,/undermount/);
 assert.ok(r.warnings.some(w=>w.includes('Undermount runners take drawer sides')),'18 mm sides are flagged');
});

test('internal drawers behind hinged doors sit on 25 mm spacers each hinged side',()=>{
 const open=valid(single([drawerSection(),{...sectionDefault('top'),type:'open'}],{doorCount:0}));
 const doors=valid(single([drawerSection(),{...sectionDefault('top'),type:'open'}],{doorCount:2}));
 const w=r=>r.panels.find(p=>p.componentId.endsWith('/d1/bottom')).widthMm;
 assert.equal(w(open)-w(doors),50);
 assert.equal(doors.purchased.find(i=>i.label==='Drawer runner spacers').quantity,2);
});

test('external drawer fronts follow the door line: flush when inset, across the edges when overlay',()=>{
 const sections=[drawerSection({external:true}),{...sectionDefault('top'),type:'open'}];
 const inset=valid(single(sections,{doorCount:2}));
 const face=inset.panels.find(p=>p.componentId.endsWith('/d1/face')),door=inset.panels.find(p=>p.role==='door');
 assert.equal(face.pose.positionMm[2]+face.thicknessMm/2,DEFAULT_CABINET.depthMm);
 assert.equal(door.pose.positionMm[2]+door.thicknessMm/2,DEFAULT_CABINET.depthMm);
 const overlay=valid(single(sections,{doorCount:2,doorPosition:'overlay'}));
 const front=overlay.panels.find(p=>p.componentId.endsWith('/d1/face'));
 assert.equal(front.widthMm,DEFAULT_CABINET.widthMm-2*DEFAULT_CABINET.doorGapMm);
 assert.equal(overlay.overallMm.depth,DEFAULT_CABINET.depthMm+DEFAULT_CABINET.doorGapMm+DEFAULT_CABINET.doorThicknessMm);
});

test('adjustable board shelves buy four pins and a System-32 line-boring note',()=>{
 const r=valid(single([{...sectionDefault('s'),type:'shelf',shelfCount:2,shelfMode:'adjustable'}]));
 assert.deepEqual(r.purchased.filter(i=>i.label==='Shelf pins').map(i=>i.quantity),[4,4]);
 assert.ok(r.boring.some(b=>b.kind==='shelf-pin'&&b.count%4===0));
});

test('long shelves warn about sag; fixed shelves allow more span than shelves on pins',()=>{
 assert.ok(shelfSpanLimitMm('particleboard',18,'general',true)>shelfSpanLimitMm('particleboard',18));
 assert.ok(shelfSpanLimitMm('particleboard',25)>shelfSpanLimitMm('particleboard',18));
 const wide={widthMm:936};
 assert.ok(valid(single([{...sectionDefault('s'),type:'shelf',shelfCount:1}],wide)).warnings.some(w=>w.includes('span exceeds')));
 assert.ok(!valid(single([{...sectionDefault('s'),type:'shelf',shelfCount:1}])).warnings.some(w=>w.includes('span exceeds')));
});

test('hinges move clear of a fixed separator on the hinge side',()=>{
 const input=single([{...sectionDefault('low'),type:'open',heightMm:80},{...sectionDefault('high'),type:'open'}],{doorCount:2});
 const r=valid(input),inner=cabinetInterior(input),t=input.bodyThicknessMm;
 const separator=inner.y+80+t/2;
 assert.equal(r.boring.filter(b=>b.kind==='hinge-plate').length,2);
 assert.ok(r.boring.find(b=>b.kind==='hinge-plate').pointsMm[0][1]!==HINGE.endOffsetMm,'the lowest hinge moved');
 for(const plate of r.boring.filter(b=>b.kind==='hinge-plate')){
  const leaf=r.panels.find(p=>p.panelId===plate.panelId),bottom=leaf.pose.positionMm[1]-leaf.heightMm/2;
  for(const [,y] of plate.pointsMm)assert.ok(Math.abs(bottom+y-separator)>=t/2+HINGE.shelfClearanceMm-.05);
 }
});

test('tall and heavy leaves get more hinges and a straightener; wide leaves warn',()=>{
 const r=calculateFurniture(cabinetPreset('wardrobe-2-door'));
 assert.ok(r.purchased.some(i=>i.label==='Door straightener'));
 assert.ok(r.purchased.filter(i=>i.category==='hinge').every(i=>i.quantity>=4));
 const wide=valid(single([{...sectionDefault('s'),type:'open'}],{widthMm:1400,doorCount:2}));
 assert.ok(wide.warnings.some(w=>w.includes('Hinged leaves over 600 mm')));
});

test('wide rails get a centre support; shallow hanging and tall floor units warn',()=>{
 const r=valid(single([{...sectionDefault('h'),type:'hanging'}],{widthMm:1236,heightMm:2000}));
 assert.ok(r.purchased.some(i=>i.label==='Wardrobe rail centre support'&&i.spec.includes('required')));
 assert.ok(r.warnings.some(w=>w.includes('coat hangers need')));
 assert.ok(r.warnings.some(w=>w.includes('anti-tip')));
 assert.ok(r.purchased.some(i=>i.label==='Anti-tip wall straps'));
});

test('wide plinths get a rear rail and cross rails',()=>{
 const r=valid({...DEFAULT_CABINET,widthMm:1500,skirtingHeightMm:80});
 assert.ok(r.panels.some(p=>p.panelId==='cabinet/plinth-rear'));
 assert.ok(r.panels.some(p=>p.panelId==='cabinet/plinth-rail-1'));
 assert.ok(!valid({...DEFAULT_CABINET,skirtingHeightMm:80}).panels.some(p=>p.panelId==='cabinet/plinth-rear'));
});

test('carcass joints and back fixings are scheduled for review only',()=>{
 const r=valid(DEFAULT_CABINET);
 assert.ok(r.boring.some(b=>b.kind==='joint'&&b.panelId==='cabinet/top'));
 assert.ok(r.purchased.some(i=>i.id==='cabinet/fittings/cams'&&i.quantity>0));
 assert.equal(r.manufacturingApproved,false);
});
