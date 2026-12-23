'use client';
import {useMemo,useState,type ComponentProps,type KeyboardEvent} from 'react';
import {Plus,X} from 'lucide-react';
import {MAX_CUTS,cutLetter,fitCut,planDrawing,planHeight,sectionCuts,sectionDrawing,withDrawings,type Bay,type Shape} from '@/lib/furniture/drawings';
import type {Calculation,CabinetInput} from '@/lib/furniture/cabinet';
import type {ContentItem} from '@/lib/furniture/contents';
import type {DesignWarning} from '@/lib/furniture/design-warnings';
import {useMeasurementUnit} from '@/components/measurement/unit-provider';
import {formatMeasurement} from '@/lib/measurement';
import {DrawingFrame,ownMenu,type Frame} from './drawing-frame';
import {LengthField} from './studio-fields';
import {StudioFront} from './studio-front';
import styles from './cabinet-studio.module.css';

type Props=Omit<ComponentProps<typeof StudioFront>,'doors'>&{bays:Bay[];hasDoors:boolean;disabled:boolean;warnings:DesignWarning[];onCommit:(input:CabinetInput)=>void;onShow:(warning:DesignWarning)=>void;onFix:(warning:DesignWarning)=>void;onClose:()=>void};

type ViewProps=Omit<ComponentProps<typeof DrawingFrame>,'drawing'>&{input:CabinetInput;calculation:Calculation;at:number};
function SectionFrame({input,calculation,contents,at,index,...frame}:ViewProps&{index:number;contents:ContentItem[]}){
  return <DrawingFrame {...frame} drawing={useMemo(()=>sectionDrawing(input,calculation,at,index,contents),[input,calculation,at,index,contents])}/>;
}
function PlanFrame({input,calculation,at,...frame}:ViewProps){
  return <DrawingFrame {...frame} drawing={useMemo(()=>planDrawing(input,calculation,at),[input,calculation,at])}/>;
}

