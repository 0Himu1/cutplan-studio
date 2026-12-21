import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_CABINET} from '../../src/lib/furniture/editor.ts';
import {calculateCabinet} from '../../src/lib/furniture/cabinet.ts';
import {cabinetInterior} from '../../src/lib/furniture/compartments.ts';
import {cabinetPreset} from '../../src/lib/furniture/presets.ts';
import {GLASS_TOP} from '../../src/lib/furniture/construction-rules.ts';

// Reference study batch 6 (docs/reference-study/tracker.md): dressers and bathroom vanities.
const S=(id,type,o={})=>({id,heightMm:0,type,shelfCount:0,shelfMode:'fixed',external:false,rodOffsetMm:50,slideClearanceMm:12.7,drawers:[],children:[],...o});
const D=(...h)=>h.map((heightMm,i)=>({id:'d'+i,heightMm,depthMm:0}));
const chest=(o={})=>{const c={...DEFAULT_CABINET,widthMm:800,heightMm:750,depthMm:480,skirtingHeightMm:50,doorPosition:'overlay',compartmentMode:'manual',...o},ih=cabinetInterior(c).height;
 return {...c,compartments:[{id:'m',widthMm:cabinetInterior(c).width,doorCount:0,sections:[S('d','drawer',{external:true,heightMm:ih,drawers:D((ih-36)/3,(ih-36)/3,(ih-36)/3)})]}]};};
const t=DEFAULT_CABINET.bodyThicknessMm;

test('overhanging top sits on the sides and overlay fronts stop under it',()=>{
 const r=calculateCabinet(chest({topOverhang:{sideMm:20,frontMm:25}}));
 assert.deepEqual(r.blockingErrors,[]);
 const top=r.panels.find(p=>p.componentId==='top'),side=r.panels.find(p=>p.componentId==='side-left');
 assert.equal(top.widthMm,840);assert.equal(top.heightMm,505);
 assert.equal(side.heightMm,750-t);
 const faces=r.panels.filter(p=>p.label.startsWith('Drawer face')),highest=Math.max(...faces.map(f=>f.pose.positionMm[1]+f.heightMm/2));
 assert.ok(highest<=750-t,'fronts end under the top');
 assert.ok(calculateCabinet(chest({topOverhang:{sideMm:20,frontMm:25},topStyle:'rails'})).blockingErrors.some(e=>e.field==='topOverhang'));
 assert.ok(calculateCabinet(chest({topOverhang:{sideMm:90,frontMm:0}})).blockingErrors.some(e=>e.field==='topOverhang'));
});

test('glass top is a bought-in plate resting on the top, drawn as glass',()=>{
 const r=calculateCabinet(chest({glassTop:true}));
 const glass=r.purchased.find(i=>i.label==='Glass top'),part=r.glassParts.find(p=>p.componentId==='glass-top');
 assert.equal(glass.thicknessMm,GLASS_TOP.thicknessMm);assert.equal(glass.widthMm,800-2*t-2*GLASS_TOP.insetMm);
 assert.ok(part.pose.positionMm[1]>750);
 assert.equal(r.panels.some(p=>p.componentId==='glass-top'),false,'never a sheet part');
});

test('washbasin: bought in, drawers near the top keep clear of the trap, rim height checked',()=>{
 const c=chest({widthMm:800,heightMm:600,depthMm:480,skirtingHeightMm:0,mounting:'wall',elevationMm:150,wallSubstrate:'masonry',basin:{widthMm:810,depthMm:490,heightMm:100}});
 const r=calculateCabinet(c);
 assert.deepEqual(r.blockingErrors,[]);
 assert.equal(r.purchased.find(i=>i.category==='sanitary').label,'Washbasin');
 const plain=calculateCabinet({...c,basin:undefined});
 const depth=x=>x.panels.filter(p=>p.label.startsWith('Drawer left')).map(p=>p.widthMm);
 assert.ok(depth(r)[2]<depth(plain)[2],'top drawer shortened to a slide that clears the trap');assert.equal(depth(r)[0],depth(plain)[0],'low drawer keeps full depth');
 assert.ok(r.warnings.some(w=>/waste trap/.test(w)));
 assert.ok(calculateCabinet({...c,elevationMm:500}).warnings.some(w=>/basin rim/.test(w)));
 assert.ok(calculateCabinet({...c,basin:{widthMm:400,depthMm:490,heightMm:100}}).blockingErrors.some(e=>e.field==='basin'));
});

test('batch 6 templates build: dressers, chests and vanities',()=>{
 for(const id of ['dresser-6-drawer','chest-2-4-drawer','chest-3-drawer','dresser-8-drawer','vanity-wall-2-drawer','vanity-legs-2-drawer'])assert.deepEqual(calculateCabinet(cabinetPreset(id)).blockingErrors,[],id);
 const eight=calculateCabinet(cabinetPreset('dresser-8-drawer'));
 assert.equal(eight.panels.filter(p=>p.label.startsWith('Drawer face')).length,8);
 assert.equal(eight.purchased.filter(i=>i.category==='leg').length,6);
 assert.equal(calculateCabinet(cabinetPreset('chest-2-4-drawer')).panels.filter(p=>p.label.startsWith('Drawer face')).length,6);
});
