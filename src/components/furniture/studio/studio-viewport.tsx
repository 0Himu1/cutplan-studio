'use client';
import {useEffect,useLayoutEffect,useRef,useState,type ReactNode,type RefObject} from 'react';
import {useTheme} from 'next-themes';
import {StudioScene,type Aim,type Marks,type StudioView,type Visibility} from '@/components/three/studio-scene';
import type {Calculation,CabinetInput,Panel} from '@/lib/furniture/cabinet';
import type {Space} from '@/lib/furniture/cabinet-actions';
import type {ContentItem} from '@/lib/furniture/contents';
import type {OpenState} from '@/lib/furniture/opening';
import type {PanelClash} from '@/lib/furniture/collisions';
import type {MaterialCatalog} from '@/lib/furniture/materials';
import styles from './cabinet-studio.module.css';

export type Ghost={space:Space;ok:boolean;panels:Panel[];rods:NonNullable<Calculation['hardware']>}|null;
type Props={
  input:CabinetInput;calculation:Calculation;contents:ContentItem[];catalog:MaterialCatalog;realColors:boolean;visibility:Visibility;marks:Marks;opening:OpenState;clashes:PanelClash[];
  spaces:Space[];placing:boolean;ghost:Ghost;command:{view:StudioView;serial:number};
  onAim:(aim:Aim)=>void;onPlace:(aim:Aim)=>void;onHover:(id:string)=>void;onSelect:(id:string,additive:boolean)=>void;onContext:(id:string,at:{x:number;y:number})=>void;onUnavailable:()=>void;onPlain:()=>void;
  /** Labels and controls that follow points in the model through data-at. */
  children?:ReactNode;
};
const none:Space[]=[];

/** Thin React wrapper: every prop maps to one scene call, so changing a selection never rebuilds the model. */
export function StudioViewport(props:Props){
  const {input,calculation,contents,catalog,realColors,visibility,marks,opening,clashes,spaces,placing,ghost,command}=props;
  const host=useRef<HTMLDivElement>(null),overlay=useRef<HTMLDivElement>(null),scene:RefObject<StudioScene|null>=useRef(null),latest=useRef(props);
  const [attempt,setAttempt]=useState(0);
  const theme=useTheme().resolvedTheme==='dark'?'dark':'light';
  useLayoutEffect(()=>{latest.current=props;});
  useLayoutEffect(()=>{
    let retry:ReturnType<typeof setTimeout>|undefined;
    try{
      scene.current=new StudioScene(host.current!,overlay.current!,()=>({
        aim:aim=>latest.current.onAim(aim),place:aim=>latest.current.onPlace(aim),hover:id=>latest.current.onHover(id),
        select:(id,additive)=>latest.current.onSelect(id,additive),context:(id,at)=>latest.current.onContext(id,at),lost:()=>latest.current.onUnavailable(),plain:()=>latest.current.onPlain(),
      }));
    // A busy GPU can refuse a context for a moment: try twice more before falling back to 2D.
    }catch{retry=setTimeout(()=>{if(attempt<2)setAttempt(attempt+1);else latest.current.onUnavailable();},700);}
    return ()=>{clearTimeout(retry);scene.current?.dispose();scene.current=null;};
  },[attempt]);
  useLayoutEffect(()=>{scene.current?.setModel({input,calculation,contents,catalog,realColors,theme});},[input,calculation,contents,catalog,realColors,theme,attempt]);
  useLayoutEffect(()=>{scene.current?.setVisibility(visibility);},[visibility,attempt]);
  useLayoutEffect(()=>{scene.current?.setOpening(opening);},[opening,attempt]);
  useLayoutEffect(()=>{scene.current?.setClashes(clashes);},[clashes,attempt]);
  useLayoutEffect(()=>{scene.current?.setMarks(marks);},[marks,attempt]);
  useLayoutEffect(()=>{scene.current?.setDimensionSpaces(spaces);},[spaces,attempt]);
  useLayoutEffect(()=>{scene.current?.setTargets(placing?spaces:none);},[spaces,placing,attempt]);
  useLayoutEffect(()=>{scene.current?.setGhost(ghost?.space??null,ghost?.ok??false,ghost?.panels??[],ghost?.rods??[]);},[ghost]);
  useEffect(()=>{if(command.serial)scene.current?.view(command.view);},[command]);
  // Labels may have mounted, moved or changed width.
  useLayoutEffect(()=>{scene.current?.invalidate();});
  return <><div ref={host} className={styles.canvas} data-testid="studio-3d"/><div ref={overlay} className={styles.overlay}>{props.children}</div></>;
}
