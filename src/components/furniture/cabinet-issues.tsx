'use client';
import {createContext,useContext,useState} from 'react';
import {CircleAlert,LocateFixed,TriangleAlert,Wrench} from 'lucide-react';
import type {CabinetInput,Issue} from '@/lib/furniture/cabinet';
import {FIX_LABELS,applyFix} from '@/lib/furniture/issues';

/** Issues keyed by layout path, and the hovered card path, shared with nested form cards. */
export type IssueContextValue={byPath:Map<string,Issue[]>;highlight:(path:string|null)=>void};
export const IssueContext=createContext<IssueContextValue>({byPath:new Map(),highlight:()=>{}});
export const useCardIssues=(path:string)=>useContext(IssueContext).byPath.get(path)??[];
export const useHighlight=()=>useContext(IssueContext).highlight;
export {issuesByPath} from '@/lib/furniture/issues';

/** Opens the card for a layout path and its parents, scrolls to it and flashes it. Returns false when absent. */
export function revealPath(path:string,root:ParentNode=document):boolean{
 const parts=path.split('/');
 while(parts.length>1){
  const element=root.querySelector<HTMLElement>(`[data-path="${CSS.escape(parts.join('/'))}"]`);
  if(element){
   for(let node:HTMLElement|null=element;node;node=node.parentElement)if(node instanceof HTMLDetailsElement)node.open=true;
   element.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
   element.classList.remove('cad-flash');void element.offsetWidth;element.classList.add('cad-flash');
   return true;
  }
  parts.pop();
 }
 return false;
}

/** Live list of errors and warnings at the top of the form, each with a way to find or fix it. */
export function CabinetIssues({issues,input,onChange,disabled}:{issues:Issue[];input:CabinetInput;onChange:(value:CabinetInput)=>void;disabled?:boolean}){
 const [missing,setMissing]=useState('');
 if(!issues.length)return null;
 const errors=issues.filter(issue=>issue.severity==='error'),warnings=issues.filter(issue=>issue.severity==='warning');
 const sorted=[...errors,...warnings];
 const heading=[errors.length&&`${errors.length} ${errors.length===1?'error':'errors'}`,warnings.length&&`${warnings.length} ${warnings.length===1?'warning':'warnings'}`].filter(Boolean).join(' · ');
 return <details open={errors.length>0||undefined} className="cad-issues mb-4 rounded-md border border-[var(--border)] p-3" aria-label="Design checks">
  <summary className="flex cursor-pointer items-center gap-2 text-xs font-semibold">{errors.length?<CircleAlert size={14} className="text-[var(--danger-text)]" aria-hidden="true"/>:<TriangleAlert size={14} className="text-[var(--config-warning)]" aria-hidden="true"/>}<span>Design checks</span><span className="font-normal text-muted">{heading}</span></summary>
  <ul className="mt-2 space-y-2">
   {sorted.map((issue,i)=><li key={i} className="cad-issue" data-severity={issue.severity}>
    <p className="text-xs leading-snug">{issue.message}</p>
    {(issue.target||issue.fix)&&<div className="mt-1 flex flex-wrap gap-2">
     {issue.target&&<button type="button" className="cad-issue-action" onClick={()=>setMissing(revealPath(issue.target!)?'':'That part is inside a closed section of the form.')}><LocateFixed size={12} aria-hidden="true"/>Show</button>}
     {issue.fix&&<button type="button" className="cad-issue-action" disabled={disabled} onClick={()=>onChange(applyFix(input,issue))}><Wrench size={12} aria-hidden="true"/>{FIX_LABELS[issue.fix]}</button>}
    </div>}
   </li>)}
  </ul>
  {missing&&<p className="cad-help mt-2" role="status">{missing}</p>}
 </details>;
}
