import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateCabinet} from '../../src/lib/furniture/cabinet.ts';
import {cabinetPreset,CABINET_PRESETS} from '../../src/lib/furniture/presets.ts';
import {defaultFurniture,furnitureInput} from '../../src/lib/furniture/families.ts';
import * as A from '../../src/lib/furniture/cabinet-actions.ts';

const base=furnitureInput(defaultFurniture('cabinet'));
const wardrobe=()=>A.starterCabinet(base,{widthMm:1800,heightMm:2400,depthMm:600});
const ok=result=>{assert.equal(result.ok,true,result.reason);assert.equal(calculateCabinet(result.input).blockingErrors.length,0);return result.input;};
const spaces=input=>A.cabinetSpaces(input);
const inBay=(input,n)=>{const bays=[...new Set(spaces(input).map(s=>s.path.split('/')[1]))];return spaces(input).filter(s=>s.path.split('/')[1]===bays[n]);};
const place=(input,tool,space,extra={})=>A.placePart(input,{tool,spaceId:space.id,...extra});
const parts=(input,kind)=>A.cabinetParts(input).filter(p=>p.kind===kind);
const cut=input=>calculateCabinet(input).panels.map(p=>[p.role,p.widthMm,p.heightMm,p.thicknessMm].join('x')).sort();

test('starter wardrobe is empty, valid and has one space per bay',()=>{
  const input=wardrobe();
  assert.equal(calculateCabinet(input).blockingErrors.length,0);
  assert.equal(spaces(input).length,input.compartments.length);
  assert.ok(spaces(input).every(s=>s.id===s.path&&!s.blocked));
});

test('a legacy cabinet becomes a tree with the same boards',()=>{
  for(const shelfCount of [0,1,3])for(const doorCount of [0,1,2]){
    const input={...base,shelfCount,doorCount,widthMm:doorCount===1?500:900};
    if(calculateCabinet(input).blockingErrors.length)continue;
    assert.deepEqual(cut(A.asTree(input)),cut(input),`${shelfCount} shelves, ${doorCount} doors`);
  }
});

test('drawers stack from the bottom, count edits both bays together, and a typed gap moves the board',()=>{
  let input=wardrobe();
  input=ok(place(input,'drawer',inBay(input,0)[0]));input=ok(place(input,'drawer',inBay(input,1)[0]));
  const drawers=parts(input,'drawer');assert.equal(drawers.length,2);
  const four=ok(A.setCount(input,drawers,2));
  assert.deepEqual(parts(four,'drawer').map(p=>A.sectionOf(four,p.path).drawers.length),[2,2]);
  const taller=ok(A.setDrawerHeight(four,[parts(four,'drawer')[0]],220));
  assert.deepEqual(A.sectionOf(taller,parts(taller,'drawer')[0].path).drawers.map(d=>d.heightMm),[220,220]);
});

test('group edits change every part or none',()=>{
  let input=wardrobe();
  input=ok(place(input,'drawer',inBay(input,0)[0]));input=ok(place(input,'drawer',inBay(input,1)[0]));
  const before=structuredClone(input),result=A.setDrawerHeight(input,parts(input,'drawer'),5000);
  assert.equal(result.ok,false);assert.match(result.reason,/Not enough room/);assert.deepEqual(input,before);
});

test('a shelf splits a space, its top gap can be typed, and deleting it restores the space',()=>{
  const start=wardrobe(),space=inBay(start,0)[0];
  const input=ok(place(start,'shelf',space,{yMm:space.y+space.heightMm-400}));
  const [low,high]=inBay(input,0);
  assert.equal(Math.round(low.heightMm+high.heightMm+input.bodyThicknessMm),Math.round(space.heightMm));
  const typed=ok(A.setGap(input,high.id,350));
  assert.ok(Math.abs(inBay(typed,0)[1].heightMm-350)<.1);
  const removed=ok(A.removeParts(typed,parts(typed,'shelf')));
  assert.deepEqual(cut(removed),cut(start));
});

