/** Isometric line drawing without doors, taken from the calculated boards. Nearer boards cover farther ones,
 * so the drawing stays plain outlines that print sharply at any size. */
import type {Calculation,CabinetInput,Panel} from './cabinet.ts';
import {boards,boughtIn,finished,rotation,world,type Drawing,type Point,type Shape,type Vec3} from './drawings.ts';
import {archOutline,roundedOutline} from './detail-profiles.ts';

export type IsoSide='left'|'right';
/** The side saved with the design. An L unit starts from its open side, or its return would hide the rest. */
export const isoSide=(input:CabinetInput):IsoSide=>input.drawings?.isoSide??(input.corner?.side==='left'?'right':'left');
/** Overall size along an axis. `out` points away from the cabinet, in drawing coordinates. */
export type IsoMeasure={id:string;from:Point;to:Point;out:Point;mm:number};
/** A face normally draws its whole outline; `edges` replaces that where the face joins another piece of the same board. */
type Face={points:Vec3[];edges?:Vec3[][]};
type Solid={id:string;panelId?:string;kind:Shape['kind'];glass?:boolean;faces:Face[];min:Vec3;max:Vec3};
const C=Math.cos(Math.PI/6),S=.5,EPS=.05;

/** All three axes keep their true length, as in a workshop isometric. */
export const isoPoint=([x,y,z]:Vec3,side:IsoSide):Point=>side==='left'?[(x+z)*C,y+(x-z)*S]:[(x-z)*C,y-(x+z)*S];

/** A flat outline and its copy: the outer faces that look towards the viewer, nearest last. */
function visibleFaces(near:Vec3[],far:Vec3[],towards:Vec3):Face[]{
  const facing=(face:Vec3[])=>{
    // Newell's normal copes with notched outlines and repeated corners.
    let sum=0;face.forEach((a,i)=>{const b=face[(i+1)%face.length];sum+=(a[1]-b[1])*(a[2]+b[2])*towards[0]+(a[2]-b[2])*(a[0]+b[0])*towards[1]+(a[0]-b[0])*(a[1]+b[1])*towards[2];});
    return sum;
  };
  // Orient both ends outwards, whichever way the outline was listed.
  const middle=(list:Vec3[],k:number)=>list.reduce((sum,p)=>sum+p[k],0)/list.length,normal:Vec3=[0,1,2].map(k=>middle(near,k)-middle(far,k)) as Vec3;
  const area=(list:Vec3[]):Vec3=>list.reduce((sum,a,i)=>{const b=list[(i+1)%list.length];return [sum[0]+(a[1]-b[1])*(a[2]+b[2]),sum[1]+(a[2]-b[2])*(a[0]+b[0]),sum[2]+(a[0]-b[0])*(a[1]+b[1])];},[0,0,0] as Vec3);
  const turn=area(near),outward=turn[0]*normal[0]+turn[1]*normal[1]+turn[2]*normal[2]>0,a=outward?near:[...near].reverse(),b=outward?far:[...far].reverse();
  const depth=(face:Vec3[])=>[0,1,2].reduce((sum,k)=>sum+middle(face,k)*towards[k],0);
  const sides=a.map((p,i)=>{const j=(i+1)%a.length;return [p,b[i],b[j],a[j]];}).filter(face=>facing(face)>EPS).sort((p,q)=>depth(p)-depth(q));
  const ends=[a,[...b].reverse()].filter(face=>facing(face)>EPS);
  return [...sides,...ends].map(points=>({points}));
}
const box=(min:Vec3,max:Vec3,towards:Vec3)=>{const ring=(z:number):Vec3[]=>[[min[0],min[1],z],[max[0],min[1],z],[max[0],max[1],z],[min[0],max[1],z]];return visibleFaces(ring(max[2]),ring(min[2]),towards);};

/** A notched board can sit around another board, partly in front of it and partly behind.
 * Cut it at its notches so each piece can be ordered alone, and leave the cuts undrawn. */
