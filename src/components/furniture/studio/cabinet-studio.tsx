'use client';
import {useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState,type KeyboardEvent as ReactKeyboardEvent,type ReactNode} from 'react';
import {ArrowLeftRight,ArrowLeftToLine,ArrowRightToLine,Archive,Box,ChevronUp,CircleHelp,DoorOpen,Ellipsis,Eye,LayoutGrid,LayoutTemplate,LibraryBig,Maximize2,PanelRight,Shirt,SlidersHorizontal,SwatchBook,Trash2,ZoomIn,ZoomOut} from 'lucide-react';
import {calculateCabinet,type CabinetInput} from '@/lib/furniture/cabinet';
import {SHOE_RACK,type SectionContents} from '@/lib/furniture/compartments';
import {bayOf,cabinetParts,cabinetSpaces,doorSummary,equalBays,extendShelf,placePart,removeParts,resizeCabinet,sectionOf,setBayWidth,setContents,setCount,setDoorCount,setDoorKind,setHandle,setHingeSide,setDrawerHeight,setGap,setRack,setRailOffset,type ActionResult,type Part,type Space,type ToolKind} from '@/lib/furniture/cabinet-actions';
import {CONTENT_LABELS,contentItems,contentsFor} from '@/lib/furniture/contents';
import {findPanelClashes} from '@/lib/furniture/collisions';
import {panelVisible} from '@/lib/furniture/presentation';
import {designWarnings,type DesignWarning} from '@/lib/furniture/design-warnings';
import {drawingBays} from '@/lib/furniture/drawings';
import {openDoors,openUnits,shownOpen,toggleOpen,type OpenState} from '@/lib/furniture/opening';
import type {HandleType} from '@/lib/furniture/purchased';
import {panelBounds} from '@/lib/furniture/editor';
import type {MaterialCatalog} from '@/lib/furniture/materials';
import type {Aim,StudioView} from '@/components/three/studio-scene';
import {UnitOptions,useMeasurementUnit} from '@/components/measurement/unit-provider';
import {formatMeasurement,isImperial,type MeasurementUnit} from '@/lib/measurement';
import {LengthField,PartIcon,Stepper} from './studio-fields';
import {StudioDrawings} from './studio-drawings';
import {StudioViewport,type Ghost} from './studio-viewport';
import {StudioHelp,rememberTips,tipsSeen} from './studio-help';
import styles from './cabinet-studio.module.css';

const TOOLS:[ToolKind,string,string][]=[['drawer','Drawer','a drawer'],['shelf','Shelf','a shelf'],['rack','Shoe rack','a shoe rack'],['rail','Rail','a hanging rail'],['upright','Upright','an upright']];
const DOOR_KINDS=[['hinged','Hinged doors'],['sliding','Sliding doors']] as const;
const HANDLES:[HandleType,string][]=[['knob','Knobs'],['bar','Bar handles'],['profile','Edge profile handles'],['push','Push to open'],['none','No handles']];
const PLURAL:Partial<Record<Part['kind'],string>>={drawer:'drawer stacks',rack:'shoe rack stacks',rail:'rails',shelf:'shelves',shelves:'shelf sets',upright:'uprights',door:'doors',carcass:'panels'};
const EDITABLE=new Set<Part['kind']>(['drawer','rack','rail','shelf','shelves','upright']);
const CONTENT_ICONS={clothes:Shirt,shoes:PartIcon.rack,boxes:Archive,pillows:PartIcon.pillows,folded:PartIcon.folded,books:LibraryBig,organiser:LayoutGrid} satisfies Record<SectionContents,unknown>;
const LABELLED=new Set<Part['kind']>(['drawer','rack','shelf','shelves','rail']);
type Props={
  input:CabinetInput;catalog:MaterialCatalog;disabled:boolean;
  /** The editor's 3D, 2D and Sheets switch, placed inside this toolbar. */
  modes:ReactNode;
  onCommit:(input:CabinetInput)=>void;onAdvanced:()=>void;onMaterials:()=>void;onTemplates:()=>void;onPanel:(panelId:string)=>void;
  onContext:(panelId:string,at:{x:number;y:number})=>void;onUnavailable:()=>void;
  /** The panel chosen elsewhere in the editor, such as in the cut list. */ panel:string;
  /** Path of the layout card the Advanced form is pointing at. */ highlight:string;
  /** Boards or finishes are being chosen, so their colours should show. */ colouring:boolean;
};
/** Screens where the open drawings cover the model instead of sitting beside or below it. Matches cabinet-studio.module.css. */
const COVERED='(max-width:640px),(max-width:900px) and (max-height:899px)';
const media=(query:string)=>window.matchMedia(query).matches;
/** Position and size identify a board: ids may be reused when a space is split. */
const signature=(p:{pose:{positionMm:number[]};widthMm:number;heightMm:number;role:string})=>[p.role,...p.pose.positionMm.map(v=>Math.round(v)),Math.round(p.widthMm),Math.round(p.heightMm)].join();
const same=(values:number[])=>values.every(value=>Math.abs(value-values[0])<.05);

