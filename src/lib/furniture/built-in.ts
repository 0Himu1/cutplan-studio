import type {CabinetInput,Calculation,Panel} from './cabinet.ts';
import {mainSize,STONE_MM,sectionDefault,type CabinetCompartment} from './compartments.ts';
import {LED_STRIP} from './construction-rules.ts';
import type {PurchasedItem} from './purchased.ts';

/** A straight wall composition. The root layout describes the central base.
 * Dimensions include all runs, the gap, the countertop and the crown. */
export const FRONT_STYLES=['open','slab','shaker','grooved','glass-alu','glass-wood','mirror'] as const;
export type RunStyle=typeof FRONT_STYLES[number];
export type UpperRun={
 depthMm:number;gapMm:number;bays:number;shelves:number;style:RunStyle;
 loftMm?:number;loftDepthMm?:number;lit?:true;outerStyle?:RunStyle;
};
export type Tower={
 widthMm:number;depthMm:number;style:RunStyle|'rounded'|'arch'|'hanging';
 shelves:number;lit?:true;
};
export type BuiltIn={
 baseHeightMm:number;liftMm?:number;upper?:UpperRun;left?:Tower;right?:Tower;
 counter?:'stone';backdrop?:'mirror'|'stone'|'timber';recessLight?:true;
};
const object=(v:unknown,keys:string[])=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>keys.includes(k));
const size=(n:number,min:number,max:number)=>Number.isFinite(n)&&n>=min&&n<=max;
const count=(n:number,min:number,max:number)=>Number.isInteger(n)&&size(n,min,max);
const flag=(v:unknown)=>v===undefined||v===true;
export function compositionError(c:CabinetInput):string|undefined{
 const b=c.builtIn;
 if(c.corniceMm!==undefined&&!size(c.corniceMm,30,180))return 'Cornice height must be 30 to 180 mm.';
 if(c.arch!==undefined&&!flag(c.arch))return 'Choose an open arch surround.';
 if(c.glassSides!==undefined&&!flag(c.glassSides))return 'Choose framed glass sides.';
 if(c.corner&&(b||c.arch||c.corniceMm||c.glassSides))return 'Use a straight cabinet for a wall composition, arch, cornice or glass sides.';
 if(c.corniceMm&&(c.basin||c.glassTop||c.topStyle==='rails'||c.topOverhang))return 'A cornice needs a flat top without a basin, plate, rails or overhang.';
 if(b===undefined)return;
 if(!object(b,['baseHeightMm','liftMm','upper','left','right','counter','backdrop','recessLight'])||
    !size(b.baseHeightMm,150,4000)||(b.liftMm!==undefined&&!size(b.liftMm,0,1800))||!flag(b.recessLight)||
    (b.counter!==undefined&&b.counter!=='stone')||
    (b.backdrop!==undefined&&!['mirror','stone','timber'].includes(b.backdrop)))return 'Check the wall composition settings.';
 if(c.mounting==='wall'||c.elevationMm||c.legs||c.topOverhang||c.glassTop||c.topStyle==='rails'||c.glassSides||c.basin||c.arch)
  return 'Start a wall composition with a flat floor cabinet. Use the base lift for floating cabinets.';
 if(b.liftMm&&c.skirtingHeightMm)return 'Set the base plinth to zero before lifting the base.';
 const u=b.upper,h=c.heightMm-(c.corniceMm??0);
 if(!u&&!b.left&&!b.right)return 'Add an upper run or a side tower.';
 if(!u&&b.recessLight)return 'Recess lighting needs an upper run.';
 if(c.corniceMm&&(b.left?.style==='rounded'||b.right?.style==='rounded'))return 'Use a solid end tower to support a full-width crown.';
 if(!u&&c.corniceMm&&b.baseHeightMm!==h)return 'A full-width cornice needs an upper run or a full-height centre.';
 if(u!==undefined){
  if(!object(u,['depthMm','gapMm','bays','shelves','style','loftMm','loftDepthMm','lit','outerStyle'])||
     !count(u.bays,1,6)||!count(u.shelves,0,8)||!flag(u.lit)||!FRONT_STYLES.includes(u.style)||
     (u.outerStyle!==undefined&&(!FRONT_STYLES.includes(u.outerStyle)||u.bays<3))||
     !size(u.gapMm,100,2400)||!size(u.depthMm,150,650)||u.depthMm>=c.depthMm||
     (u.loftDepthMm!==undefined&&(!u.loftMm||!size(u.loftDepthMm,150,900)))||
     (u.loftMm!==undefined&&!size(u.loftMm,150,1000)))return 'Choose 1 to 6 upper bays, 0 to 8 shelves, a clear gap and a shallower upper depth (150 to 650 mm).';
  if(h-b.baseHeightMm-u.gapMm-(u.loftMm??0)<180)return 'Leave at least 180 mm for the upper cabinet below any loft.';
 }
 for(const side of [b.left,b.right]){
  if(side===undefined)continue;
  if(!object(side,['widthMm','depthMm','style','shelves','lit'])||!size(side.widthMm,180,900)||!size(side.depthMm,150,c.depthMm)||
     !count(side.shelves,0,12)||!flag(side.lit)||![...FRONT_STYLES,'rounded','arch','hanging'].includes(side.style))
   return 'Towers need 180 to 900 mm width, 0 to 12 shelves and a depth no greater than the base.';
  if(side.style==='rounded'&&(side.shelves<1||side.lit))return 'Use at least one intermediate shelf and no wired lighting in a rounded end kit.';
 }
 if(mainSize(c).widthMm<250||mainSize(c).heightMm<120||b.baseHeightMm>h||h>4000)return 'Check the space left for the centre cabinet, base lift and trim.';
 if(b.backdrop&&h-b.baseHeightMm<100)return 'Leave space above the counter for the splash panel.';
}

