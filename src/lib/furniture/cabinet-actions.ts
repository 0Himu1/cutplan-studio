/** Click-editor operations. Pure: every action returns one complete, calculated design or a plain reason.
 * Bays are the main compartments and divider slots; spaces are the clear openings a part can go into. */
import {calculateCabinet,type Calculation,type CabinetInput,type Panel} from './cabinet.ts';
import {allocateHeight,equalWidths,fitNestedWidths} from './cabinet-allocation.ts';
import {SHOE_RACK,cabinetCompartments,cabinetInterior,compartmentDefault,rackHeight,sectionDefault,sectionMinimumHeight,
  type CabinetCompartment,type CabinetSection,type SectionContents} from './compartments.ts';
import {doorLeaves} from './door-frames.ts';
import type {HandleType} from './purchased.ts';

export type ToolKind='drawer'|'shelf'|'rack'|'rail'|'upright';
export type Space={
  /** Section path, plus '#n' for a gap between the shelves of one shelf section, or '/~floor' for unallocated height. */
  id:string;path:string;slot:number;bay:string;x:number;y:number;widthMm:number;heightMm:number;rail:boolean;
  /** Set when parts cannot be placed here by clicking. */
  blocked?:string;
};
/** drawer, rack, rail and shelves belong to a section; shelf is the board under a section; upright and door belong to a bay. */
export type PartKind='drawer'|'rack'|'rail'|'shelf'|'shelves'|'upright'|'door'|'carcass';
export type Part={id:string;kind:PartKind;path:string;label:string;panelIds:string[]};
export type ActionResult={ok:true;input:CabinetInput;created?:string}|{ok:false;reason:string;target?:string};

export const DRAWER_HEIGHT_MM=180,RAIL_OFFSET_MM=150,MIN_SPACE_MM=50;
const MIN_DRAWER_MM=100,MAX_LEAF_MM=600,EPS=.1;
const fail=(reason:string,target?:string):ActionResult=>({ok:false,reason,...(target?{target}:{})});
const mm=(value:number)=>`${Math.round(value*10)/10} mm`;
const exact=(value:number)=>Math.round(value*1000)/1000;
const flexible=(section:CabinetSection)=>(section.type==='open'||section.type==='hanging')&&!section.appliance;
const parent=(path:string)=>path.slice(0,path.lastIndexOf('/'));
const nextId=(prefix:string,used:string[])=>{let n=1;while(used.includes(prefix+n))n++;return prefix+n;};

/** Legacy cabinets keep their single opening: the same panels, now addressable as one bay. */
export function asTree(input:CabinetInput):CabinetInput{
  if(input.compartmentMode)return {...input,compartments:structuredClone(cabinetCompartments(input))};
  const auto=cabinetCompartments({...input,compartmentMode:'auto',compartments:undefined}),width=cabinetInterior(input).width;
  const section:CabinetSection={...sectionDefault('section-1'),...(input.shelfCount?{type:'shelf' as const,shelfMode:'adjustable' as const,shelfCount:input.shelfCount}:{})};
  const comp:CabinetCompartment={...compartmentDefault('comp-1',width,input.doorCount),sections:[section],...(input.doorCount===1&&input.hingeSide?{hingeSide:input.hingeSide}:{})};
  const next:CabinetInput={...input,compartmentMode:auto.length===1?'auto':'manual',compartments:[comp]};
  delete next.hingeSide;
  if(input.panelOverrides)next.panelOverrides=Object.fromEntries(Object.entries(input.panelOverrides).map(([id,value])=>[id.replace(/^cabinet\/((?:shelf|door)-\d+)$/,'cabinet/layout/comp-1/section-1/$1'),value]));
  return next;
}

type Found={comp:CabinetCompartment;siblings:CabinetCompartment[];index:number;depth:number;top:CabinetCompartment;topSection?:CabinetSection};
function findBay(comps:CabinetCompartment[],path:string):Found|undefined{
  const parts=path.split('/');if(parts[0]!=='layout')return;
  let list=comps,depth=0,top:CabinetCompartment|undefined,topSection:CabinetSection|undefined;
  for(let i=1;i<parts.length;i+=2){
    const index=list.findIndex(comp=>comp.id===parts[i]),comp=list[index];if(!comp)return;
    top??=comp;
    if(i===parts.length-1)return {comp,siblings:list,index,depth,top,...(topSection?{topSection}:{})};
    const section=comp.sections.find(item=>item.id===parts[i+1]);if(!section)return;
    topSection??=section;list=section.children;depth++;
  }
}
function findSection(comps:CabinetCompartment[],path:string){
  const bay=findBay(comps,parent(path));if(!bay)return;
  const at=bay.comp.sections.findIndex(section=>section.id===path.slice(path.lastIndexOf('/')+1));
  return at<0?undefined:{...bay,section:bay.comp.sections[at],at};
}

/** Every clear opening, bottom to top inside each bay. Uses the calculator's own openings, so 2D, 3D and edits agree. */
export function cabinetSpaces(value:CabinetInput,calculated?:Calculation):Space[]{
  const input=asTree(value),comps=input.compartments!,t=input.bodyThicknessMm;
  const openings=(value.compartmentMode&&calculated?calculated:calculateCabinet(input)).openings??[],spaces:Space[]=[];
  for(const opening of openings){
    if(!opening.id.startsWith('layout/'))continue;
    if(opening.kind==='compartment'){
      const bay=findBay(comps,opening.id);if(!bay)continue;
      const empty=allocateHeight(bay.comp.sections.map(s=>s.heightMm),opening.heightMm,t).empty;
      if(empty>=MIN_SPACE_MM+t)spaces.push({id:opening.id+'/~floor',path:opening.id,slot:-1,bay:opening.label,x:opening.x,y:opening.y,widthMm:opening.widthMm,heightMm:empty-t,rail:false});
      continue;
    }
    if(opening.kind!=='section')continue;
    const found=findSection(comps,opening.id);if(!found)continue;
    const {section}=found,bay=openings.find(o=>o.id===parent(opening.id))?.label??'',base={path:opening.id,bay,x:opening.x,widthMm:opening.widthMm};
    if(section.type==='open'||section.type==='hanging')spaces.push({...base,id:opening.id,slot:0,y:opening.y,heightMm:opening.heightMm,rail:section.type==='hanging',...(section.appliance?{blocked:'This space is reserved for an appliance. Change it in Advanced.'}:{})});
    if(section.type==='shelf'&&!section.rack){
      const each=(opening.heightMm-section.shelfCount*t)/(section.shelfCount+1);
      const blocked=section.shelfMaterial==='glass'?'Glass shelves here are spaced as a set. Select a shelf to change their number.':section.shelfMode==='adjustable'?'Adjustable shelves here are spaced as a set. Select a shelf to change their number.':undefined;
      for(let slot=0;slot<=section.shelfCount;slot++)spaces.push({...base,id:`${opening.id}#${slot}`,slot,y:opening.y+slot*(each+t),heightMm:each,rail:false,...(blocked?{blocked}:{})});
    }
  }
  return spaces;
}

