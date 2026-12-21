import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_CABINET} from '../../src/lib/furniture/editor.ts';
import {calculateCabinet} from '../../src/lib/furniture/cabinet.ts';
import {cabinetInterior} from '../../src/lib/furniture/compartments.ts';
import {cabinetPreset} from '../../src/lib/furniture/presets.ts';

// Reference study batch 2 (docs/reference-study/tracker.md): kitchen base and sink units.
const tops=r=>r.panels.filter(p=>p.role==='top');

test('top rails replace the top panel with a front and a rear stretcher at the same height',()=>{
 const c={...DEFAULT_CABINET,widthMm:600,heightMm:870,depthMm:560,skirtingHeightMm:100,topStyle:'rails'};
 const r=calculateCabinet(c);
 assert.deepEqual(r.blockingErrors,[]);
 const rails=tops(r);
 assert.deepEqual(rails.map(p=>p.componentId).sort(),['top-rail-front','top-rail-rear']);
 const inner=cabinetInterior(c);
 for(const p of rails){assert.equal(p.heightMm,100);assert.ok(Math.abs(p.widthMm-inner.width)<.01);assert.ok(Math.abs(p.pose.positionMm[1]-(c.heightMm-c.bodyThicknessMm/2))<.01);}
 const [front,rear]=['top-rail-front','top-rail-rear'].map(id=>rails.find(p=>p.componentId===id));
 assert.ok(front.pose.positionMm[2]>rear.pose.positionMm[2]);
 assert.deepEqual(cabinetInterior(c),cabinetInterior({...c,topStyle:undefined}),'clear height unchanged');
});

test('top rails: invalid values are rejected and wall units get a warning',()=>{
 assert.ok(calculateCabinet({...DEFAULT_CABINET,topStyle:'open'}).blockingErrors.some(e=>e.field==='topStyle'));
 assert.ok(calculateCabinet({...DEFAULT_CABINET,topStyle:'rails',mounting:'wall',elevationMm:1400}).warnings.some(w=>/Top rails suit floor units/.test(w)));
});

test('kitchen templates build cleanly and match the reference structure',()=>{
 for(const id of ['kitchen-base-doors','kitchen-base-drawers','kitchen-sink','kitchen-wall','kitchen-wall-lift','kitchen-wall-glass','bookcase-glass-doors']){
  const r=calculateCabinet(cabinetPreset(id));
  assert.deepEqual(r.blockingErrors,[],id);
 }
 const sink=calculateCabinet(cabinetPreset('kitchen-sink'));
 assert.equal(sink.panels.filter(p=>p.role==='back').length,0,'sink: open back for pipes');
 assert.equal(tops(sink).length,2,'sink: two rails');
 assert.equal(sink.panels.filter(p=>p.role==='door').length,2);
 const drawers=calculateCabinet(cabinetPreset('kitchen-base-drawers'));
 const faces=drawers.panels.filter(p=>p.label.startsWith('Drawer face')).sort((a,b)=>a.pose.positionMm[1]-b.pose.positionMm[1]);
 assert.equal(faces.length,3);
 assert.ok(faces[2].heightMm<faces[0].heightMm,'shallow top drawer over deep pan drawers');
 const lift=calculateCabinet(cabinetPreset('kitchen-wall-lift'));
 assert.equal(lift.panels.find(p=>p.role==='door').doorKind,'lift-up');
 const book=calculateCabinet(cabinetPreset('bookcase-glass-doors'));
 assert.equal(book.glassParts.filter(p=>p.role==='door').length,4,'two stacked pairs');
});
