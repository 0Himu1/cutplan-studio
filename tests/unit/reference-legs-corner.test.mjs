import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_CABINET} from '../../src/lib/furniture/editor.ts';
import {calculateCabinet} from '../../src/lib/furniture/cabinet.ts';
import {buildExportModel} from '../../src/lib/furniture/model-export.ts';

// Reference study A2 (docs/reference-study/plan-legs-glass-sides.md): leg stands instead of a plinth.
const legs={section:'square',sizeMm:40,insetMm:20,material:'timber',stretcher:'none'};
const onLegs=(o={},l={})=>({...DEFAULT_CABINET,skirtingHeightMm:150,legs:{...legs,...l},...o});

test('legs replace the plinth: sides stop at the bottom, four bought-in legs at the corners',()=>{
 const r=calculateCabinet(onLegs());
 assert.deepEqual(r.blockingErrors,[]);
 assert.equal(r.panels.some(p=>p.role==='plinth'),false);
 const side=r.panels.find(p=>p.componentId==='side-left');
 assert.equal(side.heightMm,DEFAULT_CABINET.heightMm-150);
 assert.equal(side.pose.positionMm[1]-side.heightMm/2,150);
 const items=r.purchased.filter(i=>i.category==='leg');
 assert.equal(items.length,4);
 assert.ok(items.every(i=>i.lengthMm===150&&i.positionMm[1]===75));
 const xs=items.map(i=>i.positionMm[0]);
 assert.equal(Math.min(...xs),40);assert.equal(Math.max(...xs),DEFAULT_CABINET.widthMm-40);
});

test('wide cabinets get a middle pair; stretchers are listed with their lengths',()=>{
 const wide=calculateCabinet(onLegs({widthMm:1600},{stretcher:'perimeter'}));
 assert.deepEqual(wide.blockingErrors,[]);
 const legItems=wide.purchased.filter(i=>/leg$/.test(i.label)),rails=wide.purchased.filter(i=>/stretcher/.test(i.label));
 assert.equal(legItems.length,6);assert.equal(rails.length,4);
 assert.equal(rails.find(i=>i.id.endsWith('front')).lengthMm,1600-80);
});

test('leg rules: wall units, short legs and bad shapes are refused; missing legs leave the plinth unchanged',()=>{
 const msg=r=>r.blockingErrors.map(e=>e.field);
 assert.ok(msg(calculateCabinet(onLegs({mounting:'wall',skirtingHeightMm:0,elevationMm:1400}))).includes('legs'));
 assert.ok(msg(calculateCabinet(onLegs({skirtingHeightMm:40}))).includes('skirtingHeightMm'));
 assert.ok(msg(calculateCabinet(onLegs({},{sizeMm:5}))).includes('legs'));
 assert.ok(msg(calculateCabinet(onLegs({},{colour:'red'}))).includes('legs'));
 const plain=calculateCabinet({...DEFAULT_CABINET,skirtingHeightMm:80});
 assert.ok(plain.panels.some(p=>p.role==='plinth'));
 assert.equal(plain.purchased.some(i=>i.category==='leg'),false);
});

test('legs reach the 3D export as solid parts',()=>{
 const c=onLegs({},{material:'steel',section:'round',sizeMm:30});
 const model=buildExportModel(c,{items:[],compatibility:[]},{name:'Legs'});
 assert.equal(model.parts.filter(p=>p.id.includes('/legs/')).length,4);
});

// Reference study A4: L corner units. The return is its own carcass turned onto the side wall, open into the main one.
import {cornerReturnCompartments,envelope} from '../../src/lib/furniture/cabinet.ts';
import {panelPresentation} from '../../src/lib/furniture/presentation.ts';
import {cabinetPreset} from '../../src/lib/furniture/presets.ts';
const S=(id,type,o={})=>({id,heightMm:0,type,shelfCount:0,shelfMode:'fixed',external:false,rodOffsetMm:50,slideClearanceMm:12.7,drawers:[],children:[],...o});
const lUnit=(side,o={},corner={})=>{
 const open={id:'corner',widthMm:562,doorCount:0,sections:[S('h','hanging')]},doors={id:'main',widthMm:984,doorCount:2,sections:[S('s','shelf',{shelfCount:4})]};
 return {...DEFAULT_CABINET,widthMm:1600,heightMm:2000,depthMm:580,skirtingHeightMm:80,doorPosition:'overlay',compartmentMode:'manual',compartments:side==='left'?[open,doors]:[doors,open],corner:{side,returnWidthMm:1200,...corner},...o};
};