test('a rail keeps its place under a new shelf and refuses a shelf through it',()=>{
  let input=wardrobe();const space=inBay(input,0)[0];
  input=ok(place(input,'rail',space));
  const railed=inBay(input,0)[0];assert.equal(railed.rail,true);
  assert.equal(place(input,'rail',railed).ok,false);
  const top=railed.y+railed.heightMm,hit=place(input,'shelf',railed,{yMm:top-150,snapMm:0});
  assert.equal(hit.ok,false);assert.match(hit.reason,/rail/);
  const shelved=ok(place(input,'shelf',railed,{yMm:top-900}));
  assert.deepEqual(inBay(shelved,0).map(s=>s.rail),[false,true]);
  assert.equal(ok(A.setRailOffset(shelved,[{kind:'rail',path:inBay(shelved,0)[1].path}],90)).compartments[0].sections.at(-1).rodOffsetMm,90);
});

test('shoe racks add real boards and refuse more than fit',()=>{
  const start=wardrobe();let input=ok(place(start,'rack',inBay(start,0)[0]));
  const rack=parts(input,'rack')[0];input=ok(A.setCount(input,[rack],3));
  const boards=calculateCabinet(input).panels.filter(p=>p.panelId.startsWith('cabinet/'+rack.path+'/'));
  assert.equal(boards.filter(p=>/shelf-\d$/.test(p.panelId)).length,3);
  assert.equal(boards.filter(p=>/rack-\d\/front$/.test(p.panelId)).length,3);
  assert.equal(A.setRack(input,[rack],{gapMm:20}).ok,false);
  assert.equal(calculateCabinet(ok(A.setRack(input,[rack],{gapMm:200}))).blockingErrors.length,0);
});

test('an upright splits an empty bay, divides a space above drawers, and both can be removed',()=>{
  const start=wardrobe(),count=start.compartments.length;
  const split=ok(place(start,'upright',inBay(start,0)[0]));
  assert.equal(split.compartments.length,count+1);
  const upright=parts(split,'upright').find(p=>p.path==='layout/'+split.compartments[1].id);
  assert.equal(ok(A.removeParts(split,[upright])).compartments.length,count);
  let input=ok(place(start,'drawer',inBay(start,0)[0]));
  input=ok(place(input,'upright',inBay(input,0).at(-1)));
  assert.equal(input.compartments.length,count);
  assert.equal(input.compartments[0].sections.at(-1).type,'divider');
  const nested=parts(input,'upright').find(p=>p.path.split('/').length>2);
  assert.notEqual(ok(A.removeParts(input,[nested])).compartments[0].sections.at(-1).type,'divider');
});

test('extending a shelf lands at the same height in the next bay and stays independent',()=>{
  let input=wardrobe();const space=inBay(input,0)[0];
  input=ok(place(input,'shelf',space,{yMm:space.y+1500}));
  const source=parts(input,'shelf')[0].panelIds[0],y=id=>design=>calculateCabinet(design).panels.find(p=>p.panelId===id).pose.positionMm[1];
  const both=ok(A.extendShelf(input,source,inBay(input,1)[0].id)),ids=parts(both,'shelf').flatMap(p=>p.panelIds);
  assert.equal(ids.length,2);assert.ok(Math.abs(y(ids[0])(both)-y(ids[1])(both))<.1);
  const moved=ok(A.setGap(both,inBay(both,1).at(-1).id,300));
  assert.ok(Math.abs(y(ids[0])(moved)-y(ids[0])(both))<.1);assert.ok(Math.abs(y(ids[1])(moved)-y(ids[1])(both))>1);
});

