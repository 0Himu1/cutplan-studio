'use client';
import dynamic from 'next/dynamic';
import { emptyHome } from '@/lib/home/model';
import { validKitchen,type Kitchen } from '@/lib/home/kitchen';
import {useState} from 'react';
import {Search,ZoomIn,ArrowLeft,Check} from 'lucide-react';
import {EditorDialog} from './editor-dialog';
import {TemplateImage} from './template-image';
import {FINISHES,finishDefaults,templateFinish} from '@/lib/furniture/template-finishes';
import type {CabinetInput} from '@/lib/furniture/cabinet';
import {CABINET_PRESETS,cabinetPreset,type CabinetPreset,type PresetRoom} from '@/lib/furniture/presets';
import {formatMeasurement} from '@/lib/measurement';
import {useMeasurementUnit} from '@/components/measurement/unit-provider';
import {ConfigSwitch as Toggle} from '@/components/ui/config-fields';

const KitchenEditor=dynamic(()=>import('../home/kitchen-editor').then(m=>m.KitchenEditor),{ssr:false});
const ROOMS:[PresetRoom,string][]=[['bedroom','Bedroom'],['drawing','Living room'],['dining','Dining'],['study','Study'],['kitchen','Kitchen'],['bathroom','Bathroom'],['hall','Hallway']];

const roomName=(id:PresetRoom)=>ROOMS.find(([value])=>value===id)![1];
const featured=['dining-curved','wardrobe-lit-glass','kitchen-stepped','tv-bridge','study-bridge','vitrine-framed','dressing-mirror-wall','entry-arch'];
const library=[...CABINET_PRESETS].sort((a,b)=>(featured.indexOf(a.id)+1||100)-(featured.indexOf(b.id)+1||100));
const terms=(p:CabinetPreset)=>[
 p.label,p.description,p.id.replaceAll('-',' '),...p.rooms.map(roomName),FINISHES[templateFinish(p.id)][0],
 p.id.includes('wardrobe')?'closet almirah wardrobe wordrove':'',
 /crockery|dining-|showcase|sideboard/.test(p.id)?'dinner wagon dining storage':'',
 p.id.startsWith('tv-')?'entertainment media television':'',
 p.id.includes('vanity')?'wash basin bathroom':'',
 p.mounting==='wall'?'floating wall hung':'floor standing',
].join(' ').toLowerCase();

export function templateInput(preset:CabinetPreset,current:CabinetInput,keepSize:boolean):CabinetInput{
 const next=cabinetPreset(preset.id,keepSize?{widthMm:current.widthMm,heightMm:current.heightMm,depthMm:current.depthMm}:{});
 return {...next,materialDefaults:finishDefaults(templateFinish(preset.id),current.materialDefaults)};
}

function Palette({preset}:{preset:CabinetPreset}){
 const [name,body,front]=FINISHES[templateFinish(preset.id)];
 return <span className="cad-template-finish"><span aria-hidden="true" style={{background:body}}/><span aria-hidden="true" style={{background:front}}/>{name}</span>;
}

