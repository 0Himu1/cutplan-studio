/** 2D views of a cabinet, taken from the calculated boards. Screen and sheet draw the same lines.
 * Millimetres, y up. Front: x, height. Section: depth (front on the right), height. Plan: x, depth (front at the bottom). */
import type {Calculation,CabinetInput,Panel} from './cabinet.ts';
import {calculateCabinet} from './cabinet.ts';
import {asTree} from './cabinet-actions.ts';
import type {DrawingLayout} from './compartments.ts';
import {archOutline,roundedOutline} from './detail-profiles.ts';
import {contentFront,contentSide,contentsAtCut,type ContentItem} from './contents.ts';
import {panelBounds} from './editor.ts';
import {panelContour} from './panel-contour.ts';
import {panelPresentation} from './presentation.ts';

export type Point=[number,number];
/** content: example clothes, boxes and so on, never a part. bought: worktops, arches, mirrors, legs and other bought-in pieces. cut: sliced by the view. face: seen face-on. beyond: seen past the slice. dash: swing or pull direction. ground: floor line. blank and edge: a face and its outline drawn apart, in the isometric. */
export type LineKind='cut'|'face'|'beyond'|'dash'|'ground'|'rod'|'bought'|'content'|'blank'|'edge';
export type Shape={id:string;kind:LineKind;points:Point[];closed:boolean;panelId?:string;glass?:boolean};
/** Measuring line. top and right are rows outside the drawing; in sits at `at` inside it. */
export type Dimension={id:string;axis:'x'|'y';from:number;to:number;side:'top'|'right'|'in';row:number;at?:number};
export type Drawing={id:string;title:string;shapes:Shape[];dimensions:Dimension[];min:Point;max:Point};
export type Bay={id:string;label:string;x:number;widthMm:number};

const EPS=.01,DRAWN_GAP_MM=20;
export const PLAN_HEIGHT_MM=900,MAX_CUTS=6;
export type Vec3=[number,number,number];

/** Rows of the panel's rotation: world = position + rows · local (three.js intrinsic XYZ order). */
export function rotation(panel:Panel):[Vec3,Vec3,Vec3]{
  const [x,y,z]=panel.pose.rotationRad,cx=Math.cos(x),sx=Math.sin(x),cy=Math.cos(y),sy=Math.sin(y),cz=Math.cos(z),sz=Math.sin(z);
  return [[cy*cz,-cy*sz,sy],[cx*sz+sx*sy*cz,cx*cz-sx*sy*sz,-sx*cy],[sx*sz-cx*sy*cz,sx*cz+cx*sy*sz,cx*cy]];
}
export const world=(panel:Panel,rows:[Vec3,Vec3,Vec3],[x,y,z]:Vec3):Vec3=>rows.map((row,i)=>panel.pose.positionMm[i]+row[0]*x+row[1]*y+row[2]*z) as Vec3;

/** Where a board is sliced by the plane world[axis]=at. Notches are kept. */
export function slicePanel(panel:Panel,axis:0|1,at:number):Vec3[][]{
  const rows=rotation(panel),normal=rows[axis],offset=at-panel.pose.positionMm[axis],half=[panel.widthMm/2,panel.heightMm/2,panel.thicknessMm/2];
  const contour=panelContour(panel.widthMm,panel.heightMm,panel.notches).map(([x,y])=>[x-half[0],y-half[1]] as Point),along=normal.findIndex(v=>Math.abs(v)>1-1e-6);
  if(along>=0){
    const local=offset/normal[along];if(Math.abs(local)>=half[along]-EPS)return [];
    if(along===2)return [contour.map(([x,y])=>world(panel,rows,[x,y,local]))];
    const other=1-along,hits:number[]=[];
    contour.forEach((a,i)=>{const b=contour[(i+1)%contour.length],low=Math.min(a[along],b[along]),high=Math.max(a[along],b[along]);if(local>=low&&local<high)hits.push(a[other]+(b[other]-a[other])*(local-a[along])/(b[along]-a[along]));});
    hits.sort((a,b)=>a-b);const out:Vec3[][]=[];
    for(let i=0;i+1<hits.length;i+=2)out.push(([[hits[i],-half[2]],[hits[i+1],-half[2]],[hits[i+1],half[2]],[hits[i],half[2]]] as Point[]).map(([v,z])=>{const p:Vec3=[0,0,z];p[along]=local;p[other]=v;return world(panel,rows,p);}));
    return out;
  }
  // A turned board, such as a diagonal corner front: slice its box.
  const corners=[-1,1].flatMap(a=>[-1,1].flatMap(b=>[-1,1].map(c=>[a*half[0],b*half[1],c*half[2]] as Vec3))),hits:Vec3[]=[];
  for(let i=0;i<8;i++)for(const bit of [1,2,4]){
    const j=i^bit;if(j<i)continue;
    const a=world(panel,rows,corners[i]),b=world(panel,rows,corners[j]),da=a[axis]-at,db=b[axis]-at;
    if(da*db<0)hits.push(a.map((v,k)=>v+(b[k]-v)*da/(da-db)) as Vec3);
  }
  if(hits.length<3)return [];
  const [u,v]=[0,1,2].filter(k=>k!==axis),mu=hits.reduce((s,p)=>s+p[u],0)/hits.length,mv=hits.reduce((s,p)=>s+p[v],0)/hits.length;
  return [hits.sort((a,b)=>Math.atan2(a[v]-mv,a[u]-mu)-Math.atan2(b[v]-mv,b[u]-mu))];
}

