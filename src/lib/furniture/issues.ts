/** Pure helpers for located design checks: grouping by layout path and quick fixes. */
import type {CabinetInput,Issue,IssueFix} from './cabinet.ts';
import {cabinetCompartments,compartmentDefault,sectionDefault,type CabinetCompartment} from './compartments.ts';
import {equalWidths,fitNestedWidths} from './cabinet-allocation.ts';

export function issuesByPath(issues:Issue[]):Map<string,Issue[]>{
 const map=new Map<string,Issue[]>();
 for(const issue of issues)if(issue.target)map.set(issue.target,[...(map.get(issue.target)??[]),issue]);
 return map;
}

export const FIX_LABELS:Record<IssueFix,string>={'split-section':'Add a divider','side-mount':'Use side-mount slides'};

/** Applies a quick fix as one plain input change, so editor undo restores the previous design. */
export function applyFix(input:CabinetInput,issue:Issue):CabinetInput{
 if(issue.fix==='side-mount'){const next={...input};delete next.slideSystem;return next;}
 if(issue.fix==='split-section'&&issue.target&&input.compartmentMode){
  const t=input.bodyThicknessMm;
  const walk=(comps:CabinetCompartment[],path:string):CabinetCompartment[]=>comps.map(comp=>{const id=path+'/'+comp.id;return {...comp,sections:comp.sections.map(section=>{
   const sid=id+'/'+section.id;
   if(sid===issue.target&&section.type==='shelf'){
    const slot=(n:number):CabinetCompartment=>({...compartmentDefault(`${section.id}-slot-${n}`,0,0),sections:[{...sectionDefault('section-1'),type:'shelf',shelfCount:section.shelfCount,shelfMode:section.shelfMode,...(section.shelfLoad?{shelfLoad:section.shelfLoad}:{}),...(section.rack?{rack:section.rack}:{}),...(section.shelfMaterial?{shelfMaterial:section.shelfMaterial}:{})}]});
    return {...section,type:'divider' as const,children:equalWidths([slot(1),slot(2)],comp.widthMm,t)};
   }
   return section.children.length?{...section,children:walk(section.children,sid)}:section;
  })};});
  return {...input,compartments:walk(cabinetCompartments(input),'layout').map(comp=>fitNestedWidths(comp,t))};
 }
 return input;
}