test('corner return: L envelope, no end side at the corner, parts turned onto the side wall',()=>{
 for(const side of ['left','right']){
  const r=calculateCabinet(lUnit(side));
  assert.deepEqual(r.blockingErrors,[],side);
  assert.deepEqual(envelope(r.panels),{width:1600,height:2000,depth:1200});
  const ret=r.panels.filter(p=>p.panelId.startsWith('cabinet/return-'));
  assert.equal(ret.filter(p=>p.role==='side').length,1,'only the far end side');
  assert.ok(ret.every(p=>Math.abs(Math.abs(p.frontYaw)-Math.PI/2)<1e-9));
  const back=ret.find(p=>p.role==='back');
  assert.ok(side==='left'?back.pose.positionMm[0]<10:back.pose.positionMm[0]>1590,'return back on the side wall');
  const rod=r.hardware.find(h=>h.id.startsWith('return-'));assert.equal(rod.axis,'z');
 }
});

test('corner return leaves clear the main overlay doors and open about their far edge',()=>{
 const c=lUnit('left'),r=calculateCabinet(c);
 const leaf=r.panels.find(p=>p.panelId.startsWith('cabinet/return-')&&p.role==='door');
 const nearZ=leaf.pose.positionMm[2]-leaf.widthMm/2;
 assert.ok(nearZ>=580+c.doorThicknessMm+c.doorGapMm-1e-6,'clears the main fronts');
 assert.ok(leaf.widthMm<=600);
 // Hinged at the far end (high z): opening swings the free edge out along +x, the hinge edge stays put.
 const shut=panelPresentation(leaf,[800,1000,600],0,0),open=panelPresentation(leaf,[800,1000,600],0,1);
 assert.ok(Math.abs(open.position[2]-(shut.position[2]+leaf.widthMm/2))<1);
 assert.ok(open.position[0]>shut.position[0]+leaf.widthMm/2-1);
});

test('corner rules: main fronts behind the return, a blocked open end and short returns are refused',()=>{
 const fronted=lUnit('left');fronted.compartments[0]={...fronted.compartments[0],doorCount:1};
 assert.ok(calculateCabinet(fronted).blockingErrors.some(e=>/behind the corner return/.test(e.message)));
 const shelves=lUnit('left',{},{returnCompartments:[{id:'r',widthMm:602,doorCount:0,sections:[S('s','shelf',{shelfCount:3})]}]});
 assert.ok(calculateCabinet(shelves).blockingErrors.some(e=>/end next to the corner is open/.test(e.message)));
 assert.ok(calculateCabinet(lUnit('left',{},{returnWidthMm:640})).blockingErrors.some(e=>e.field==='corner'));
 assert.ok(calculateCabinet(lUnit('left',{},{layout:'spiral'})).blockingErrors.some(e=>e.field==='corner'));
});

test('ready-made return layouts and the L templates build without errors',()=>{
 for(const side of ['left','right'])for(const layout of ['hang-door','hang-open','shelves-hang-open','shelves-hang-doors']){
  const c=lUnit(side,{},{returnWidthMm:1400,layout});
  assert.deepEqual(calculateCabinet(c).blockingErrors,[],side+' '+layout);
  const comps=cornerReturnCompartments(c,layout);
  assert.equal(comps.reduce((n,x)=>n+x.widthMm,0)+(comps.length-1)*18,1400-580-18);
 }
 for(const id of ['wardrobe-corner-doors','wardrobe-corner-open','wardrobe-kids-legs'])assert.deepEqual(calculateCabinet(cabinetPreset(id)).blockingErrors,[],id);
 assert.equal(calculateCabinet(cabinetPreset('wardrobe-kids-legs')).purchased.filter(i=>/stretcher/.test(i.label)).length,4);
});