export function TemplatePicker({current,customised,onPick,onClose}:{current:CabinetInput;customised:boolean;onPick:(input:CabinetInput)=>void;onClose:()=>void}){
 const {unit}=useMeasurementUnit(),fmt=(mm:number)=>formatMeasurement(mm,unit);
 const [draft,setDraft]=useState<Kitchen[]|null>(null),[draftId,setDraftId]=useState<string|undefined>(),[notice,setNotice]=useState('');
 const openKitchen=()=>{
   try{
     const saved=JSON.parse(localStorage.getItem('cutplan.kitchen-drafts.v1')??'[]');
     if(!Array.isArray(saved)||!saved.every(validKitchen))throw Error();
     setDraft(saved);setDraftId(saved[0]?.id);
   }catch{setNotice('Kitchen drafts could not be read on this browser.');}
 };
 const [keepSize,setKeepSize]=useState(false),[search,setSearch]=useState(''),[filter,setFilter]=useState('');
 const [inside,setInside]=useState(false),[preview,setPreview]=useState<CabinetPreset|null>(null);
 const tokens=search.toLowerCase().trim().split(/\s+/);
 const results=library.filter(p=>(!filter||p.rooms.some(room=>room===filter))&&tokens.every(word=>terms(p).includes(word)));
 const sizes=(p:CabinetInput|CabinetPreset)=>{
  const values=[p.widthMm,p.heightMm,p.depthMm].map(fmt);
  if(unit==='in'||unit==='ft')return values.join(' × ');
  return values.map((value,i)=>i===2?value:value.split(' ')[0]).join(' × ');
 };
 const applied=(p:CabinetPreset)=>keepSize?templateInput(p,current,true):p;
 const choose=(p:CabinetPreset)=>onPick(templateInput(p,current,keepSize));
 const view=<div className="cad-template-views" role="group" aria-label="Template view">
  <button type="button" aria-pressed={!inside} onClick={()=>setInside(false)}>Exterior</button>
  <button type="button" aria-pressed={inside} onClick={()=>setInside(true)}>Inside</button>
 </div>;
 return <EditorDialog title="Cabinet templates" onClose={onClose}>
  {draft&&<KitchenEditor key={draftId??'new'} standalone home={{...emptyHome(),kitchens:draft}} initialId={draftId}
   onSwitch={setDraftId} onClose={()=>setDraft(null)} onApply={items=>{
     try{localStorage.setItem('cutplan.kitchen-drafts.v1',JSON.stringify(items));setDraft(null);setNotice('Kitchen draft saved on this browser. Load it in Home under Kitchen → Templates.');}
     catch{window.alert('Unable to save the draft. Check browser storage.');}
   }}/>}
  <section className="cad-templates">
   <div className="cad-template-tools">
    <div className="cad-template-search"><Search size={16} aria-hidden="true"/><input aria-label="Find a template" type="search" placeholder="Search wardrobes, TV units, finishes…" value={search} onChange={e=>setSearch(e.target.value)}/></div>
    <select aria-label="Room" value={filter} onChange={e=>setFilter(e.target.value)}><option value="">All rooms</option>{ROOMS.map(([id,title])=><option key={id} value={id}>{title}</option>)}</select>
    {view}
   </div>
   <div className="cad-template-options">
    {filter==='kitchen'&&<button type="button" className="cad-primary" onClick={openKitchen}>Kitchen studio</button>}
    {notice&&<small>{notice}</small>}
    <span role="status">{results.length} {results.length===1?'template':'templates'} · W × H × D</span>
    <Toggle label={'Keep my size '+sizes(current)} checked={keepSize} onChange={setKeepSize}/>
   </div>
   {keepSize&&<p className="cad-template-notice">Each card shows the closest available size. Images show default proportions.</p>}
   <div className="cad-template-scroll" key={search+'-'+filter}>
    {!results.length&&<div className="cad-template-empty"><strong>No matching cabinets</strong><button type="button" onClick={()=>{setSearch('');setFilter('');}}>Clear search and filters</button></div>}
    <ul className="cad-template-grid">{results.map(p=><li key={p.id}>
     <button type="button" className="cad-template" onClick={()=>choose(p)} title={p.description}>
      <TemplateImage id={p.id} inside={inside}/>
      <span className="cad-template-title">{p.label}</span>
      <span className="cad-template-size">{sizes(applied(p))}</span>
      <Palette preset={p}/>
     </button>
     <button type="button" className="cad-template-zoom" aria-label={'Preview '+p.label} onClick={()=>setPreview(p)}><ZoomIn size={18}/></button>
    </li>)}</ul>
   </div>
   <p className="cad-template-notice">{customised?'Choosing a template replaces the draft layout. Cancel in Dimensions restores the previous design.':'Pick a cabinet to edit. Use the magnifier for a larger image and size limits.'} Selected boards take priority over preview colours.</p>
   {preview&&<EditorDialog title={preview.label} onClose={()=>setPreview(null)}>
    <div className="cad-template-detail">
     <TemplateImage id={preview.id} inside={inside}/>
     <div>{view}<Palette preset={preview}/></div>
     <p>{preview.description}</p>
     <strong>{sizes(applied(preview))}</strong>
     <dl>{(['widthMm','heightMm','depthMm'] as const).map((key,i)=><div key={key}><dt>{['Width','Height','Depth'][i]}</dt><dd>{preview.limits[key].map(fmt).join(' – ')}</dd></div>)}</dl>
     <div><button type="button" onClick={()=>setPreview(null)}><ArrowLeft size={15}/>Back</button><button type="button" className="cad-primary" onClick={()=>choose(preview)}><Check size={15}/>Use template</button></div>
    </div>
   </EditorDialog>}
  </section>
 </EditorDialog>;
}
