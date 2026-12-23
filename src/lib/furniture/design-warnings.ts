/** Advice from the calculator, arranged for the click editor: by bay, with a fix only when the fix really clears it. */
import {calculateCabinet,type Calculation,type CabinetInput,type Issue} from './cabinet.ts';
import {applyFix,FIX_LABELS} from './issues.ts';
import {setDoorCount} from './cabinet-actions.ts';
import {drawingBays} from './drawings.ts';

export type DesignWarning={id:string;text:string;bay?:string;bayIndex:number;target?:string;panelId?:string;fix?:{label:string;input:CabinetInput}};

export function designWarnings(input:CabinetInput,calculation:Calculation):DesignWarning[]{
  const bays=drawingBays(input,calculation),panels=[...calculation.panels,...calculation.glassParts??[]],found:DesignWarning[]=[];
  // "Door 1.2" must not claim advice about "Door 1.2.1", so longer names are tried first.
  const named=[...panels].sort((a,b)=>b.label.length-a.label.length);
  for(const [i,issue] of (calculation.issues??[]).entries()){
    if(issue.severity!=='warning')continue;
    const panel=named.find(p=>issue.message.startsWith(p.label+':')),target=issue.target??(panel?.panelId.startsWith('cabinet/layout/')?panel.panelId.slice(8):undefined);
    const bayIndex=target?bays.findIndex(bay=>target===bay.id||target.startsWith(bay.id+'/')):-1;
    found.push({id:`${i}:${target??''}`,text:issue.message,bayIndex,...(bayIndex>=0?{bay:bays[bayIndex].label}:{}),...(target?{target}:{}),...(panel?{panelId:panel.panelId}:{}),...withFix(input,issue,target,panel?.role==='door')});
  }
  return found.sort((a,b)=>(a.bayIndex<0?Infinity:a.bayIndex)-(b.bayIndex<0?Infinity:b.bayIndex)||0);
}
/** Compare advice without its measurements, so a smaller but still excessive span counts as unsolved. */
const kind=(issue:Issue)=>issue.message.replace(/[\d.]+/g,'#');
function withFix(input:CabinetInput,issue:Issue,target:string|undefined,door:boolean):Pick<DesignWarning,'fix'>{
  let label='',next:CabinetInput|undefined;
  if(issue.fix){label=FIX_LABELS[issue.fix];next=applyFix(input,issue);}
  else if(door&&target){const result=setDoorCount(input,[target.split('/').slice(0,2).join('/')],2);if(result.ok){label='Use two doors';next=result.input;}}
  if(!next)return {};
  const after=calculateCabinet(next);if(after.blockingErrors.length)return {};
  const scope=target?.split('/').slice(0,2).join('/'),left=(issues:Issue[]|undefined)=>(issues??[]).filter(item=>kind(item)===kind(issue)&&(!item.target||!scope||item.target.startsWith(scope))).length;
  return left(after.issues)<left(calculateCabinet(input).issues)?{fix:{label,input:next}}:{};
}
