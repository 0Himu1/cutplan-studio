/** Example contents: clothes, shoes, boxes and so on, drawn as light outlines so a design reads better.
 * They come from the design's saved choice and its calculated boards. They are never parts, so they cannot
 * reach the cut list, sheets, quote or machine files. */
import type {Calculation,CabinetInput,Panel} from './cabinet.ts';
import {cabinetCompartments,cabinetRearZ,cabinetUsableDepth,type CabinetCompartment,type CabinetSection,type SectionContents} from './compartments.ts';
import {panelBounds} from './editor.ts';

type Point=[number,number];
/** A flat outline carried along one axis, in cabinet millimetres.
 * The outline is [depth, height] along x, and [x, height] along z. */
export type ContentItem={
  id:string;kind:SectionContents;axis:'x'|'z';outline:Point[];from:number;to:number;
  /** Lines on the front face, such as a box handle. Only for items carried along z. */ marks?:Point[][];
  /** Items standing in the same space. */ zone:string;
  /** The drawer that carries this item when it opens. */ unit?:string;
};
type Zone={id:string;x0:number;x1:number;y0:number;y1:number;z0:number;z1:number;unit?:string};

export const CONTENT_LABELS:Record<SectionContents,string>={clothes:'Clothes',shoes:'Shoes',boxes:'Boxes',pillows:'Pillows',folded:'Folded clothes',books:'Books',organiser:'Drawer organiser'};
/** What makes sense in a space. Anything else saved there is kept but not drawn. */
export function contentsFor(section:CabinetSection|undefined):readonly SectionContents[]{
  if(!section||section.appliance||section.type==='divider')return [];
  if(section.type==='hanging')return ['clothes'];
  if(section.type==='drawer')return ['organiser','folded'];
  return section.rack?['shoes']:['folded','boxes','pillows','books'];
}

/** Repeatable variety: the same design always draws the same way. */
const vary=(i:number,choices:readonly number[])=>choices[(i*7+3)%choices.length];
const box=(a0:number,b0:number,a1:number,b1:number):Point[]=>[[a0,b0],[a1,b0],[a1,b1],[a0,b1]];
type Draft=Omit<ContentItem,'id'|'kind'|'zone'|'unit'>;

