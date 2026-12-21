import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_CABINET} from '../../src/lib/furniture/editor.ts';
import {calculateCabinet} from '../../src/lib/furniture/cabinet.ts';
import {cabinetInterior,validCompartments} from '../../src/lib/furniture/compartments.ts';
import {cabinetPreset} from '../../src/lib/furniture/presets.ts';
import {APPLIANCES} from '../../src/lib/furniture/construction-rules.ts';
import {buildExportModel} from '../../src/lib/furniture/model-export.ts';

// Reference study batch 3 (docs/reference-study/tracker.md): tall pantry and appliance housings.
const S=(id,type,o={})=>({id,heightMm:0,type,shelfCount:0,shelfMode:'fixed',external:false,rodOffsetMm:50,slideClearanceMm:12.7,drawers:[],children:[],...o});
const housing=(sections,extra={},comp={})=>{
 const c={...DEFAULT_CABINET,widthMm:600,heightMm:2280,depthMm:600,skirtingHeightMm:100,doorPosition:'overlay',compartmentMode:'manual',...extra};
 return {...c,compartments:[{id:'main',widthMm:cabinetInterior(c).width,doorCount:1,sections,...comp}]};
};

test('an oven niche gets a placeholder sized to the appliance and sitting on the niche floor',()=>{
 const c=housing([S('low','shelf',{heightMm:800,shelfCount:1}),S('oven','open',{heightMm:600,openFront:true,appliance:'oven'}),S('top','shelf',{shelfCount:1})]);
 const r=calculateCabinet(c);
 assert.deepEqual(r.blockingErrors,[]);
 const [oven]=r.appliances;
 assert.equal(oven.kind,'oven');
 const inner=cabinetInterior(c),floor=inner.y+800+c.bodyThicknessMm;
 assert.ok(Math.abs(oven.positionMm[1]-oven.sizeMm[1]/2-floor)<.01);
 assert.ok(oven.sizeMm[0]<=inner.width+.01);
 assert.ok(r.warnings.some(w=>/air gap behind the oven/.test(w)));
 assert.ok(!r.warnings.some(w=>/door covers/.test(w)),'open front: no covering-door warning');
});

test('an undersized niche blocks with the missing dimension; a covered oven and an oversized niche warn',()=>{
 const small=calculateCabinet(housing([S('low','shelf',{heightMm:1500,shelfCount:2}),S('oven','open',{heightMm:500,openFront:true,appliance:'oven'})]));
 assert.ok(small.blockingErrors.some(e=>/needs 585 mm clear height/.test(e.message)));
 const narrow=calculateCabinet(housing([S('oven','open',{appliance:'microwave'})],{widthMm:500}));
 assert.ok(narrow.blockingErrors.some(e=>/needs 560 mm clear width/.test(e.message)));
 const covered=calculateCabinet(housing([S('low','shelf',{heightMm:800,shelfCount:1}),S('oven','open',{heightMm:600,appliance:'oven'}),S('top','shelf',{shelfCount:1})]));
 assert.ok(covered.warnings.some(w=>/a door covers the built-in oven/.test(w)));
 const big=calculateCabinet(housing([S('oven','open',{appliance:'microwave',openFront:true})],{widthMm:900}));
 assert.ok(big.warnings.some(w=>/Plan filler strips/.test(w)));
});

test('appliance is limited to top-level open sections with a known kind',()=>{
 assert.equal(validCompartments([{id:'a',widthMm:500,doorCount:0,sections:[S('s','shelf',{appliance:'oven'})]}]),false);
 assert.equal(validCompartments([{id:'a',widthMm:500,doorCount:0,sections:[S('s','open',{appliance:'toaster'})]}]),false);
 assert.equal(validCompartments([{id:'a',widthMm:500,doorCount:0,sections:[S('s','open',{appliance:'oven'})]}]),true);
});

test('tall templates: pantry, oven housing and fridge housing match the reference layouts',()=>{
 const pantry=calculateCabinet(cabinetPreset('tall-pantry'));
 assert.deepEqual(pantry.blockingErrors,[]);
 assert.equal(pantry.panels.filter(p=>p.label.startsWith('Drawer face')).length,3);
 const oven=calculateCabinet(cabinetPreset('tall-appliance-housing'));
 assert.deepEqual(oven.blockingErrors,[]);
 assert.equal(oven.appliances[0].kind,'compact-oven');
 const doors=oven.panels.filter(p=>p.role==='door');
 assert.ok(doors.length&&doors.every(d=>d.pose.positionMm[1]-d.heightMm/2>oven.appliances[0].positionMm[1]),'doors only above the open niche');
 const fridge=calculateCabinet(cabinetPreset('tall-fridge-housing'));
 assert.deepEqual(fridge.blockingErrors,[]);
 assert.equal(fridge.appliances[0].kind,'fridge-freezer');
 const leaves=fridge.panels.filter(p=>p.role==='door').sort((a,b)=>a.heightMm-b.heightMm);
 assert.equal(leaves.length,2,'appliance door plus top storage door');
 assert.ok(leaves[1].heightMm>=APPLIANCES['fridge-freezer'].body.h-20);
 assert.ok(fridge.purchased.some(i=>i.label==='Plinth ventilation grille'));
 assert.ok(buildExportModel(cabinetPreset('tall-fridge-housing'),{items:[],compatibility:[]},{name:'f'}).parts.some(p=>/appliance/.test(p.id)),'exported');
});