function pieces(panel:Panel,towards:Vec3):{faces:Face[];points:Vec3[]}[]{
  const {widthMm:w,heightMm:h,thicknessMm:t}=panel,rows=rotation(panel),notch=(side:string)=>panel.notches?.find(n=>n.side===side),at=(x:number,y:number,z:number)=>world(panel,rows,[x-w/2,y-h/2,z*t/2]);
  const bl=notch('bottom-left'),br=notch('bottom-right'),tl=notch('top-left'),tr=notch('top-right');
  const stops=[...new Set([0,w,bl?.width??0,tl?.width??0,w-(br?.width??0),w-(tr?.width??0)])].sort((a,b)=>a-b);
  const slabs=stops.slice(1).map((x1,i)=>{const x0=stops[i],mid=(x0+x1)/2;return {x0,x1,
    low:Math.max(bl&&mid<bl.width?bl.height:0,br&&mid>w-br.width?br.height:0),high:h-Math.max(tl&&mid<tl.width?tl.height:0,tr&&mid>w-tr.width?tr.height:0)};}).filter(s=>s.high-s.low>EPS);
  const [nx,ny,nz]=[0,1,2].map(k=>rows.reduce((sum,row,axis)=>sum+row[k]*towards[axis],0));
  return slabs.map((s,i)=>{
    const faces:Face[]=[];
    /** The parts of an upright edge that no neighbour closes. */
    const open=(next?:{low:number;high:number}):Point[]=>next?([[s.low,Math.min(s.high,next.low)],[Math.max(s.low,next.high),s.high]] as Point[]).filter(([a,b])=>b-a>EPS):[[s.low,s.high]];
    const ends=[{x:s.x0,next:slabs[i-1],seen:-nx},{x:s.x1,next:slabs[i+1],seen:nx}];
    for(const {x,next,seen} of ends)if(seen>EPS)for(const [a,b] of open(next))faces.push({points:[at(x,a,-1),at(x,b,-1),at(x,b,1),at(x,a,1)]});
    for(const [y,seen,key] of [[s.low,-ny,'low'],[s.high,ny,'high']] as const)if(seen>EPS)
      faces.push({points:[at(s.x0,y,-1),at(s.x1,y,-1),at(s.x1,y,1),at(s.x0,y,1)],edges:[[at(s.x0,y,-1),at(s.x1,y,-1)],[at(s.x0,y,1),at(s.x1,y,1)],...ends.filter(e=>!e.next||Math.abs(e.next[key]-y)>EPS).map(e=>[at(e.x,y,-1),at(e.x,y,1)])]});
    const z=nz>EPS?1:nz<-EPS?-1:0;
    if(z)faces.push({points:[at(s.x0,s.low,z),at(s.x1,s.low,z),at(s.x1,s.high,z),at(s.x0,s.high,z)],edges:[[at(s.x0,s.low,z),at(s.x1,s.low,z)],[at(s.x0,s.high,z),at(s.x1,s.high,z)],...ends.flatMap(e=>open(e.next).map(([a,b])=>[at(e.x,a,z),at(e.x,b,z)]))]});
    return {faces,points:[-1,1].flatMap(end=>[at(s.x0,s.low,end),at(s.x1,s.high,end),at(s.x0,s.high,end),at(s.x1,s.low,end)])};
  });
}

/** Farthest first. Two boards are ordered only when their outlines meet on the page. */
function backToFront(solids:Solid[],sx:number):Solid[]{
  const n=solids.length,after:number[][]=solids.map(()=>[]),waiting=solids.map(()=>0);
  const spans=solids.map(({min,max})=>{const [x0,x1]=sx>0?[min[0],max[0]]:[-max[0],-min[0]];return {lo:[x0,min[1],min[2]],hi:[x1,max[1],max[2]],depth:(x0+x1+min[1]+max[1]+min[2]+max[2])/2};});
  const meets=(a:number,b:number)=>[[0,1],[1,2],[2,0]].every(([p,q])=>spans[a].hi[p]-spans[a].lo[q]>spans[b].lo[p]-spans[b].hi[q]+EPS&&spans[b].hi[p]-spans[b].lo[q]>spans[a].lo[p]-spans[a].hi[q]+EPS);
  const nearer=(a:number,b:number)=>[0,1,2].some(k=>spans[a].lo[k]>=spans[b].hi[k]-EPS);
  for(let a=0;a<n;a++)for(let b=a+1;b<n;b++){
    if(!meets(a,b))continue;
    const first=nearer(a,b),second=nearer(b,a);if(first&&second)continue;
    // Boards let into each other, such as a grooved back, go by their centres.
    const front=first||(!second&&spans[a].depth>spans[b].depth)?a:b,back=front===a?b:a;
    after[back].push(front);waiting[front]++;
  }
  const left=new Set(solids.keys()),out:Solid[]=[];
  while(left.size){
    let next=-1;
    for(const i of left)if(next<0||Number(waiting[i]>0)-Number(waiting[next]>0)<0||(Number(waiting[i]>0)===Number(waiting[next]>0)&&spans[i].depth<spans[next].depth))next=i;
    left.delete(next);out.push(solids[next]);for(const i of after[next])waiting[i]--;
  }
  return out;
}