test('resizing keeps placed parts and names the bay that no longer fits',()=>{
  let input=wardrobe();input=ok(place(input,'drawer',inBay(input,1)[0]));
  const drawer=parts(input,'drawer')[0];
  const wide=ok(A.resizeCabinet(input,{widthMm:2000}));
  assert.equal(wide.widthMm,2000);assert.equal(A.sectionOf(wide,drawer.path).type,'drawer');
  assert.equal(ok(A.resizeCabinet(input,{heightMm:2100})).heightMm,2100);
  const low=A.resizeCabinet(ok(A.setCount(input,[drawer],6)),{heightMm:900});
  assert.equal(low.ok,false);assert.match(low.reason,/Bay 2/);
  assert.equal(A.resizeCabinet(input,{widthMm:5000}).ok,false);
});

test('a typed bay width moves only the neighbouring bay',()=>{
  const input=wardrobe(),path='layout/'+input.compartments[0].id,total=input.compartments[0].widthMm+input.compartments[1].widthMm;
  const next=ok(A.setBayWidth(input,path,600));
  assert.equal(next.compartments[0].widthMm,600);assert.ok(Math.abs(next.compartments[0].widthMm+next.compartments[1].widthMm-total)<.01);
  assert.equal(A.setBayWidth(input,path,total).ok,false);
});

test('a rail is listed as a part and can be deleted',()=>{
  let input=wardrobe();input=ok(place(input,'rail',inBay(input,0)[0]));
  assert.equal(parts(input,'rail').length,1);assert.equal(parts(ok(A.removeParts(input,parts(input,'rail'))),'rail').length,0);
});

test('selecting a drawer or rack never includes the doors in front of it',()=>{
  for(const tool of ['drawer','rack']){
    let input=wardrobe();input=ok(place(input,tool,inBay(input,0)[0]));
    const part=parts(input,tool)[0];assert.ok(part.panelIds.length>1);assert.ok(part.panelIds.every(id=>!/door-\d+$/.test(id)),part.panelIds.join());
  }
  for(const preset of CABINET_PRESETS){
    const input=furnitureInput(cabinetPreset(preset.id)),roles=new Map(calculateCabinet(input).panels.map(p=>[p.panelId,p.role]));
    for(const part of A.cabinetParts(input))if(part.kind!=='door'&&part.kind!=='carcass')assert.ok(part.panelIds.every(id=>roles.get(id)!=='door'),`${preset.id} ${part.id}`);
  }
});

test('contents never change the parts',()=>{
  const input=wardrobe(),path=inBay(input,0)[0].path,full=ok(A.setContents(input,[{kind:'rail',path}],'clothes'));
  assert.equal(A.sectionOf(full,path).contents,'clothes');assert.deepEqual(calculateCabinet(full).panels,calculateCabinet(input).panels);
});

test('every tool on every template space gives a valid design or a reason, and never mutates the source',()=>{
  let applied=0,refused=0;
  for(const preset of CABINET_PRESETS){
    const input=furnitureInput(cabinetPreset(preset.id)),frozen=JSON.stringify(input);
    for(const space of spaces(input).slice(0,6))for(const tool of ['drawer','shelf','rack','rail','upright']){
      const result=place(input,tool,space);
      if(result.ok){applied++;assert.equal(calculateCabinet(result.input).blockingErrors.length,0,`${preset.id} ${tool}`);assert.deepEqual(furnitureInput(JSON.parse(JSON.stringify(result.input))),furnitureInput(result.input));}
      else{refused++;assert.ok(result.reason.length>10,`${preset.id} ${tool}`);}
    }
    assert.equal(JSON.stringify(input),frozen,preset.id);
  }
  assert.ok(applied>200,`applied ${applied}, refused ${refused}`);
});

test('deleting any single part of a template is valid or explained',()=>{
  for(const preset of CABINET_PRESETS){
    const input=furnitureInput(cabinetPreset(preset.id));
    for(const kind of ['drawer','rack','shelf','shelves','upright'])for(const part of parts(input,kind)){
      const result=A.removeParts(input,[part]);
      if(result.ok)assert.equal(calculateCabinet(result.input).blockingErrors.length,0,`${preset.id} ${part.id}`);else assert.ok(result.reason.length>10);
    }
  }
});