type Point=[number,number,number];
type Build=(input:CabinetInput)=>Calculation;

/** Preserve original base IDs. Other runs have their own material and drilling namespaces. */
function appendRun(out:Calculation,r:Calculation,run:string,x:number,y:number){
 const tag=run?run+'-':'',label=run?run[0].toUpperCase()+run.slice(1)+' · ':'';
 const id=(s:string)=>s.startsWith('cabinet/')?'cabinet/'+tag+s.slice(8):tag+s;
 const at=([px,py,pz]:Point):Point=>[px+x,py+y,pz];
 for(const err of r.blockingErrors)out.blockingErrors.push({field:id(err.field),message:label+err.message});
 if(r.blockingErrors.length)return;
 const move=(p:Panel):Panel=>({...p,panelId:id(p.panelId),componentId:id(p.componentId),label:label+p.label,pose:{...p.pose,positionMm:at(p.pose.positionMm)}});
 out.panels.push(...r.panels.map(move));
 if(r.glassParts)(out.glassParts??=[]).push(...r.glassParts.map(move));
 for(const item of r.purchased??[]){
  if(item.id==='cabinet/lighting/driver')continue;
  (out.purchased??=[]).push({...item,id:id(item.id),...(item.parentId?{parentId:id(item.parentId)}:{}),...(item.positionMm?{positionMm:at(item.positionMm)}:{})});
 }
 for(const op of r.boring??[]){
  const lines=op.linesMm;
  (out.boring??=[]).push({...op,id:id(op.id),panelId:id(op.panelId),...(lines?{linesMm:{...lines,x:[lines.x[0]+x,lines.x[1]+x] as [number,number],y:lines.y+y}}:{})});
 }
 for(const o of r.openings??[])(out.openings??=[]).push({...o,id:id(o.id),label:label+o.label,x:o.x+x,y:o.y+y});
 for(const a of r.appliances??[])(out.appliances??=[]).push({...a,id:id(a.id),positionMm:at(a.positionMm)});
 for(const rod of r.hardware??[])(out.hardware??=[]).push({...rod,id:id(rod.id),positionMm:at(rod.positionMm)});
 for(const line of r.edgeBanding??[]){
  const existing=(out.edgeBanding??=[]).find(l=>l.edgingId===line.edgingId&&l.thicknessMm===line.thicknessMm);
  if(existing){existing.edges+=line.edges;existing.lengthMm+=line.lengthMm;existing.withTrimMm+=line.withTrimMm;}
  else out.edgeBanding.push({...line});
 }
 for(const warning of r.warnings.slice(1))if(!warning.startsWith('LED lighting:'))out.warnings.push(label+warning);
 for(const issue of r.stockIssues??[])(out.stockIssues??=[]).push({field:id(issue.field),message:label+issue.message});
}

