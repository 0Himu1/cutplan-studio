import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_CABINET} from '../../src/lib/furniture/editor.ts';
import {calculateCabinet} from '../../src/lib/furniture/cabinet.ts';
import {cabinetInterior,validCompartments} from '../../src/lib/furniture/compartments.ts';
import {cabinetPreset} from '../../src/lib/furniture/presets.ts';
import {leafWeightKg,MIRROR} from '../../src/lib/furniture/purchased.ts';

// Reference study batch 4 (docs/reference-study/tracker.md): hinged and sliding wardrobes.
const S=(id,type,o={})=>({id,heightMm:0,type,shelfCount:0,shelfMode:'fixed',external:false,rodOffsetMm:50,slideClearanceMm:12.7,drawers:[],children:[],...o});
const wardrobe=(comp,extra={})=>{
 const c={...DEFAULT_CABINET,widthMm:1200,heightMm:2000,depthMm:600,skirtingHeightMm:80,doorPosition:'overlay',compartmentMode:'manual',...extra};
 return {...c,compartments:[{id:'m',widthMm:cabinetInterior(c).width,sections:[S('h','hanging')],...comp}]};
};
const doors=r=>r.panels.filter(p=>p.role==='door');

test('sliding leaves keep their shaker face and divisions (regression: sliding dropped the face)',()=>{
 const r=calculateCabinet(wardrobe({doorCount:2,doorKind:'sliding',doorType:'shaker',faceDivisions:3}));
 assert.deepEqual(r.blockingErrors,[]);
 for(const p of doors(r)){assert.equal(p.doorKind,'sliding');assert.equal(p.faceProfile,'shaker');assert.equal(p.faceDivisions,3);}
});

test('sliding doors over hanging space break at an external drawer row below',()=>{
 const r=calculateCabinet(wardrobe({doorCount:2,doorKind:'sliding',sections:[S('dr','drawer',{external:true,heightMm:250,drawers:[{id:'d1',heightMm:250,depthMm:0}]}),S('h','hanging')]}));
 assert.deepEqual(r.blockingErrors,[]);
 const face=r.panels.find(p=>p.label.startsWith('Drawer face'));
 for(const p of doors(r))assert.ok(p.pose.positionMm[1]-p.heightMm/2>face.pose.positionMm[1]+face.heightMm/2-1);
});

test('mirror door: board leaf, bought-in mirror sized inside the margin, heavier leaf',()=>{
 const r=calculateCabinet(wardrobe({doorCount:1,doorType:'mirror'},{widthMm:500}));
 assert.deepEqual(r.blockingErrors,[]);
 const [leaf]=doors(r),mirror=r.purchased.find(i=>i.label==='Door mirror');
 assert.equal(leaf.mirror,true);assert.equal(leaf.materialSlot,'front');
 assert.equal(mirror.widthMm,Math.round(leaf.widthMm-2*MIRROR.marginMm));assert.equal(mirror.thicknessMm,4);
 assert.ok(leafWeightKg({widthMm:400,heightMm:1800,thicknessMm:18,doorType:'mirror'})>leafWeightKg({widthMm:400,heightMm:1800,thicknessMm:18,doorType:'slab'}));
});

test('faceDivisions is validated (2-5, top level only)',()=>{
 const ok=[{id:'a',widthMm:500,doorCount:1,faceDivisions:3,sections:[S('s','open')]}];
 assert.equal(validCompartments(ok),true);
 assert.equal(validCompartments([{...ok[0],faceDivisions:1}]),false);
 assert.equal(validCompartments([{...ok[0],faceDivisions:6}]),false);
});

test('wardrobe templates build and carry the reference fronts',()=>{
 const mirror=calculateCabinet(cabinetPreset('wardrobe-3-door-mirror'));
 assert.deepEqual(mirror.blockingErrors,[]);
 assert.deepEqual(doors(mirror).map(p=>p.mirror?'mirror':p.faceProfile),['shaker','mirror','shaker']);
 const panelled=calculateCabinet(cabinetPreset('wardrobe-2-door-panelled'));
 assert.ok(doors(panelled).every(p=>p.faceDivisions===2));
 const sliding=calculateCabinet(cabinetPreset('wardrobe-sliding-open-ends'));
 assert.deepEqual(sliding.blockingErrors,[]);
 assert.equal(doors(sliding).length,2);assert.ok(doors(sliding).every(p=>p.doorKind==='sliding'&&p.faceDivisions===4));
 assert.ok(sliding.hardware.length>=3,'long hang and double hang rods');
});
