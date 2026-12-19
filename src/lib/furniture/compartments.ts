import {parseMaterialDefaults} from './materials.ts';
import type {CornerNotch} from './panel-contour.ts';
import type { BoringOperation, CabinetInput, IssueFix, Panel } from './cabinet.ts';
import {compartmentDoorSpans,doorFrameLayout,doorLeaves,hingedLeaves,singleHingeSide,DOOR_FRAME_DEPTH_MM} from './door-frames.ts';
import {ALU_PROFILE,DOOR_KINDS,DOOR_TYPES,GLASS_SHELF,HANDLE_TYPES,SLIDING,glazedLeafItems,handleItems,hingeItems,slideItems,type DoorKind,type DoorType,type HandleType,type PurchasedItem} from './purchased.ts';
import {allocateHeight} from './cabinet-allocation.ts';
import {shelfSpanLimitMm,HANGING,REACH,ROD,type BoardKind,type ShelfLoad,BORING,DRAWER_FRONT_DROP_MM,DRAWER_TOP_CLEARANCE_MM,GROOVE,HINGE_SPACER_MM,SHELF_PINS_PER_SHELF,SLIDE_LENGTHS_MM,SUPPORT_STRIP_MM,UNDERMOUNT} from './construction-rules.ts';

export type DrawerConfig={id:string;heightMm:number;depthMm:number};
export type CabinetSection={id:string;heightMm:number;type:'open'|'shelf'|'hanging'|'drawer'|'divider';shelfCount:number;shelfMode:'fixed'|'adjustable';external:boolean;rodOffsetMm:number;slideClearanceMm:number;drawers:DrawerConfig[];children:CabinetCompartment[];
 /** Optional, P1: glass shelves are bought in (8 mm toughened) and never nested. Absent means board. */
 shelfMaterial?:'board'|'glass';
 /** Optional: expected shelf load for the sag check. Absent means general storage. */
 shelfLoad?:ShelfLoad;
 /** Optional, P1 (top-level sections): front type for the door span that starts at this section,
  * e.g. glass above an external drawer row and slab below. Absent uses the compartment door type. */
 doorType?:Exclude<DoorType,'none'>;
 /** Optional (top-level sections): no door over this section even when the compartment has doors,
  * e.g. open display shelves above a two-door base. Doors then cover only the remaining sections. */
 openFront?:boolean};
export type CabinetCompartment={id:string;widthMm:number;doorCount:number;sections:CabinetSection[];
 /** Optional, P1 (top-level compartments only). Absent means slab, hinged, automatic hinge side, cabinet handle. */
 doorType?:DoorType;doorKind?:DoorKind;hingeSide?:'left'|'right';handleType?:HandleType};
export type CabinetHardware={id:string;label:string;lengthMm:number;diameterMm:number;positionMm:[number,number,number];
 /** Absent means a hanging rod (legacy). */
 kind?:'rod'|'hanging-rail'};
