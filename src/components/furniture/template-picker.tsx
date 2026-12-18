'use client';
import {useState} from 'react';
import {ArrowLeft} from 'lucide-react';
import type {CabinetInput} from '@/lib/furniture/cabinet';
import {CABINET_PRESETS,cabinetPreset,type CabinetPreset,type PresetRoom} from '@/lib/furniture/presets';
import {formatMeasurement} from '@/lib/measurement';
import {useMeasurementUnit} from '@/components/measurement/unit-provider';
import {ConfigSwitch as Toggle} from '@/components/ui/config-fields';

const ROOMS:[PresetRoom,string][]=[['bedroom','Bedroom'],['drawing','Living room'],['dining','Dining'],['study','Study']];

/** Builds a template as the new draft. Board choices carry over; per-panel overrides do not, because panel ids change. */
export function templateInput(preset:CabinetPreset,current:CabinetInput,keepSize:boolean):CabinetInput{
 const next=cabinetPreset(preset.id,keepSize?{widthMm:current.widthMm,heightMm:current.heightMm,depthMm:current.depthMm}:{}) as CabinetInput;
 return current.materialDefaults?{...next,materialDefaults:current.materialDefaults}:next;
}

/** Template list inside the dimensions panel. Picking only changes the draft: Cancel restores the previous design. */
export function TemplatePicker({current,customised,onPick,onClose}:{current:CabinetInput;customised:boolean;onPick:(input:CabinetInput)=>void;onClose:()=>void}){
 const {unit}=useMeasurementUnit(),fmt=(mm:number)=>formatMeasurement(mm,unit);
 const [keepSize,setKeepSize]=useState(false);
 return <section className="cad-templates" aria-label="Cabinet templates">
  <div className="flex items-center justify-between gap-2"><button type="button" className="cad-issue-action" onClick={onClose}><ArrowLeft size={12} aria-hidden="true"/>Back to the form</button></div>
  <h3 className="cad-section-title mt-3">Start from a template</h3>
  <p className="cad-help">{customised?'A template replaces the current layout. Cancel in the form restores your design.':'Pick a starting point, then adjust sizes, sections and doors.'}</p>
  <Toggle label={`Keep my size ${fmt(current.widthMm)} × ${fmt(current.heightMm)} × ${fmt(current.depthMm)}`} checked={keepSize} onChange={setKeepSize}/>
  {keepSize&&<p className="cad-field-hint">Sizes outside a template’s range are moved to its nearest limit.</p>}
  {ROOMS.map(([room,title])=>{const items=CABINET_PRESETS.filter(preset=>preset.rooms[0]===room);return items.length?<div key={room} className="mt-4">
   <h4 className="text-xs font-semibold text-muted">{title}</h4>
   <ul className="mt-2 grid gap-2">{items.map(preset=><li key={preset.id}><button type="button" className="cad-template" onClick={()=>onPick(templateInput(preset,current,keepSize))}>
    <span className="cad-template-title">{preset.label}</span>
    <span className="cad-template-size">{fmt(preset.widthMm)} × {fmt(preset.heightMm)} × {fmt(preset.depthMm)}{preset.mounting==='wall'?' · wall-hung':''}</span>
    <span className="cad-template-text">{preset.description}</span>
   </button></li>)}</ul>
  </div>:null;})}
 </section>;
}
