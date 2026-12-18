import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultFurniture,calculateFurniture} from '../../src/lib/furniture/families.ts';
import {sectionDefault,cabinetInterior} from '../../src/lib/furniture/compartments.ts';

test('2D openings use construction allocation, frame clearances and drawer heights',()=>{
 const input={...defaultFurniture('cabinet'),widthMm:1600,heightMm:2100,compartmentMode:'auto',compartments:[{id:'one',widthMm:0,doorCount:2,sections:[{...sectionDefault('drawers'),type:'drawer',heightMm:400,drawers:[{id:'box',heightMm:150,depthMm:0}]},sectionDefault('open')]},{id:'two',widthMm:0,doorCount:2,sections:[sectionDefault('open')]}]};
 const result=calculateFurniture(input);assert.deepEqual(result.blockingErrors,[]);
 const compartments=result.openings.filter(o=>o.kind==='compartment'),sections=result.openings.filter(o=>o.kind==='section');
 assert.equal(compartments.length,2);
 const drawer=sections.find(o=>o.id.endsWith('/drawers')),open=sections.find(o=>o.id==='layout/one/open');
 assert.equal(drawer.heightMm,400);assert.equal(open.y,drawer.y+400+input.bodyThicknessMm);
 assert.equal(drawer.heightMm+open.heightMm+input.bodyThicknessMm,cabinetInterior(input).height);
 const box=result.openings.find(o=>o.kind==='drawer'),face=result.panels.find(p=>p.panelId.endsWith('/box/face'));
 assert.equal(box.heightMm,150);assert.equal(face.heightMm,box.heightMm-2*input.doorGapMm);
 // Behind two hinged leaves: side-mount clearance plus a 25 mm hinge spacer each side.
 assert.equal(box.widthMm,drawer.widthMm-25.4-50);
 const rodInput={...input,compartments:input.compartments.map(c=>({...c,sections:[{...sectionDefault('hanging'),type:'hanging'}]}))};
 const rodResult=calculateFurniture(rodInput);assert.deepEqual(rodResult.blockingErrors,[]);
 for(const comp of rodResult.openings.filter(o=>o.kind==='compartment'))assert.equal(rodResult.hardware.find(rod=>rod.id.startsWith(comp.id+'/')).lengthMm,comp.widthMm);
});