export type CabinetOpening={id:string;label:string;kind:'compartment'|'section'|'drawer';x:number;y:number;widthMm:number;heightMm:number};
export const sectionDefault=(id:string):CabinetSection=>({id,heightMm:0,type:'open',shelfCount:1,shelfMode:'fixed',external:false,rodOffsetMm:50,slideClearanceMm:12.7,drawers:[{id:'drawer-1',heightMm:150,depthMm:0}],children:[]});
export const compartmentDefault=(id:string,widthMm:number,doorCount=2):CabinetCompartment=>({id,widthMm,doorCount,sections:[sectionDefault('section-1')]});
/** Optional cabinet-level P1 options, copied in this order when present. */
export const CABINET_OPTION_KEYS=['mounting','elevationMm','wallSubstrate','fixingNotes','backSetbackMm','hingeSide','handleType','backFitting','grooveDepthMm','grooveOffsetMm','edgeBandDeduct','slideSystem'] as const;
const COMPARTMENT_OPTION_KEYS=['doorType','doorKind','hingeSide','handleType'] as const;
export function cabinetExtras(c:CabinetInput){
 const pick=<T extends object>(v:T,keys:readonly string[])=>Object.fromEntries(keys.filter(k=>(v as Record<string,unknown>)[k]!==undefined).map(k=>[k,(v as Record<string,unknown>)[k]]));
 const normalize=(v:CabinetCompartment):CabinetCompartment=>({id:v.id,widthMm:v.widthMm,doorCount:v.doorCount,sections:v.sections.map(s=>({id:s.id,heightMm:s.heightMm,type:s.type,shelfCount:s.shelfCount,shelfMode:s.shelfMode,external:s.external,rodOffsetMm:s.rodOffsetMm,slideClearanceMm:s.slideClearanceMm,drawers:s.drawers.map(d=>({id:d.id,heightMm:d.heightMm,depthMm:d.depthMm})),children:s.children.map(normalize),...(s.shelfMaterial?{shelfMaterial:s.shelfMaterial}:{}),...(s.shelfLoad?{shelfLoad:s.shelfLoad}:{}),...(s.doorType?{doorType:s.doorType}:{}),...(s.openFront?{openFront:true}:{})})),...pick(v,COMPARTMENT_OPTION_KEYS)});
 return {...pick(c,CABINET_OPTION_KEYS),...(c.materialDefaults?{materialDefaults:parseMaterialDefaults(c.materialDefaults)!}:{}),...(c.doorPosition?{doorPosition:c.doorPosition}:{}),...(c.compartmentMode?{compartmentMode:c.compartmentMode}:{}),...(c.compartments?{compartments:c.compartments.map(normalize)}:{})};
}
export function cabinetInterior(c:CabinetInput){const o=c.panelOverrides??{},t=(id:string,n:number)=>o['cabinet/'+id]?.thicknessMm??n;return {width:c.widthMm-t('side-left',c.bodyThicknessMm)-t('side-right',c.bodyThicknessMm),height:c.heightMm-c.skirtingHeightMm-t('top',c.bodyThicknessMm)-t('bottom',c.bodyThicknessMm),x:t('side-left',c.bodyThicknessMm),y:c.skirtingHeightMm+t('bottom',c.bodyThicknessMm)};}
/** Legacy auto-layout groups doors in pairs, targeting at most 18 inches per leaf. */
export function cabinetCompartments(c:CabinetInput):CabinetCompartment[]{
 if(c.compartmentMode==='manual')return c.compartments??[];
 const {width}=cabinetInterior(c),doors=Math.max(1,Math.ceil(width/457.2)),count=Math.min(6,Math.max(c.compartments?.length??0,Math.ceil(doors/2))),clear=width-(count-1)*c.bodyThicknessMm;
 const weights=Array.from({length:count},(_,i)=>Math.max(1,Math.min(2,doors-i*2))),sum=weights.reduce((a,b)=>a+b,0);
 return Array.from({length:count},(_,i)=>{const leaves=weights[i],old=c.compartments?.[i];return {...(old??compartmentDefault('comp-'+(i+1),0,c.doorCount?leaves:0)),widthMm:clear*leaves/sum};});
}

/** Z of the inner face of the back (0 with no back). An inset back may be set forward for wiring. */
export function cabinetRearZ(c:CabinetInput){
 if(c.backPosition==='none')return 0;
 const back=c.panelOverrides?.['cabinet/back']?.thicknessMm??c.backThicknessMm;
 if(c.backPosition==='inset'&&c.backFitting==='groove')return back+(c.grooveOffsetMm??GROOVE.offsetMm);
 return back+(c.backPosition==='inset'?c.backSetbackMm??0:0);
}
export function cabinetUsableDepth(c:CabinetInput){
 // Sliding leaves run on tracks in front of the carcass and reserve no inset depth.
 return c.depthMm-cabinetRearZ(c)-(c.doorPosition==='overlay'||!cabinetCompartments(c).some(comp=>hingedLeaves(comp))?0:c.doorThicknessMm+c.doorGapMm);
}
/** Legacy side-mounted box default; this is not a hardware-specific undermount specification. */
export function cabinetDrawerDepth(c:CabinetInput,external:boolean){return cabinetUsableDepth(c)-25.4-(external?0:c.bodyThicknessMm);}
/** Minimum allocation implied by existing contents; additions must not shrink them below this. */
export function sectionMinimumHeight(section:CabinetSection,t:number):number{
 if(section.type==='drawer')return section.drawers.reduce((sum,drawer)=>sum+drawer.heightMm,0)+Math.max(0,section.drawers.length-1)*t;
 if(section.type==='shelf')return (section.shelfCount+1)*50+section.shelfCount*t;
 if(section.type==='hanging')return Math.max(50,section.rodOffsetMm+12.5);
 if(section.type==='divider')return Math.max(50,...section.children.map(comp=>comp.sections.reduce((sum,child)=>sum+Math.max(child.heightMm,sectionMinimumHeight(child,t)),0)+Math.max(0,comp.sections.length-1)*t));
 return 50;
}