/** Front, section, plan and warnings, always showing the current design. Cuts and plan height are saved with it. */
export function StudioDrawings({bays,hasDoors,disabled,warnings,onCommit,onShow,onFix,onClose,...front}:Props){
  const {input,calculation,marks,placing,parts,onSelect,onHover,onContext}=front,{unit}=useMeasurementUnit(),show=(mm:number)=>formatMeasurement(Math.round(mm*10)/10,unit);
  const [closed,setClosed]=useState(false),[chosen,setChosen]=useState(0),[drag,setDrag]=useState<{index:number;x:number}|null>(null),[adding,setAdding]=useState<number|null>(null);
  const saved=sectionCuts(input,bays);
  const cuts=saved.map((x,i)=>drag?.index===i?drag.x:x),active=Math.min(chosen,cuts.length-1),at=adding??cuts[active],index=adding===null?active:cuts.length;
  const height=planHeight(input);
  const fit=(x:number)=>fitCut(bays,x,input.widthMm),save=(cutsMm:number[])=>onCommit(withDrawings(input,{cutsMm}));
  function place(x:number){save([...saved,fit(x)]);setChosen(saved.length);setAdding(null);}
  function settle(){if(drag&&drag.x!==saved[drag.index])save(cuts);setDrag(null);}
  /** Arrow keys move by 10 mm, or 100 mm with Shift, and cross uprights. */
  const step=(event:KeyboardEvent,x:number)=>{
    const direction=event.key==='ArrowRight'||event.key==='ArrowUp'?1:event.key==='ArrowLeft'||event.key==='ArrowDown'?-1:0;if(!direction)return null;
    event.preventDefault();const by=direction*(event.shiftKey?100:10),next=fit(x+by);
    if((next-x)*direction>0)return next;
    const beyond=bays.map(bay=>direction>0?bay.x+5:bay.x+bay.widthMm-5).filter(edge=>(edge-x)*direction>0).sort((a,b)=>(a-b)*direction)[0];return beyond===undefined?x:fit(beyond);
  };
  const pick=(shape:Shape)=>{
    const id=shape.panelId;if(!id)return {};
    const part=parts.get(id),state={'data-selected':marks.selected.has(id)||undefined,'data-hover':marks.hover.has(id)||undefined};
    return part&&part.kind!=='carcass'&&!placing?{...state,'data-pick':true,onClick:(event:{shiftKey:boolean})=>onSelect(id,event.shiftKey),onPointerEnter:()=>onHover(id),onPointerLeave:()=>onHover(''),onContextMenu:ownMenu(point=>onContext(id,point))}:state;
  };
  const marker=(frame:Frame,x:number,i:number)=>{const px=frame.x(x),low=frame.height-15,letter=cutLetter(i);
    return <g key={i} className={styles.cutline} data-active={i===index||undefined} data-moving={drag?.index===i||undefined} role="slider" tabIndex={disabled?-1:0} aria-label={`Section ${letter} position`} aria-disabled={disabled||undefined} aria-valuemin={0} aria-valuemax={Math.round(input.widthMm)} aria-valuenow={Math.round(x)} aria-valuetext={`${show(x)} from the left`}
      onFocus={()=>setChosen(i)} onPointerDown={event=>{if(disabled||event.button!==0)return;event.currentTarget.setPointerCapture(event.pointerId);setChosen(i);setDrag({index:i,x});}}
      onPointerMove={event=>{if(drag?.index===i)setDrag({index:i,x:fit(frame.at(event)[0])});}} onPointerUp={settle} onPointerCancel={()=>setDrag(null)}
      onKeyDown={event=>{if(disabled)return;if(event.key==='Escape'&&drag){event.preventDefault();setDrag(null);return;}const next=step(event,x);if(next!==null)setDrag({index:i,x:next});}} onKeyUp={event=>{if(event.key.startsWith('Arrow'))settle();}} onBlur={settle}>
      <title>{`Section ${letter}, ${show(x)} from the left. Drag to move.`}</title>
      <path className={styles.grip} d={`M${px} ${frame.y(20)}V${low}`}/><path d={`M${px} ${frame.y(20)}V${low-10}`}/><path className={styles.look} d={`M${px-14} ${low}L${px} ${low-12}V${low+12}Z`}/><circle cx={px} cy={low} r={9}/><text x={px} y={low+3.5}>{letter}</text>
    </g>;};
  const located=warnings.filter(w=>w.target),general=warnings.filter(w=>!w.target);
  return <aside className={styles.side} aria-label="Drawings">
    <header className={styles.sidehead}><h2>Drawings</h2><button type="button" onClick={onClose}>Back to 3D</button></header>
    <section className={styles.sheet} aria-label="Front"><header><h2>Front view</h2>{hasDoors&&<div role="group" aria-label="Front view doors"><button type="button" aria-pressed={!closed} onClick={()=>setClosed(false)}>Inside</button><button type="button" aria-pressed={closed} onClick={()=>setClosed(true)}>With doors</button></div>}</header>
      <StudioFront {...front} doors={closed&&!placing}/></section>
    <section className={styles.sheet} aria-label="Section"><header><h2>Section</h2><div role="group" aria-label="Section cuts">
      {cuts.map((_,i)=><button key={i} type="button" aria-label={`Section ${cutLetter(i)}`} aria-pressed={adding===null&&i===active} onClick={()=>{setAdding(null);setChosen(i);}}>{cutLetter(i)}</button>)}
      {adding===null&&cuts.length<MAX_CUTS&&<button type="button" aria-label="Add a section" title="Add a section" disabled={disabled} onClick={()=>setAdding(fit(bays.at(-1)?bays.at(-1)!.x+bays.at(-1)!.widthMm*.65:input.widthMm*.65))}><Plus size={14}/></button>}
      {adding===null&&cuts.length>1&&<button type="button" aria-label={`Remove section ${cutLetter(active)}`} title={`Remove section ${cutLetter(active)}`} disabled={disabled} onClick={()=>{save(saved.filter((_,i)=>i!==active));setChosen(Math.max(0,active-1));}}><X size={14}/></button>}
    </div><small>{show(at)} from left</small></header>
      <SectionFrame contents={front.contents} input={input} calculation={calculation} at={at} index={index} label={`Section ${cutLetter(index)}, cut ${show(at)} from the left`} shape={pick}/></section>
    <section className={`${styles.sheet} ${styles.wide}`} aria-label="Plan"><header><h2>Plan</h2><LengthField label="Plan height" short="Cut at" mm={height} disabled={disabled} onCommit={planMm=>onCommit(withDrawings(input,{planMm:Math.min(planMm,input.heightMm)}))}/>{adding!==null&&<small role="status">Click to place section {cutLetter(cuts.length)}</small>}</header>
      <PlanFrame input={input} calculation={calculation} at={height} role="group" foot={26} label={`Plan, cut ${show(height)} above the floor`} shape={pick}>
        {(frame:Frame)=><>{cuts.map((x,i)=>marker(frame,x,i))}
          {adding!==null&&<g className={styles.cutline} data-active data-moving><path d={`M${frame.x(adding)} ${frame.y(20)}V${frame.height-6}`}/>
            <rect className={styles.catcher} x={0} y={0} width={frame.width} height={frame.height} role="button" tabIndex={0} ref={element=>element?.focus()} aria-label={`Place section ${cutLetter(cuts.length)}, ${show(adding)} from the left. Arrow keys move it, Enter places it, Escape cancels.`}
              onPointerMove={event=>setAdding(fit(frame.at(event)[0]))} onClick={event=>place(frame.at(event)[0])} onKeyDown={event=>{if(event.key==='Escape'){event.preventDefault();setAdding(null);}else if(event.key==='Enter'||event.key===' '){event.preventDefault();place(adding);}else{const next=step(event,adding);if(next!==null)setAdding(next);}}}/></g>}</>}
      </PlanFrame></section>
    <section className={`${styles.warnings} ${styles.wide}`} aria-label="Warnings"><h2>Warnings{located.length>0&&<span>{located.length}</span>}</h2>
      {!located.length&&<p className={styles.clear}>No problems found in this layout.</p>}
      <ul>{located.map(w=><li key={w.id}>{w.bay&&<strong>{w.bay}</strong>}<p>{w.text}</p><div><button type="button" onClick={()=>onShow(w)}>Show</button>{w.fix&&<button type="button" disabled={disabled} onClick={()=>onFix(w)}>{w.fix.label}</button>}</div></li>)}</ul>
      {general.length>0&&<details><summary>General notes ({general.length})</summary><ul>{general.map(w=><li key={w.id}><p>{w.text}</p></li>)}</ul></details>}
    </section>
  </aside>;
}
