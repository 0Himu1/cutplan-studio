import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {CABINET_PRESETS,cabinetPreset} from '../../src/lib/furniture/presets.ts';
import {defaultFurniture,furnitureInput} from '../../src/lib/furniture/families.ts';
import {furnitureSnapshot} from '../../src/lib/projects/contracts.ts';
import * as A from '../../src/lib/furniture/cabinet-actions.ts';

const directory=new URL('../../supabase/migrations/',import.meta.url);
async function database(){
  const db=new PGlite();
  await db.exec('create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text);create function auth.uid() returns uuid language sql stable as $$select null::uuid$$;');
  for(const file of (await readdir(directory)).filter(name=>name.endsWith('.sql')).sort())await db.exec(await readFile(new URL(file,directory),'utf8'));
  return db;
}
test('account saves accept every template and click-built designs, and reject malformed options',async()=>{
  const db=await database();
  const valid=async(input,change)=>{const snapshot=structuredClone(furnitureSnapshot('Test',input));change?.(snapshot.cabinet);return (await db.query('select public.cutplan_valid_project_snapshot($1::jsonb) v',[JSON.stringify(snapshot)])).rows[0].v;};
  for(const family of ['cabinet','shoe_rack','bookshelf','table'])assert.equal(await valid(defaultFurniture(family)),true,family);
  for(const preset of CABINET_PRESETS)assert.equal(await valid(furnitureInput(cabinetPreset(preset.id))),true,preset.id);

  let input=A.starterCabinet(furnitureInput(defaultFurniture('cabinet')));
  for(const tool of ['rack','drawer','shelf','rail']){const spaces=A.cabinetSpaces(input),result=A.placePart(input,{tool,spaceId:spaces.at(-1).id});assert.equal(result.ok,true,result.reason);input=result.input;}
  input=A.setContents(input,[{kind:'rail',path:A.cabinetSpaces(input).find(s=>s.rail).path}],'clothes').input;
  assert.equal(await valid({...input,drawings:{cutsMm:[300,900],planMm:1200,sheet:{front:[10,20]},isoSide:'right'}}),true);

  const section=cabinet=>cabinet.compartments[0].sections[0],bad=[
    c=>{c.unknown=1;},c=>{c.compartments[0].doorType='carved';},c=>{c.compartments[0].extra=true;},c=>{delete c.compartments[0].widthMm;},
    c=>{section(c).lit='yes';},c=>{section(c).rack={frontMm:50};},c=>{section(c).contents='gold';},c=>{section(c).heightMm='tall';},c=>{c.handleType=5;},
    c=>{c.fixingNotes='a\u0007b';},c=>{c.legs={section:'square'};},c=>{c.builtIn={baseHeightMm:800,upper:{}};},c=>{c.drawings={cutsMm:'all'};},c=>{c.drawings={sheet:{front:[1]}};},c=>{c.drawings={isoSide:'top'};},
    c=>{c.panelOverrides={'cabinet/../x':{}};},c=>{c.compartments=[];},
  ];
  for(const change of bad)assert.equal(await valid(input,change),false,String(change));
  for(const role of ['anon','authenticated'])for(const name of ['cutplan_valid_project_snapshot(jsonb)','cutplan_valid_cabinet_options(jsonb)','cutplan_valid_panel_overrides(jsonb)'])
    assert.equal((await db.query('select has_function_privilege($1,$2,$3) v',[role,'public.'+name,'execute'])).rows[0].v,false,role+' '+name);
  await db.close();
});
