'use client';
import {useMemo} from 'react';
import type {Calculation,CabinetInput} from '@/lib/furniture/cabinet';
import type {Part,Space} from '@/lib/furniture/cabinet-actions';
import type {ContentItem} from '@/lib/furniture/contents';
import {frontDrawing} from '@/lib/furniture/drawings';
import {panelBounds} from '@/lib/furniture/editor';
import type {Aim,Marks} from '@/components/three/studio-scene';
import {useMeasurementUnit} from '@/components/measurement/unit-provider';
import {formatMeasurement} from '@/lib/measurement';
import {DrawingFrame,ownMenu,type Marking} from './drawing-frame';
import type {Ghost} from './studio-viewport';
import styles from './cabinet-studio.module.css';

type Props={input:CabinetInput;calculation:Calculation;contents:ContentItem[];spaces:Space[];parts:Map<string,Part>;marks:Marks;ghost:Ghost;placing:string|null;doors:boolean;markings:Marking[];
  onAim:(aim:Aim)=>void;onPlace:(aim:Aim)=>void;/** byKeyboard moves focus on to the edit strip. */ onSelect:(id:string,additive:boolean,byKeyboard?:boolean)=>void;onHover:(id:string)=>void;onContext:(id:string,at:{x:number;y:number})=>void};

/** Live front elevation. It shares its spaces and parts with the 3D view, and is the keyboard route to both. */
export function StudioFront({input,calculation,contents,spaces,parts,marks,ghost,placing,doors,markings,onAim,onPlace,onSelect,onHover,onContext}:Props){
  const {unit}=useMeasurementUnit(),drawing=useMemo(()=>frontDrawing(input,calculation,doors,contents),[input,calculation,doors,contents]);
  const names=useMemo(()=>new Map([...calculation.panels,...calculation.glassParts??[],...(calculation.hardware??[]).map(rod=>({panelId:rod.id,label:rod.label}))].map(p=>[p.panelId,p.label])),[calculation]);
  // One Tab stop per part: its front-most board. The rest stay clickable.
  const stops=useMemo(()=>new Set(new Map(drawing.shapes.flatMap(({panelId})=>{const part=panelId&&parts.get(panelId);return part?[[part.id,panelId] as const]:[];})).values()),[drawing,parts]);
  const centre=(space:Space):Aim=>({space,x:space.x+space.widthMm/2,y:space.y+space.heightMm/2});
  return <DrawingFrame drawing={drawing} role="group" label={`Front view, ${formatMeasurement(input.widthMm,unit)} wide by ${formatMeasurement(input.heightMm,unit)} high`} markings={doors?[]:markings} onPointerLeave={()=>{onAim(null);onHover('');}}
    shape={({panelId:id})=>{
      if(!id)return {};
      const part=parts.get(id),pick=!placing&&part&&part.kind!=='carcass',state={'data-selected':marks.selected.has(id)||undefined,'data-hover':marks.hover.has(id)||undefined};
      if(!pick)return state;
      const stop=stops.has(id)?{role:'button',tabIndex:0,'aria-label':`Select ${part.kind==='door'||part.kind==='rail'?names.get(id):`${part.label.toLowerCase()}: ${names.get(id)}`}`,'aria-pressed':marks.selected.has(id)}:{};
      return {...state,...stop,'data-pick':true,onContextMenu:ownMenu(at=>onContext(id,at)),onClick:event=>onSelect(id,event.shiftKey||event.ctrlKey||event.metaKey),onPointerEnter:()=>onHover(id),onKeyDown:event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();onSelect(id,event.shiftKey,true);}}};
    }}>
    {frame=>{
      const box=(x:number,y:number,w:number,h:number)=>({x:frame.x(x),y:frame.y(y+h),width:Math.max(1,w*frame.scale),height:Math.max(1,h*frame.scale)});
      const at=(event:Parameters<typeof frame.at>[0],space:Space):Aim=>{const [x,y]=frame.at(event);return {space,x,y};};
      return <>
        {placing&&spaces.map((space,i)=><rect key={space.id} {...box(space.x,space.y,space.widthMm,space.heightMm)} className={styles.space} data-aimed={ghost?.space.id===space.id?(ghost.ok?'ready':'blocked'):undefined}
          role="button" tabIndex={0} data-space={space.id} aria-label={`Add ${placing} to ${space.bay}, space ${i+1}: ${formatMeasurement(space.widthMm,unit)} by ${formatMeasurement(space.heightMm,unit)}`}
          onPointerMove={event=>onAim(at(event,space))} onFocus={()=>onAim(centre(space))} onPointerUp={event=>{if(event.button===0)onPlace(at(event,space));}} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();onPlace(centre(space));}}}/>)}
        {ghost?.ok&&<g className={styles.ghost}>{ghost.panels.map(p=>{const b=panelBounds(p);return <rect key={p.panelId} {...box(b.min[0],b.min[1],b.max[0]-b.min[0],b.max[1]-b.min[1])}/>;})}{ghost.rods.map(rod=><rect key={rod.id} {...box(rod.positionMm[0]-rod.lengthMm/2,rod.positionMm[1]-rod.diameterMm/2,rod.lengthMm,rod.diameterMm)}/>)}</g>}
      </>;
    }}
  </DrawingFrame>;
}
