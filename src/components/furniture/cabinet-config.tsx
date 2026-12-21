'use client';
import {APPLIANCES,type ApplianceKind} from '@/lib/furniture/construction-rules';
import {materialAssignments,validateMaterials,type MaterialCatalog} from '@/lib/furniture/materials';
import {useRef,useState,type ReactNode} from 'react';
import {ArrowLeftRight,ArrowUpDown,CheckCircle2,Columns2,Copy,GripVertical,Info,Layers,Plus,Ruler,SlidersHorizontal,Sparkles,Trash2,TriangleAlert} from 'lucide-react';
import {useSectionReorder} from './use-section-reorder';
import {ConfigHint,SpaceValue} from '@/components/ui/config-hint';
import {calculateCabinet,type CabinetCorner,type CabinetInput,type CornerReturnLayout} from '@/lib/furniture/cabinet';
import {canLightShelves,cabinetCompartments,cabinetInterior,cabinetDrawerDepth,sectionMinimumHeight,compartmentDefault,sectionDefault,type CabinetCompartment,type CabinetSection} from '@/lib/furniture/compartments';
import {doorFrameLayout} from '@/lib/furniture/door-frames';
import {allocateHeight,editSectionHeight,equalWidths,fitNestedWidths} from '@/lib/furniture/cabinet-allocation';
import {MeasurementInput} from '@/components/measurement/measurement-input';
import {UnitSelect,useMeasurementUnit} from '@/components/measurement/unit-provider';
import {formatMeasurement} from '@/lib/measurement';
import {ConfigNumber,ConfigSelect,ConfigValue,ConfigChoice as Choice,ConfigSwitch as Toggle} from '@/components/ui/config-fields';
import {GROOVE} from '@/lib/furniture/construction-rules';
import {CabinetIssues,IssueContext,issuesByPath,useCardIssues,useHighlight} from './cabinet-issues';
import {LayoutTemplate} from 'lucide-react';
import {BuiltInFields} from './built-in-fields';
import {TemplatePicker} from './template-picker';
import {defaultFurniture} from '@/lib/furniture/families';
import type {LegStand} from '@/lib/furniture/purchased';

