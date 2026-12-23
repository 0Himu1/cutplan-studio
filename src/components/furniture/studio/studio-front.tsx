'use client';
import {useMemo,useRef,type PointerEvent} from 'react';
import type {Calculation,CabinetInput} from '@/lib/furniture/cabinet';
import type {Part,Space} from '@/lib/furniture/cabinet-actions';
import {panelBounds} from '@/lib/furniture/editor';
import type {Aim,Marks} from '@/components/three/studio-scene';
import {useMeasurementUnit} from '@/components/measurement/unit-provider';
import {formatMeasurement} from '@/lib/measurement';
import type {Ghost} from './studio-viewport';
import styles from './cabinet-studio.module.css';

type Props={input:CabinetInput;calculation:Calculation;spaces:Space[];parts:Map<string,Part>;marks:Marks;ghost:Ghost;placing:string|null;doors:boolean;
  onAim:(aim:Aim)=>void;onPlace:(aim:Aim)=>void;onSelect:(id:string,additive:boolean)=>void;onHover:(id:string)=>void;onContext:(id:string,at:{x:number;y:number})=>void};

/** Live front elevation. It shares its spaces and parts with the 3D view, and is the keyboard route to both. */
export function StudioFront({input,calculation,spaces,parts,marks,ghost,placing,doors,onAim,onPlace,onSelect,onHover,onContext}:Props){
  const svg=useRef<SVGSVGElement>(null),{unit}=useMeasurementUnit(),{widthMm:w,heightMm:h}=input,pad=Math.max(w,h)*.05;
  const boards=useMemo(()=>[...calculation.panels,...calculation.glassParts??[]].filter(p=>p.role!=='back'&&(doors||p.role!=='door')).map(p=>({p,b:panelBounds(p)})).sort((a,b)=>a.b.max[2]-b.b.max[2]),[calculation,doors]);
  // One Tab stop per part: its front-most board. The rest stay clickable.
  const stops=useMemo(()=>new Set(new Map(boards.flatMap(({p})=>{const part=parts.get(p.panelId);return part?[[part.id,p.panelId] as const]:[];})).values()),[boards,parts]);
  const box=(b:{min:number[];max:number[]})=>({x:b.min[0],y:h-b.max[1],width:Math.max(1,b.max[0]-b.min[0]),height:Math.max(1,b.max[1]-b.min[1])});
  function at(event:PointerEvent,space:Space):Aim{
    const matrix=svg.current?.getScreenCTM();if(!matrix)return null;
    const p=new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse());return {space,x:p.x,y:h-p.y};
  }
  const centre=(space:Space):Aim=>({space,x:space.x+space.widthMm/2,y:space.y+space.heightMm/2});
  return <svg ref={svg} className={styles.front} viewBox={`${-pad} ${-pad} ${w+2*pad} ${h+2*pad}`} role="group" aria-label={`Front view, ${formatMeasurement(w,unit)} wide by ${formatMeasurement(h,unit)} high`} onPointerLeave={()=>{onAim(null);onHover('');}}>
    {boards.map(({p,b})=>{const part=parts.get(p.panelId),pick=!placing&&part&&part.kind!=='carcass';
      return <rect key={p.panelId} {...box(b)} className={styles.board} data-selected={marks.selected.has(p.panelId)||undefined} data-hover={marks.hover.has(p.panelId)||undefined} data-glass={calculation.glassParts?.includes(p)||undefined}
        data-pick={pick||undefined} {...(pick&&stops.has(p.panelId)?{role:'button',tabIndex:0,'aria-label':`Select ${part.kind==='door'?p.label:`${part.label.toLowerCase()}: ${p.label}`}`,'aria-pressed':marks.selected.has(p.panelId)}:{})}
        {...(pick?{onContextMenu:event=>{event.preventDefault();event.stopPropagation();onContext(p.panelId,{x:event.clientX,y:event.clientY});},onClick:event=>onSelect(p.panelId,event.shiftKey||event.ctrlKey||event.metaKey),onPointerEnter:()=>onHover(p.panelId),onKeyDown:event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();onSelect(p.panelId,event.shiftKey);}}}:{})}/>;})}
    {doors&&boards.map(({p,b})=>{if(p.role!=='door'||p.doorKind)return null;
      const left=p.hingeSide?p.hingeSide==='left':p.pose.positionMm[0]<=w/2,hinge=left?b.min[0]:b.max[0],edge=left?b.max[0]:b.min[0];
      return <polyline key={'swing:'+p.panelId} className={styles.swing} points={`${hinge},${h-b.max[1]} ${edge},${h-(b.min[1]+b.max[1])/2} ${hinge},${h-b.min[1]}`}/>;})}
    {!doors&&(calculation.hardware??[]).filter(rod=>rod.axis!=='z').map(rod=>{const [x,y]=rod.positionMm;return <rect key={rod.id} x={x-rod.lengthMm/2} y={h-y-rod.diameterMm/2} width={rod.lengthMm} height={rod.diameterMm} className={styles.rod} data-selected={marks.selected.has(rod.id)||undefined}
      {...(!placing&&parts.has(rod.id)?{role:'button',tabIndex:0,'aria-label':`Select ${rod.label}`,onClick:event=>onSelect(rod.id,event.shiftKey||event.ctrlKey||event.metaKey),onKeyDown:event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();onSelect(rod.id,event.shiftKey);}}}:{})}/>;})}
    {placing&&spaces.map((space,i)=><rect key={space.id} x={space.x} y={h-space.y-space.heightMm} width={space.widthMm} height={space.heightMm} className={styles.space} data-aimed={ghost?.space.id===space.id?(ghost.ok?'ready':'blocked'):undefined}
      role="button" tabIndex={0} data-space={space.id} aria-label={`Add ${placing} to ${space.bay}, space ${i+1}: ${formatMeasurement(space.widthMm,unit)} by ${formatMeasurement(space.heightMm,unit)}`}
      onPointerMove={event=>onAim(at(event,space))} onFocus={()=>onAim(centre(space))} onPointerUp={event=>{if(event.button===0)onPlace(at(event,space));}} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();onPlace(centre(space));}}}/>)}
    {ghost?.ok&&<g className={styles.ghost}>{ghost.panels.map(p=><rect key={p.panelId} {...box(panelBounds(p))}/>)}{ghost.rods.map(rod=><rect key={rod.id} x={rod.positionMm[0]-rod.lengthMm/2} y={h-rod.positionMm[1]-rod.diameterMm/2} width={rod.lengthMm} height={rod.diameterMm}/>)}</g>}
  </svg>;
}
