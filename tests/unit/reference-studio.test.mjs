import {studioKitchen,studies,refName} from '../../src/lib/home/kitchen-references.ts';
import {buildKitchen} from '../../src/lib/home/kitchen-parts.ts';
import {inspectKitchen} from '../../src/lib/home/kitchen-review.ts';
import {emptyHome,homeData} from '../../src/lib/home/model.ts';
import {nestPanels} from '../../src/lib/furniture/nesting.ts';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {FINISHES,finishDefaults,templateFinish} from '../../src/lib/furniture/template-finishes.ts';
import {readFileSync} from 'node:fs';
import {CABINET_PRESETS,cabinetPreset} from '../../src/lib/furniture/presets.ts';
import {calculateCabinet} from '../../src/lib/furniture/cabinet.ts';
import {furnitureInput} from '../../src/lib/furniture/families.ts';
import {panelBounds} from '../../src/lib/furniture/editor.ts';
import {findPanelClashes} from '../../src/lib/furniture/collisions.ts';
import {nestFurniture,validateNesting} from '../../src/lib/furniture/nesting.ts';
import {designSnapshot,saveInput} from '../../src/lib/projects/contracts.ts';
import {buildExportModel,toCollada} from '../../src/lib/furniture/model-export.ts';
import {cabinetBoxes,cabinetFront,cabinetReview} from '../../src/lib/home/cabinetry.ts';
import {furniturePrimitives} from '../../src/lib/home/furniture-models.ts';

const tracker=readFileSync(new URL('../../docs/reference-study/tracker.md',import.meta.url),'utf8');
const rows=tracker.split(/\r?\n/).filter(line=>/^\| S\d{3} \|/.test(line)).map(line=>line.split('|').map(c=>c.trim()));
test('B14–17 original partial views have an editable kitchen recipe with checks beyond a single straight preset',()=>{
 const initial=rows.slice(31,115).filter(r=>r[6]==='partial'||r[7].includes('[K1]')).map(r=>r[1]);
 assert.deepEqual(studies.map(([n])=>refName(n)),initial);
 for(const [n] of studies){
   const kitchen=studioKitchen(n),home={...emptyHome(),kitchens:[kitchen]},ref=refName(n);
   assert.deepEqual(homeData(JSON.parse(JSON.stringify(home))),home,ref);
   const result=buildKitchen(kitchen);
   assert.deepEqual(result.errors,[],ref);
   assert.deepEqual(inspectKitchen(kitchen,result.parts,home),[],ref);
   const boardCheck=result.parts.filter(p=>p.board).map((p,i)=>({...p,elementId:ref+'-'+i,motion:undefined}));
   assert.deepEqual(inspectKitchen(kitchen,boardCheck,home),[],ref);
   const plan=nestPanels(cabinetPreset('kitchen-base-doors'),result.panels);
   assert.deepEqual(plan.errors,[],ref);
   assert.deepEqual(plan.unplaced,[],ref);
 }
});
function check(recipe,ref){
 const [id,variant]=recipe.split(':');
 assert.ok(CABINET_PRESETS.some(p=>p.id===id),ref+' '+id);
 const c=cabinetPreset(id);
 if(variant==='tower'){
  const left={style:'glass-alu',lit:true,widthMm:380,depthMm:360,shelves:4};
  c.widthMm+=left.widthMm;
  c.builtIn.left=left;
 }else if(variant==='mixed')c.builtIn.upper.outerStyle='glass-alu';
 else if(variant==='open'||variant==='glass')c.builtIn.upper.style=variant==='open'?'open':'glass-alu';
 else assert.equal(variant,undefined);
 const r=calculateCabinet(c);
 assert.deepEqual(r.blockingErrors,[],ref+' '+JSON.stringify(r.blockingErrors));
 assert.deepEqual(findPanelClashes([...r.panels,...r.glassParts??[]]),{clashes:[],unsupportedPanels:[]},ref);
 assert.deepEqual(furnitureInput(JSON.parse(JSON.stringify(c))),c,ref);
}