export const boards=(calculation:Calculation)=>[...calculation.panels,...calculation.glassParts??[]];
const rectangle=(x0:number,y0:number,x1:number,y1:number):Point[]=>[[x0,y0],[x1,y0],[x1,y1],[x0,y1]];
export function finished(id:string,title:string,shapes:Shape[],dimensions:Dimension[]):Drawing{
  const points=shapes.filter(s=>s.kind!=='ground').flatMap(s=>s.points),pick=(axis:0|1,f:(...v:number[])=>number)=>points.length?points.reduce((m,p)=>f(m,p[axis]),points[0][axis]):0;
  return {id,title,shapes,dimensions,min:[pick(0,Math.min),pick(1,Math.min)],max:[pick(0,Math.max),pick(1,Math.max)]};
}
const openingsOf=(input:CabinetInput,calculation:Calculation)=>(input.compartmentMode?calculation.openings:calculateCabinet(asTree(input)).openings)??[];
/** The main bays, left to right. */
export function drawingBays(input:CabinetInput,calculation:Calculation):Bay[]{
  return openingsOf(input,calculation).filter(o=>o.kind==='compartment'&&o.id.startsWith('layout/')&&o.id.split('/').length===2).map(({id,label,x,widthMm})=>({id,label,x,widthMm}));
}
/** Keep a cut inside the nearest bay: a slice along an upright would show one solid board. */
export function fitCut(bays:Bay[],x:number,width:number):number{
  if(!bays.length)return Math.max(1,Math.min(width-1,x));
  const margin=5,near=bays.map(bay=>Math.max(bay.x+margin,Math.min(bay.x+bay.widthMm-margin,x)));
  return Math.round(near.reduce((best,v)=>Math.abs(v-x)<Math.abs(best-x)?v:best)*10)/10;
}
/** Saved cuts, moved into a bay if the cabinet has changed. A new design starts with one through the first bay,
 * a third of the way in: the middle would fall in the gap between two doors. */
export function sectionCuts(input:CabinetInput,bays:Bay[]):number[]{
  const saved=input.drawings?.cutsMm;
  return (saved?.length?saved:[bays[0]?bays[0].x+bays[0].widthMm/3:input.widthMm/3]).map(x=>fitCut(bays,x,input.widthMm));
}
export const planHeight=(input:CabinetInput)=>Math.min(input.drawings?.planMm??PLAN_HEIGHT_MM,Math.max(1,input.heightMm-input.bodyThicknessMm-1));