/** Validate untrusted saved trees before recursion, allocation or geometry generation. */
export function validCompartments(value:unknown):value is CabinetCompartment[]{
 let nodes=0;const ids=new Set<string>();
 const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x);
 const num=(x:unknown,min=0,max=100000)=>typeof x==='number'&&Number.isFinite(x)&&x>=min&&x<=max;
 const id=(x:unknown,path:string)=>{if(typeof x!=='string'||!/^[a-zA-Z0-9_-]{1,32}$/.test(x)||ids.has(path+'/'+x))return false;ids.add(path+'/'+x);return true;};
 const list=(v:unknown,depth:number,path:string):boolean=>Array.isArray(v)&&v.length>0&&v.length<=6&&depth<=3&&v.every(c=>{
  if(++nodes>64||!obj(c)||Object.keys(c).some(k=>!['id','widthMm','doorCount','sections',...COMPARTMENT_OPTION_KEYS].includes(k))||(c.doorType!==undefined&&!DOOR_TYPES.includes(c.doorType as DoorType))||(c.doorKind!==undefined&&!DOOR_KINDS.includes(c.doorKind as DoorKind))||(c.hingeSide!==undefined&&!['left','right'].includes(String(c.hingeSide)))||(c.handleType!==undefined&&!HANDLE_TYPES.includes(c.handleType as HandleType))||(depth>0&&COMPARTMENT_OPTION_KEYS.some(k=>c[k]!==undefined))||!id(c.id,path)||!num(c.widthMm)||!num(c.doorCount,0,2)||!Number.isInteger(c.doorCount)||(depth>0&&c.doorCount!==0)||!Array.isArray(c.sections)||!c.sections.length||c.sections.length>8)return false;
  return c.sections.every(s=>{
   if(++nodes>64||!obj(s)||Object.keys(s).some(k=>!['id','heightMm','type','shelfCount','shelfMode','external','rodOffsetMm','slideClearanceMm','drawers','children','shelfMaterial','shelfLoad','doorType','openFront'].includes(k))||(s.openFront!==undefined&&(depth>0||typeof s.openFront!=='boolean'))||(s.shelfLoad!==undefined&&!['light','general','books'].includes(String(s.shelfLoad)))||(s.shelfMaterial!==undefined&&!['board','glass'].includes(String(s.shelfMaterial)))||(s.doorType!==undefined&&(depth>0||!['slab','glass-alu','glass-wood'].includes(String(s.doorType))))||!id(s.id,path+'/'+c.id)||!num(s.heightMm)||!['open','shelf','hanging','drawer','divider'].includes(String(s.type))||!num(s.shelfCount,0,20)||!Number.isInteger(s.shelfCount)||!['fixed','adjustable'].includes(String(s.shelfMode))||typeof s.external!=='boolean'||!num(s.rodOffsetMm)||!num(s.slideClearanceMm,0,30)||!Array.isArray(s.drawers)||s.drawers.length>6||!Array.isArray(s.children))return false;
   if(s.type==='drawer'&&!s.drawers.length)return false;
   if(!s.drawers.every(d=>obj(d)&&!Object.keys(d).some(k=>!['id','heightMm','depthMm'].includes(k))&&id(d.id,path+'/'+c.id+'/'+s.id)&&num(d.heightMm,50)&&num(d.depthMm)))return false;
   return s.type==='divider'?list(s.children,depth+1,path+'/'+c.id+'/'+s.id):s.children.length===0;
  });
 });return list(value,0,'root');
}