export function lightingSchedule(items:PurchasedItem[],warnings:string[]){
 const strips=items.filter(i=>i.category==='lighting'&&i.lengthMm);
 if(!strips.length)return;
 const metres=strips.reduce((sum,i)=>sum+i.lengthMm!,0)/1000;
 const watts=Math.max(15,Math.ceil(metres*LED_STRIP.wattsPerM*LED_STRIP.driverHeadroom/5)*5);
 items.push({id:'cabinet/lighting/driver',category:'lighting',label:'LED driver',spec:`12 V constant-voltage driver, ${watts} W, for ${strips.length} strip${strips.length>1?'s':''} (${Math.round(metres*100)/100} m). Fit it on top of or behind the cabinet where it can be reached, with a switch or door sensor.`,quantity:1,unit:'pcs'});
 warnings.push('LED lighting: run the low-voltage cables in a groove or clip channel at the back corner. An electrician connects the driver to the mains.');
}

/** Purchased architectural details have finished dimensions, never rectangular CNC blanks. */
export function detail(id:string,shape:NonNullable<PurchasedItem['shape']>,label:string,positionMm:Point,widthMm:number,heightMm:number,thicknessMm:number):PurchasedItem{
 return {id:'cabinet/'+id,shape,label,positionMm,widthMm,heightMm,thicknessMm,category:shape==='mirror'?'glass':'profile',quantity:1,unit:'pcs',spec:`${label}, made to measure. Confirm profile and fixings with supplier.`};
}

function bay(id:string,widthMm:number,style:RunStyle,shelves:number,lit?:true,loftMm?:number):CabinetCompartment{
 const display={...sectionDefault('display'),type:'shelf' as const,shelfCount:shelves,drawers:[],...(lit?{lit,...(shelves?{litShelves:lit}:{})}:{}),...(style==='open'&&loftMm?{openFront:true}:{})};
 const sections=loftMm?[display,{...sectionDefault('loft'),heightMm:loftMm,doorBreak:true,doorType:'slab' as const,drawers:[]}]:[display];
 return {id,widthMm,doorCount:style==='open'&&!loftMm?0:1,sections,...(style==='open'?{}:{doorType:style})};
}

