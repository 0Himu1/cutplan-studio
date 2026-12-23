/** Which fronts and drawers can be opened to look inside. Preview only: nothing here changes a design or its parts list. */
import type {Calculation,Panel} from './cabinet.ts';
import {panelBounds} from './editor.ts';

export type OpenUnit={
  id:string;kind:'door'|'drawer';label:string;panelIds:string[];
  /** Sliding leaves share one track, so the pair opens as one unit. */
  sliding:boolean;
  /** Door units standing in front of this drawer. */
  behind:string[];
};
/** How far each unit is open, 0 to 1. Units that are missing are closed. */
export type OpenState=Readonly<Record<string,number>>;

const parent=(id:string)=>id.slice(0,id.lastIndexOf('/'));
export function unitId(panel:Panel){
  if(panel.role==='door')return panel.doorKind==='sliding'?parent(panel.panelId)+'/sliding':panel.panelId;
  return panel.drawerTravelMm?parent(panel.panelId):undefined;
}
export function openUnits(calculation:Calculation):OpenUnit[]{
  const groups=new Map<string,Panel[]>();
  for(const panel of [...calculation.panels,...calculation.glassParts??[]]){const id=unitId(panel);if(id)groups.set(id,[...groups.get(id)??[],panel]);}
  const boxes=new Map([...groups].map(([id,panels])=>{const all=panels.map(panelBounds);return [id,[0,1].map(axis=>[Math.min(...all.map(b=>b.min[axis])),Math.max(...all.map(b=>b.max[axis]))])] as const;}));
  const doors=[...groups].filter(([,panels])=>panels[0].role==='door').map(([id])=>id);
  const covers=(door:string,drawer:string)=>boxes.get(door)!.every(([low,high],axis)=>Math.min(high,boxes.get(drawer)![axis][1])-Math.max(low,boxes.get(drawer)![axis][0])>5);
  return [...groups].map(([id,panels])=>{
    const door=panels[0].role==='door',sliding=panels[0].doorKind==='sliding';
    return {id,kind:door?'door' as const:'drawer' as const,label:sliding?'Sliding doors':door?panels[0].label:'Drawer',panelIds:panels.map(p=>p.panelId),sliding,behind:door?[]:doors.filter(value=>covers(value,id))};
  });
}
/** A drawer stays in while a visible door in front of it is not fully open. */
export function shownOpen(units:OpenUnit[],state:OpenState,doorsVisible:boolean):Record<string,number>{
  const out:Record<string,number>={};
  for(const unit of units){
    const amount=state[unit.id]??0;if(!amount)continue;
    if(doorsVisible&&unit.behind.some(id=>(state[id]??0)<1))continue;
    out[unit.id]=amount;
  }
  return out;
}
/** Open the given units, or close them when all are already open. Opening a drawer opens the doors in front of it. */
export function toggleOpen(units:OpenUnit[],state:OpenState,ids:string[],doorsVisible:boolean):Record<string,number>{
  const picked=units.filter(unit=>ids.includes(unit.id)),shown=shownOpen(units,state,doorsVisible),next={...state};
  if(!picked.length)return next;
  if(picked.every(unit=>shown[unit.id])){for(const unit of picked)delete next[unit.id];return next;}
  for(const unit of picked){next[unit.id]=1;if(doorsVisible)for(const id of unit.behind)next[id]=1;}
  return next;
}
/** Move every door to the same opening. Drawers keep their own state. */
export function openDoors(units:OpenUnit[],state:OpenState,amount:number):Record<string,number>{
  const next={...state};
  for(const unit of units)if(unit.kind==='door'){if(amount>0)next[unit.id]=Math.min(1,amount);else delete next[unit.id];}
  return next;
}
