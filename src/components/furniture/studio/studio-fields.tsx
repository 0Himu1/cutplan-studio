'use client';
import {useState,type KeyboardEvent} from 'react';
import {Minus,Plus} from 'lucide-react';
import {UNIT_SHORT,isImperial,lengthText,parseLength} from '@/lib/measurement';
import {useMeasurementUnit} from '@/components/measurement/unit-provider';
import styles from './cabinet-studio.module.css';

/** A length typed in the chosen unit. Enter or leaving the field applies it; Escape restores it; arrows step it. */
export function LengthField({label,short,mm,mixed=false,disabled,autoFocus,onCommit,onDone}:{label:string;short?:string;mm:number;mixed?:boolean;disabled?:boolean;autoFocus?:boolean;onCommit:(mm:number)=>void;onDone?:()=>void}){
  const {unit}=useMeasurementUnit(),[draft,setDraft]=useState<string|null>(null),shown=mixed?'':lengthText(mm,unit),bad=draft!==null&&!(parseLength(draft,unit)>0);
  function apply(){
    if(draft!==null&&draft.trim()!==''&&draft!==shown){const value=parseLength(draft,unit);if(value>0)onCommit(value);}
    setDraft(null);onDone?.();
  }
  function keys(event:KeyboardEvent<HTMLInputElement>){
    if(event.key==='Enter'){event.preventDefault();apply();}
    else if(event.key==='Escape'){event.stopPropagation();setDraft(null);onDone?.();}
    else if(event.key==='ArrowUp'||event.key==='ArrowDown'){
      event.preventDefault();const base=draft===null?mm:parseLength(draft,unit),step=(isImperial(unit)?25.4:10)*(event.key==='ArrowUp'?1:-1);
      if(base+step>0){setDraft(null);onCommit(Math.round((base+step)*1000)/1000);}
    }
  }
  return <label className={styles.field}>{short&&<span aria-hidden="true">{short}</span>}<input aria-label={`${label} (${UNIT_SHORT[unit]})`} type="text" inputMode="decimal" autoComplete="off" spellCheck={false} autoFocus={autoFocus} disabled={disabled} aria-invalid={bad||undefined}
    placeholder={mixed?'mixed':undefined} value={draft??shown} style={{width:`${Math.max(4,(draft??shown).length+1.5)}ch`}} onFocus={event=>event.target.select()} onChange={event=>setDraft(event.target.value)} onKeyDown={keys} onBlur={()=>{if(draft!==null||onDone)apply();}}/><span className={styles.unit} aria-hidden="true">{UNIT_SHORT[unit]}</span></label>;
}
export function Stepper({label,value,mixed,min=1,max,disabled,onChange}:{label:string;value:number;mixed?:boolean;min?:number;max:number;disabled?:boolean;onChange:(value:number)=>void}){
  return <div className={styles.stepper} role="group" aria-label={label}><button type="button" aria-label={`Fewer: ${label}`} disabled={disabled||value<=min} onClick={()=>onChange(value-1)}><Minus size={15}/></button><output aria-live="polite">{mixed?'–':value}</output><button type="button" aria-label={`More: ${label}`} disabled={disabled||value>=max} onClick={()=>onChange(value+1)}><Plus size={15}/></button></div>;
}

const line={fill:'none',stroke:'currentColor',strokeWidth:1.6,strokeLinecap:'round',strokeLinejoin:'round'} as const;
/** Part icons drawn for CutPlan: a carcass outline with the part inside it. */
export const PartIcon={
  drawer:()=><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" {...line}><rect x="4" y="3" width="16" height="18" rx="1"/><path d="M4 12h16M10 16.5h4M10 7.5h4"/></svg>,
  shelf:()=><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" {...line}><path d="M4 3v18M20 3v18M4 9.5h16M4 15h16"/></svg>,
  rack:()=><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" {...line}><path d="M3 20h18v-3M5 13.5c2 0 3-1 3.6-2.6 1.2 2.3 3.4 3 6.4 3.3 2.5.3 4 1 4 3.3H5z"/></svg>,
  rail:()=><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" {...line}><path d="M3 5h18M12 5v2.5M12 7.5c-1 1-7 4.5-7 6h14c0-1.5-6-5-7-6zM7 13.5V20h10v-6.5"/></svg>,
  hinged:()=><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" {...line}><path d="M6 21V3h12v18M4 21h16M6 3l7 3v18l-7-3M10.5 14v1.5"/></svg>,
  sliding:()=><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" {...line}><path d="M3 3h18M3 21h18M4 3v18h9V3M11 6.5h9v11h-9M14.5 12h3.5M16.5 10.3l1.7 1.7-1.7 1.7"/></svg>,
  knob:()=><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" {...line}><rect x="5" y="3" width="14" height="18" rx="1"/><circle cx="15" cy="12.5" r="1.7"/></svg>,
  bar:()=><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" {...line}><rect x="5" y="3" width="14" height="18" rx="1"/><path d="M15.5 8.5v7" strokeWidth={2.6}/></svg>,
  profile:()=><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" {...line}><rect x="5" y="3" width="14" height="18" rx="1"/><path d="M17.4 3.5v17" strokeWidth={2.6}/></svg>,
  push:()=><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" {...line}><rect x="5" y="3" width="14" height="18" rx="1"/><path d="M9 12h6.5M13 9.5l2.5 2.5-2.5 2.5"/></svg>,
  pillows:()=><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" {...line}><path d="M3.5 7c5.5-1.6 11.5-1.6 17 0-1 3-1 7 0 10-5.5 1.6-11.5 1.6-17 0 1-3 1-7 0-10z"/></svg>,
  folded:()=><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" {...line}><path d="M4 5h14a2 2 0 0 1 0 4.5H4zM4 9.5h14a2 2 0 0 1 0 4.5H4zM4 14h14a2 2 0 0 1 0 4.5H4z"/></svg>,
  none:()=><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" {...line}><rect x="5" y="3" width="14" height="18" rx="1"/></svg>,
  upright:()=><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" {...line}><rect x="4" y="3" width="16" height="18" rx="1"/><path d="M11 3v18M13 3v18"/></svg>,
};