function clothes(zone:Zone,rodY:number,rodZ:number):Draft[]{
  const room=rodY-zone.y0-40,half=Math.min(225,rodZ-zone.z0-8,zone.z1-rodZ+20),out:Draft[]=[];if(room<220||half<90)return out;
  for(let i=0,x=zone.x0+34;x+26<zone.x1-20;i++,x+=vary(i,[54,62,70,58,66])){
    const length=Math.min(room,vary(i,[720,980,700,840,1120,760,690])),sleeve=Math.min(250,length*.42),y=(drop:number)=>rodY-drop;
    const right:Point[]=[[5,12],[40,62],[half*.8,100],[half,100+sleeve],[half*.8,112+sleeve],[half*.62,210],[half*.66,length]].map(([a,b])=>[a,Math.min(b,length)]);
    out.push({axis:'x',from:x,to:x+24,outline:[...right.map(([a,b]):Point=>[rodZ+a,y(b)]),...right.reverse().map(([a,b]):Point=>[rodZ-a,y(b)])]});
  }
  return out;
}
function shoes(zone:Zone):Draft[]{
  const h=Math.min(92,zone.y1-zone.y0-12),length=Math.min(275,zone.z1-zone.z0-20),out:Draft[]=[];if(h<45||length<180)return out;
  const width=84,pair=2*width+8,count=Math.floor((zone.x1-zone.x0-20+26)/(pair+26));if(count<1)return out;
  const start=zone.x0+(zone.x1-zone.x0-count*pair-(count-1)*26)/2,z=zone.z1-10-length;
  const outline=[[0,0],[1,0],[1,.24],[.93,.4],[.68,.52],[.5,.78],[.4,.98],[.02,1]].map(([a,b]):Point=>[z+a*length,zone.y0+b*h]);
  for(let i=0;i<count;i++)for(const side of [0,1]){const from=start+i*(pair+26)+side*(width+8);out.push({axis:'x',from,to:from+width,outline});}
  return out;
}
function boxes(zone:Zone):Draft[]{
  const w=zone.x1-zone.x0-30,h=Math.min(240,(zone.y1-zone.y0)*.78),depth=Math.min(380,zone.z1-zone.z0-20);if(w<120||h<70||depth<100)return [];
  const count=Math.ceil(w/480),each=(w-(count-1)*16)/count;
  return Array.from({length:count},(_,i)=>{
    const x=zone.x0+15+i*(each+16),y=zone.y0,mid=x+each/2,grip=Math.min(55,each*.2);
    return {axis:'z' as const,from:zone.z1-depth,to:zone.z1,outline:box(x,y,x+each,y+h),marks:[box(mid-grip,y+h*.68,mid+grip,y+h*.8),[[x,y+h*.88],[x+each,y+h*.88]],[[x,y+h*.45],[x+each,y+h*.45]],[[x,y+h*.22],[x+each,y+h*.22]]] as Point[][]};
  });
}
function pillows(zone:Zone):Draft[]{
  const w=Math.min(640,zone.x1-zone.x0-60),room=zone.y1-zone.y0-10,depth=Math.min(400,zone.z1-zone.z0-20);if(w<200||room<70||depth<100)return [];
  const count=room>=150?2:1,h=Math.min(130,room/count),mid=(zone.x0+zone.x1)/2;
  return Array.from({length:count},(_,i)=>{
    const y=zone.y0+h*(i+.5),edge=(sign:number)=>Array.from({length:13},(_,k):Point=>{const t=k/6-1;return [mid+sign*t*w/2,y+sign*h/2*(1-Math.abs(t)**3)];});
    return {axis:'z' as const,from:zone.z1-depth,to:zone.z1,outline:[...edge(-1).slice(0,-1),...edge(1).slice(0,-1)]};
  });
}
function folded(zone:Zone):Draft[]{
  const w=zone.x1-zone.x0,most=Math.min(5,Math.floor((zone.y1-zone.y0-8)/42)),depth=Math.min(330,zone.z1-zone.z0-20);if(w<180||most<1||depth<100)return [];
  const count=Math.max(1,Math.floor(w/330)),pitch=w/count,width=Math.min(290,pitch-24);
  return Array.from({length:count}).flatMap((_,i)=>Array.from({length:Math.max(1,most-i%2)},(_,k):Draft=>{
    const x=zone.x0+pitch*(i+.5)-width/2+vary(i+k,[0,4,-3]),y=zone.y0+k*42;
    return {axis:'z',from:zone.z1-depth,to:zone.z1,outline:[[x,y],[x+width-14,y],[x+width,y+12],[x+width,y+28],[x+width-14,y+40],[x,y+40]]};
  }));
}
function books(zone:Zone):Draft[]{
  const room=zone.y1-zone.y0-15,depth=Math.min(190,zone.z1-zone.z0-20),out:Draft[]=[];if(room<120||depth<100)return out;
  const end=zone.x0+Math.min((zone.x1-zone.x0)*.78,620);
  for(let i=0,x=zone.x0+10;;i++){const w=vary(i,[34,24,46,28,38]);if(x+w>end)break;out.push({axis:'z',from:zone.z1-depth,to:zone.z1,outline:box(x,zone.y0,x+w,zone.y0+Math.min(room,vary(i,[250,215,280,235,200,265])))});x+=w+1;}
  return out;
}
function organiser(zone:Zone):Draft[]{
  const w=zone.x1-zone.x0,d=zone.z1-zone.z0,h=Math.min(60,(zone.y1-zone.y0)*.7);if(w<120||d<120||h<20)return [];
  const cols=Math.max(2,Math.min(5,Math.round(w/170))),rows=Math.max(2,Math.min(3,Math.round(d/170))),cw=w/cols,rd=d/rows,r=Math.min(26,h/2,cw*.18),out:Draft[]=[];
  for(let i=1;i<cols;i++)out.push({axis:'x',from:zone.x0+i*cw-3,to:zone.x0+i*cw+3,outline:box(zone.z0,zone.y0,zone.z1,zone.y0+h)});
  for(let j=1;j<rows;j++)out.push({axis:'z',from:zone.z0+j*rd-3,to:zone.z0+j*rd+3,outline:box(zone.x0,zone.y0,zone.x1,zone.y0+h)});
  // Rolled items in every other cell.
  for(let i=0;i<cols;i++)for(let j=0;j<rows;j++)if((i+j)%2===0)for(const side of [-1,1]){
    const x=zone.x0+(i+.5)*cw+side*r*1.15;
    out.push({axis:'z',from:zone.z0+j*rd+16,to:zone.z0+(j+1)*rd-16,outline:Array.from({length:10},(_,k):Point=>[x+Math.cos(k*Math.PI/5)*r,zone.y0+r+Math.sin(k*Math.PI/5)*r])});
  }
  return out;
}