test('B10–11 revisit all applicable dining views with the layouts in the tracker',()=>{
 const table=tracker.split('## B10 and B11 follow-up')[1].split('## Studio review method')[0];
 const refs=[];
 for(const line of table.split(/\r?\n/).filter(l=>l.startsWith('| D'))){
  const [,names,recipe]=line.split('|').map(s=>s.trim());
  for(const name of names.split(', ')){check(recipe,name);refs.push(+name.slice(1));}
 }
 assert.deepEqual(refs.sort((a,b)=>a-b),Array.from({length:37},(_,i)=>i+1).filter(i=>![11,16,19].includes(i)));
});
const ends=[23,31,52,73,94,115,136,155,173,195,218];
for(const [i,end] of ends.entries())test('B'+(i+12)+' studio modules, panel clearance and input round trips',()=>{
 assert.equal(rows.length,218);
 for(let n=ends[i-1]??0;n<end;n++){
  const [,ref,file,description,before,recipe,after,gap]=rows[n];
  assert.equal(ref,'S'+String(n+1).padStart(3,'0'));
  assert.ok(file&&description&&before&&after&&gap);
  check(recipe,ref+' '+file);
 }
});

test('D23 clear worktop, independent bays, wall rail and one lighting driver',()=>{
 const c=cabinetPreset('dining-stepped'),r=calculateCabinet(c);
 assert.equal(c.compartments.length,3);
 assert.equal(r.glassParts.length,4);
 assert.equal(r.panels.filter(p=>p.panelId.includes('/loft/door-')).length,4);
 assert.equal(r.panels.filter(p=>p.panelId.endsWith('/face')).length,4);
 assert.ok(r.purchased.some(i=>i.id==='cabinet/upper-mounting/rail'));
 assert.equal(r.purchased.filter(i=>i.label==='LED driver').length,1);
 const upperBottom=c.builtIn.baseHeightMm+c.builtIn.upper.gapMm;
 for(const panel of [...r.panels,...r.glassParts]){
  const {min,max}=panelBounds(panel);
  if(panel.panelId.startsWith('cabinet/upper-')){
   assert.ok(min[1]>=upperBottom-.01);
   const overlay=panel.role==='door'?c.doorGapMm+panel.thicknessMm:0;
   assert.ok(max[2]<=c.builtIn.upper.depthMm+overlay+.01,panel.panelId);
  }
  else assert.ok(max[1]<=850.01);
 }
 const lines=r.boring.find(o=>o.linesMm).linesMm;
 const shifted=calculateCabinet(cabinetPreset('dining-curved')).boring.find(o=>o.linesMm).linesMm;
 assert.deepEqual(shifted.x,lines.x.map(x=>x+380));
 assert.deepEqual(r.overallMm,{width:1800,height:2350,depth:574});
});

test('All new designs save through the project contract, keep unique identifiers and nest sheet parts only',()=>{
 for(const {id} of CABINET_PRESETS){
  const c=cabinetPreset(id),r=calculateCabinet(c);
  const elevation=cabinetFront(c);
  assert.ok(elevation.length>0);
  assert.ok(elevation.every(p=>p.y>=-.01&&p.y+p.h<=c.heightMm+.01),id);
  if(c.legs)assert.ok(elevation.some(p=>p.role==='rod'&&p.y<.01),id);
  if(!c.builtIn&&!c.glassSides&&!c.corniceMm&&!c.arch)continue;
  const snapshot=designSnapshot(id,c);
  const saved=saveInput({operationId:'00000000-0000-4000-8000-000000001201',sourceDraftId:'00000000-0000-4000-8000-000000001202',expectedVersion:0,snapshot});
  assert.deepEqual(saved?.snapshot,snapshot,id);
  for(const list of [[...r.panels,...r.glassParts??[]],r.purchased,r.boring,r.openings]){
   if(list)assert.equal(new Set(list.map(i=>i.id??i.panelId)).size,list.length,id);
  }
  const plan=nestFurniture(c);
  assert.deepEqual(validateNesting(plan,r.panels,c),[],id);
  assert.deepEqual(plan.sheets.flatMap(s=>s.placements.map(p=>p.panelId)).sort(),r.panels.map(p=>p.panelId).sort(),id);
  assert.equal(cabinetReview(c).panels,r.panels.length);
  assert.equal(r.manufacturingApproved,false);
 }
});