export function isometricDrawing(input:CabinetInput,calculation:Calculation,side:IsoSide='left'):{drawing:Drawing;measures:IsoMeasure[]}{
  const sx=side==='left'?-1:1,towards:Vec3=[sx,1,1],solids:Solid[]=[],glass=new Set(calculation.glassParts?.map(p=>p.panelId));
  const add=(id:string,kind:Shape['kind'],faces:Face[],points:Vec3[],extra:Partial<Solid>={})=>solids.push({id,kind,faces,min:[0,1,2].map(k=>Math.min(...points.map(p=>p[k]))) as Vec3,max:[0,1,2].map(k=>Math.max(...points.map(p=>p[k]))) as Vec3,...extra});
  for(const panel of boards(calculation)){
    if(panel.role==='door')continue;
    pieces(panel,towards).forEach(({faces,points},i)=>add(`${panel.panelId}:${i}`,'face',faces,points,{panelId:panel.panelId,...(glass.has(panel.panelId)?{glass:true}:{})}));
  }
  for(const rod of calculation.hardware??[]){
    const half=[0,1,2].map(k=>k===(rod.axis==='z'?2:0)?rod.lengthMm/2:rod.diameterMm/2),min=rod.positionMm.map((v,k)=>v-half[k]) as Vec3,max=rod.positionMm.map((v,k)=>v+half[k]) as Vec3;
    add(rod.id,'rod',box(min,max,towards),[min,max],{panelId:rod.id});
  }
  for(const {id,shape,min,max} of boughtIn(calculation)){
    const [w,h,d]=[0,1,2].map(k=>max[k]-min[k]);let faces=box(min,max,towards);
    if(shape==='arch'){const ring=(z:number)=>archOutline(w,h).map(([x,y]):Vec3=>[min[0]+x,min[1]+y,z]);faces=visibleFaces(ring(max[2]),ring(min[2]),towards);}
    else if(shape?.startsWith('round-')){const ring=(y:number)=>roundedOutline(w,d,shape==='round-left').map(([x,z]):Vec3=>[min[0]+x,y,min[2]+z]);faces=visibleFaces(ring(max[1]),ring(min[1]),towards);}
    add('bought:'+id,'bought',faces,[min,max]);
  }
  const flat=(points:Vec3[])=>points.map(p=>isoPoint(p,side));
  const shapes=backToFront(solids,sx).flatMap(({id,kind,panelId,glass:clear,faces})=>faces.flatMap(({points,edges},i):Shape[]=>{
    const own={...(panelId?{panelId}:{}),...(clear?{glass:true}:{})};
    if(!edges||clear)return [{id:`${id}:${i}`,kind,closed:true,points:flat(points),...own}];
    return [{id:`${id}:${i}`,kind:'blank',closed:true,points:flat(points),...own},...edges.map((edge,k):Shape=>({id:`${id}:${i}:${k}`,kind:'edge',closed:false,points:flat(edge),...own}))];
  }));
  const {widthMm:w,heightMm:h,depthMm:d}=input,line=(id:string,a:Vec3,b:Vec3,out:Vec3,mm:number):IsoMeasure=>({id,from:isoPoint(a,side),to:isoPoint(b,side),out:isoPoint(out,side),mm});
  const measures=side==='left'
    ?[line('width',[0,0,d],[w,0,d],[0,0,1],w),line('depth',[0,0,0],[0,0,d],[-1,0,0],d),line('height',[w,0,d],[w,h,d],[1,0,0],h)]
    :[line('width',[0,0,d],[w,0,d],[0,0,1],w),line('depth',[w,0,d],[w,0,0],[1,0,0],d),line('height',[0,0,d],[0,h,d],[-1,0,0],h)];
  return {drawing:finished('isometric','Isometric view',shapes,[]),measures};
}