/** Clear heights and drawer fronts met on the way up at one place across the width. */
export function heightChain(input:CabinetInput,calculation:Calculation,x:number):Point[]{
  const depth=input.depthMm*.5,solid:Point[]=[];
  for(const panel of boards(calculation)){
    if(panel.role==='drawer'||panel.role==='door'||panel.role==='back')continue;
    const b=panelBounds(panel);if(x<=b.min[0]||x>=b.max[0]||depth<=b.min[2]||depth>=b.max[2])continue;
    solid.push([b.min[1],b.max[1]]);
  }
  solid.sort((a,b)=>a[0]-b[0]);
  const drawers=openingsOf(input,calculation).filter(o=>o.kind==='drawer'&&x>o.x&&x<o.x+o.widthMm).map(o=>[o.y,o.y+o.heightMm] as Point).sort((a,b)=>a[0]-b[0]),chain:Point[]=[];
  for(let i=0;i+1<solid.length;i++){
    const low=solid[i][1],high=solid[i+1][0];if(high-low<DRAWN_GAP_MM)continue;
    const inside=drawers.filter(d=>d[0]>=low-1&&d[1]<=high+1);
    if(inside.length)chain.push(...inside);else chain.push([low,high]);
  }
  return chain;
}
/** Bought-in pieces with a real place and size: worktop, lining, arch, rounded shelves, cornice and legs. */
export function boughtIn(calculation:Calculation):{id:string;shape?:string;min:Vec3;max:Vec3}[]{
  const out:{id:string;shape?:string;min:Vec3;max:Vec3}[]=[];
  for(const item of calculation.purchased??[]){
    if(!item.positionMm)continue;
    const [x,y,z]=item.positionMm;let size:Vec3|undefined,cy=y;
    if(item.shape&&item.widthMm&&item.heightMm&&item.thicknessMm)size=[item.widthMm,item.heightMm,item.thicknessMm];
    else if(item.category==='leg'&&item.lengthMm){
      const thick=Number(/^(\d+)/.exec(item.spec)?.[1]??40);
      if(item.directionMm){const [dx,,dz]=item.directionMm;size=[Math.abs(dx)*item.lengthMm+Math.abs(dz)*thick,thick,Math.abs(dz)*item.lengthMm+Math.abs(dx)*thick];}
      else{size=[thick,item.lengthMm,thick];if(/castor/i.test(item.label))cy=item.lengthMm/2;}
    }
    if(size)out.push({id:item.id,shape:item.shape,min:[x-size[0]/2,cy-size[1]/2,z-size[2]/2],max:[x+size[0]/2,cy+size[1]/2,z+size[2]/2]});
  }
  return out;
}
const ground=(input:CabinetInput,from:number,to:number):Shape[]=>input.mounting==='wall'?[]:[{id:'ground',kind:'ground',closed:false,points:[[from-60,0],[to+60,0]]}];

export function frontDrawing(input:CabinetInput,calculation:Calculation,doors:boolean,contents:ContentItem[]=[]):Drawing{
  const shapes:Shape[]=[],bays=drawingBays(input,calculation),glass=new Set(calculation.glassParts?.map(p=>p.panelId));
  const seen=boards(calculation).filter(p=>p.role!=='back'&&(doors||p.role!=='door')).map(p=>({p,b:panelBounds(p)})).sort((a,b)=>a.b.max[2]-b.b.max[2]);
  for(const {p,b} of seen)shapes.push({id:p.panelId,panelId:p.panelId,kind:'face',closed:true,points:rectangle(b.min[0],b.min[1],b.max[0],b.max[1]),...(glass.has(p.panelId)?{glass:true}:{})});
  if(!doors)for(const rod of calculation.hardware??[])if(rod.axis!=='z'){const [x,y]=rod.positionMm;shapes.push({id:rod.id,panelId:rod.id,kind:'rod',closed:true,points:rectangle(x-rod.lengthMm/2,y-rod.diameterMm/2,x+rod.lengthMm/2,y+rod.diameterMm/2)});}
  // Drawer contents are behind the drawer fronts.
  if(!doors)shapes.unshift(...contents.filter(item=>!item.unit).flatMap(item=>[contentFront(item),...item.marks??[]].map((points,i):Shape=>({id:`content:${item.id}:${i}`,kind:'content',closed:points.length>2,points}))));
  const extra=boughtIn(calculation).map(({id,shape,min,max}):Shape=>({id:'bought:'+id,kind:'bought',closed:true,points:shape==='arch'?archOutline(max[0]-min[0],max[1]-min[1]).map(([x,y])=>[min[0]+x,min[1]+y]):rectangle(min[0],min[1],max[0],max[1])}));
  // A mirror or lining sits behind everything else; the rest is at the front.
  const lining=(s:Shape)=>s.id.endsWith('/splash');shapes.unshift(...extra.filter(lining));shapes.push(...extra.filter(s=>!lining(s)));
  const leaves=seen.filter(({p})=>p.role==='door');
  for(const {p,b} of leaves){
    if(p.doorKind)continue;
    const left=p.hingeSide?p.hingeSide==='left':p.pose.positionMm[0]<=input.widthMm/2,hinge=left?b.min[0]:b.max[0],edge=left?b.max[0]:b.min[0];
    shapes.push({id:'swing:'+p.panelId,kind:'dash',closed:false,points:[[hinge,b.max[1]],[edge,(b.min[1]+b.max[1])/2],[hinge,b.min[1]]]});
  }
  if(!doors)for(const {p,b} of seen)if(p.role==='drawer'&&p.panelId.endsWith('/face'))shapes.push({id:'pull:'+p.panelId,kind:'dash',closed:false,points:[[b.min[0],b.max[1]],[(b.min[0]+b.max[0])/2,b.min[1]],[b.max[0],b.max[1]]]});
  shapes.push(...ground(input,0,input.widthMm));
  const spans:[string,number,number][]=doors&&leaves.length?[...new Map(leaves.map(({p,b})=>[`${Math.round(b.min[0])}:${Math.round(b.max[0])}`,['leaf:'+p.panelId,b.min[0],b.max[0]] as [string,number,number]])).values()]:bays.map(bay=>[bay.id,bay.x,bay.x+bay.widthMm]);
  const dimensions:Dimension[]=[
    ...spans.map(([id,from,to])=>({id:'w:'+id,axis:'x' as const,from,to,side:'top' as const,row:0})),
    {id:'width',axis:'x',from:0,to:input.widthMm,side:'top',row:spans.length>1?1:0},{id:'height',axis:'y',from:0,to:input.heightMm,side:'right',row:0},
  ];
  if(spans.length===1&&!doors)dimensions.shift();
  if(!doors)for(const bay of bays)heightChain(input,calculation,bay.x+bay.widthMm*.5).forEach(([from,to],i)=>dimensions.push({id:`h:${bay.id}:${i}`,axis:'y',from,to,side:'in',row:0,at:bay.x+bay.widthMm*.16}));
  return finished(doors?'front-doors':'front',doors?'Front with doors':'Front without doors',shapes,dimensions);
}