const parse=(value:string)=>value.trim()===''?NaN:Number(value);
const uid=(prefix:string)=>prefix+'-'+crypto.randomUUID().slice(0,8);
/** Issues raised on exactly this card, shown under its header. */
function CardIssues({path}:{path:string}){
 const issues=useCardIssues(path);
 if(!issues.length)return null;
 return <ul className="cad-card-issues" aria-label="Checks for this part">{issues.map((issue,i)=><li key={i} data-severity={issue.severity}>{issue.message}</li>)}</ul>;
}
const sectionWord=(section:CabinetSection):string=>section.type==='shelf'?`${section.shelfCount} ${section.shelfCount===1?'shelf':'shelves'}`:section.type==='drawer'?`${section.drawers.length} ${section.drawers.length===1?'drawer':'drawers'}`:section.type==='hanging'?'hanging':section.type==='divider'?`${section.children.length} slots`:'open';
const DOOR_STYLE_OPTIONS=[['slab','Slab (board)'],['shaker','Shaker (routed frame)'],['grooved','Grooved (fluted)'],['mirror','Mirror on board'],['glass-alu','Glass, aluminium frame'],['glass-wood','Glass, timber frame']] as const;
const DOOR_KIND_OPTIONS=[['hinged','Side-hinged'],['lift-up','Lift-up flap (1 door)'],['drop-down','Drop-down flap (1 door)'],['tilt-out','Tilt-out shoe bin (1 door)'],['sliding','Sliding (2 doors)']] as const;
const HANDLE_OPTIONS=[['cabinet','Cabinet default'],['bar','Bar'],['knob','Knob'],['profile','Edge profile'],['push','Push to open'],['none','None']] as const;
/** Optional compartment keys are removed, not stored as undefined, so saved trees stay minimal. */
function withOption<K extends 'doorType'|'doorKind'|'hingeSide'|'handleType'|'faceDivisions'|'faceColumns'|'cableOutlet'>(comp:CabinetCompartment,key:K,value:CabinetCompartment[K]|undefined):CabinetCompartment{const next={...comp};if(value===undefined)delete next[key];else next[key]=value;return next;}
/** One-line card summary: "2 doors · hanging, 3 shelves", read top to bottom. */
const digest=(comp:CabinetCompartment,depth:number)=>[...(depth===0?[comp.doorCount?`${comp.doorCount} ${comp.doorCount===1?'door':'doors'}`:'no doors']:[]),[...comp.sections].reverse().map(sectionWord).join(', ')].join(' · ');
const pendingHeight=(comps:CabinetCompartment[]):boolean=>comps.some(comp=>comp.sections.some(section=>!Number.isFinite(section.heightMm)||pendingHeight(section.children)));
/** Recursive editing mirrors the saved tree. Calculated measurements use the same allocator as panel generation. */
function Compartment({comp,index,height,input,onChange,onRemove,manual,depth=0,rearWidth=comp.widthMm,leftInset=0,clearWidth=rearWidth-leftInset,parentPath='layout',siblings=1}:{comp:CabinetCompartment;index:number;height:number;input:CabinetInput;onChange:(comp:CabinetCompartment)=>void;onRemove?:()=>void;manual:boolean;depth?:number;rearWidth?:number;leftInset?:number;clearWidth?:number;parentPath?:string;siblings?:number}){
 const path=parentPath+'/'+comp.id,highlight=useHighlight(),cardIssues=useCardIssues(path),hover=(target:string)=>(event:{stopPropagation:()=>void})=>{event.stopPropagation();highlight(target);};
 const childCache=useRef<Record<string,CabinetCompartment[]>>({});
 const {setContainer,marker,announcement,handle}=useSectionReorder([...comp.sections].reverse(),sections=>onChange({...comp,sections:[...sections].reverse()}));
 const {unit}=useMeasurementUnit(),fmt=(n:number)=>Number.isFinite(n)?formatMeasurement(n,unit):'—';
 const t=input.bodyThicknessMm,b=input.panelOverrides?.['cabinet/back']?.thicknessMm??input.backThicknessMm;
 const allocation=allocateHeight(comp.sections.map(s=>s.heightMm),height,t);
 const updateSection=(index:number,patch:Partial<CabinetSection>)=>onChange({...comp,sections:comp.sections.map((s,i)=>{
  if(i!==index)return s;
  const next={...s,...patch};
  if(!canLightShelves(next))delete next.litShelves;
  return next;
 })});
 const canAppend=(section:CabinetSection)=>{const sections=[...comp.sections,section],next=allocateHeight(sections.map(s=>s.heightMm),height,t);return comp.sections.length<8&&allocation.valid&&next.valid&&sections.every((s,i)=>next.resolved[i]>=sectionMinimumHeight(s,t));};
 const canAdd=canAppend({...sectionDefault('new'),heightMm:50});
 // Clear height not yet claimed: manual heights and each automatic section's minimum are reserved.
 const freeHeight=height-allocation.dividers-comp.sections.reduce((sum,s,i)=>sum+(s.heightMm===0?sectionMinimumHeight(s,t):Number.isFinite(s.heightMm)?allocation.resolved[i]:0),0);
 const needHeight=(extra:number)=>`Needs ${fmt(Math.max(0,extra-freeHeight))} more clear height. A new section takes at least 50 mm plus a ${t} mm divider.`;
 const addReason=comp.sections.length>=8?'Up to 8 sections per compartment.':pendingHeight([comp])?'Enter a height for the new section first, or choose Auto.':!allocation.valid?'Fix the section heights first: they do not fit.':needHeight(50+t);
 return <details ref={setContainer} open={!(depth===0&&siblings>2)} data-path={path} data-issue={cardIssues.some(i=>i.severity==='error')?'error':cardIssues.length?'warning':undefined} onPointerOver={hover(path)} onFocus={hover(path)} className="cad-card my-3 rounded-md border border-[var(--border)] p-3" aria-label={`${depth?'Slot':'Compartment'} ${index+1}`}>
  <summary className="cursor-pointer text-xs font-semibold">{depth?'Slot':'Compartment'} {index+1}<span className="ml-2 font-normal text-muted">{fmt(comp.widthMm)} · {digest(comp,depth)}</span></summary>
  <CardIssues path={path}/>
  <div className="cad-fields mt-2">
   {manual?<MeasurementInput label="Compartment width" value={String(comp.widthMm)} onChange={v=>onChange({...comp,widthMm:parse(v)})}/>:<ConfigValue label="Width">{fmt(comp.widthMm)}</ConfigValue>}
   {depth===0&&<ConfigSelect label="Compartment doors" value={comp.doorCount} onChange={v=>onChange({...comp,doorCount:Number(v)})}>{[0,1,2].map(n=><option key={n}>{n}</option>)}</ConfigSelect>}
   {depth===0&&comp.doorCount>0&&<>
    <ConfigSelect label="Door style" value={comp.doorType??'slab'} onChange={v=>onChange(withOption(comp,'doorType',v==='slab'?undefined:v as CabinetCompartment['doorType']))}>{DOOR_STYLE_OPTIONS.map(([id,label])=><option key={id} value={id}>{label}</option>)}</ConfigSelect>
    <ConfigSelect label="Door opening" value={comp.doorKind??'hinged'} onChange={v=>onChange(withOption(comp,'doorKind',v==='hinged'?undefined:v as CabinetCompartment['doorKind']))}>{DOOR_KIND_OPTIONS.map(([id,label])=><option key={id} value={id}>{label}</option>)}</ConfigSelect>
    {comp.doorCount===1&&(comp.doorKind??'hinged')==='hinged'&&<ConfigSelect label="Hinge side" value={comp.hingeSide??'auto'} onChange={v=>onChange(withOption(comp,'hingeSide',v==='auto'?undefined:v as 'left'|'right'))}><option value="auto">Automatic</option><option value="left">Left</option><option value="right">Right</option></ConfigSelect>}
    {(comp.doorType==='shaker'||comp.doorType==='glass-wood')&&<ConfigSelect label="Panels across" value={comp.faceColumns??1} onChange={v=>onChange(withOption(comp,'faceColumns',Number(v)>1?Number(v):undefined))}>{[1,2,3].map(n=><option key={n} value={n}>{n===1?'1 (plain)':n}</option>)}</ConfigSelect>}
    {comp.doorType!=='mirror'&&comp.doorType!=='grooved'&&comp.doorType!=='glass-alu'&&<ConfigSelect label={comp.doorType==='glass-wood'?'Panes per door':'Panels per door'} value={comp.faceDivisions??1} onChange={v=>onChange(withOption(comp,'faceDivisions',Number(v)>1?Number(v):undefined))}>{[1,2,3,4,5].map(n=><option key={n} value={n}>{n===1?'1 (plain)':n}</option>)}</ConfigSelect>}
    <ConfigSelect label="Handle" value={comp.handleType??'cabinet'} onChange={v=>onChange(withOption(comp,'handleType',v==='cabinet'?undefined:v as CabinetCompartment['handleType']))}>{HANDLE_OPTIONS.map(([id,label])=><option key={id} value={id}>{label}</option>)}</ConfigSelect>
   </>}
   {depth===0&&<div className="col-span-2"><Toggle label="Cable outlet in the back" checked={comp.cableOutlet===true} onChange={on=>onChange(withOption(comp,'cableOutlet',on?true:undefined))}/></div>}
  </div>
  {clearWidth<comp.widthMm-.1&&<div className="mt-2 flex items-center gap-1 text-xs text-[var(--accent-text)]"><span>Clear width {fmt(clearWidth)}</span><ConfigHint label="Door-frame clearance" icon={Layers}>The partition and 76.2 mm door-frame strip share a centered joint. Clear width reserves the support thickness. Shelves keep their rear width and receive front corner notches around frames. Drawer boxes fit the narrower front opening.</ConfigHint></div>}
  <div className="my-3 grid grid-cols-2 gap-x-3 gap-y-2 border-y border-[var(--border)] py-2" role="group" aria-label="Height allocation" aria-live="polite">
   <SpaceValue label="Available" value={fmt(height)} description="Usable inner height after the top, bottom and raised bottom are deducted." icon={Ruler} tone="available"/>
   <SpaceValue label="Dividers" value={fmt(allocation.dividers)} description="Total thickness reserved for horizontal boards between sections." icon={Layers} tone="muted"/>
   <SpaceValue label="Allocated" value={fmt(allocation.manual)} description="Height assigned to manually sized sections." icon={SlidersHorizontal} tone="warning"/>
   <SpaceValue label={allocation.remaining<0?'Overflow':allocation.automatic?'Automatic':allocation.empty>.1?'Available empty space':'Remaining'} value={fmt(Math.abs(allocation.remaining))} description={allocation.remaining<0?'Manual heights exceed available space. Reduce a height to fit.':allocation.automatic?'Remaining clear height shared between automatic sections.':'Unused height below these sections. You may save with this space empty. Select Auto only when you want a section to fill it.'} icon={allocation.remaining<0?TriangleAlert:Sparkles} tone={allocation.remaining<0?'danger':allocation.automatic?'info':allocation.empty>.1?'danger':'available'}/>
  </div>
  {!allocation.valid&&!pendingHeight([comp])&&<p className="cad-error" role="alert">Heights exceed the available space or a section is smaller than 50 mm. Adjust section heights.</p>}
  <div className="flex items-center gap-1 text-xs text-muted"><span>Sections</span><ConfigHint label="Section layout" icon={Layers}>Sections read top to bottom, matching the cabinet. Unused height stays empty unless you explicitly select Auto.</ConfigHint></div>
  <p className="sr-only" role="status">{announcement}</p>
  {[...comp.sections].reverse().map((section,visualIndex)=>{
   const si=comp.sections.length-1-visualIndex;
   const below=comp.sections[si-1];
   const startsDoor=!section.openFront&&!(section.type==='drawer'&&section.external)&&
    (!below||section.doorBreak||below.openFront||(below.type==='drawer'&&below.external));
   const sh=allocation.resolved[si],drawers=section.drawers,drawerUsed=drawers.reduce((sum,d)=>sum+d.heightMm,0)+Math.max(0,drawers.length-1)*t,drawerRemaining=sh-drawerUsed;
   const changeType=(type:CabinetSection['type'])=>{if(section.type==='divider')childCache.current[section.id]=section.children;updateSection(si,{type,...(type!=='open'?{appliance:undefined}:{}),children:type==='divider'?(childCache.current[section.id]??equalWidths([compartmentDefault('slot-1',0,0),compartmentDefault('slot-2',0,0)],comp.widthMm,t)):[]});};
   const sid=path+'/'+section.id,freeForCopy=sectionMinimumHeight(section,t)+t;
   return <section key={section.id} data-path={sid} onPointerOver={hover(sid)} onFocus={hover(sid)} data-section-id={section.id} data-section-dragging={marker?.id===section.id||undefined} data-drop-before={marker?.before===section.id||undefined} className="cad-reorder-section cad-section-fields" aria-label={`Section ${visualIndex+1}`}>
    <header className="cad-section-header"><button {...handle(section.id,visualIndex)} className="cad-section-grip inline-flex size-8 shrink-0 items-center justify-center p-0! text-[var(--accent-text)] max-[600px]:size-11"><GripVertical size={16} strokeWidth={1.5} aria-hidden="true"/></button><h4 className="min-w-0 flex-1 text-xs font-semibold">Section {visualIndex+1}<span className="ml-1 font-normal text-muted">· {sectionWord(section)}</span></h4><Toggle label="Automatic height" text="Auto" checked={section.heightMm===0} onChange={auto=>updateSection(si,{heightMm:auto?0:sh})}/>    <div className="inline-flex shrink-0 items-center gap-1"><ConfigHint label={'Duplicate section'} icon={Copy} disabled={!canAppend(section)} onClick={()=>onChange({...comp,sections:[...comp.sections.slice(0,si),{...structuredClone(section),id:uid('section')},...comp.sections.slice(si)]})} reason={comp.sections.length>=8?'Up to 8 sections per compartment.':`Needs ${fmt(Math.max(0,freeForCopy-freeHeight))} more clear height to copy this section and its divider.`}>Copy this section below the original, retaining its settings.</ConfigHint><ConfigHint label={`Remove section ${visualIndex+1}`} icon={Trash2} tone="danger" disabled={comp.sections.length<=1} onClick={()=>onChange({...comp,sections:comp.sections.filter((_,i)=>i!==si)})} reason="Keep at least one section in this compartment.">Remove section.</ConfigHint></div></header>
    <CardIssues path={sid}/>
    <div className="cad-fields">
     <ConfigSelect label="Section type" value={section.type} onChange={v=>changeType(v as CabinetSection['type'])}>{[['open','Open space'],['shelf','Shelves'],['drawer','Drawers'],['hanging','Hanging space'],...(depth<3?[['divider','Side-by-side divider']]:[])].map(([id,label])=><option key={id} value={id}>{label}</option>)}</ConfigSelect>
     {section.heightMm===0?<ConfigValue label="Height">{fmt(sh)}</ConfigValue>:<MeasurementInput label="Section height" value={Number.isFinite(section.heightMm)?String(section.heightMm):''} autoFocus={!Number.isFinite(section.heightMm)} onChange={v=>onChange({...comp,sections:editSectionHeight(comp.sections,si,parse(v)>0?parse(v):NaN)})}/>}
    </div>
    {depth===0&&comp.doorCount>0&&comp.doorType!=='none'&&<div className="mt-2 flex flex-wrap gap-x-4 gap-y-2"><Toggle label="No door over this section" checked={Boolean(section.openFront)} onChange={open=>updateSection(si,{openFront:open||undefined})}/>{si>0&&!section.openFront&&comp.doorKind!=='sliding'&&<Toggle label="Start a new door at this section" checked={Boolean(section.doorBreak)} onChange={split=>updateSection(si,{doorBreak:split||undefined})}/>}</div>}
    {depth===0&&comp.doorCount>0&&comp.doorType!=='none'&&startsDoor&&<div className="cad-fields mt-2">
     <ConfigSelect label="Section door style" value={section.doorType??'inherit'} onChange={v=>updateSection(si,{doorType:v==='inherit'?undefined:v as CabinetSection['doorType']})}>
      <option value="inherit">Use compartment style</option>
      {DOOR_STYLE_OPTIONS.map(([id,label])=><option key={id} value={id}>{label}</option>)}
     </ConfigSelect>
    </div>}
    {section.type==='shelf'&&<div className="cad-fields mt-2">
     <ConfigSelect label="Shelf material" value={section.shelfMaterial??'board'} onChange={v=>updateSection(si,{shelfMaterial:v==='glass'?'glass':undefined})}>
      <option value="board">Board</option><option value="glass">Glass</option>
     </ConfigSelect>
    </div>}
    {depth===0&&canLightShelves(section)&&<div className="mt-2"><Toggle label="LED under each fixed shelf" checked={section.litShelves===true} onChange={on=>updateSection(si,{litShelves:on?true:undefined})}/></div>}
    {depth===0&&<div className="mt-2"><Toggle label="LED strip light" checked={section.lit===true} onChange={on=>updateSection(si,{lit:on?true:undefined})}/></div>}
    {depth===0&&section.type==='open'&&<div className="cad-fields mt-2"><ConfigSelect label="Appliance niche" value={section.appliance??'none'} onChange={v=>{const next={...section};if(v==='none')delete next.appliance;else next.appliance=v as ApplianceKind;onChange({...comp,sections:comp.sections.map((s,i)=>i===si?next:s)});}}><option value="none">None</option>{(Object.keys(APPLIANCES) as ApplianceKind[]).map(kind=><option key={kind} value={kind}>{APPLIANCES[kind].label}</option>)}</ConfigSelect>{section.appliance&&<ConfigValue label="Needs at least">{fmt(APPLIANCES[section.appliance].niche.w)} × {fmt(APPLIANCES[section.appliance].niche.h)}</ConfigValue>}</div>}
    {section.type==='shelf'&&<div className="cad-fields mt-2"><ConfigNumber label="Section shelves" value={section.shelfCount} max={20} onChange={shelfCount=>updateSection(si,{shelfCount})}/><ConfigSelect label="Shelf support" value={section.shelfMode} onChange={v=>updateSection(si,{shelfMode:v as CabinetSection['shelfMode']})}><option value="fixed">Fixed</option><option value="adjustable">Adjustable</option></ConfigSelect><div className="col-span-2"><SpaceValue label="Opening" value={fmt((sh-section.shelfCount*t)/(section.shelfCount+1))} description="Clear height between shelves. Adjustable shelves also use the shelf-side clearance under Construction." icon={ArrowUpDown} tone="available"/></div></div>}
    {section.type==='hanging'&&<div className="cad-field-with-help mt-2"><MeasurementInput label="Rod offset from top" value={String(section.rodOffsetMm)} onChange={v=>updateSection(si,{rodOffsetMm:parse(v)})}/><span className="cad-field-help"><ConfigHint label="Hanging rod clearance" icon={Info}>Rod center below section top. Diameter 25 mm; hardware only. Keep at least 12.5 mm from top and bottom.</ConfigHint></span></div>}
    {section.type==='drawer'&&<>
     <div className="cad-fields mt-2"><Choice label="Drawer position" hint={<ConfigHint label="Drawer hardware" icon={Info} tone="warning">Proposed side-mounted box. Match clearance to the selected hardware before manufacture.</ConfigHint>} value={section.external?'outside':'inside'} items={[["inside","Behind doors"],["outside","External faces"]]} onChange={v=>updateSection(si,{external:v==='outside'})}/><MeasurementInput label="Drawer slide clearance per side" value={String(section.slideClearanceMm)} fixedMm onChange={v=>updateSection(si,{slideClearanceMm:parse(v)})}/><ConfigValue label="Box width">{fmt(clearWidth-2*section.slideClearanceMm)}</ConfigValue></div>
     <div className="my-2 grid grid-cols-2 gap-2" aria-live="polite"><SpaceValue label="Used" value={fmt(drawerUsed)} description="Combined drawer allocations and support-board thickness." icon={Layers} tone="warning"/><SpaceValue label={drawerRemaining<0?'Overflow':'Remaining'} value={fmt(Math.abs(drawerRemaining))} description="Space left within this drawer section, after drawers and supports." icon={drawerRemaining<0?TriangleAlert:CheckCircle2} tone={drawerRemaining<0?'danger':drawerRemaining<.1?'warning':'available'}/></div>
     {drawers.map((drawer,di)=>{
      const patch=(p:Partial<typeof drawer>)=>updateSection(si,{drawers:drawers.map((d,i)=>i===di?{...d,...p}:d)});
      const did=sid+'/'+drawer.id;
      return <details key={drawer.id} open data-path={did} onPointerOver={hover(did)} onFocus={hover(did)} className="cad-card my-2 rounded border border-[var(--border)] p-2" aria-label={`Drawer ${di+1}`}><summary className="cursor-pointer py-2 text-xs">Drawer {di+1} · {fmt(drawer.heightMm)}</summary><CardIssues path={did}/><div className="cad-fields"><MeasurementInput label="Drawer height" value={String(drawer.heightMm)} onChange={v=>patch({heightMm:parse(v)})}/><Toggle label="Automatic drawer depth" checked={drawer.depthMm===0} onChange={auto=>patch({depthMm:auto?0:cabinetDrawerDepth(input,section.external)})}/>{drawer.depthMm===0&&<ConfigValue label="Depth">{fmt(cabinetDrawerDepth(input,section.external))}</ConfigValue>}{drawer.depthMm!==0&&<MeasurementInput label="Drawer depth" value={String(drawer.depthMm)} onChange={v=>patch({depthMm:parse(v)>0?parse(v):NaN})}/>}<Toggle label="Suspension files" checked={drawer.files===true} onChange={on=>{const next={...drawer};if(on)next.files=true;else delete next.files;updateSection(si,{drawers:drawers.map((d,i)=>i===di?next:d)});}}/></div><ConfigHint label={`Remove drawer ${di+1}`} icon={Trash2} tone="danger" disabled={drawers.length<=1}  onClick={()=>updateSection(si,{drawers:drawers.filter((_,i)=>i!==di)})} reason="Keep at least one drawer in a drawer section.">Remove drawer.</ConfigHint></details>;
     })}
     {drawerRemaining<-.1&&<p className="cad-error" role="alert">Drawers exceed the section by {fmt(-drawerRemaining)}. Reduce drawer heights or enlarge this section.</p>}
     <div className="config-actions"><ConfigHint label={'Add drawer'} icon={Plus} disabled={drawers.length>=6||drawerRemaining<t+b+75.4} onClick={()=>updateSection(si,{drawers:[...drawers,{id:uid('drawer'),heightMm:Math.min(150,drawerRemaining-t),depthMm:0}]})} reason={drawers.length>=6?'Up to 6 drawers per section.':`${fmt(Math.max(0,drawerRemaining))} left in this section. A drawer needs ${fmt(t+b+75.4)} including its support.`}>Add drawer.</ConfigHint><ConfigHint label={'Equal drawer heights'} icon={ArrowUpDown} disabled={(sh-(drawers.length-1)*t)/drawers.length<b+75.4} onClick={()=>updateSection(si,{drawers:drawers.map(d=>({...d,heightMm:(sh-(drawers.length-1)*t)/drawers.length}))})} reason={`Each drawer would be ${fmt((sh-(drawers.length-1)*t)/drawers.length)}; a drawer needs at least ${fmt(b+75.4)}. Remove a drawer or enlarge the section.`}>Distribute section height evenly after reserving drawer supports.</ConfigHint></div>
    </>}
    {section.type==='divider'&&<div className="mt-3"><ConfigNumber label="Divider slots" value={section.children.length} min={2} max={6} onChange={n=>{if(!Number.isInteger(n)||n<2||n>6)return;updateSection(si,{children:equalWidths(Array.from({length:n},(_,i)=>section.children[i]??compartmentDefault(uid('slot'),0,0)),comp.widthMm,t)});}}/>{section.children.map((child,ci)=><Compartment key={child.id} comp={child} rearWidth={(rearWidth-(section.children.length-1)*t)*child.widthMm/(comp.widthMm-(section.children.length-1)*t)} leftInset={ci===0?leftInset:0} index={ci} depth={depth+1} height={sh} input={input} manual={false} parentPath={sid} onChange={next=>updateSection(si,{children:section.children.map((c,i)=>i===ci?next:c)})}/>)}</div>}

   </section>;
  })}
  {marker?.end&&<div className="cad-section-drop" aria-hidden="true"/>}
  <div className="config-actions"><ConfigHint label={'Add section'} icon={Plus} disabled={!canAdd} onClick={()=>onChange({...comp,sections:[{...sectionDefault(uid('section')),heightMm:NaN},...comp.sections]})} reason={addReason}>Add section.</ConfigHint>{onRemove&&<ConfigHint label={`Remove compartment ${index+1}`} icon={Trash2} tone="danger" onClick={onRemove}>Remove compartment.</ConfigHint>}</div>
 </details>;
}

