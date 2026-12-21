import type {CabinetCompartment} from './compartments.ts';
import {allocateHeight} from './cabinet-allocation.ts';
export const DOOR_FRAME_DEPTH_MM=76.2;
export type DoorSpan={bottom:number;top:number};
/** Door leaves actually fitted; `doorType: 'none'` keeps a saved count but removes the fronts. */
export const doorLeaves=(comp:CabinetCompartment)=>comp.doorType==='none'?0:comp.doorCount;
/** Hinged leaves need hinge booking (frames, hinge drilling); sliding leaves run on tracks. */
export const hingedLeaves=(comp:CabinetCompartment)=>comp.doorKind==='sliding'||comp.doorKind==='lift-up'||comp.doorKind==='drop-down'||comp.doorKind==='tilt-out'?0:doorLeaves(comp);
/** Leaves that close inside or against the carcass front (hinged and lift-up); sliding leaves run on tracks in front. */
export const swingLeaves=(comp:CabinetCompartment)=>comp.doorKind==='sliding'?0:doorLeaves(comp);
/** Hinge side of a single hinged leaf: the saved choice, else the legacy automatic side. */
export const singleHingeSide=(comp:CabinetCompartment,index:number,count:number):'left'|'right'=>comp.hingeSide??(index===count-1?'right':'left');
/** Continuous door coverage, excluding external drawer allocations, open-front sections and their separators. */
export function compartmentDoorSpans(comp:CabinetCompartment,y:number,h:number,t:number,g:number,low=y,high=y+h):DoorSpan[]{
 if(!doorLeaves(comp))return [];
 const allocation=allocateHeight(comp.sections.map(s=>s.heightMm),h,t);
 if(!allocation.valid)return [];
 let sy=y+allocation.empty,bottom=low;const spans:DoorSpan[]=[];
 comp.sections.forEach((sec,i)=>{
  const sh=allocation.resolved[i];
  // An open-front section is left without a door: leaves stop at its separators, like an external drawer row.
  // A door break starts a new leaf at this section: the leaves meet over the separator below it.
  if(sec.doorBreak&&i>0&&!(comp.sections[i-1].openFront||(comp.sections[i-1].type==='drawer'&&comp.sections[i-1].external))){
   const split=sy-t/2;
   if(split-bottom>2*g){spans.push({bottom,top:split});bottom=split;}
  }
  if((sec.type==='drawer'&&sec.external)||sec.openFront){
   const start=i===0&&allocation.empty===0?low:sy-t,end=i===comp.sections.length-1?high:sy+sh+t;
   if(start-bottom>2*g)spans.push({bottom,top:start});
   bottom=Math.max(bottom,end);
  }
  sy+=sh+t;
 });
 if(high-bottom>2*g)spans.push({bottom,top:high});
 return spans;
}
/** Legacy hinge booking: an occupied shared partition gets one parallel body-board strip. */
export function doorFrameLayout(comps:CabinetCompartment[],height:number,t:number,g:number){
 const active=comps.map(comp=>hingedLeaves(comp)>0&&compartmentDoorSpans(comp,0,height,t,g).length>0);
 const left=comps.map((comp,i)=>active[i]&&(hingedLeaves(comp)===2||singleHingeSide(comp,i,comps.length)==='left'));
 const right=comps.map((comp,i)=>active[i]&&(hingedLeaves(comp)===2||singleHingeSide(comp,i,comps.length)==='right'));
 return comps.map((_,i)=>({
  leftFrame:i>0&&left[i]&&right[i-1],
  rightFrame:i+1<comps.length&&right[i]&&left[i+1],
  leftSource:i===0?'side':left[i]&&right[i-1]?'frame':'partition',
  rightSource:i===comps.length-1?'side':'partition',
 } as const));
}
/** Stored widths retain their allocation; a centered double-board support reserves half a board each side. */
export function frameClearWidth(width:number,t:number,leftFrame:boolean,rightFrame:boolean){return width-(Number(leftFrame)+Number(rightFrame))*t/2;}