export const cutLetter=(index:number)=>String.fromCharCode(65+index);
export function sectionDrawing(input:CabinetInput,calculation:Calculation,x:number,index=0,contents:ContentItem[]=[]):Drawing{
  const shapes:Shape[]=[],past:{near:number;shape:Shape}[]=[],bay=drawingBays(input,calculation).find(b=>x>=b.x&&x<=b.x+b.widthMm),flat=(points:Vec3[]):Point[]=>points.map(p=>[p[2],p[1]]);
  for(const panel of boards(calculation)){
    const slices=slicePanel(panel,0,x);
    slices.forEach((points,i)=>shapes.push({id:`cut:${panel.panelId}:${i}`,panelId:panel.panelId,kind:'cut',closed:true,points:flat(points)}));
    if(slices.length||!bay)continue;
    // Looking left: what stands between the cut and the board that closes this bay.
    const b=panelBounds(panel);
    if(b.max[0]<=x&&b.max[0]>=bay.x-1&&panel.role!=='back')past.push({near:b.max[0],shape:{id:'past:'+panel.panelId,panelId:panel.panelId,kind:'beyond',closed:true,points:rectangle(b.min[2],b.min[1],b.max[2],b.max[1])}});
  }
  // Nearest to the cut goes on top.
  const inside=bay?contentsAtCut(contents,x,bay).map((item):Shape=>({id:'content:'+item.id,kind:'content',closed:true,points:contentSide(item)})):[];
  shapes.unshift(...past.sort((a,b)=>a.near-b.near).map(item=>item.shape),...inside);
  for(const rod of calculation.hardware??[]){
    const [rx,ry,rz]=rod.positionMm;
    if(rod.axis==='z'){if(Math.abs(rx-x)<rod.diameterMm/2)shapes.push({id:rod.id,panelId:rod.id,kind:'rod',closed:true,points:rectangle(rz-rod.lengthMm/2,ry-rod.diameterMm/2,rz+rod.lengthMm/2,ry+rod.diameterMm/2)});}
    else if(Math.abs(rx-x)<rod.lengthMm/2)shapes.push({id:rod.id,panelId:rod.id,kind:'rod',closed:true,points:Array.from({length:16},(_,i)=>[rz+Math.cos(i*Math.PI/8)*rod.diameterMm/2,ry+Math.sin(i*Math.PI/8)*rod.diameterMm/2] as Point)});
  }
  for(const {id,shape,min,max} of boughtIn(calculation)){
    const cut=x>min[0]&&x<max[0],leg=!shape&&max[0]<=x;
    if(cut||leg)shapes.push({id:'bought:'+id,kind:cut?'bought':'beyond',closed:true,points:rectangle(min[2],min[1],max[2],max[1])});
  }
  shapes.push(...ground(input,0,input.depthMm));
  const letter=cutLetter(index);
  return finished('section-'+letter.toLowerCase(),'Section '+letter,shapes,[
    {id:'depth',axis:'x',from:0,to:input.depthMm,side:'top',row:0},{id:'height',axis:'y',from:0,to:input.heightMm,side:'right',row:1},
    ...heightChain(input,calculation,x).map(([from,to],i)=>({id:'h:'+i,axis:'y' as const,from,to,side:'right' as const,row:0})),
  ]);
}