const WORKSHOP_KEY='cutplan.cabinet.workshopOpen';
const WORKSHOP_FIELDS=['backFitting','grooveDepthMm','grooveOffsetMm','edgeBandDeduct','doorGapMm','shelfSideClearanceMm','backSetbackMm'];
const SIZE_RANGE:Record<string,[number,number]>={widthMm:[100,2400],heightMm:[100,2700],depthMm:[100,900]};
/** A field with its blocking error directly underneath. */
function Field({error,children,wide=false}:{error?:string;children:ReactNode;wide?:boolean}){return <div className={`min-w-0${wide?' col-span-2':''}`}>{children}{error&&<p className="cad-field-error" role="alert">{error}</p>}</div>;}

export function CabinetConfig({input,onChange,disabled,onApply,onCancel,error:geometryError,catalog={items:[],compatibility:[]},catalogLoading=false,onHighlight}:{input:CabinetInput;onChange:(value:CabinetInput)=>void;disabled:boolean;onApply:()=>void;onCancel:()=>void;error?:string;catalog?:MaterialCatalog;catalogLoading?:boolean;catalogError?:string;retryCatalog?:()=>void;onHighlight?:(path:string|null)=>void}){
 const [notice,setNotice]=useState(''),{unit}=useMeasurementUnit(),[picking,setPicking]=useState(false);
 const pristine=JSON.stringify(input)===JSON.stringify(defaultFurniture('cabinet'));
 const layout=cabinetCompartments(input),inner=cabinetInterior(input),t=input.bodyThicknessMm;
 const frames=doorFrameLayout(layout,inner.height,t,input.doorGapMm);
 const unassigned=calculateCabinet({...input,panelOverrides:undefined});
 const calculation=calculateCabinet(input),issues=calculation.issues??[];
 const boardIssues=input.materialDefaults&&!catalogLoading?validateMaterials(materialAssignments(input,calculation.panels),catalog):[];
 const error=geometryError??boardIssues[0]?.replace(/^default\/body:/,'Body board:').replace(/^default\/back:/,'Back board:').replace(/^default\/front:/,'Door board:');
 const removable=unassigned.blockingErrors.length?[]:Object.keys(input.panelOverrides??{}).filter(id=>!unassigned.panels.some(panel=>panel.panelId===id));
 const fieldError=(key:string)=>calculation.blockingErrors.find(e=>e.field===key)?.message;
 const workshopError=WORKSHOP_FIELDS.some(key=>fieldError(key));
 // The form only mounts after a user opens the dimensions task, so browser storage is available.
 const [workshopOpen,setWorkshopOpen]=useState(()=>{try{return typeof window!=='undefined'&&localStorage.getItem(WORKSHOP_KEY)==='1';}catch{return false;}});
 const toggleWorkshop=(open:boolean)=>{setWorkshopOpen(open);try{localStorage.setItem(WORKSHOP_KEY,open?'1':'0');}catch{}};
 const change=(patch:Partial<CabinetInput>)=>onChange({...input,...patch});
 const length=(label:string,key:keyof CabinetInput,fixedMm=false)=><Field key={key} error={fieldError(key)}><MeasurementInput label={label} value={String(input[key])} fixedMm={fixedMm} invalid={Boolean(fieldError(key))} onChange={value=>{
  const next={...input,[key]:parse(value)};
  if(input.compartmentMode==='manual'&&['widthMm','bodyThicknessMm'].includes(key)&&Number.isFinite(parse(value))){const width=cabinetInterior(next).width,old=layout.reduce((sum,c)=>sum+c.widthMm,0),clear=width-(layout.length-1)*next.bodyThicknessMm;next.compartments=layout.map(c=>({...c,widthMm:c.widthMm*clear/old}));}
  if(input.compartmentMode&&['widthMm','bodyThicknessMm'].includes(key)&&Number.isFinite(parse(value)))next.compartments=cabinetCompartments(next).map(c=>fitNestedWidths(c,next.bodyThicknessMm));
  change(next);
 }}/>{SIZE_RANGE[key]&&!fieldError(key)&&<p className="cad-field-hint">{formatMeasurement(SIZE_RANGE[key][0],unit)}–{formatMeasurement(SIZE_RANGE[key][1],unit)}</p>}</Field>;
 /** Single-opening cabinets become a compartment tree on their first layout change. */
 function enabled(type:CabinetSection['type']=input.shelfCount?'shelf':'open'):CabinetCompartment[]{return cabinetCompartments({...input,compartmentMode:'auto'}).map(c=>({...c,sections:[{...sectionDefault('section-1'),type,shelfCount:input.shelfCount||1,children:type==='divider'?equalWidths([compartmentDefault('slot-1',0,0),compartmentDefault('slot-2',0,0)],c.widthMm,t):[]}]}));}
 function update(index:number,comp:CabinetCompartment){const next=layout.map((c,i)=>i===index?comp:c);if(comp.widthMm!==layout[index].widthMm&&next.length>1){const other=index===next.length-1?index-1:next.length-1;next[other]={...next[other],widthMm:next[other].widthMm+layout[index].widthMm-comp.widthMm};}change({compartments:next.map(c=>fitNestedWidths(c,t))});}
 const base=input.compartmentMode?layout:enabled();
 const roomForCompartment=inner.width-(base.length*t)-(base.length+1)*50;
 const addCompartmentReason=base.length>=6?'Up to 6 compartments.':`Needs ${formatMeasurement(Math.max(0,-roomForCompartment),unit)} more width. Each compartment needs 50 mm plus a ${t} mm partition.`;
 function addCompartment(){const tree=[...base,compartmentDefault(uid('comp'),0,input.doorCount?1:0)];change(input.compartmentMode==='manual'?{compartments:equalWidths(tree,inner.width,t)}:{compartmentMode:input.compartmentMode??'auto',compartments:tree});}
 const overall=calculation.overallMm,proud=overall&&!input.corner&&overall.depth>input.depthMm+.1;
 const differs=overall&&(Math.abs(overall.width-input.widthMm)>.1||Math.abs(overall.height-input.heightMm)>.1||proud);
 if(picking)return <TemplatePicker current={input} customised={!pristine} onClose={()=>setPicking(false)} onPick={next=>{onChange(next);setPicking(false);requestAnimationFrame(()=>document.querySelector('.cabinet-config')?.closest('.cad-inspector-scroll')?.scrollTo({top:0}));}}/>;
 return <IssueContext.Provider value={{byPath:issuesByPath(issues),highlight:onHighlight??(()=>{})}}><form className="cabinet-config" onSubmit={e=>{e.preventDefault();if(!error&&!disabled)onApply();}} onPointerLeave={()=>onHighlight?.(null)}><fieldset disabled={disabled}>
  {pristine&&<div className="cad-card mb-4 rounded-md border border-[var(--border)] p-3"><p className="text-xs font-semibold">New cabinet</p><p className="cad-help mt-1">Start from a wardrobe, TV unit, bookshelf or another template, or build from this box.</p><button type="button" className="cad-primary" onClick={()=>setPicking(true)}><LayoutTemplate size={14} aria-hidden="true"/> Browse templates</button></div>}
  <CabinetIssues issues={issues} input={input} onChange={onChange} disabled={disabled}/>
  <div className="flex items-center justify-between gap-2"><h3 className="cad-section-title">Size</h3><div className="flex items-center gap-1">{<button type="button" className="cad-issue-action" disabled={disabled} onClick={()=>setPicking(true)}><LayoutTemplate size={12} aria-hidden="true"/>Templates</button>}<ConfigHint label="Size and units" icon={Ruler}>Carcass dimensions. Display units convert measurements without changing physical sizes.</ConfigHint></div></div>
  <div className="cad-fields">{length('Width','widthMm')}{length('Height','heightMm')}{length('Depth','depthMm')}<UnitSelect/></div>
  {differs&&<p className="mt-2 text-xs text-muted tabular-nums" aria-label="Overall size with fronts">Overall with fronts {formatMeasurement(overall.width,unit)} × {formatMeasurement(overall.height,unit)} × {formatMeasurement(overall.depth,unit)}{proud?` · fronts stand ${formatMeasurement(overall.depth-input.depthMm,unit)} proud of the carcass`:''}</p>}
  <BuiltInFields input={input} onChange={onChange}/>
  <details open className="mt-5"><summary className="cad-section-title cursor-pointer">Construction</summary><div className="cad-fields mt-2">
   <Choice label="Door position" value={input.doorPosition??'inset'} items={[["inset","Inside opening"],["overlay","Outside carcass"]]} onChange={v=>change({doorPosition:v as CabinetInput['doorPosition']})}/>
   <Field wide error={fieldError('backPosition')}><Choice label="Back position" value={input.backPosition} items={[["inset","Inset back"],["outside","Outside back"],["none","No back"]]} onChange={v=>change({backPosition:v as CabinetInput['backPosition']})}/></Field>
   <Field wide error={fieldError('topStyle')}><Choice label="Top" value={input.topStyle??'panel'} items={[["panel","Top panel"],["rails","Top rails (under a worktop)"]]} hint={<ConfigHint label="Top rails help" icon={Info}>Kitchen base and sink units carry a worktop, so a 100 mm front rail and a rear rail replace the full top panel.</ConfigHint>} onChange={v=>{const next={...input};if(v==='rails')next.topStyle='rails';else delete next.topStyle;onChange(next);}}/></Field>
   <Choice label="Drawer slides" value={input.slideSystem??'side-mount'} items={[["side-mount","Side-mount"],["undermount","Undermount"]]} hint={<ConfigHint label="Drawer slide help" icon={Info}>Side-mount ball-bearing slides need about 12.7 mm each side. Undermount runners hide under the box: inside box width is the opening less 42 mm and sides are at most 16 mm thick. Box depth always matches a standard slide length.</ConfigHint>} onChange={v=>{const next={...input};if(v==='undermount')next.slideSystem='undermount';else delete next.slideSystem;onChange(next);}}/>
   {input.topStyle!=='rails'&&<div className="col-span-2"><Toggle label="Overhanging top" checked={Boolean(input.topOverhang)} onChange={on=>{const next={...input};if(on)next.topOverhang={sideMm:15,frontMm:20};else delete next.topOverhang;onChange(next);}}/></div>}
   {input.topOverhang&&<>
    <Field error={fieldError('topOverhang')}><MeasurementInput label="Top overhang, sides" fixedMm value={String(input.topOverhang.sideMm)} onChange={v=>change({topOverhang:{...input.topOverhang!,sideMm:parse(v)}})}/></Field>
    <Field><MeasurementInput label="Top overhang, front" fixedMm value={String(input.topOverhang.frontMm)} onChange={v=>change({topOverhang:{...input.topOverhang!,frontMm:parse(v)}})}/></Field>
   </>}
   {input.topStyle!=='rails'&&!input.basin&&<div className="col-span-2"><Field error={fieldError('glassTop')}><Toggle label="Glass top plate" checked={input.glassTop===true} onChange={on=>{const next={...input};if(on)next.glassTop=true;else delete next.glassTop;onChange(next);}}/></Field></div>}
   {!input.glassTop&&<div className="col-span-2"><Toggle label="Washbasin on top" checked={Boolean(input.basin)} onChange={on=>{const next={...input};if(on)next.basin={widthMm:Math.round(input.widthMm+10),depthMm:Math.round(input.depthMm+10),heightMm:120};else delete next.basin;onChange(next);}}/></div>}
   {input.basin&&<>
    <Field error={fieldError('basin')}><MeasurementInput label="Basin width" value={String(input.basin.widthMm)} onChange={v=>change({basin:{...input.basin!,widthMm:parse(v)}})}/></Field>
    <Field><MeasurementInput label="Basin depth" value={String(input.basin.depthMm)} onChange={v=>change({basin:{...input.basin!,depthMm:parse(v)}})}/></Field>
   </>}
   {input.mounting!=='wall'&&<Field wide error={fieldError('legs')}><Choice label="Base" value={input.legs?'legs':'plinth'} items={[["plinth","Plinth"],["legs","Legs"]]} hint={<ConfigHint label="Base help" icon={Info}>Plinth: a recessed board under the bottom panel. Legs: bought-in legs at the corners, with a middle pair on cabinets over 1200 mm wide. The raised bottom sets the leg length.</ConfigHint>} onChange={v=>{const next={...input};if(v==='legs'){next.legs={section:'square',sizeMm:40,insetMm:20,material:'timber',stretcher:'none'};if(next.skirtingHeightMm<60)next.skirtingHeightMm=150;}else delete next.legs;onChange(next);}}/></Field>}
   {length(input.legs?'Leg height':'Raised bottom','skirtingHeightMm')}
   {input.mounting!=='wall'&&<Field wide error={fieldError('corner')}><Choice label="Corner return" value={input.corner?.side??'none'} items={[["none","None"],["left","Left"],["right","Right"]]} hint={<ConfigHint label="Corner return help" icon={Info}>An L-shaped corner unit. The return runs forward along the side wall from the left or right end and opens into the main cabinet, so the main compartment behind it has no doors.</ConfigHint>} onChange={v=>{const next={...input};if(v==='none')delete next.corner;else next.corner={...(input.corner??{returnWidthMm:Math.round(input.depthMm+560+input.bodyThicknessMm),layout:'hang-door'}),side:v as CabinetCorner['side']};onChange(next);}}/></Field>}
   {input.corner&&<>
    <Field error={fieldError('corner')}><MeasurementInput label="Return length" value={String(input.corner.returnWidthMm)} onChange={v=>change({corner:{...input.corner!,returnWidthMm:parse(v)}})}/></Field>
    <Field><MeasurementInput label="Return depth" value={String(input.corner.returnDepthMm??input.depthMm)} onChange={v=>{const n=parse(v);change({corner:{...input.corner!,returnDepthMm:n===input.depthMm?undefined:n}});}}/></Field>
    <ConfigSelect label="Return layout" value={input.corner.layout??'hang-door'} onChange={v=>change({corner:{...input.corner!,layout:v as CornerReturnLayout}})}>{([['hang-door','Hanging, one door'],['hang-open','Hanging, open'],['shelves-hang-open','Shelves and hanging, open'],['shelves-hang-doors','Shelves and hanging, doors']] as const).map(([id,label])=><option key={id} value={id}>{label}</option>)}</ConfigSelect>
   </>}
   {input.legs&&<>
    <ConfigSelect label="Leg style" value={`${input.legs.material}-${input.legs.section}`} onChange={v=>{const [material,section]=v.split('-') as [LegStand['material'],LegStand['section']];change({legs:{...input.legs!,material,section,sizeMm:section==='caster'?50:material==='steel'?(section==='round'?30:25):40,...(section==='caster'?{stretcher:'none' as const}:{})}});}}>{[['timber-square','Timber, square'],['timber-round','Timber, tapered round'],['steel-square','Steel, square'],['steel-round','Steel, round'],['steel-caster','Castors']].map(([id,label])=><option key={id} value={id}>{label}</option>)}</ConfigSelect>
    <ConfigSelect label="Stretchers" value={input.legs.stretcher} onChange={v=>change({legs:{...input.legs!,stretcher:v as LegStand['stretcher']}})}>{[['none','None'],['perimeter','Around the base'],['cross','Cross brace']].map(([id,label])=><option key={id} value={id}>{label}</option>)}</ConfigSelect>
   </>}
  </div></details>
  <details open={workshopOpen||workshopError} onToggle={e=>{const open=(e.currentTarget as HTMLDetailsElement).open;if(open!==(workshopOpen||workshopError))toggleWorkshop(open);}} className="mt-3"><summary className="cursor-pointer text-xs font-semibold">Workshop settings<span className="ml-2 font-normal text-muted">fit gaps, back fitting, edge banding</span></summary><div className="cad-fields mt-2">
   {input.backPosition==='inset'&&<Field wide error={fieldError('backFitting')}><Choice label="Back fitting" value={input.backFitting??'flush'} items={[["flush","Flush at rear"],["groove","In grooves"]]} hint={<ConfigHint label="Back fitting help" icon={Info}>Flush: the back is cut to the opening and fixed at the rear. Grooves: the back slides into grooves in the sides, top and bottom, so it is cut larger by twice the groove depth less 1 mm play.</ConfigHint>} onChange={v=>{const next={...input};if(v==='groove')next.backFitting='groove';else{delete next.backFitting;delete next.grooveDepthMm;delete next.grooveOffsetMm;}onChange(next);}}/></Field>}
   {input.backFitting==='groove'&&<><Field error={fieldError('grooveDepthMm')}><MeasurementInput label="Groove depth" fixedMm value={String(input.grooveDepthMm??GROOVE.depthMm)} invalid={Boolean(fieldError('grooveDepthMm'))} onChange={v=>change({grooveDepthMm:parse(v)})}/></Field><Field error={fieldError('grooveOffsetMm')}><MeasurementInput label="Groove from rear" fixedMm value={String(input.grooveOffsetMm??GROOVE.offsetMm)} invalid={Boolean(fieldError('grooveOffsetMm'))} onChange={v=>change({grooveOffsetMm:parse(v)})}/></Field></>}
   {length('Door gap','doorGapMm',true)}{length('Shelf side clearance','shelfSideClearanceMm',true)}
   <div className="col-span-2"><Toggle label="Deduct edge banding from cut sizes" checked={input.edgeBandDeduct===true} onChange={on=>{const next={...input};if(on)next.edgeBandDeduct=true;else delete next.edgeBandDeduct;onChange(next);}}/></div>
  </div>
  <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted" aria-label="Construction thicknesses"><span>Body {input.bodyThicknessMm} mm</span><span>Back {input.backThicknessMm} mm</span><span>Doors {input.doorThicknessMm} mm</span></div><div className="mt-1 flex items-center gap-1 text-xs text-muted"><span>Fit settings · mm</span><ConfigHint label="Construction settings" icon={Info}>Thickness, door gap, shelf-side clearance and drawer-slide clearance always use millimeters. Thickness follows the chosen boards under Materials. Proposed construction requires manufacturing review.</ConfigHint></div></details>
  <div className="flex items-center justify-between gap-2"><h3 className="cad-section-title">Layout</h3>{input.compartmentMode&&<Toggle label="Automatic compartment widths" text="Auto widths" checked={input.compartmentMode==='auto'} onChange={auto=>{change({compartmentMode:auto?'auto':'manual',compartments:layout});setNotice(auto?'Automatic widths: compartments share the clear width.':'Manual widths: edit each compartment width; the last one balances.');}}/>}</div>
  {notice&&<p role="status" className="sr-only">{notice}</p>}
  <div className="my-2 grid grid-cols-2 gap-2"><SpaceValue label="Clear width" value={formatMeasurement(inner.width,unit)} description="Width between the cabinet sides, before internal partitions." icon={ArrowLeftRight} tone="available"/><SpaceValue label="Partitions" value={`${Math.max(0,layout.length-1)} × ${t} mm`} description="Vertical boards between compartments. Automatic widths retain configured compartments when the cabinet shrinks." icon={Columns2} tone="info"/></div>
  {!input.compartmentMode&&<section className="cad-card my-3 rounded-md border border-[var(--border)] p-3" aria-label="Compartment 1" data-path="layout/whole">
   <h4 className="text-xs font-semibold">Compartment 1<span className="ml-2 font-normal text-muted">{formatMeasurement(inner.width,unit)} · {input.doorCount?`${input.doorCount} ${input.doorCount===1?'door':'doors'}`:'no doors'} · {input.shelfCount} {input.shelfCount===1?'shelf':'shelves'}</span></h4>
   <div className="cad-fields mt-2">
    <ConfigSelect label="Section type" value="shelf" onChange={v=>{if(v!=='shelf')change({compartmentMode:'auto',compartments:enabled(v as CabinetSection['type'])});}}>{[['shelf','Shelves'],['open','Open space'],['drawer','Drawers'],['hanging','Hanging space'],['divider','Side-by-side divider']].map(([id,label])=><option key={id} value={id}>{label}</option>)}</ConfigSelect>
    <ConfigNumber label="Shelves" value={input.shelfCount} max={20} onChange={shelfCount=>change({shelfCount})}/>
    <ConfigSelect label="Doors" value={input.doorCount} onChange={v=>change({doorCount:Number(v)})}>{[0,1,2].map(n=><option key={n}>{n}</option>)}</ConfigSelect>
   </div>
   <p className="cad-help mt-2">Choose drawers, hanging space or a divider, or add a compartment, to split the cabinet into sections.</p>
  </section>}
  {input.compartmentMode&&layout.map((comp,i)=><Compartment key={comp.id} comp={comp} siblings={layout.length} rearWidth={comp.widthMm+(frames[i].leftFrame?t/2:0)-(frames[i].rightFrame?t/2:0)} leftInset={frames[i].leftFrame?t:0} index={i} height={inner.height} input={input} manual={input.compartmentMode==='manual'} onChange={next=>update(i,next)} onRemove={input.compartmentMode==='manual'&&layout.length>1?()=>change({compartments:equalWidths(layout.filter((_,j)=>j!==i),inner.width,t)}):undefined}/>)}
  <div className="config-actions"><ConfigHint label={'Add compartment'} icon={Columns2} disabled={base.length>=6||roomForCompartment<0} onClick={addCompartment} reason={addCompartmentReason}>Add compartment.</ConfigHint>{input.compartmentMode==='manual'&&<ConfigHint label={'Equal widths'} icon={ArrowLeftRight} onClick={()=>change({compartments:equalWidths(layout,inner.width,t)})}>Distribute clear width evenly after reserving partitions.</ConfigHint>}</div>
 </fieldset>{pendingHeight(layout)&&<p className="cad-help" role="status">Set a height for the new section, or choose Auto.</p>}{error&&!pendingHeight(layout)&&!issues.some(issue=>issue.message===error)&&<p className="cad-error" role="alert">{error}</p>}{removable.length>0&&<div className="my-3"><p className="cad-help">This layout removes {removable.length} assigned panels. Surviving panel assignments are retained.</p><button type="button" disabled={disabled} onClick={()=>{const overrides={...input.panelOverrides};for(const id of removable)delete overrides[id];change({panelOverrides:overrides});}}>Clear materials for removed panels</button></div>}<div className="cad-dialog-actions"><button type="button" onClick={onCancel}>Cancel</button><button type="submit" className="cad-primary" disabled={disabled||Boolean(error)}>Apply measurements</button></div></form></IssueContext.Provider>;
}