/** Everything the editor derives from one design, recalculated only when the design changes. */
function useModel(input:CabinetInput){
  return useMemo(()=>{
    const calculation=calculateCabinet(input),spaces=cabinetSpaces(input,calculation),parts=cabinetParts(input,calculation),byId=new Map<string,Part>();
    for(const part of parts){for(const id of part.panelIds)byId.set(id,part);if(part.kind==='rail')byId.set(part.path+'/rod',part);}
    return {calculation,contents:contentItems(input,calculation),spaces,parts,byId,units:openUnits(calculation),doorway:doorSummary(input)};
  },[input]);
}

export function CabinetStudio({input,catalog,disabled,modes,onCommit,onAdvanced,onMaterials,onTemplates,onPanel,onContext,onUnavailable,panel,highlight,colouring}:Props){
  const {unit,setUnit}=useMeasurementUnit();
  const [tool,setTool]=useState<ToolKind|null>(null),[aim,setAim]=useState<Aim>(null),[hoverId,setHoverId]=useState(''),[selection,setSelection]=useState<string[]>([]),[several,setSeveral]=useState(false);
  const [doors,setDoors]=useState(true),[base,setBase]=useState(true),[dimensions,setDimensions]=useState(true),[filled,setFilled]=useState(true),[labels,setLabels]=useState(false),[realColors,setRealColors]=useState(false),[drawings,setDrawings]=useState(()=>!media('(max-width:900px)'));
  const [back,setBack]=useState(true),[xray,setXray]=useState(false),[exploded,setExploded]=useState(false);
  const [typing,setTyping]=useState(''),[notice,setNotice]=useState<{text:string;serial:number}|null>(null),[command,setCommand]=useState<{view:StudioView;serial:number}>({view:'iso',serial:0});
  const [opened,setOpened]=useState<OpenState>({}),[menu,setMenu]=useState<'doors'|'inspect'|null>(null),[sheet,setSheet]=useState<'setup'|'view'|null>(null),[helping,setHelping]=useState(false);
  const [tip,setTip]=useState<'pick'|'size'|null>(()=>tipsSeen()?null:'pick'),[touch]=useState(()=>media('(pointer:coarse)'));
  const model=useRef<HTMLDivElement>(null),stripBox=useRef<HTMLDivElement>(null),cameFrom=useRef<Element|null>(null),enterStrip=useRef(false);
  const {calculation,contents,spaces,parts,byId,units,doorway}=useModel(input);
  const opening=useMemo(()=>shownOpen(units,opened,doors),[units,opened,doors]);
  const active=disabled?null:tool,selected=useMemo(()=>selection.flatMap(id=>parts.find(part=>part.id===id)??[]),[selection,parts]);
  const ids=useCallback((part:Part)=>part.kind==='rail'?[part.path+'/rod']:part.panelIds,[]);
  const marks=useMemo(()=>({selected:new Set(selected.flatMap(ids)),hover:new Set([...!active&&byId.get(hoverId)?ids(byId.get(hoverId)!):[],...highlight?[...byId.keys()].filter(id=>id.startsWith(highlight)||id===highlight.slice(0,-1)):[]])}),[selected,hoverId,byId,active,ids,highlight]);
  const visibility=useMemo(()=>({doors,back,base,dimensions:dimensions&&!exploded,contents:filled,xray,exploded}),[doors,back,base,dimensions,filled,xray,exploded]);
  // The overlap check runs only while X-ray is on: it compares every pair of boards.
  const check=useMemo(()=>xray?findPanelClashes(calculation.panels.filter(p=>panelVisible(p,!doors,!back))):{clashes:[],unsupportedPanels:[]},[xray,calculation,doors,back]);
  const pairs=new Set(check.clashes.map(clash=>clash.panelIds.join('/'))).size,anyOpen=Object.values(opening).some(amount=>amount>0);
  const drawn=useMemo(()=>filled?contents:[],[filled,contents]);
  const hasDoors=calculation.panels.some(p=>p.role==='door')||Boolean(calculation.glassParts?.some(p=>p.role==='door')),hasBase=input.skirtingHeightMm>0||Boolean(input.legs);
  const snapMm=isImperial(unit)?25.4:50;

  // Pointer moves inside one 5 mm step keep the same aim, so the preview is not recalculated for them.
  const pointAt=useCallback((next:Aim)=>setAim(previous=>{
    if(!next)return null;
    const x=Math.round(next.x/5)*5,y=Math.round(next.y/5)*5;
    return previous&&previous.space===next.space&&previous.x===x&&previous.y===y?previous:{space:next.space,x,y};
  }),[]);
  // The preview is the real result of the click, so what is shown is what is added.
  const ghost=useMemo<Ghost>(()=>{
    if(!active||!aim||!spaces.some(space=>space.id===aim.space.id))return null;
    const result=placePart(input,{tool:active,spaceId:aim.space.id,xMm:aim.x,yMm:aim.y,snapMm});if(!result.ok)return {space:aim.space,ok:false,panels:[],rods:[]};
    const next=calculateCabinet(result.input),old=new Set(calculation.panels.map(signature)),rods=new Set((calculation.hardware??[]).map(rod=>rod.positionMm.map(Math.round).join()));
    return {space:aim.space,ok:true,panels:next.panels.filter(p=>p.role!=='back'&&p.role!=='door'&&!old.has(signature(p))),rods:(next.hardware??[]).filter(rod=>!rods.has(rod.positionMm.map(Math.round).join()))};
  },[active,aim,input,calculation,spaces,snapMm]);

  // Drawings that would now cover the whole model close, for example when a window is made narrow.
  useEffect(()=>{const query=window.matchMedia(COVERED),change=()=>{if(query.matches)setDrawings(false);};query.addEventListener('change',change);return()=>query.removeEventListener('change',change);},[]);
  const say=useCallback((text:string)=>setNotice(previous=>({text,serial:(previous?.serial??0)+1})),[]);
  useEffect(()=>{if(!notice)return;const timer=setTimeout(()=>setNotice(null),7000);return()=>clearTimeout(timer);},[notice]);
  /** One action, one undo step. A refusal changes nothing and says why. */
  function run(result:ActionResult){if(!result.ok){say(result.reason);return false;}setNotice(null);onCommit(result.input);return true;}
  function choose(next:ToolKind){setAim(null);setTyping('');setSheet(null);setMenu(null);if(tool===next){setTool(null);return;}setTool(next);clearSelection();setDoors(false);setExploded(false);setNotice(null);}
  function finish(){setTool(null);setAim(null);}
  function place(target:Aim){
    if(!active||!target)return;
    const result=placePart(input,{tool:active,spaceId:target.space.id,xMm:target.x,yMm:target.y,snapMm});
    // Parts added in one go stay selected together, so the strip can size them all.
    if(!run(result))return;
    if(tip==='pick')setTip('size');
    if(result.ok&&result.created)setSelection(previous=>[...previous.filter(id=>id.split(':')[0]===active),result.created!]);
  }
  const clearSelection=useCallback(()=>{setSelection([]);onPanel('');},[onPanel]);
  const [coloured,setColoured]=useState(false);
  if(colouring!==coloured){setColoured(colouring);if(colouring)setRealColors(true);}
  // A panel picked in the cut list or another tool is selected here too.
  const [followed,setFollowed]=useState(panel);
  if(panel!==followed){setFollowed(panel);const part=byId.get(panel);if(part&&!selection.includes(part.id))setSelection([part.id]);}
  /** Close the strip. Keyboard focus inside it goes back to where it came from. */
  function closeStrip(){
    const inside=stripBox.current?.contains(document.activeElement);clearSelection();
    if(inside)requestAnimationFrame(()=>{const target=cameFrom.current?.isConnected?cameFrom.current:model.current?.querySelector('canvas');(target as HTMLElement|SVGElement|null|undefined)?.focus();});
  }
  useLayoutEffect(()=>{if(enterStrip.current&&stripBox.current){enterStrip.current=false;stripBox.current.focus();}});
  function select(id:string,additive:boolean,byKeyboard=false){
    setTyping('');const part=byId.get(id);
    if(!part){if(!additive&&!several)clearSelection();return;}
    onPanel((additive||several)&&selection.includes(part.id)||!part.panelIds.includes(id)?'':id);
    if(byKeyboard&&!additive&&!several){cameFrom.current=document.activeElement;enterStrip.current=true;}
    setSelection(previous=>{
      if(!(additive||several))return [part.id];
      if(previous.includes(part.id))return previous.filter(value=>value!==part.id);
      return [...previous.filter(value=>value.split(':')[0]===part.kind),part.id];
    });
  }
  /** Right-click opens or closes one front or drawer; every other part shows its actions. */
  function context(id:string,at:{x:number;y:number}){
    const unit=units.find(item=>item.panelIds.includes(id));
    if(unit){setOpened(state=>toggleOpen(units,state,[unit.id],doors));return;}
    const part=byId.get(id);if(part)setSelection([part.id]);if(part?.panelIds.includes(id))onContext(id,at);
  }
  /** Show the doors whenever they are being changed. */
  function changeDoors(result:ActionResult){if(run(result)){setDoors(true);finish();}}
  function doorsIn(paths:string[]|undefined,count?:number){
    const result=setDoorCount(input,paths,count);changeDoors(result);
    // The second leaf may be gone, so keep the first one selected.
    if(result.ok)setSelection(previous=>[...new Set(previous.map(id=>id.startsWith('door:')?id.replace(/door-\d+$/,'door-1'):id))]);
  }
  const bays=useMemo(()=>drawingBays(input,calculation),[input,calculation]);
  const warnings=useMemo(()=>designWarnings(input,calculation),[input,calculation]);
  /** Select the part a warning is about, with the doors out of the way unless it is a door. */
  function showWarning({target,panelId}:DesignWarning){
    const owner=target?.slice(0,target.lastIndexOf('/'));
    const part=(panelId&&byId.get(panelId))||(target&&byId.get(target+'/rod'))||parts.find(item=>item.path===target)||parts.find(item=>item.path===owner)||parts.find(item=>target&&item.path.startsWith(target+'/'));
    if(!part)return;
    finish();setTyping('');setSelection([part.id]);setDoors(part.kind==='door');if(media(COVERED))setDrawings(false);
  }
  const editable=selected.filter(part=>EDITABLE.has(part.kind));
  function remove(){if(editable.length&&run(removeParts(input,editable)))closeStrip();}
  const keys=useRef<(event:KeyboardEvent)=>void>(()=>{});
  useEffect(()=>{keys.current=event=>{
    if(disabled||event.defaultPrevented||(event.target as HTMLElement).closest?.('input,select,textarea,dialog,[contenteditable=true]'))return;
    if(event.key==='Escape'){if(menu)setMenu(null);else if(sheet)setSheet(null);else if(tool)finish();else if(selection.length)closeStrip();else if(drawings&&media(COVERED))setDrawings(false);}
    if((event.key==='Delete'||event.key==='Backspace')&&editable.length&&!tool){event.preventDefault();remove();}
  };});
  useEffect(()=>{const listen=(event:KeyboardEvent)=>keys.current(event);window.addEventListener('keydown',listen);return()=>window.removeEventListener('keydown',listen);},[]);
  /** The last tip is about sizes, so any typed size completes it. */
  function learned(){if(tip==='size'){setTip(null);rememberTips();}}
  const look=(view:StudioView)=>setCommand(previous=>({view,serial:previous.serial+1}));

  const front=useMemo(()=>{const side=calculation.panels.find(p=>p.role==='side');return side?side.pose.positionMm[2]+side.widthMm/2:input.depthMm;},[calculation,input.depthMm]);
  const show=(mm:number)=>formatMeasurement(mm,unit).replace(/ mm$/,'');
  const dimension=(key:string,label:string,mm:number,at:number[],apply:(mm:number)=>ActionResult,span?:number[],least=20)=><div key={key} className={styles.dimension} data-at={at.join()} data-span={span?.join()} data-least={least}>
    {typing===key?<LengthField label={label} mm={mm} autoFocus onCommit={value=>{if(run(apply(value)))learned();}} onDone={()=>setTyping('')}/>:<button type="button" disabled={disabled} aria-label={`${label}: ${formatMeasurement(mm,unit)}. Change`} onClick={()=>setTyping(key)}>{show(mm)}</button>}</div>;
  const gap=(space:Space)=>dimension('gap:'+space.id,`Clear height, ${space.bay}`,space.heightMm,[space.x+space.widthMm*.82,space.y+space.heightMm/2,front],value=>setGap(input,space.id,value),[space.x,space.y,front,space.x,space.y+space.heightMm,front]);

  function centreOf(part:Part){
    const rod=part.kind==='rail'?calculation.hardware?.find(item=>item.id===part.path+'/rod'):undefined;
    if(rod)return [rod.positionMm[0],rod.positionMm[1],front];
    const boxes=calculation.panels.filter(p=>part.panelIds.includes(p.panelId)).map(panelBounds);if(!boxes.length)return null;
    const middle=(axis:0|1)=>(Math.min(...boxes.map(b=>b.min[axis]))+Math.max(...boxes.map(b=>b.max[axis])))/2;
    return [middle(0)-Math.min(120,input.widthMm*.08),middle(1),front];
  }
  const markings=labels?parts.filter(part=>LABELLED.has(part.kind)).flatMap(part=>{const at=centreOf(part);return at?[{id:part.id,at:[at[0],at[1]] as [number,number],text:part.label}]:[];}):[];
  function strip(){
    if(!selected.length||typing)return null;
    const kind=selected[0].kind,sections=selected.map(part=>sectionOf(input,part.path)),first=sections[0],last=selected.at(-1)!;
    const boxes=calculation.panels.filter(p=>ids(last).includes(p.panelId)).map(p=>({x:p.pose.positionMm[0],y:panelBounds(p).max[1]}));
    const rod=kind==='rail'?calculation.hardware?.find(item=>item.id===last.path+'/rod'):undefined;
    const at=rod?[rod.positionMm[0],rod.positionMm[1],front]:boxes.length?[boxes.reduce((sum,b)=>sum+b.x,0)/boxes.length,Math.max(...boxes.map(b=>b.y)),front]:[input.widthMm/2,input.heightMm/2,front];
    const title=selected.length>1?`${selected.length} ${PLURAL[kind]??'parts'}`:selected[0].kind==='carcass'||kind==='door'?calculation.panels.find(p=>p.panelId===selected[0].panelIds[0])?.label??selected[0].label:selected[0].label;
    const counts=sections.map(section=>kind==='drawer'?section?.drawers.length??1:section?.shelfCount??1),total=counts.reduce((a,b)=>a+b,0);
    const drawerHeights=sections.flatMap(section=>section?.drawers.map(d=>d.heightMm)??[]),bay=kind==='upright'?calculation.openings?.find(o=>o.id===leftOf(input,last.path)):undefined;
    const shelf=kind==='shelf'&&selected.length===1?calculation.panels.find(p=>p.panelId===selected[0].panelIds[0]):undefined;
    // Contents every selected part can hold. A shelf or rail stands for the space it belongs to.
    const choices=(['rail','rack','drawer','shelf','shelves'].includes(kind)?contentsFor(first):[]).filter(id=>(kind!=='shelf'||(first?.type!=='drawer'&&!first?.rack))&&sections.every(section=>contentsFor(section).includes(id)));
    const beside=(direction:-1|1)=>shelf&&spaces.find(space=>!space.blocked&&shelf.pose.positionMm[1]>space.y&&shelf.pose.positionMm[1]<space.y+space.heightMm&&(direction<0?Math.abs(space.x+space.widthMm-(shelf.pose.positionMm[0]-shelf.widthMm/2)):Math.abs(space.x-(shelf.pose.positionMm[0]+shelf.widthMm/2)))<60);
    const extend=(direction:-1|1)=>{const space=beside(direction);if(!space||!shelf)return null;const Icon=direction<0?ArrowLeftToLine:ArrowRightToLine,label=`Extend shelf into the bay on the ${direction<0?'left':'right'}`;
      return <button type="button" aria-label={label} title={label} onClick={()=>{const result=extendShelf(input,shelf.panelId,space.id);if(run(result)&&result.ok&&result.created)setSelection([result.created]);}}><Icon size={17}/></button>;};
    const inside=units.filter(unit=>selected.some(part=>part.panelIds.some(id=>unit.panelIds.includes(id)))),isOpen=inside.length>0&&inside.every(unit=>opening[unit.id]);
    const bays=kind==='door'?[...new Set(selected.map(part=>part.path))]:[],leaves=bays.map(path=>bayOf(input,path)?.doorCount??0),single=bays.length===1?bayOf(input,bays[0]):undefined;
    const hinge=kind==='door'?calculation.panels.concat(calculation.glassParts??[]).find(p=>p.panelId===selected[0].panelIds[0])?.hingeSide:undefined;
    const board=kind==='carcass'&&selected.length===1?calculation.panels.find(p=>p.panelId===selected[0].panelIds[0]):undefined;
    return <div ref={stripBox} tabIndex={-1} className={styles.strip} role="group" aria-label={`Edit ${title}`} data-at={at.join()} data-clamp="76,16,118,16" style={kind==='upright'?{marginTop:-84}:undefined}>
      <strong>{title}</strong>
      {board&&<small>{show(board.widthMm)} × {show(board.heightMm)} × {formatMeasurement(board.thicknessMm,unit)}</small>}
      {inside.length>0&&<button type="button" aria-label={`${isOpen?'Close':'Open'} ${title}`} title="Right-click a door or drawer to open just that one" onClick={()=>setOpened(state=>toggleOpen(units,state,inside.map(unit=>unit.id),doors))}><DoorOpen size={16}/>{isOpen?'Close':'Open'}</button>}
      {kind==='door'&&leaves.length>0&&<Stepper label="Doors in this bay" value={leaves[0]} mixed={!same(leaves)} min={0} max={2} disabled={disabled} onChange={count=>doorsIn(bays,count)}/>}
      {single?.doorCount===1&&hinge&&<button type="button" disabled={disabled} aria-label={`Move hinges to the ${hinge==='left'?'right':'left'}`} title={`Move hinges to the ${hinge==='left'?'right':'left'}`} onClick={()=>changeDoors(setHingeSide(input,bays,hinge==='left'?'right':'left'))}><ArrowLeftRight size={16}/></button>}
      {(kind==='drawer'||kind==='rack'||kind==='shelves')&&<><Stepper label={kind==='drawer'?'Drawers':kind==='rack'?'Shoe racks':'Shelves'} value={counts[0]} mixed={!same(counts)} max={kind==='drawer'?6:kind==='rack'?8:20} disabled={disabled} onChange={count=>run(setCount(input,selected,count))}/>{selected.length>1&&<small>{same(counts)?`${counts[0]} each · `:''}{total} total</small>}</>}
      {kind==='drawer'&&drawerHeights.length>0&&<LengthField label="Drawer height" short="H" mm={drawerHeights[0]} mixed={!same(drawerHeights)} disabled={disabled} onCommit={value=>run(setDrawerHeight(input,selected,value))}/>}
      {kind==='rack'&&first?.rack&&<><LengthField label="Rack front height" short="Front" mm={first.rack.frontMm} mixed={!same(sections.map(s=>s?.rack?.frontMm??SHOE_RACK.frontMm))} disabled={disabled} onCommit={value=>run(setRack(input,selected,{frontMm:value}))}/><LengthField label="Space above each rack" short="Space" mm={first.rack.gapMm} mixed={!same(sections.map(s=>s?.rack?.gapMm??SHOE_RACK.gapMm))} disabled={disabled} onCommit={value=>run(setRack(input,selected,{gapMm:value}))}/></>}
      {kind==='rail'&&first&&<LengthField label="Rail distance from the top" short="From top" mm={first.rodOffsetMm} mixed={!same(sections.map(s=>s?.rodOffsetMm??0))} disabled={disabled} onCommit={value=>run(setRailOffset(input,selected,value))}/>}
      {bay&&selected.length===1&&<LengthField label="Width of the bay on the left" short="Left bay" mm={bay.widthMm} disabled={disabled} onCommit={value=>run(setBayWidth(input,bay.id,value))}/>}
      {extend(-1)}{extend(1)}
      {choices.length>0&&<div className={styles.contents} role="group" aria-label="Contents">{choices.map(id=>{const Icon=CONTENT_ICONS[id],on=sections.every(section=>section?.contents===id);
        return <button key={id} type="button" aria-label={CONTENT_LABELS[id]} title={on?`Remove ${CONTENT_LABELS[id].toLowerCase()}`:`Show ${CONTENT_LABELS[id].toLowerCase()}. Drawing only, never in the cut list.`} aria-pressed={on} disabled={disabled} onClick={()=>{if(run(setContents(input,selected,on?undefined:id)))setFilled(true);}}><Icon size={18}/></button>;})}</div>}
      {!EDITABLE.has(kind)&&<button type="button" onClick={onMaterials}><SwatchBook size={16}/>Material</button>}
      {selected.length===1&&inside.length>0&&<button type="button" aria-label={`More actions for ${title}`} title="More actions" onClick={event=>{event.stopPropagation();const box=event.currentTarget.getBoundingClientRect();onPanel(selected[0].panelIds[0]);onContext(selected[0].panelIds[0],{x:box.left,y:box.bottom+4});}}><Ellipsis size={17}/></button>}
      {editable.length>0&&<button type="button" className={styles.danger} aria-label={`Delete ${title}`} title="Delete" disabled={disabled} onClick={remove}><Trash2 size={17}/></button>}
    </div>;
  }
  const doorUnits=units.filter(unit=>unit.kind==='door'),amounts=doorUnits.map(unit=>opening[unit.id]??0),level=amounts[0]??0,even=same(amounts),slides=doorUnits.length>0&&doorUnits.every(unit=>unit.sliding);
  const reading=!even?'Mixed':slides?`${Math.round(level*100)}%`:`${Math.round(level*90)}°`,totalDoors=calculation.panels.concat(calculation.glassParts??[]).filter(p=>p.role==='door').length;
  const chip=(label:string,pressed:boolean,toggle:()=>void)=><button type="button" className={styles.chip} aria-pressed={pressed} onClick={toggle}><i aria-hidden="true"/>{label}</button>;
  const click=touch?'Tap':'Click',help=active?`${click} a space to add ${TOOLS.find(([id])=>id===active)![2]}.${touch?'':' Press Esc when you are done.'}`:several?`${click} parts of the same kind to edit them together.`
    :disabled||exploded?'':tip==='pick'?`Start here: choose Drawer, Shelf or another part, then ${click.toLowerCase()} a space.`:tip==='size'?`${click} any size number to type an exact size.`:'';
  const clashText=exploded||anyOpen?'Close the doors and put the cabinet together to check for overlaps.':pairs?`${pairs} overlapping panel ${pairs===1?'pair':'pairs'}, shown in red.`:'No panels overlap by more than 1 mm.';
  /** Arrow keys walk along the part tools. */
  function walk(event:ReactKeyboardEvent<HTMLDivElement>){
    const by=event.key==='ArrowRight'||event.key==='ArrowDown'?1:event.key==='ArrowLeft'||event.key==='ArrowUp'?-1:0,buttons=[...event.currentTarget.querySelectorAll('button')],at=buttons.indexOf(document.activeElement as HTMLButtonElement);
    if(by&&at>=0){event.preventDefault();buttons[(at+by+buttons.length)%buttons.length].focus();}
  }
  // The front view is the keyboard route to every space and part. While it is closed, the model offers the same stops.
  const names=new Map([...calculation.panels,...calculation.glassParts??[]].map(p=>[p.panelId,p.label]));
  const stops=drawings||disabled?null:active?spaces.map((space,i)=>{const at={space,x:space.x+space.widthMm/2,y:space.y+space.heightMm/2};
    return <button key={'stop:'+space.id} type="button" className={styles.stop} data-quiet="" data-at={[at.x,at.y,front].join()} onFocus={()=>pointAt(at)} onBlur={()=>setAim(null)} onClick={()=>place(at)}>{`Add ${TOOLS.find(([id])=>id===active)![1].toLowerCase()} to ${space.bay}, space ${i+1}`}</button>;})
    :parts.filter(part=>part.kind!=='carcass'&&(doors||part.kind!=='door')).map(part=>{const id=ids(part)[0];
      return <button key={'stop:'+part.id} type="button" className={styles.stop} data-quiet="" data-at={(centreOf(part)??[input.widthMm/2,input.heightMm/2,front]).join()} aria-pressed={selection.includes(part.id)} onClick={event=>select(id,event.shiftKey,true)}>{`Select ${part.label}${names.get(id)&&names.get(id)!==part.label?`: ${names.get(id)}`:''}`}</button>;});

  const drawer=(name:'setup'|'view')=>({'data-popup':'','aria-expanded':sheet===name,onClick:()=>{setMenu(null);setSheet(value=>value===name?null:name);}});
  return <div className={styles.studio} data-drawings={drawings||undefined} data-tool={active??'none'} aria-label="Click editor" role="group">
    <div ref={model} className={styles.model} onPointerDown={event=>{if(!(event.target as HTMLElement).closest('[data-popup]')){setMenu(null);setSheet(null);}}}>
      <StudioViewport input={input} calculation={calculation} contents={contents} catalog={catalog} realColors={realColors} visibility={visibility} marks={marks} opening={opening} clashes={check.clashes} spaces={spaces} placing={Boolean(active)} ghost={ghost} command={command}
        onAim={pointAt} onPlace={place} onHover={setHoverId} onSelect={select} onContext={context} onUnavailable={onUnavailable} onPlain={()=>say('A finish picture could not be loaded. Its plain colour is shown.')}>
        {stops}
        {dimensions&&!exploded&&<>
          {dimension('width','Cabinet width',input.widthMm,[input.widthMm/2,-70,front+40],widthMm=>resizeCabinet(input,{widthMm}))}
          {dimension('height','Cabinet height',input.heightMm,[-110,input.heightMm/2,front],heightMm=>resizeCabinet(input,{heightMm}))}
          {dimension('depth','Cabinet depth',input.depthMm,[input.widthMm+110,0,input.depthMm/2],depthMm=>resizeCabinet(input,{depthMm}))}
          {bays.length>1&&bays.map(bay=>dimension('bay:'+bay.id,`${bay.label} width`,bay.widthMm,[bay.x+bay.widthMm/2,input.heightMm+45,front],value=>setBayWidth(input,bay.id,value),[bay.x,0,front,bay.x+bay.widthMm,0,front],34))}
          {!doors&&spaces.map(gap)}
        </>}
        {labels&&!doors&&!exploded&&parts.filter(part=>LABELLED.has(part.kind)).map(part=>{const at=centreOf(part);return at&&<span key={'label:'+part.id} className={styles.caption} data-at={at.join()}>{part.label}</span>;})}
        {strip()}
      </StudioViewport>
      <div className={styles.bar}><div className={styles.lead}><div className={styles.size} role="group" aria-label="Cabinet size">
        <LengthField label="Width" short="W" mm={input.widthMm} disabled={disabled} onCommit={widthMm=>{if(run(resizeCabinet(input,{widthMm})))learned();}}/>
        <LengthField label="Height" short="H" mm={input.heightMm} disabled={disabled} onCommit={heightMm=>{if(run(resizeCabinet(input,{heightMm})))learned();}}/>
        <LengthField label="Depth" short="D" mm={input.depthMm} disabled={disabled} onCommit={depthMm=>{if(run(resizeCabinet(input,{depthMm})))learned();}}/>
      </div>{modes}
      <button type="button" className={styles.compact} {...drawer('setup')}><SlidersHorizontal size={16}/>Setup</button>
      <button type="button" className={styles.compact} {...drawer('view')}><Eye size={16}/>View</button>
      <button type="button" className={styles.compact} aria-label="Open drawings" onClick={()=>{setSheet(null);setDrawings(true);}}><PanelRight size={16}/></button>
      <div className={styles.more} data-popup="" data-open={sheet==='setup'||undefined}>
        <button type="button" onClick={()=>{setSheet(null);onTemplates();}} disabled={disabled}><LayoutTemplate size={16}/>Templates</button>
        <button type="button" onClick={()=>{setSheet(null);onAdvanced();}} disabled={disabled}><SlidersHorizontal size={16}/>Advanced</button>
        <select className={styles.units} aria-label="Units" title="Units, for every project" value={unit} onChange={event=>setUnit(event.target.value as MeasurementUnit)}><UnitOptions/></select>
        {input.compartmentMode==='manual'&&bays.length>1&&!same(bays.map(bay=>bay.widthMm))&&<button type="button" disabled={disabled} onClick={()=>run(equalBays(input))}>Equal bays</button>}
        {hasDoors&&<div className={styles.choices} role="group" aria-label="Door type">{DOOR_KINDS.map(([id,label])=>{const Icon=PartIcon[id];return <button key={id} type="button" aria-label={label} title={label} aria-pressed={doorway.kind===id} disabled={disabled} onClick={()=>{setOpened({});changeDoors(setDoorKind(input,undefined,id));}}><Icon/></button>;})}</div>}
        {(hasDoors||parts.some(part=>part.kind==='drawer'))&&<div className={styles.choices} role="group" aria-label="Handles">{HANDLES.map(([id,label])=>{const Icon=PartIcon[id as keyof typeof PartIcon];return <button key={id} type="button" aria-label={label} title={label} aria-pressed={doorway.handle===id} disabled={disabled} onClick={()=>run(setHandle(input,id))}><Icon/></button>;})}</div>}
      </div></div>
      <div className={styles.tools} role="toolbar" aria-label="Add parts" onKeyDown={walk}>{TOOLS.map(([id,label])=>{const Icon=PartIcon[id];return <button key={id} type="button" aria-label={`Add ${label.toLowerCase()}`} aria-pressed={active===id} disabled={disabled} onClick={()=>choose(id)}><Icon/><span>{label}</span></button>;})}</div></div>
      <div className={styles.foot}><div className={styles.notes}>
        {notice&&<p key={notice.serial} role="alert">{notice.text}</p>}
        {help&&<p role="status" className={styles.help} data-busy={selected.length>0||undefined}>{help}<button type="button" onClick={()=>{if(active||several){finish();setSeveral(false);}else{setTip(null);rememberTips();}}}>{active||several?'Done':'Got it'}</button></p>}
      </div>
      <div className={styles.viewing} data-popup="" data-open={sheet==='view'||undefined}>
      <div className={styles.chips} role="group" aria-label="Show">
        {hasBase&&chip('Base',base,()=>setBase(value=>!value))}
        {hasDoors?<div className={styles.toggle}>{chip('Doors',doors,()=>{setDoors(value=>!value);if(!doors)finish();})}
          <button type="button" className={styles.expand} aria-label="Door settings" title="Door settings" aria-expanded={menu==='doors'} onClick={()=>setMenu(value=>value==='doors'?null:'doors')}><ChevronUp size={15}/></button>
          {menu==='doors'&&<div className={styles.popover} role="group" aria-label="Door settings">
            <div><span>Doors per bay</span><Stepper label="Doors per bay" value={doorway.counts[0]} mixed={!same(doorway.counts)} min={0} max={2} disabled={disabled} onChange={count=>doorsIn(undefined,count)}/><small>{totalDoors} total</small></div>
            {doors&&<div><label htmlFor="studio-door-opening">Open</label><input id="studio-door-opening" type="range" min={0} max={18} step={1} value={even?Math.round(level*18):0} aria-valuetext={reading} onChange={event=>setOpened(state=>openDoors(units,state,Number(event.target.value)/18))}/><output>{reading}</output></div>}
          </div>}</div>:<button type="button" className={styles.chip} disabled={disabled} onClick={()=>doorsIn(undefined)}>Add doors</button>}
        {chip('Dimensions',dimensions,()=>setDimensions(value=>!value))}
        {contents.length>0&&chip('Contents',filled,()=>setFilled(value=>!value))}
        {chip('Labels',labels,()=>setLabels(value=>!value))}
        {chip('Real colours',realColors,()=>setRealColors(value=>!value))}
        <div className={styles.toggle}><button type="button" aria-expanded={menu==='inspect'} data-on={xray||exploded||!back||undefined} onClick={()=>setMenu(value=>value==='inspect'?null:'inspect')}>Inspect<ChevronUp size={15}/></button>
          {menu==='inspect'&&<div className={styles.popover} role="group" aria-label="Inspect">
            <div className={styles.row}>{chip('X-ray',xray,()=>setXray(value=>!value))}{chip('Explode',exploded,()=>{setExploded(value=>!value);finish();})}{calculation.panels.some(p=>p.role==='back')&&chip('Back',back,()=>setBack(value=>!value))}</div>
            {xray&&<p role="status" aria-label="Panel overlap check">{clashText}{check.unsupportedPanels.length>0&&` ${check.unsupportedPanels.length} panels could not be checked.`} This is a visual check, not manufacturing approval.</p>}
          </div>}</div>
        {chip('Select several',several,()=>{setSeveral(value=>!value);finish();})}
      </div>
      <div className={styles.views} role="group" aria-label="View">
        <button type="button" onClick={()=>look('iso')}><Box size={16}/>3D</button><button type="button" onClick={()=>look('front')}>Front</button><button type="button" onClick={()=>look('side')}>Side</button><button type="button" onClick={()=>look('top')}>Top</button>
        <button type="button" aria-label="Zoom out" onClick={()=>look('out')}><ZoomOut size={16}/></button><button type="button" aria-label="Zoom in" onClick={()=>look('in')}><ZoomIn size={16}/></button><button type="button" aria-label="Fit cabinet" onClick={()=>look('fit')}><Maximize2 size={16}/></button>
        <button type="button" aria-label="Drawings" aria-pressed={drawings} title="Drawings" onClick={()=>setDrawings(value=>!value)}><PanelRight size={16}/></button>
        <button type="button" aria-label="Help" title="How this editor works" onClick={()=>{setSheet(null);setHelping(true);}}><CircleHelp size={16}/></button>
      </div></div></div>
    </div>
    {drawings&&<StudioDrawings contents={drawn} bays={bays} input={input} calculation={calculation} spaces={spaces} parts={byId} marks={marks} ghost={ghost} placing={active?TOOLS.find(([id])=>id===active)![1].toLowerCase():null} markings={markings} hasDoors={hasDoors} disabled={disabled} warnings={warnings}
      onAim={pointAt} onPlace={place} onClose={()=>setDrawings(false)} onSelect={(id,additive,byKeyboard)=>{select(id,additive,byKeyboard);if(!additive&&!several&&media(COVERED))setDrawings(false);}} onHover={setHoverId} onContext={context} onCommit={onCommit} onShow={showWarning} onFix={warning=>{if(warning.fix)run({ok:true,input:warning.fix.input});}}/>}
    {helping&&<StudioHelp touch={touch} onClose={()=>setHelping(false)}/>}
  </div>;
}
/** The bay an upright closes on its left side. */
function leftOf(input:CabinetInput,path:string){
  const siblings=(calculateCabinet(input).openings??[]).filter(o=>o.kind==='compartment'&&o.id.slice(0,o.id.lastIndexOf('/'))===path.slice(0,path.lastIndexOf('/')));
  return siblings[siblings.findIndex(o=>o.id===path)-1]?.id??'';
}