/** Path of a hinged leaf's free edge, using the same motion as the 3D view. */
function swingPath(panel:Panel,input:CabinetInput):Point[]{
  const centre:Vec3=[input.widthMm/2,input.heightMm/2,input.depthMm/2],left=panel.hingeSide?panel.hingeSide==='left':panel.pose.positionMm[0]<=centre[0],at=(open:number,side:number):Point=>{
    const pose=panelPresentation(panel,centre,0,open),moved={...panel,pose:{positionMm:pose.position,rotationRad:pose.rotation}} as Panel,p=world(moved,rotation(moved),[side*panel.widthMm/2,0,0]);return [p[0],-p[2]];
  },free=left?1:-1;
  return [...Array.from({length:13},(_,i)=>at(i/12,free)),at(1,-free)];
}
export function planDrawing(input:CabinetInput,calculation:Calculation,height:number):Drawing{
  const shapes:Shape[]=[],below=new Map<string,Shape>(),flat=(points:Vec3[]):Point[]=>points.map(p=>[p[0],-p[2]]);
  for(const panel of boards(calculation)){
    const slices=slicePanel(panel,1,height);
    slices.forEach((points,i)=>shapes.push({id:`cut:${panel.panelId}:${i}`,panelId:panel.panelId,kind:'cut',closed:true,points:flat(points)}));
    if(slices.length&&panel.role==='door'&&!panel.doorKind)shapes.push({id:'swing:'+panel.panelId,kind:'dash',closed:false,points:swingPath(panel,input)});
    if(slices.length||!['shelf','bottom','drawer'].includes(panel.role))continue;
    const b=panelBounds(panel);if(b.max[1]>height)continue;
    const points=rectangle(b.min[0],-b.max[2],b.max[0],-b.min[2]);below.set(points.flat().map(Math.round).join(),{id:'past:'+panel.panelId,panelId:panel.panelId,kind:'beyond',closed:true,points});
  }
  for(const {id,shape,min,max} of boughtIn(calculation)){
    if(shape==='arch'||shape==='cornice'||min[1]>height||max[1]<=height&&!shape)continue;
    const round=shape?.startsWith('round-')&&roundedOutline(max[0]-min[0],max[2]-min[2],shape==='round-left').map(([x,z])=>[min[0]+x,-min[2]-z] as Point);
    shapes.unshift({id:'bought:'+id,kind:'bought',closed:true,points:round||rectangle(min[0],-max[2],max[0],-min[2])});
  }
  const bays=drawingBays(input,calculation);
  return finished('plan','Plan',[...below.values(),...shapes],[
    ...(bays.length>1?bays.map(bay=>({id:'w:'+bay.id,axis:'x' as const,from:bay.x,to:bay.x+bay.widthMm,side:'top' as const,row:0})):[]),
    {id:'width',axis:'x',from:0,to:input.widthMm,side:'top',row:bays.length>1?1:0},{id:'depth',axis:'y',from:-input.depthMm,to:0,side:'right',row:0},
  ]);
}

/** Save cut positions, plan height and sheet views with the design. Undefined returns a setting to automatic. Parts are never affected. */
export function withDrawings(input:CabinetInput,patch:DrawingLayout):CabinetInput{
  const drawings={...input.drawings,...patch};
  for(const key of Object.keys(drawings) as (keyof DrawingLayout)[])if(drawings[key]===undefined)delete drawings[key];
  return {...input,drawings};
}
