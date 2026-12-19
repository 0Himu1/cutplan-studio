import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_CABINET,cabinetInput} from '../../src/lib/furniture/editor.ts';
import {calculateCabinet} from '../../src/lib/furniture/cabinet.ts';
import {cabinetInterior,validCompartments} from '../../src/lib/furniture/compartments.ts';
import {compartmentDoorSpans} from '../../src/lib/furniture/door-frames.ts';

const S=(id,type,o={})=>({id,heightMm:0,type,shelfCount:0,shelfMode:'fixed',external:false,rodOffsetMm:50,slideClearanceMm:12.7,drawers:[],children:[],...o});
/** One bay: a 600 mm two-door base with open display shelves above. */
const cabinet=(upper={openFront:true},extra={})=>{
 const c={...DEFAULT_CABINET,widthMm:800,heightMm:2000,depthMm:400,doorPosition:'overlay',compartmentMode:'manual',...extra};
 const width=cabinetInterior(c).width;
 return {...c,compartments:[{id:'centre',widthMm:width,doorCount:2,sections:[S('base','shelf',{heightMm:600,shelfCount:1}),S('display','shelf',{shelfCount:2,...upper}),S('top','open',{heightMm:300,...upper})]}]};
};
const doors=r=>r.panels.filter(p=>p.role==='door');

test('open-front sections get no door; leaves cover only the base and stop below its separator',()=>{
 const c=cabinet(),r=calculateCabinet(c);
 assert.deepEqual(r.blockingErrors,[]);
 const leaves=doors(r);
 assert.equal(leaves.length,2);
 const inner=cabinetInterior(c),g=c.doorGapMm;
 for(const leaf of leaves){
  const top=leaf.pose.positionMm[1]+leaf.heightMm/2,bottom=leaf.pose.positionMm[1]-leaf.heightMm/2;
  assert.ok(Math.abs(bottom-(c.skirtingHeightMm+g))<.01,'overlay leaf starts at the plinth');
  assert.ok(Math.abs(top-(inner.y+600-g))<.01,'leaf ends a gap below the separator above the base');
 }
 assert.equal(r.purchased.filter(p=>/hinge/i.test(p.label)).reduce((n,p)=>n+p.quantity,0)>0,true);
});

test('consecutive open-front sections merge into one uncovered region (no sliver doors)',()=>{
 const spans=compartmentDoorSpans(cabinet().compartments[0],100,1800,18,2);
 assert.equal(spans.length,1);
});

test('without openFront the same bay keeps full-height doors',()=>{
 const r=calculateCabinet(cabinet({}));
 assert.deepEqual(r.blockingErrors,[]);
 assert.ok(doors(r).every(d=>d.heightMm>1800));
});

test('a door span resumes above an open-front section',()=>{
 const c=cabinet();c.compartments[0].sections[2]={...c.compartments[0].sections[2],openFront:undefined};
 delete c.compartments[0].sections[2].openFront;
 const r=calculateCabinet(c);
 assert.deepEqual(r.blockingErrors,[]);
 assert.equal(doors(r).length,4);
});

test('openFront is saved, validated and limited to top-level sections',()=>{
 const saved=cabinetInput(cabinet());
 assert.ok(saved);
 assert.equal(saved.compartments[0].sections[1].openFront,true);
 assert.equal(saved.compartments[0].sections[0].openFront,undefined);
 const bad=structuredClone(cabinet().compartments);bad[0].sections[1].openFront='yes';
 assert.equal(validCompartments(bad),false);
 const nested=structuredClone(cabinet().compartments);
 nested[0].sections[1]={...S('cubbies','divider',{children:[{id:'a',widthMm:373,doorCount:0,sections:[S('s','open',{openFront:true})]},{id:'b',widthMm:373,doorCount:0,sections:[S('s','open')]}]})};
 assert.equal(validCompartments(nested),false);
});

test('internal drawers in an open-front section get handles and no hinge spacers',()=>{
 const c=cabinet({openFront:true},{handleType:'knob'});
 c.compartments[0].sections[1]=S('display','drawer',{openFront:true,drawers:[{id:'d1',heightMm:200,depthMm:0}]});
 const r=calculateCabinet(c);
 assert.deepEqual(r.blockingErrors,[]);
 assert.ok(r.purchased.some(p=>p.parentId?.endsWith('/d1/face')||String(p.id).includes('/d1/face')),'exposed drawer face gets a handle');
 assert.ok(!r.purchased.some(p=>p.label==='Drawer runner spacers'));
});