/** Everything to draw, in cabinet coordinates. Nothing here is added to the calculation. */
export function contentItems(input:CabinetInput,calculation:Calculation):ContentItem[]{
  if(!input.compartmentMode)return [];
  const chosen=new Map<string,CabinetSection>(),walk=(comps:CabinetCompartment[],path:string)=>{for(const comp of comps)for(const section of comp.sections){const id=`${path}/${comp.id}/${section.id}`;if(section.contents&&contentsFor(section).includes(section.contents))chosen.set(id,section);walk(section.children??[],id);}};
  walk(cabinetCompartments(input),'layout');if(!chosen.size)return [];
  const openings=new Map((calculation.openings??[]).map(o=>[o.id,o])),panels=new Map<string,Panel>(calculation.panels.map(p=>[p.panelId,p])),z0=cabinetRearZ(input)+6,z1=cabinetRearZ(input)+cabinetUsableDepth(input)-34,out:ContentItem[]=[];
  for(const [path,section] of chosen){
    const opening=openings.get(path),kind=section.contents!;if(!opening)continue;
    const put=(zone:Zone,drafts:Draft[])=>drafts.forEach((draft,i)=>out.push({...draft,id:`${zone.id}:${i}`,kind,zone:zone.id,...(zone.unit?{unit:zone.unit}:{})}));
    const base={x0:opening.x,x1:opening.x+opening.widthMm,z0,z1},draw=kind==='shoes'?shoes:kind==='boxes'?boxes:kind==='pillows'?pillows:kind==='books'?books:kind==='organiser'?organiser:folded;
    if(section.type==='drawer'){
      for(const drawer of section.drawers){
        const unit=`cabinet/${path}/${drawer.id}`,side=(name:string)=>{const panel=panels.get(`${unit}/${name}`);return panel&&panelBounds(panel);};
        const left=side('left'),right=side('right'),bottom=side('bottom'),back=side('back'),front=side('front');if(!left||!right||!bottom||!back||!front)continue;
        const zone={id:unit,unit,x0:left.max[0]+2,x1:right.min[0]-2,y0:bottom.max[1]+1,y1:left.max[1],z0:back.max[2]+2,z1:front.min[2]-2};put(zone,draw(zone));
      }
    }else if(section.type==='hanging'){
      const rod=calculation.hardware?.find(item=>item.id===path+'/rod');if(!rod||rod.axis==='z')continue;
      const zone={...base,id:path,y0:opening.y,y1:opening.y+opening.heightMm};put(zone,clothes(zone,rod.positionMm[1],rod.positionMm[2]));
    }else{
      // Spaces between the boards of this section, read from the boards themselves.
      const shelves=Array.from({length:section.type==='shelf'?section.shelfCount:0},(_,k)=>[...calculation.panels,...calculation.glassParts??[]].find(p=>p.panelId===`cabinet/${path}/shelf-${k+1}`)).flatMap(p=>p?[panelBounds(p)]:[]).sort((a,b)=>a.min[1]-b.min[1]);
      const top=opening.y+opening.heightMm,floors=section.rack?shelves.map(s=>s.max[1]):[opening.y,...shelves.map(s=>s.max[1])],roofs=[...section.rack?shelves.slice(1).map(s=>s.min[1]):shelves.map(s=>s.min[1]),top];
      floors.forEach((y0,k)=>{const zone={...base,id:`${path}#${k}`,y0,y1:section.rack?Math.min(roofs[k],y0+section.rack.gapMm):roofs[k]};put(zone,draw(zone));});
    }
  }
  return out;
}

const spread=(outline:Point[],axis:0|1):Point=>{const values=outline.map(p=>p[axis]);return [Math.min(...values),Math.max(...values)];};
/** Outline seen from the front: x across, height up. */
export function contentFront(item:ContentItem):Point[]{
  if(item.axis==='z')return item.outline;
  const [y0,y1]=spread(item.outline,1);return box(item.from,y0,item.to,y1);
}
/** Outline seen from the side: depth across, height up. */
export function contentSide(item:ContentItem):Point[]{
  if(item.axis==='x')return item.outline;
  const [y0,y1]=spread(item.outline,1);return box(item.from,y0,item.to,y1);
}
/** Items a cut at x meets. Where it falls between items, the nearest ones in that space stand in. */
export function contentsAtCut(items:ContentItem[],x:number,bay:{x:number;widthMm:number}):ContentItem[]{
  const zones=new Map<string,{item:ContentItem;gap:number}[]>();
  for(const item of items){
    const [x0,x1]=item.axis==='x'?[item.from,item.to]:spread(item.outline,0);
    if(x1<bay.x||x0>bay.x+bay.widthMm)continue;
    zones.set(item.zone,[...zones.get(item.zone)??[],{item,gap:Math.max(0,x0-x,x-x1)}]);
  }
  return [...zones.values()].flatMap(list=>{const near=Math.min(...list.map(entry=>entry.gap));return near>400?[]:list.filter(entry=>entry.gap<=near+8).map(entry=>entry.item);});
}