export type PanelExtras=Pick<Panel,'doorKind'|'slideMm'>;
type Add=(id:string,label:string,role:Panel['role'],slot:Panel['materialSlot'],w:number,h:number,t:number,position:Panel['pose']['positionMm'],rotation:Panel['pose']['rotationRad'],hingeSide?:'left'|'right',drawerTravelMm?:number,hingeSource?:'side'|'partition'|'frame',notches?:CornerNotch[],extras?:PanelExtras)=>void;
/** Bought-in outputs: schedule lines, glass parts for 3D/animation only, and plain-language warnings. */
export type CompartmentSinks={buy:(item:PurchasedItem)=>void;glass:(part:Panel)=>void;warn:(message:string,target?:string,fix?:IssueFix)=>void;bore?:(operation:BoringOperation)=>void};
/** Glass parts mimic panels so presentation and drawings can reuse them; they are never sheet parts. */
export function glassPart(id:string,label:string,role:'door'|'shelf',glazing:NonNullable<Panel['glazing']>,w:number,h:number,t:number,position:Panel['pose']['positionMm'],rotation:Panel['pose']['rotationRad'],more:Partial<Panel>={}):Panel{
 return {panelId:'cabinet/'+id,componentId:id,label,role,materialSlot:'front',widthMm:w,heightMm:h,thicknessMm:t,pose:{positionMm:position,rotationRad:rotation},grainAxis:'none',allowedRotationsDeg:[0],glazing,...more};
}
/** All panel cuts and 3D poses share this tree traversal. Rods are hardware, never sheet parts. */
export function buildCompartments(c:CabinetInput,add:Add,error:(field:string,message:string,target?:string)=>void,opening?:(value:CabinetOpening)=>void,sinks?:CompartmentSinks):CabinetHardware[]{
 const hardware:CabinetHardware[]=[],t=c.bodyThicknessMm,bt=c.panelOverrides?.['cabinet/back']?.thicknessMm??c.backThicknessMm,rz=cabinetRearZ(c),dt=c.doorThicknessMm,g=c.doorGapMm,overlay=c.doorPosition==='overlay',inner=cabinetInterior(c);
 const compartments=cabinetCompartments(c),elevation=c.mounting==='wall'?c.elevationMm??0:0;
 const depth=cabinetUsableDepth(c),internalPanelDepth=depth-25.4;
 const buy=(items:PurchasedItem[])=>{for(const item of items)sinks?.buy(item);};
 if(compartments.some(v=>doorLeaves(v))&&g<=0)error('doorGapMm','Doors require a positive perimeter and meeting gap.');
 function group(comps:CabinetCompartment[],x:number,y:number,w:number,h:number,path:string,doors:boolean,covered=false,nominalWidth=w,inheritedLeftInset=0,inheritedHandle:HandleType=c.handleType??'none',hingedCover=false){
  const clear=nominalWidth-(comps.length-1)*t,total=comps.reduce((n,v)=>n+v.widthMm,0);
  if(Math.abs(total-clear)>.1){error('compartments','Compartment widths plus divider thickness must match the available width.');return;}
  const frames=doorFrameLayout(comps,h,t,g);
  const widthRatio=(w-(comps.length-1)*t)/clear;
  let nominalX=x;
  comps.forEach((comp,ci)=>{
   const allocatedWidth=comp.widthMm*widthRatio,frame=frames[ci],leftFrame=doors&&frame.leftFrame,rightFrame=doors&&frame.rightFrame;
   const rearX=nominalX-(leftFrame?t/2:0),rearWidth=allocatedWidth+(leftFrame?t/2:0)-(rightFrame?t/2:0),leftInset=leftFrame?t:ci===0?inheritedLeftInset:0,cx=rearX+leftInset,cw=rearWidth-leftInset;
   const id=path+'/'+comp.id,allocation=allocateHeight(comp.sections.map(s=>s.heightMm),h,t),handle=comp.handleType??inheritedHandle;
   if(cw<50){error('compartments',`Compartment ${ci+1}: door-frame supports must leave at least 50 mm clear width.`,id);return;}
   if(!allocation.valid){error('compartments',`Compartment ${ci+1}: heights must fit after ${allocation.dividers} mm of dividers. Every section needs at least 50 mm clear height.`,id);return;}
   opening?.({id,label:`Compartment ${ci+1}`,kind:'compartment',x:cx,y,widthMm:cw,heightMm:h});
   if(ci){
    // Main cabinet partitions use full usable depth; nested section dividers retain their front setback.
    const partitionDepth=path==='layout'?depth:internalPanelDepth;
    if(partitionDepth<50)error('compartments','Compartment partitions need at least 50 mm usable depth.',id);
    add(id+'/partition','Compartment partition','divider','body',partitionDepth,h,t,[nominalX-t/2-(leftFrame?t/2:0),y+h/2,rz+partitionDepth/2],[0,-Math.PI/2,0]);
   }
   // Saved section arrays remain bottom-to-top. The form reverses them for visual ordering.
   // An intentionally unallocated region sits below the top-aligned section stack.
   let sy=y+allocation.empty;
   const spans=compartmentDoorSpans(comp,y,h,t,g,overlay?c.skirtingHeightMm:y,overlay?c.heightMm:y+h);
   if(leftFrame){
    const bottom=Math.max(y,spans[0]?.bottom??y),top=Math.min(y+h,spans.at(-1)?.top??y+h);
    if(depth<DOOR_FRAME_DEPTH_MM)error('compartments','Door frames need at least 76.2 mm usable cabinet depth.',id);
    if(top-bottom<50)error('compartments','Door-frame support must have at least 50 mm usable height.',id);
    add(id+'/door-frame/partition','Door frame '+(ci+1),'divider','body',DOOR_FRAME_DEPTH_MM,top-bottom,t,[nominalX,(bottom+top)/2,rz+depth-DOOR_FRAME_DEPTH_MM/2],[0,-Math.PI/2,0]);
   }
   const shelf=(sid:string,label:string,py:number,clearance=0,glass=false,adjustable=false,load:ShelfLoad='general')=>{
     const owner=sid.slice(0,sid.lastIndexOf('/')),fix:IssueFix|undefined=/\/shelf-\d+$/.test(sid)?'split-section':undefined;
    const sag=(span:number,kind:BoardKind,thickness:number)=>{const limit=shelfSpanLimitMm(kind,thickness,load,!adjustable&&kind!=='glass');if(span>limit)sinks?.warn(`${label}: a ${Math.round(span)} mm ${kind==='glass'?'glass':'board'} span exceeds about ${limit} mm for ${load==='books'?'books':load==='light'?'light items':'general storage'} at ${thickness} mm. ${kind==='glass'?'Add a divider or use thicker glass.':'Add a divider or use a thicker or stiffer board.'}`,owner,kind==='glass'?undefined:fix);};
    const notchWidth=Math.max(0,leftInset-clearance),notchDepth=Math.max(0,DOOR_FRAME_DEPTH_MM-25.4);
    const notches:CornerNotch[]=notchWidth>0&&notchDepth>0?[{side:'bottom-left',width:notchWidth,height:notchDepth}]:[];
    if(internalPanelDepth<50||rearWidth-2*clearance<50||notchWidth>=rearWidth-2*clearance||notchDepth>=internalPanelDepth&&notchWidth>0){error('compartments','Shelves need at least 50 mm usable width/depth after the 25.4 mm front setback and frame clearance.',owner);return;}
    if(glass){
     if(notches.length){error('compartments','Glass shelves cannot be notched around a door frame. Use board shelves in this compartment.',owner);return;}
     const gw=rearWidth-2*Math.max(clearance,GLASS_SHELF.sideClearanceMm),gd=internalPanelDepth;
     sag(gw,'glass',GLASS_SHELF.thicknessMm);
     sinks?.glass(glassPart(sid,'Glass '+label.charAt(0).toLowerCase()+label.slice(1),'shelf','glass-shelf',gw,gd,GLASS_SHELF.thicknessMm,[rearX+rearWidth/2,py,rz+gd/2],[-Math.PI/2,0,0]));
     buy([{id:'cabinet/'+sid+'/glass',category:'glass',label:'Glass shelf',spec:`${GLASS_SHELF.thicknessMm} mm toughened glass, polished edges`,quantity:1,unit:'pcs',widthMm:Math.round(gw*10)/10,heightMm:Math.round(gd*10)/10,thicknessMm:GLASS_SHELF.thicknessMm,parentId:'cabinet/'+sid},
      {id:'cabinet/'+sid+'/supports',category:'support',label:'Glass shelf supports',spec:'5 mm pin with glass retainer',quantity:4,unit:'pcs',parentId:'cabinet/'+sid}]);
     return;
    }
    sag(rearWidth-2*clearance,'particleboard',t);
    add(sid,label,'shelf','body',rearWidth-2*clearance,internalPanelDepth,t,[rearX+rearWidth/2,py,rz+internalPanelDepth/2],[-Math.PI/2,0,0],undefined,undefined,undefined,notches);
    if(adjustable)buy([{id:'cabinet/'+sid+'/pins',category:'support',label:'Shelf pins',spec:`${BORING.pinDiameterMm} mm shelf support pin`,quantity:SHELF_PINS_PER_SHELF,unit:'pcs',parentId:'cabinet/'+sid}]);
   };
   comp.sections.forEach((sec,si)=>{
    const sh=allocation.resolved[si],sid=id+'/'+sec.id,label=`${ci+1}.${comp.sections.length-si}`,fronted=doors&&doorLeaves(comp)>0&&!sec.openFront;
    if(sh<50){error('compartments','Every section needs at least 50 mm clear height.',sid);return;}
    opening?.({id:sid,label:`${sec.type==='drawer'?'Drawer':sec.type==='hanging'?'Hanging':sec.type==='divider'?'Divided':sec.type==='shelf'?'Shelf':'Open'} section ${label}`,kind:'section',x:cx,y:sy,widthMm:cw,heightMm:sh});
    if(si)shelf(sid+'/separator','Section separator '+label,sy-t/2);
    if(sec.type==='shelf'){
     const clearance=sec.shelfMode==='adjustable'?c.shelfSideClearanceMm:0,opening=(sh-sec.shelfCount*t)/(sec.shelfCount+1);
     if(opening<50)error('compartments','Shelves must leave at least 50 mm clear openings.',sid);
     if(sec.shelfMode==='adjustable'&&sec.shelfCount&&sec.shelfMaterial!=='glass'){const rows=Math.max(1,Math.floor((sh-2*BORING.pitchMm)/BORING.pitchMm)+1);sinks?.bore?.({id:sid+'/line-boring',panelId:'cabinet/'+sid,kind:'shelf-pin',diameterMm:BORING.pinDiameterMm,depthMm:BORING.pinDepthMm,count:4*rows,note:`Four System-32 columns (${BORING.setbackMm} mm from the front and rear edges of both carrying panels), ${rows} holes each at ${BORING.pitchMm} mm pitch from ${BORING.pitchMm} mm above the section floor.`});}
     for(let k=0;k<sec.shelfCount;k++)shelf(sid+'/shelf-'+(k+1),`${sec.shelfMode==='adjustable'?'Adjustable shelf':'Shelf'} ${label}.${k+1}`,sy+opening*(k+1)+t*k+t/2,clearance,sec.shelfMaterial==='glass',sec.shelfMode==='adjustable',sec.shelfLoad);
    }
    if(sec.type==='hanging'){
     if(sec.rodOffsetMm<12.5||sec.rodOffsetMm>sh-12.5||depth<50)error('compartments','The 25 mm hanging rod must fit inside its section.',sid);
     const rod={id:sid+'/rod',label:'Hanging rod '+label,lengthMm:cw,diameterMm:25,positionMm:[cx+cw/2,sy+sh-sec.rodOffsetMm,rz+depth/2] as [number,number,number]};
     hardware.push(rod);
     buy([{id:'cabinet/'+rod.id,category:'rod',label:'Wardrobe rail',spec:'25 mm round tube with 2 end supports',quantity:1,unit:'pcs',lengthMm:Math.round(cw*10)/10,positionMm:rod.positionMm}]);
     if(cw>ROD.supportFromMm)buy([{id:'cabinet/'+rod.id+'/centre-support',category:'support',label:'Wardrobe rail centre support',spec:`Ceiling-hung centre bracket for 25 mm tube${cw>ROD.maxSpanMm?' (required: span over '+ROD.maxSpanMm+' mm)':''}`,quantity:1,unit:'pcs',parentId:'cabinet/'+rod.id}]);
     if(depth<HANGING.minDepthMm)sinks?.warn(`Hanging ${label}: ${Math.round(depth)} mm clear depth is under the ${HANGING.minDepthMm} mm that coat hangers need. Hangers will touch the doors or back.`,sid);
     const drop=rod.positionMm[1]-sy;
     if(drop<HANGING.shortDropMm)sinks?.warn(`Hanging ${label}: ${Math.round(drop)} mm below the rail is less than ${HANGING.shortDropMm} mm, too short for shirts and jackets.`,sid);
     if(elevation+rod.positionMm[1]>REACH.rodMm)sinks?.warn(`Hanging ${label}: the rail is ${Math.round(elevation+rod.positionMm[1])} mm above the floor, beyond comfortable reach (${REACH.rodMm} mm). Consider a pull-down rail.`,sid);
    }
    if(sec.type==='divider')group(sec.children,rearX,sy,rearWidth,sh,sid,false,covered||fronted,comp.widthMm,leftInset,handle,hingedCover||(fronted&&hingedLeaves(comp)>0));
    if(sec.type==='drawer'){
     if(covered&&sec.external)error('compartments','Nested external drawers require open parent compartments. Use internal drawers or remove parent doors.',sid);
     // Internal drawers behind hinged leaves sit on spacer blocks so the box clears the hinge arms.
     const hinged=!sec.external&&fronted&&hingedLeaves(comp)>0,single=hingedLeaves(comp)===1?singleHingeSide(comp,ci,comps.length):undefined;
     const spaceL=hinged&&single!=='right'?HINGE_SPACER_MM:0,spaceR=hinged&&single!=='left'?HINGE_SPACER_MM:0;
     if(!sec.external&&hingedCover&&!doors)sinks?.warn('Nested internal drawers behind doors: check that the boxes clear the hinges, or add spacer blocks.',sid);
     const undermount=c.slideSystem==='undermount',ox=cx+spaceL,ow=cw-spaceL-spaceR;
     const boxW=undermount?ow-UNDERMOUNT.insideDeductMm+2*t:ow-2*sec.slideClearanceMm,sideX=undermount?(ow-boxW)/2:sec.slideClearanceMm;
     if(undermount&&t>UNDERMOUNT.maxSideMm)sinks?.warn(`Undermount runners take drawer sides up to ${UNDERMOUNT.maxSideMm} mm. Choose a thinner board for drawer sides.`,sid,'side-mount');
     // Overlay fronts span like the doors: across side and partition edges and over drawer supports.
     const faceSpan=overlay&&doors&&sec.external,faceLeft=ci===0?0:nominalX-t/2,faceRight=ci===comps.length-1?c.widthMm:nominalX+allocatedWidth+t/2;
     const regionLow=si===0&&allocation.empty===0?c.skirtingHeightMm:sy-t,regionHigh=si===comp.sections.length-1?c.heightMm:sy+sh+t;
     let dy=sy;
     for(const [di,drawer] of sec.drawers.entries()){const did=sid+'/'+drawer.id,dh=drawer.heightMm,faceFront=sec.external?(overlay?c.depthMm+g+dt:c.depthMm):c.depthMm-(overlay?0:dt+g)-g,front=faceFront-dt-g;
      // Box depth equals a standard slide length: the longest that fits the requested or automatic depth.
      const room=Math.min(drawer.depthMm||cabinetDrawerDepth(c,sec.external),front-rz-5),dd=[...SLIDE_LENGTHS_MM].reverse().find(length=>length<=room+.01)??0;
      if(!dd)error('compartments',`Drawer ${label}.${di+1}: needs at least ${SLIDE_LENGTHS_MM[0]} mm of depth for the shortest slide.`,did);
      opening?.({id:did,label:`Drawer ${label}.${di+1}`,kind:'drawer',x:ox,y:dy,widthMm:boxW,heightMm:dh});
      if(dy+dh>sy+sh+.1||dh<bt+50||(dd&&dd<2*t+50)||dd>front-rz||boxW<2*t+50)error('compartments','Drawer boxes must fit the section width, height and usable depth.',did);
      const z=front-dd/2,sideH=undermount?dh-UNDERMOUNT.heightDeductMm:dh-bt-DRAWER_TOP_CLEARANCE_MM,sideY=undermount?dy+sideH/2:dy+bt+sideH/2;
      if(dy>sy)add(did+'/separator','Drawer support '+label,'shelf','body',cw,SUPPORT_STRIP_MM,t,[cx+cw/2,dy-t/2,front-SUPPORT_STRIP_MM/2],[-Math.PI/2,0,0]);
      if(undermount)add(did+'/bottom','Drawer bottom '+label,'drawer','back',boxW-2*t,dd-t,bt,[ox+ow/2,dy+UNDERMOUNT.bottomRecessMm+bt/2,z-t/2],[-Math.PI/2,0,0],undefined,dd);
      else add(did+'/bottom','Drawer bottom '+label,'drawer','back',boxW,dd,bt,[ox+ow/2,dy+bt/2,z],[-Math.PI/2,0,0],undefined,dd);
      add(did+'/left','Drawer left '+label,'drawer','body',dd,sideH,t,[ox+sideX+t/2,sideY,z],[0,-Math.PI/2,0],undefined,dd);
      add(did+'/right','Drawer right '+label,'drawer','body',dd,sideH,t,[ox+ow-sideX-t/2,sideY,z],[0,-Math.PI/2,0],undefined,dd);
      for(const end of ['back','front'] as const){
       const faceH=undermount?(end==='back'?sideH-UNDERMOUNT.bottomRecessMm-bt:sideH):end==='front'?Math.min(sideH,Math.max(SUPPORT_STRIP_MM,sideH-DRAWER_FRONT_DROP_MM)):sideH,baseY=undermount?(end==='back'?dy+UNDERMOUNT.bottomRecessMm+bt:dy):dy+bt;
       add(did+'/'+end,'Drawer box '+end+' '+label,'drawer',end==='back'?'back':'body',boxW-2*t,faceH,end==='back'?bt:t,[ox+ow/2,baseY+faceH/2,end==='back'?front-dd+bt/2:front-t/2],[0,0,0],undefined,dd);
      }
      const low=faceSpan?(di===0?regionLow:dy-t/2):dy,high=faceSpan?(di===sec.drawers.length-1?regionHigh:dy+dh+t/2):dy+dh;
      const fx=faceSpan?(faceLeft+faceRight)/2:cx+cw/2,fw=faceSpan?faceRight-faceLeft-2*g:cw-2*g,fh=high-low-2*g,facePosition:[number,number,number]=[fx,(low+high)/2,faceFront-dt/2];
      add(did+'/face','Drawer face '+label,'drawer','front',fw,fh,dt,facePosition,[0,0,0],undefined,dd);
      if(dd){buy(slideItems('cabinet/'+did,dd,handle==='push',c.slideSystem??'side-mount'));sinks?.bore?.({id:did+'/slide-holes',panelId:'cabinet/'+did,kind:'slide',diameterMm:BORING.pinDiameterMm,depthMm:BORING.pinDepthMm,count:4,note:`${dd} mm ${c.slideSystem==='undermount'?'undermount runner':'side-mount slide'}: 2 carcass screws per side at ${BORING.setbackMm} mm from the front, on the System-32 row nearest ${Math.round(dy-y+(undermount?UNDERMOUNT.bottomRecessMm:sideH/2+bt))} mm above the compartment floor.`});}
      if(spaceL+spaceR)buy([{id:'cabinet/'+did+'/spacers',category:'fixing',label:'Drawer runner spacers',spec:`${HINGE_SPACER_MM} mm packer under the runner to clear the hinges`,quantity:(spaceL?1:0)+(spaceR?1:0),unit:'pcs',parentId:'cabinet/'+did}]);
      // Internal drawers behind doors keep finger-pull faces; only exposed faces get handles.
      if(sec.external||!(covered||fronted))buy(handleItems(handle,{id:'cabinet/'+did+'/face',kind:'drawer',widthMm:fw,heightMm:fh,thicknessMm:dt,positionMm:facePosition},elevation,sinks?.warn));
      if(elevation+dy+dh>REACH.drawerTopMm)sinks?.warn(`Drawer ${label}.${di+1}: its top is ${Math.round(elevation+dy+dh)} mm above the floor, too high to see inside (over ${REACH.drawerTopMm} mm).`,did);
      dy+=dh+t;
     }
    }
    sy+=sh+t;
   });
   // Section boundaries do not split doors; external drawer sections do.
   const leaves=doorLeaves(comp);
   if(doors&&leaves){
    const sliding=comp.doorKind==='sliding';
    const left=overlay?(ci===0?0:nominalX-t/2):cx,right=overlay?(ci===comps.length-1?c.widthMm:nominalX+allocatedWidth+t/2):cx+cw;
    if(sliding&&leaves!==2){error('compartments',`Compartment ${ci+1}: sliding doors run as two overlapping leaves. Set 2 doors or choose hinged doors.`,id);nominalX+=allocatedWidth+t;return;}
    const doorW=sliding?(right-left-2*g+SLIDING.overlapMm)/2:(right-left-(leaves+1)*g)/leaves;
    const rearLane=c.depthMm+g+dt/2,frontLane=rearLane+dt+SLIDING.trackGapMm;
    spans.forEach((span,index)=>{
     if(span.top-span.bottom<=2*g)return;
     // Keep section-based IDs compatible with material assignment validation.
     const anchor=comp.sections.find((_,i)=>{const start=y+allocation.empty+allocation.resolved.slice(0,i).reduce((a,b)=>a+b+t,0);return start>=span.bottom-.1&&start<span.top;})??comp.sections[0];
     const leafH=span.top-span.bottom-2*g,type=anchor.doorType??(comp.doorType==='none'?'slab':comp.doorType??'slab'),glazed=type==='glass-alu'||type==='glass-wood',th=type==='glass-alu'?ALU_PROFILE.depthMm:dt;
     if(sliding)buy([{id:'cabinet/'+id+'/'+anchor.id+'/track',category:'track',label:'Sliding door track set',spec:'Top and bottom two-lane track with 2 roller/guide sets',quantity:1,unit:'set',lengthMm:Math.round((right-left)*10)/10,positionMm:[(left+right)/2,span.top,(rearLane+frontLane)/2]}]);
     for(let k=0;k<leaves;k++){
      const leafId=id+'/'+anchor.id+'/door-'+(k+1),label='Door '+(ci+1)+'.'+(index+1)+'.'+(k+1);
      const hingeSide=sliding?undefined:leaves===1?singleHingeSide(comp,ci,comps.length):k===0?'left':'right';
      const source=hingeSide===undefined?undefined:hingeSide==='left'?frame.leftSource:frame.rightSource;
      const x=sliding?(k===0?left+g+doorW/2:right-g-doorW/2):left+g+doorW/2+k*(doorW+g);
      const z=sliding?(k===0?rearLane:frontLane):overlay?c.depthMm+g+th/2:c.depthMm-th/2;
      const more:PanelExtras|undefined=sliding?{doorKind:'sliding',...(k===1?{slideMm:-(doorW-SLIDING.overlapMm)}:{})}:undefined;
      const position:[number,number,number]=[x,(span.bottom+span.top)/2,z];
      if(glazed){
       sinks?.glass(glassPart(leafId,(type==='glass-alu'?'Aluminium glass ':'Glazed ')+label.toLowerCase(),'door',type==='glass-alu'?'alu-frame':'wood-frame',doorW,leafH,th,position,[0,0,0],{...(hingeSide?{hingeSide}:{}),...(source?{hingeSource:source}:{}),...more}));
       const items=glazedLeafItems('cabinet/'+leafId,type,doorW,leafH);
       if(!items.some(item=>item.category==='glass'))error('compartments',`Compartment ${ci+1}: glazed door ${k+1} is too small for a glass pane after its frame.`,id);
       buy(items);
      }else add(leafId,label,'door','front',doorW,leafH,dt,position,[0,0,0],hingeSide,undefined,source,undefined,more);
      buy(hingeItems({id:'cabinet/'+leafId,widthMm:doorW,heightMm:leafH,positionMm:position,thicknessMm:th,hingeSide,doorType:type,sliding,overlay,hingeSource:source}));
      buy(handleItems(handle,{id:'cabinet/'+leafId,kind:'door',widthMm:doorW,heightMm:leafH,positionMm:position,thicknessMm:th,hingeSide,sliding,pullSide:k===0?'left':'right'},elevation,sinks?.warn));
     }
    });
   }
   nominalX+=allocatedWidth+t;
  });
 }
 if(depth<50)error('compartments','The layout needs at least 50 mm usable depth.');
 group(compartments,inner.x,inner.y,inner.width,inner.height,'layout',true);
 return hardware;
}