test('Framed sides replace the solid pair with eight frame pieces and two purchased panes',()=>{
 const r=calculateCabinet(cabinetPreset('vitrine-framed'));
 assert.equal(r.panels.filter(p=>p.role==='side').length,8);
 assert.equal(r.glassParts.filter(p=>p.role==='side').length,2);
 assert.equal(r.purchased.filter(p=>p.label==='Side glazing').length,2);
 assert.equal(r.overallMm.height,1950);
 assert.equal(r.purchased.find(i=>i.shape==='cornice').positionMm[1]+r.purchased.find(i=>i.shape==='cornice').heightMm/2,1950);
});

test('Supplier profiles appear in the home and shared export meshes',()=>{
 for(const [id,shape,count] of [['arched-shop','arch',2],['dining-curved','round-right',7],['vitrine-framed','cornice',4]]){
  const c=cabinetPreset(id);
  const model=buildExportModel(c,{items:[],compatibility:[]},{name:id});
  const parts=model.parts.filter(p=>p.id.includes('/'+shape+'-'));
  assert.equal(parts.length,count,id);
  for(const part of parts)assert.ok(part.positions.every(Number.isFinite)&&part.triangles.length);
  assert.ok(toCollada(model,{}).includes(parts[0].name));
  const f={id,product:'cabinet:'+id,cabinet:c,x:0,y:0,width:c.widthMm,depth:c.depthMm,elevation:100,rotation:90};
  const boxes=cabinetBoxes(f);
  assert.ok(Math.abs(Math.max(...boxes.map(b=>b.z1))-c.heightMm-100)<.01);
  if(shape==='round-right')assert.equal(furniturePrimitives(f).filter(p=>p.type==='prism').length,7);
 }
});

test('Reject invalid nested data and incompatible features without a partial cut list',()=>{
 const c=cabinetPreset('dining-stepped'),b=c.builtIn,u=b.upper;
 for(const builtIn of [null,0,false,{},[],{...b,extra:true},{...b,liftMm:null},{...b,left:null},{...b,upper:null},
  ...[{gapMm:2400},{depthMm:c.depthMm},{bays:8},{shelves:NaN},{loftMm:2000},{style:'unknown'}].map(p=>({...b,upper:{...u,...p}}))]){
  assert.equal(furnitureInput({...c,builtIn}),null);
  assert.deepEqual(calculateCabinet({...c,builtIn}).panels,[]);
 }
 for(const patch of [{glassSides:true},{corner:{side:'left',returnWidthMm:1250}},{arch:true},{mounting:'wall'},{corniceMm:200}])assert.equal(furnitureInput({...c,...patch}),null);
});

test('Changing upper bays retains independent panel assignments',()=>{
 const c=cabinetPreset('dining-stepped');
 c.panelOverrides={'cabinet/top':{grainAxis:'height'},'cabinet/upper-top':{grainAxis:'width'}};
 c.builtIn.upper.bays=5;
 const r=calculateCabinet(c);
 assert.deepEqual(r.blockingErrors,[]);
 for(const [id,v] of Object.entries(c.panelOverrides))assert.equal(r.panels.find(p=>p.panelId===id).grainAxis,v.grainAxis);
});


test('Every template has two local images and a finish that respects assigned boards',async()=>{
 const used=new Set();
 for(const {id} of CABINET_PRESETS){
  const c=cabinetPreset(id),finish=templateFinish(id);
  used.add(finish);
  assert.deepEqual(c.materialDefaults,finishDefaults(finish));
  const board={boardId:'physical',previewColor:'#ffeeee'};
  assert.deepEqual(finishDefaults(finish,{body:board}).body,board);
  const frames=[];
  for(const variant of ['','-inside']){
   const bytes=readFileSync(new URL('../../public/cabinet-templates/'+id+variant+'.webp',import.meta.url));
   const metadata=await sharp(bytes).metadata();
   assert.deepEqual([metadata.format,metadata.width,metadata.height],['webp',480,360],id);
   frames.push(bytes);
  }
  assert.ok(!frames[0].equals(frames[1]),id);
 }
 assert.equal(used.size,Object.keys(FINISHES).length);
});