/** The editable part a clicked panel or rail belongs to. */
export function partAt(value:CabinetInput,panelId:string,calculated?:Calculation):Part|undefined{
  return locate(value,asTree(value),panelId,calculated??calculateCabinet(value));
}
/** Every editable part once, including rails, which are bought-in and have no panel. */
export function cabinetParts(value:CabinetInput,calculated?:Calculation):Part[]{
  const calculation=calculated??calculateCabinet(value),tree=asTree(value),found=new Map<string,Part>();
  for(const id of [...calculation.panels.map(p=>p.panelId),...(calculation.glassParts??[]).map(p=>p.panelId),...(calculation.hardware??[]).filter(h=>h.id.endsWith('/rod')).map(h=>h.id)]){
    const part=locate(value,tree,id,calculation);if(part&&!found.has(part.id))found.set(part.id,part);
  }
  return [...found.values()];
}
function locate(value:CabinetInput,input:CabinetInput,panelId:string,calculated:Calculation):Part|undefined{
  const comps=input.compartments!;
  let id=panelId.replace(/^cabinet\//,'');
  if(!value.compartmentMode)id=id.replace(/^((?:shelf|door)-\d+)$/,'layout/comp-1/section-1/$1');
  const all=[...calculated.panels,...calculated.glassParts??[]].map(p=>p.panelId);
  const make=(kind:PartKind,path:string,label:string,own:(id:string)=>boolean):Part=>({id:`${kind}:${path}`,kind,path,label,panelIds:all.filter(own)});
  const tail=id.slice(id.lastIndexOf('/')+1);
  if(id.startsWith('layout/')){
    if(tail==='partition'){
      const path=parent(id).replace(/\/door-frame$/,'');
      if(findBay(comps,path))return make('upright',path,'Upright',p=>p===`cabinet/${path}/partition`||p===`cabinet/${path}/door-frame/partition`);
    }
    if(tail==='rod'&&findSection(comps,parent(id)))return make('rail',parent(id),'Rail',()=>false);
    if(/^door-\d+$/.test(tail))return {id:'door:'+id,kind:'door',path:parent(parent(id)),label:'Door',panelIds:[panelId]};
    // Drawer and rack parts sit one level below their section.
    const own=findSection(comps,parent(id)),up=own??findSection(comps,parent(parent(id)));
    if(up){
      const path=own?parent(id):parent(parent(id)),prefix=`cabinet/${path}/`;
      // Door leaves are named after the lowest section they cover, but they are not part of its contents.
      const inside=(p:string)=>p.startsWith(prefix)&&p!==prefix+'separator'&&!/\/door-\d+$/.test(p);
      if(own&&tail==='separator')return make('shelf',path,'Shelf',p=>p===prefix+'separator');
      if(up.section.type==='drawer')return make('drawer',path,up.section.drawers.length>1?'Drawers':'Drawer',inside);
      if(up.section.rack)return make('rack',path,up.section.shelfCount>1?'Shoe racks':'Shoe rack',inside);
      if(up.section.type==='shelf'&&/^shelf-\d+$/.test(tail)){
        const legacy=!value.compartmentMode;
        return make('shelves',path,up.section.shelfCount>1?'Shelves':'Shelf',p=>legacy?/^cabinet\/shelf-\d+$/.test(p):p.startsWith(prefix)&&/shelf-\d+$/.test(p));
      }
    }
  }
  return all.includes(panelId)?{id:'carcass:'+panelId,kind:'carcass',path:'',label:'Cabinet',panelIds:[panelId]}:undefined;
}
export function sectionOf(value:CabinetInput,path:string):CabinetSection|undefined{return findSection(asTree(value).compartments!,path)?.section;}

/** Keep each board's material with the physical board when an edit renames panels. */
function carryOverrides(before:Panel[],after:Panel[],input:CabinetInput){
  if(!input.panelOverrides)return input.panelOverrides;
  const same=(a:Panel,b:Panel)=>a.role===b.role&&a.materialSlot===b.materialSlot&&Math.abs(a.widthMm-b.widthMm)<EPS&&Math.abs(a.heightMm-b.heightMm)<EPS&&a.pose.positionMm.every((v,i)=>Math.abs(v-b.pose.positionMm[i])<EPS);
  const next:NonNullable<CabinetInput['panelOverrides']>={};
  for(const [id,value] of Object.entries(input.panelOverrides)){
    const old=before.find(p=>p.panelId===id);
    const target=after.find(p=>p.panelId===id&&(!old||same(old,p)))??(old&&after.find(p=>same(old,p)))??after.find(p=>p.panelId===id);
    if(target&&!next[target.panelId])next[target.panelId]=value;
  }
  return Object.keys(next).length?next:undefined;
}
function finish(before:CabinetInput,next:CabinetInput,created?:string):ActionResult{
  const bare={...next};
  if(before.panelOverrides){
    const carcass=Object.fromEntries(Object.entries(before.panelOverrides).filter(([id])=>!id.startsWith('cabinet/layout/')));
    const plain={...next,panelOverrides:Object.keys(carcass).length?carcass:undefined};if(!plain.panelOverrides)delete plain.panelOverrides;
    const overrides=carryOverrides(calculateCabinet(before).panels,calculateCabinet(plain).panels,before);
    if(overrides)bare.panelOverrides=overrides;else delete bare.panelOverrides;
  }
  const calculation=calculateCabinet(bare),error=calculation.blockingErrors[0];
  if(error){const target=calculation.issues?.find(issue=>issue.severity==='error')?.target;return fail(error.message,target);}
  return {ok:true,input:bare,...(created?{created}:{})};
}

type Rows={input:CabinetInput;bay:Found;rows:CabinetSection[];auto:string[];empty:number;t:number};
/** Freeze a bay at its present measurements so an edit moves only what it names. */
function openRows(input:CabinetInput,bayPath:string):Rows|undefined{
  const bay=findBay(input.compartments!,bayPath),opening=calculateCabinet(input).openings?.find(o=>o.id===bayPath);
  if(!bay||!opening)return;
  const t=input.bodyThicknessMm,allocation=allocateHeight(bay.comp.sections.map(s=>s.heightMm),opening.heightMm,t);
  if(!allocation.valid)return;
  return {input,bay,t,empty:allocation.empty,auto:bay.comp.sections.filter(s=>s.heightMm===0).map(s=>s.id),rows:bay.comp.sections.map((s,i)=>({...s,heightMm:exact(allocation.resolved[i])}))};
}
/** One open space per bay stays automatic, so later width, height and part changes have somewhere to go. */
function closeRows({bay,rows,auto,empty}:Rows){
  if(empty<=EPS){
    const candidates=rows.filter(flexible),tallest=(list:CabinetSection[])=>list.reduce<CabinetSection|undefined>((best,s)=>!best||s.heightMm>best.heightMm?s:best,undefined);
    const pick=tallest(candidates.filter(s=>auto.includes(s.id)))??tallest(candidates.filter(s=>s.type==='open'))??tallest(candidates)??rows.find(s=>auto.includes(s.id))??tallest(rows.filter(s=>s.type==='shelf'&&!s.rack));
    if(pick)pick.heightMm=0;
  }
  bay.comp.sections=rows;
}
const minimum=(section:CabinetSection,t:number)=>sectionMinimumHeight(section,t);
/** Change one row's height, taking from or giving to the first listed neighbour that can move. */
function resizeRow(state:Rows,index:number,height:number,order:number[]):string|undefined{
  const {rows,t}=state,delta=height-rows[index].heightMm;
  if(Math.abs(delta)<.001)return;
  let best=0;
  const rest=rows.map((_,i)=>i).filter(i=>i!==index&&!order.includes(i)).sort((a,b)=>Math.abs(a-index)-Math.abs(b-index));
  const list=[...order,...rest].filter(i=>rows[i]&&i!==index);
  for(const i of [...list.filter(i=>flexible(rows[i])),...list.filter(i=>rows[i].type==='shelf'&&!rows[i].rack)]){
    const spare=rows[i].heightMm-minimum(rows[i],t);
    if(delta<=spare+.001){rows[i]={...rows[i],heightMm:exact(rows[i].heightMm-delta)};rows[index]={...rows[index],heightMm:exact(height)};return;}
    best=Math.max(best,spare);
  }
  if(state.empty>EPS&&delta<=state.empty){state.empty-=delta;rows[index]={...rows[index],heightMm:exact(height)};return;}
  best=Math.max(best,state.empty);
  return delta>0?`Not enough room: this needs ${mm(delta)} more and ${best>0?`only ${mm(best)} is free next to it`:'nothing next to it can move'}.`:'Nothing next to it can take up the freed height. Change the cabinet height, or remove a part.';
}

/** Turn fixed shelves in one section into separate spaces: identical boards, individually editable. */
function expandShelves(input:CabinetInput,path:string):string|undefined{
  const found=findSection(input.compartments!,path),state=openRows(input,parent(path));
  if(!found||!state)return 'This space cannot be edited here.';
  const {section,at,comp}=found;
  if(section.type!=='shelf'||section.rack)return;
  if(section.shelfMode==='adjustable'||section.shelfMaterial==='glass')return 'These shelves are spaced as a set. Select a shelf to change their number.';
  if(comp.sections.length+section.shelfCount>8)return 'This bay already holds the most parts it can (8). Remove one first.';
  const t=state.t,each=exact((state.rows[at].heightMm-section.shelfCount*t)/(section.shelfCount+1)),used=comp.sections.map(s=>s.id);
  const plain:CabinetSection={...section,type:'open',shelfCount:1,heightMm:each};delete plain.litShelves;delete plain.shelfLoad;delete plain.shelfMaterial;
  const parts=Array.from({length:section.shelfCount+1},(_,i)=>{
    const next={...plain,drawers:structuredClone(section.drawers),children:[]};
    if(i){next.id=nextId('s',used);used.push(next.id);delete next.doorBreak;delete next.doorType;}
    if(i<section.shelfCount)delete next.lit;
    return next;
  });
  state.rows.splice(at,1,...parts);closeRows(state);
}
/** Resolve a clicked space to a plain open or hanging section, creating one where needed. */
function claim(input:CabinetInput,space:Space):{path:string}|{reason:string}{
  if(space.blocked)return {reason:space.blocked};
  if(space.slot===-1){
    const state=openRows(input,space.path);if(!state)return {reason:'This space cannot be edited here.'};
    if(state.rows.length>=8)return {reason:'This bay already holds the most parts it can (8). Remove one first.'};
    const id=nextId('s',state.rows.map(s=>s.id));
    state.rows.unshift({...sectionDefault(id),heightMm:exact(state.empty-state.t)});state.empty=0;closeRows(state);
    return {path:space.path+'/'+id};
  }
  if(!space.id.includes('#'))return {path:space.path};
  const found=findSection(input.compartments!,space.path);if(!found)return {reason:'This space cannot be edited here.'};
  const at=found.at,reason=expandShelves(input,space.path);if(reason)return {reason};
  return {path:parent(space.path)+'/'+findBay(input.compartments!,parent(space.path))!.comp.sections[at+space.slot].id};
}
const covered=(found:Found&{section:CabinetSection})=>doorLeaves(found.top)>0&&!(found.topSection??found.section).openFront;

/** Split a space with a board whose centre is atMm above the cabinet base. */
function insertShelf(input:CabinetInput,path:string,base:number,atMm:number,snapMm:number):{created:string}|{reason:string}{
  const found=findSection(input.compartments!,path),state=openRows(input,parent(path));
  if(!found||!state)return {reason:'This space cannot be edited here.'};
  const {rows,t}=state,at=found.at,section=rows[at],h=section.heightMm;
  if(rows.length>=8)return {reason:'This bay already holds the most parts it can (8). Remove one first.'};
  if(h<2*MIN_SPACE_MM+t)return {reason:`A shelf needs ${mm(2*MIN_SPACE_MM+t)} of clear height; this space is ${mm(h)}.`};
  let above=h-(atMm-base)-t/2;
  if(snapMm>0)above=Math.min(h-t-MIN_SPACE_MM,Math.max(MIN_SPACE_MM,Math.round(above/snapMm)*snapMm));
  const below=h-t-above;
  if(above<MIN_SPACE_MM-EPS||below<MIN_SPACE_MM-EPS)return {reason:`A shelf at this height would leave less than ${MIN_SPACE_MM} mm clear above or below it.`};
  const id=nextId('s',rows.map(s=>s.id)),upper:CabinetSection={...section,id,heightMm:exact(above),type:'open',drawers:sectionDefault(id).drawers,children:[]};
  const lower:CabinetSection={...section,heightMm:exact(below)};
  delete upper.doorBreak;delete upper.doorType;delete lower.lit;delete lower.contents;delete upper.contents;
  if(section.type==='hanging'){
    const offset=section.rodOffsetMm;
    if(offset+12.5<=above){upper.type='hanging';lower.type='open';if(section.contents)upper.contents=section.contents;}
    else if(offset-above-t>=12.5){lower.rodOffsetMm=exact(offset-above-t);if(section.contents)lower.contents=section.contents;}
    else return {reason:'The shelf would hit the hanging rail. Click higher or lower.'};
  }else if(section.contents)upper.contents=section.contents;
  rows.splice(at,1,lower,upper);
  // The lower part keeps flexing when the space was automatic: the gap the user set above stays put.
  state.auto=state.auto.filter(value=>value!==id);closeRows(state);
  return {created:parent(path)+'/'+id};
}
/** Stack a part of a given height at the bottom of a space. */
function insertStack(input:CabinetInput,path:string,need:number,name:string,make:(id:string,found:Found&{section:CabinetSection})=>CabinetSection):{created:string}|{reason:string}{
  const found=findSection(input.compartments!,path),state=openRows(input,parent(path));
  if(!found||!state)return {reason:'This space cannot be edited here.'};
  const {rows,t}=state,at=found.at,section=rows[at],h=section.heightMm;
  if(h<need-EPS)return {reason:`${name} needs ${mm(need)} of clear height; this space is ${mm(h)}.`};
  const used=rows.map(s=>s.id),id=nextId('s',used),part=make(id,found);
  for(const key of ['openFront','doorBreak','doorType'] as const)if(section[key]!==undefined)Object.assign(part,{[key]:section[key]});
  const left=h-need-t;
  if(left<Math.max(MIN_SPACE_MM,minimum(section,t))-EPS){
    if(section.type==='hanging')return {reason:`${name} would leave no room for the hanging rail in this space.`};
    // Nothing useful would be left above, so the part takes the whole space.
    if(section.lit)part.lit=true;
    rows[at]={...part,id:section.id,heightMm:h};closeRows(state);return {created:path};
  }
  if(rows.length>=8)return {reason:'This bay already holds the most parts it can (8). Remove one first.'};
  const rest={...section,heightMm:exact(left)};delete rest.doorBreak;delete rest.doorType;
  rows.splice(at,1,{...part,heightMm:exact(need)},rest);closeRows(state);
  return {created:parent(path)+'/'+id};
}
function insertUpright(input:CabinetInput,path:string,space:Space,xMm:number|undefined,snapMm:number):{created:string}|{reason:string}{
  const found=findSection(input.compartments!,path);if(!found)return {reason:'This space cannot be edited here.'};
  const {comp,section,siblings,index,depth}=found,t=input.bodyThicknessMm;
  if(comp.widthMm<2*MIN_SPACE_MM+t)return {reason:`An upright needs ${mm(2*MIN_SPACE_MM+t)} of width; this bay is ${mm(comp.widthMm)}.`};
  const ratio=((xMm??space.x+space.widthMm/2)-space.x)/space.widthMm,centre=(comp.widthMm-t)/2;
  let left=ratio*comp.widthMm-t/2;
  if(Math.abs(left-centre)<=40)left=centre;else if(snapMm>0)left=Math.round(left/snapMm)*snapMm;
  left=Math.min(comp.widthMm-t-MIN_SPACE_MM,Math.max(MIN_SPACE_MM,left));
  const right=comp.widthMm-t-left;
  if(depth===0&&comp.sections.length===1){
    if(siblings.length>=6)return {reason:'A cabinet holds up to 6 bays.'};
    const leaves=(width:number)=>!comp.doorCount?0:comp.doorKind==='sliding'?2:comp.doorKind&&comp.doorKind!=='hinged'?1:width>MAX_LEAF_MM?2:1;
    const id=nextId('comp-',siblings.map(c=>c.id)),copy=structuredClone(comp);
    siblings.splice(index,1,{...comp,widthMm:left,doorCount:leaves(left)},{...copy,id,widthMm:right,doorCount:leaves(right)});
    // Hand-placed uprights keep their position, so widths stop being recalculated automatically.
    input.compartmentMode='manual';
    return {created:'layout/'+id};
  }
  if(depth>=3)return {reason:'This space is already divided as far as it can be.'};
  const slot=(id:string,widthMm:number):CabinetCompartment=>({...compartmentDefault(id,widthMm,0),sections:[{...sectionDefault('section-1'),type:section.type,rodOffsetMm:section.rodOffsetMm,...(section.contents?{contents:section.contents}:{})}]});
  comp.sections[found.at]={...section,type:'divider',children:[slot('slot-1',left),slot('slot-2',right)]};delete comp.sections[found.at].contents;
  return {created:path+'/slot-2'};
}

export type Placement={tool:ToolKind;spaceId:string;/** Cabinet coordinates of the click. */xMm?:number;yMm?:number;/** Rounding for shelf gaps and upright positions. */snapMm?:number};
export function placePart(value:CabinetInput,{tool,spaceId,xMm,yMm,snapMm=50}:Placement):ActionResult{
  const input=asTree(value),space=cabinetSpaces(value).find(item=>item.id===spaceId);
  if(!space)return fail('That space has changed. Point at it again.');
  const claimed=claim(input,space);if('reason'in claimed)return fail(claimed.reason,space.path);
  const {path}=claimed,found=findSection(input.compartments!,path)!;
  if(tool==='rail'){
    if(found.section.type==='hanging')return fail('This space already has a rail.',path);
    if(space.heightMm<RAIL_OFFSET_MM/2+50)return fail(`A rail needs more height; this space is ${mm(space.heightMm)}.`,path);
    const next:CabinetSection={...found.section,type:'hanging',rodOffsetMm:Math.min(RAIL_OFFSET_MM,exact(space.heightMm/2))};delete next.contents;
    found.comp.sections[found.at]=next;return finish(asTree(value),input,'rail:'+path);
  }
  if(tool==='shelf'){
    const result=insertShelf(input,path,space.y,yMm??space.y+space.heightMm/2,snapMm);
    return 'reason'in result?fail(result.reason,path):finish(asTree(value),input,'shelf:'+result.created);
  }
  if(tool==='upright'){
    const result=insertUpright(input,path,space,xMm,Math.min(10,snapMm));
    return 'reason'in result?fail(result.reason,path):finish(asTree(value),input,'upright:'+result.created);
  }
  if(tool==='rack'){
    const rack={frontMm:SHOE_RACK.frontMm,gapMm:SHOE_RACK.gapMm};
    const result=insertStack(input,path,rackHeight(1,rack),'A shoe rack',id=>({...sectionDefault(id),type:'shelf',shelfCount:1,rack}));
    return 'reason'in result?fail(result.reason,path):finish(asTree(value),input,'rack:'+result.created);
  }
  const height=Math.min(DRAWER_HEIGHT_MM,Math.max(MIN_DRAWER_MM,space.heightMm));
  const result=insertStack(input,path,height,'A drawer',(id,bay)=>({...sectionDefault(id),type:'drawer',external:!covered(bay),drawers:[{id:'drawer-1',heightMm:exact(height),depthMm:0}]}));
  return 'reason'in result?fail(result.reason,path):finish(asTree(value),input,'drawer:'+result.created);
}

/** Apply one change to every selected part, or to none. */
function each(value:CabinetInput,parts:Pick<Part,'kind'|'path'>[],change:(input:CabinetInput,part:Pick<Part,'kind'|'path'>)=>string|undefined):ActionResult{
  const input=asTree(value);
  for(const part of parts){const reason=change(input,part);if(reason){const bay=calculateCabinet(input).openings?.find(o=>o.id===parent(part.path));return fail(`${parts.length>1&&bay?bay.label+': ':''}${reason}`,part.path);}}
  return finish(asTree(value),input);
}
function changeStack(input:CabinetInput,path:string,change:(section:CabinetSection,t:number)=>string|void):string|undefined{
  const found=findSection(input.compartments!,path),state=openRows(input,parent(path));
  if(!found||!state)return 'This part has changed. Select it again.';
  const before=minimum(state.rows[found.at],state.t),section=structuredClone(state.rows[found.at]),reason=change(section,state.t);
  if(reason)return reason;
  const need=minimum(section,state.t),had=state.rows[found.at].heightMm;
  // Slack inside the space is used up before anything else moves.
  const height=need>before?Math.max(need,had):Math.max(need,had-(before-need));
  state.rows[found.at]=section;
  const failure=resizeRow(state,found.at,height,[found.at+1,found.at-1]);
  if(failure&&height>=had)return failure;
  closeRows(state);
}
export function setCount(value:CabinetInput,parts:Pick<Part,'kind'|'path'>[],count:number):ActionResult{
  if(!Number.isInteger(count)||count<1)return fail('Use a whole number of at least 1, or delete the part.');
  return each(value,parts,(input,{kind,path})=>{
    if(kind==='drawer'){
      if(count>6)return 'A stack holds up to 6 drawers.';
      return changeStack(input,path,section=>{
        const last=section.drawers.at(-1)!;
        section.drawers=section.drawers.slice(0,count);
        while(section.drawers.length<count)section.drawers.push({...last,id:nextId('drawer-',section.drawers.map(d=>d.id))});
      });
    }
    if(kind==='rack'){if(count>8)return 'A stack holds up to 8 shoe racks.';return changeStack(input,path,section=>{section.shelfCount=count;});}
    if(kind==='shelves'){
      const found=findSection(input.compartments!,path);if(!found)return 'This part has changed. Select it again.';
      if(count>20)return 'Use up to 20 shelves.';
      found.section.shelfCount=count;return;
    }
    return 'This part has no quantity to change.';
  });
}
export function setDrawerHeight(value:CabinetInput,parts:Pick<Part,'kind'|'path'>[],heightMm:number,drawerId?:string):ActionResult{
  if(!Number.isFinite(heightMm)||heightMm<MIN_SPACE_MM)return fail('Enter a drawer height of at least 50 mm.');
  return each(value,parts,(input,{path})=>changeStack(input,path,section=>{section.drawers=section.drawers.map(d=>!drawerId||d.id===drawerId?{...d,heightMm}:d);}));
}
export function setRack(value:CabinetInput,parts:Pick<Part,'kind'|'path'>[],patch:{frontMm?:number;gapMm?:number}):ActionResult{
  const [low,high]=SHOE_RACK.front,[gapLow,gapHigh]=SHOE_RACK.gap;
  if(patch.frontMm!==undefined&&!(patch.frontMm>=low&&patch.frontMm<=high))return fail(`The rack front can be ${low} to ${high} mm high.`);
  if(patch.gapMm!==undefined&&!(patch.gapMm>=gapLow&&patch.gapMm<=gapHigh))return fail(`The space above a rack can be ${gapLow} to ${gapHigh} mm.`);
  return each(value,parts,(input,{path})=>changeStack(input,path,section=>{if(!section.rack)return 'Select a shoe rack.';section.rack={...section.rack,...patch};}));
}
/** Type a clear height. The board below moves first, then the one above, so a gap measured from the top stays measured from the top. */
export function setGap(value:CabinetInput,spaceId:string,heightMm:number):ActionResult{
  const input=asTree(value),space=cabinetSpaces(value).find(item=>item.id===spaceId);
  if(!space)return fail('That space has changed. Point at it again.');
  if(!Number.isFinite(heightMm)||heightMm<MIN_SPACE_MM)return fail(`A space needs at least ${MIN_SPACE_MM} mm of clear height.`,space.path);
  const claimed=claim(input,space);if('reason'in claimed)return fail(claimed.reason,space.path);
  const found=findSection(input.compartments!,claimed.path)!,state=openRows(input,parent(claimed.path))!;
  if(state.rows.length===1&&state.empty<=EPS&&Math.abs(heightMm-space.heightMm)>EPS)return fail('This space fills the whole bay. Change the cabinet height instead.',claimed.path);
  const least=minimum(state.rows[found.at],state.t);
  if(heightMm<least-EPS)return fail(`This space needs at least ${mm(least)} for what is in it.`,claimed.path);
  const reason=resizeRow(state,found.at,heightMm,[found.at-1,found.at+1]);if(reason)return fail(reason,claimed.path);
  // The typed value is the user's: let another space absorb later changes when there is one.
  state.auto=state.auto.filter(id=>id!==state.rows[found.at].id);
  const typed=state.rows[found.at],others=state.rows.filter(s=>s!==typed&&flexible(s));
  if(!state.auto.some(id=>others.some(s=>s.id===id))&&others.length)state.auto.push(others.reduce((a,b)=>b.heightMm>a.heightMm?b:a).id);
  closeRows(state);return finish(asTree(value),input);
}
export function setRailOffset(value:CabinetInput,parts:Pick<Part,'kind'|'path'>[],offsetMm:number):ActionResult{
  if(!Number.isFinite(offsetMm)||offsetMm<12.5)return fail('The rail needs at least 12.5 mm above its centre.');
  return each(value,parts,(input,{path})=>{const found=findSection(input.compartments!,path);if(found?.section.type!=='hanging')return 'Select a rail.';found.section.rodOffsetMm=offsetMm;});
}
/** Copy a shelf's height into another space. Position is matched once; the two boards stay independent. */
export function extendShelf(value:CabinetInput,panelId:string,spaceId:string):ActionResult{
  const input=asTree(value),source=calculateCabinet(value).panels.find(p=>p.panelId===panelId&&p.role==='shelf');
  const space=cabinetSpaces(value).find(item=>item.id===spaceId);
  if(!source||!space)return fail('Select the shelf again, then the space to extend into.');
  const claimed=claim(input,space);if('reason'in claimed)return fail(claimed.reason,space.path);
  const y=source.pose.positionMm[1];
  if(y<space.y||y>space.y+space.heightMm)return fail('This space does not reach the height of the selected shelf.',space.path);
  const result=insertShelf(input,claimed.path,space.y,y,0);
  return 'reason'in result?fail(result.reason,space.path):finish(asTree(value),input,'shelf:'+result.created);
}
export function setContents(value:CabinetInput,parts:Pick<Part,'kind'|'path'>[],contents:SectionContents|undefined):ActionResult{
  return each(value,parts,(input,{path})=>{const found=findSection(input.compartments!,path);if(!found)return 'This part has changed. Select it again.';if(contents)found.section.contents=contents;else delete found.section.contents;});
}

function removeOne(input:CabinetInput,{kind,path}:Pick<Part,'kind'|'path'>):string|undefined{
  if(kind==='rail'){const found=findSection(input.compartments!,path);if(!found)return 'This part has changed. Select it again.';found.section.type='open';delete found.section.contents;return;}
  if(kind==='shelves'){
    const found=findSection(input.compartments!,path);if(!found)return 'This part has changed. Select it again.';
    const next:CabinetSection={...found.section,type:'open',shelfCount:1};delete next.litShelves;delete next.shelfMaterial;delete next.shelfLoad;
    found.comp.sections[found.at]=next;return;
  }
  if(kind==='upright'){
    const bay=findBay(input.compartments!,path);if(!bay||bay.index===0)return 'This upright cannot be removed here.';
    const left=bay.siblings[bay.index-1],right=bay.comp,bare=(c:CabinetCompartment)=>c.sections.length===1&&c.sections[0].type==='open'&&!c.sections[0].appliance;
    if(!bare(left)&&!bare(right))return 'Both sides of this upright hold parts. Empty one side first.';
    const keep=bare(right)?left:right,widthMm=left.widthMm+right.widthMm+input.bodyThicknessMm,merged:CabinetCompartment={...keep,widthMm};
    if(keep.doorCount&&(!keep.doorKind||keep.doorKind==='hinged'))merged.doorCount=widthMm>MAX_LEAF_MM?2:1;
    if(bay.depth===0)input.compartmentMode='manual';
    bay.siblings.splice(bay.index-1,2,fitNestedWidths(merged,input.bodyThicknessMm));
    if(bay.depth>0&&bay.siblings.length===1){
      // One slot left: the divided space becomes a plain space again.
      const only=bay.siblings[0],owner=findSection(input.compartments!,parent(path))!;
      if(only.sections.length===1){const inner=only.sections[0];owner.comp.sections[owner.at]={...owner.section,type:inner.type,children:inner.children,drawers:inner.drawers,shelfCount:inner.shelfCount,shelfMode:inner.shelfMode,external:inner.external,rodOffsetMm:inner.rodOffsetMm,...(inner.rack?{rack:inner.rack}:{}),...(inner.contents?{contents:inner.contents}:{}),...(inner.shelfMaterial?{shelfMaterial:inner.shelfMaterial}:{})};}
      else return 'This side holds several parts. Remove them before the upright.';
    }
    return;
  }
  const found=findSection(input.compartments!,path),state=openRows(input,parent(path));
  if(!found||!state)return 'This part has changed. Select it again.';
  const {rows,t}=state,at=found.at,section=rows[at];
  if(kind==='shelf'){
    const below=rows[at-1];
    if(!below)return 'This board is part of the cabinet.';
    if(!flexible(below))return below.type==='drawer'||below.rack?'This board closes the parts below it. Delete those parts instead.':'Remove the parts below this board first.';
    if(!flexible(section)){
      // Only the empty space below goes: the part above settles onto the board beneath it.
      return 'Parts stand on this board. Delete those parts first.';
    }
    if(below.type==='hanging'&&section.type==='hanging')return 'Both spaces have a rail. Remove one rail first.';
    const merged:CabinetSection={...below,heightMm:exact(below.heightMm+section.heightMm+t),type:below.type==='hanging'||section.type==='hanging'?'hanging':'open'};
    if(section.type==='hanging')merged.rodOffsetMm=section.rodOffsetMm;
    else if(below.type==='hanging')merged.rodOffsetMm=exact(below.rodOffsetMm+section.heightMm+t);
    const contents=section.contents??below.contents;if(contents)merged.contents=contents;else delete merged.contents;
    if(section.lit)merged.lit=true;
    if(state.auto.includes(section.id))state.auto.push(below.id);
    rows.splice(at-1,2,merged);closeRows(state);return;
  }
  if(kind!=='drawer'&&kind!=='rack')return 'This part is edited in Advanced.';
  const empty:CabinetSection={...sectionDefault(section.id),heightMm:section.heightMm};
  for(const key of ['openFront','doorBreak','doorType','lit'] as const)if(section[key]!==undefined)Object.assign(empty,{[key]:section[key]});
  const above=rows[at+1],below=rows[at-1];
  if(above&&flexible(above)){
    const next={...above,heightMm:exact(above.heightMm+section.heightMm+t)};
    if(section.doorBreak)next.doorBreak=true;if(section.doorType)next.doorType=section.doorType;
    rows.splice(at,2,next);
  }else if(below?.type==='open'&&flexible(below))rows.splice(at-1,2,{...below,heightMm:exact(below.heightMm+section.heightMm+t),...(section.lit?{lit:true as const}:{})});
  else rows[at]=empty;
  closeRows(state);
}
export function removeParts(value:CabinetInput,parts:Pick<Part,'kind'|'path'>[]):ActionResult{
  // Work from the top down so earlier removals do not rename later targets.
  return each(value,parts,removeOne);
}

/** Clear width of the bay on the left of an upright. The bay on its right takes up the difference. */
export function setBayWidth(value:CabinetInput,path:string,widthMm:number):ActionResult{
  const input=asTree(value),bay=findBay(input.compartments!,path);
  if(!bay)return fail('That bay has changed. Select it again.');
  const at=bay.index<bay.siblings.length-1?bay.index+1:bay.index-1,other=bay.siblings[at],t=input.bodyThicknessMm;
  if(!other)return fail('This is the only bay. Change the cabinet width instead.');
  const left=other.widthMm+bay.comp.widthMm-widthMm;
  if(!Number.isFinite(widthMm)||widthMm<MIN_SPACE_MM)return fail(`A bay needs at least ${MIN_SPACE_MM} mm of clear width.`,path);
  if(left<MIN_SPACE_MM)return fail(`The next bay would be too narrow. This bay can be up to ${mm(other.widthMm+bay.comp.widthMm-MIN_SPACE_MM)} wide.`,path);
  bay.siblings[bay.index]=fitNestedWidths({...bay.comp,widthMm},t);bay.siblings[at]=fitNestedWidths({...other,widthMm:left},t);
  if(bay.depth===0)input.compartmentMode='manual';
  return finish(asTree(value),input);
}

const swings=(comp:CabinetCompartment)=>!comp.doorKind||comp.doorKind==='hinged'||comp.doorKind==='sliding';
/** Change the named main bays, or all of them, as one edit. */
function eachBay(value:CabinetInput,paths:string[]|undefined,change:(comp:CabinetCompartment,index:number)=>string|void):ActionResult{
  const input=asTree(value),comps=input.compartments!;
  for(const [i,comp] of comps.entries()){
    if(paths&&!paths.includes('layout/'+comp.id))continue;
    const reason=change(comp,i);if(reason)return fail(comps.length>1?`Compartment ${i+1}: ${reason}`:reason,'layout/'+comp.id);
  }
  // The cabinet's own count only decides whether bays added later start with doors.
  if(!comps.some(doorLeaves))input.doorCount=0;else if(!input.doorCount)input.doorCount=1;
  return finish(asTree(value),input);
}
/** Doors per bay, 0 to 2. Without a count, bays that have no doors get the number that suits their width. */
export function setDoorCount(value:CabinetInput,paths:string[]|undefined,count?:number):ActionResult{
  if(count!==undefined&&(!Number.isInteger(count)||count<0||count>2))return fail('A bay can have 0, 1 or 2 doors. Add an upright for more.');
  return eachBay(value,paths,comp=>{
    if(count===undefined&&doorLeaves(comp))return;
    const next=count??(comp.doorKind==='sliding'?2:!swings(comp)||comp.widthMm<=MAX_LEAF_MM?1:2);
    if(next&&comp.doorKind==='sliding'&&next!==2)return 'sliding doors run in pairs. Choose hinged doors first.';
    if(next>1&&!swings(comp))return 'a flap is one door. Change its opening in Advanced first.';
    comp.doorCount=next;if(next&&comp.doorType==='none')delete comp.doorType;
  });
}
/** Hinged or sliding for the bays that have doors. Flaps keep their own opening. */
export function setDoorKind(value:CabinetInput,paths:string[]|undefined,kind:'hinged'|'sliding'):ActionResult{
  const fits=(comp:CabinetCompartment)=>doorLeaves(comp)>0&&swings(comp);
  if(!asTree(value).compartments!.some(comp=>(!paths||paths.includes('layout/'+comp.id))&&fits(comp)))return fail('There are no hinged or sliding doors to change here.');
  return eachBay(value,paths,comp=>{
    if(!fits(comp))return;
    if(kind==='sliding'){comp.doorKind='sliding';comp.doorCount=2;}
    // A narrow bay needed two leaves only to slide.
    else if(comp.doorKind==='sliding'){delete comp.doorKind;comp.doorCount=comp.widthMm>MAX_LEAF_MM?2:1;}
  });
}
/** Hinge side of single doors. */
export function setHingeSide(value:CabinetInput,paths:string[],side:'left'|'right'):ActionResult{
  return eachBay(value,paths,comp=>{if(doorLeaves(comp)!==1||(comp.doorKind&&comp.doorKind!=='hinged'))return 'only a single hinged door can change side.';comp.hingeSide=side;});
}
/** One handle for every door and drawer front in the cabinet. */
export function setHandle(value:CabinetInput,handle:HandleType):ActionResult{
  const input=asTree(value);for(const comp of input.compartments!)delete comp.handleType;
  return finish(asTree(value),{...input,handleType:handle});
}
/** What the door and handle buttons show. Undefined means the bays differ. */
export function doorSummary(value:CabinetInput){
  const comps=asTree(value).compartments!,one=<T,>(values:T[])=>values.length&&values.every(v=>v===values[0])?values[0]:undefined;
  return {
    counts:comps.map(doorLeaves),
    kind:one(comps.filter(comp=>doorLeaves(comp)&&swings(comp)).map(comp=>comp.doorKind??'hinged')),
    handle:one(comps.map(comp=>comp.handleType??value.handleType??'none')),
  };
}
/** The main bay a door belongs to. */
export function bayOf(value:CabinetInput,path:string):CabinetCompartment|undefined{return findBay(asTree(value).compartments!,path)?.comp;}

const autoLeaves=(input:CabinetInput)=>cabinetCompartments({...input,compartmentMode:'auto',compartments:undefined,doorCount:1}).map(comp=>comp.doorCount);
/** Change the outside size. Automatic layouts add bays and door leaves by the calculator's rule; parts stay in place. */
export function resizeCabinet(value:CabinetInput,patch:Partial<Pick<CabinetInput,'widthMm'|'heightMm'|'depthMm'>>):ActionResult{
  if(Object.values(patch).some(v=>!Number.isFinite(v)||v!<=0))return fail('Enter a size greater than zero.');
  const limits={widthMm:['Width',100,2400],heightMm:['Height',100,2700],depthMm:['Depth',100,900]} as const;
  for(const [key,[label,min,max]] of Object.entries(limits) as [keyof typeof limits,readonly [string,number,number]][])if(patch[key]!==undefined&&(patch[key]!<min||patch[key]!>max))return fail(`${label} can be ${min} to ${max} mm.`);
  if(!value.compartmentMode)return finish(value,{...value,...patch});
  const input=asTree(value),t=input.bodyThicknessMm,next:CabinetInput={...input,...patch};
  if(patch.widthMm!==undefined&&patch.widthMm!==value.widthMm){
    if(input.compartmentMode==='manual'){
      const width=cabinetInterior(next).width-(input.compartments!.length-1)*t,old=input.compartments!.reduce((sum,c)=>sum+c.widthMm,0);
      next.compartments=input.compartments!.map(c=>fitNestedWidths({...c,widthMm:c.widthMm*width/old},t));
    }else{
      const before=autoLeaves(input),after=autoLeaves(next);
      // Door counts the user has not changed follow the width.
      next.compartments=input.compartments!.map((c,i)=>c.doorCount&&(!c.doorKind||c.doorKind==='hinged')&&c.doorCount===before[i]&&after[i]?{...c,doorCount:after[i]}:c);
      if(!input.compartments!.some(c=>c.doorCount))next.doorCount=0;else if(!next.doorCount)next.doorCount=1;
      next.compartments=cabinetCompartments(next).map(c=>fitNestedWidths(c,t));
    }
  }
  if(patch.heightMm!==undefined&&patch.heightMm!==value.heightMm){
    const inner=cabinetInterior(next).height;
    for(const [i,comp] of next.compartments!.entries()){
      const state=openRows(input,'layout/'+comp.id);
      if(state&&!comp.sections.some(s=>s.heightMm===0)&&state.empty<=EPS){state.bay={...state.bay,comp:next.compartments![i]};closeRows(state);}
      const need=next.compartments![i].sections.reduce((sum,s)=>sum+Math.max(s.heightMm,minimum(s,t)),0)+(comp.sections.length-1)*t;
      if(need>inner+EPS)return fail(`Bay ${i+1} needs ${mm(need-inner)} more height for its parts.`,'layout/'+comp.id);
    }
  }
  return finish(asTree(value),next);
}

/** A ready-to-edit empty wardrobe carcass: no form needed before the first click. */
export function starterCabinet(base:CabinetInput,size={widthMm:1200,heightMm:2200,depthMm:600}):CabinetInput{
  const input:CabinetInput={...base,...size,shelfCount:0,doorCount:2,compartmentMode:'auto'};delete input.compartments;
  return {...input,compartments:cabinetCompartments(input)};
}
/** Even out main bay widths after uprights were placed by hand. */
export function equalBays(value:CabinetInput):ActionResult{
  const input=asTree(value);input.compartments=equalWidths(input.compartments!,cabinetInterior(input).width,input.bodyThicknessMm).map(c=>fitNestedWidths(c,input.bodyThicknessMm));
  return finish(asTree(value),{...input,compartmentMode:'manual'});
}