export function buildComposition(c:CabinetInput,out:Calculation,build:Build){
 const b=c.builtIn,u=b?.upper,h=c.heightMm-(c.corniceMm??0),t=c.bodyThicknessMm;
 const x=b?.left?.widthMm??0,w=mainSize(c).widthMm,lift=b?.liftMm??0;
 const items=out.purchased??=[];
 const omit={...c};delete omit.builtIn;delete omit.corniceMm;
 const overrides=(run:string)=>Object.fromEntries(Object.entries(c.panelOverrides??{}).filter(([id])=>run?id.startsWith('cabinet/'+run+'-'):!/^cabinet\/(upper|loft|left|right)-/.test(id)).map(([id,v])=>[run?id.replace('cabinet/'+run+'-','cabinet/'):id,v]));
 const base={...omit,...mainSize(c),panelOverrides:overrides(''),...(lift?{mounting:'wall' as const,elevationMm:lift}:{})};
 appendRun(out,build(base),'',x,lift);
 const extra=(run:string,widthMm:number,heightMm:number,depthMm:number,compartments:CabinetCompartment[],y:number,arch=false):CabinetInput=>({
  ...omit,widthMm,heightMm,depthMm,compartments,compartmentMode:'manual',shelfCount:0,doorCount:0,
  panelOverrides:overrides(run),mounting:y?'wall':'floor',elevationMm:y,skirtingHeightMm:0,backPosition:'inset',backSetbackMm:0,
  doorPosition:'overlay',...(arch?{arch:true as const}:{})
 });
 if(b){
  const top=b.baseHeightMm,ceiling=u?top+u.gapMm:h;
  if(b.counter)items.push(detail('counter','stone','Stone worktop',[x+w/2,top-STONE_MM/2,(c.depthMm+24)/2],w,STONE_MM,c.depthMm+24));
  if(b.backdrop)items.push(detail('splash',b.backdrop,'Recess lining · '+b.backdrop,[x+w/2,(top+ceiling)/2,4],w,ceiling-top,8));
  if(u){
   const clear=(w-(u.bays+1)*t)/u.bays;
   const split=u.loftDepthMm&&u.loftMm?u.loftMm:0;
   if(split){
    const loft=Array.from({length:u.bays},(_,i)=>bay('bay-'+(i+1),clear,'slab',0));
    appendRun(out,build(extra('loft',w,split,u.loftDepthMm!,loft,h-split)),'loft',x,h-split);
   }
   const bays=Array.from({length:u.bays},(_,i)=>bay('bay-'+(i+1),clear,(i===0||i===u.bays-1)?u.outerStyle??u.style:u.style,u.shelves,u.lit,split?undefined:u.loftMm));
   appendRun(out,build(extra('upper',w,h-ceiling-split,u.depthMm,bays,ceiling)),'upper',x,ceiling);
   if(b.recessLight)items.push({id:'cabinet/recess/led',category:'lighting',label:'LED strip in aluminium profile',spec:'12 V warm-white diffuser beneath the wall cabinet',quantity:1,unit:'pcs',lengthMm:w-20,positionMm:[x+w/2,ceiling-LED_STRIP.profileMm[1]/2,u.depthMm-LED_STRIP.setbackMm]});
  }
  for(const side of ['left','right'] as const){
   const tower=b[side];if(!tower)continue;
   const {widthMm:tw,depthMm:td,style,shelves,lit}=tower,tx=side==='left'?0:c.widthMm-tw;
   if(style==='rounded'){
    const thickness=18;
    if((h-thickness)/(shelves+1)<80)out.blockingErrors.push({field:'builtIn',message:'Leave more height between rounded shelves.'});
    for(let i=0;i<shelves+2;i++)items.push(detail(side+'-curve-'+i,side==='left'?'round-left':'round-right','Rounded end shelf · '+side,[tx+tw/2,thickness/2+i*(h-thickness)/(shelves+1),td/2],tw,thickness,td));
    items.push({id:'cabinet/'+side+'-brackets',category:'support',label:'End shelf bracket set',quantity:shelves+2,unit:'set',spec:'Wall-mounted, match the curved shelf kit and substrate.'});
    out.warnings.push('Rounded end shelves are a purchased set. Check the wall supports and edge clearance.');
    continue;
   }
   const comp=bay('tower',tw-2*t,style==='arch'?'open':style==='hanging'?'slab':style,style==='hanging'?0:shelves,lit);
   if(style==='hanging')comp.sections[0].type='hanging';
   appendRun(out,build(extra(side,tw,h,td,[comp],0,style==='arch')),side,tx,0);
  }
  out.warnings.push('Check wall fixing, adjacent door swings and cable routes for the assembled runs.');
 }
 if(c.corniceMm)items.push(detail('cornice','cornice','Stepped crown moulding',[c.widthMm/2,h+c.corniceMm/2,((b?.upper?.loftDepthMm??b?.upper?.depthMm??c.depthMm)+30)/2],c.widthMm,c.corniceMm,(b?.upper?.loftDepthMm??b?.upper?.depthMm??c.depthMm)+30));
 for(const id of Object.keys(c.panelOverrides??{}))if(!out.panels.some(p=>p.panelId===id||p.panelId.startsWith(id+'-')&&/(?:\/|-)back$/.test(id)))out.blockingErrors.push({field:'panelOverrides',message:'Clear materials from removed wall units.'});
 if(out.panels.length>256)out.blockingErrors.push({field:'builtIn',message:'A wall composition supports up to 256 sheet parts.'});
 lightingSchedule(items,out.warnings);
}

