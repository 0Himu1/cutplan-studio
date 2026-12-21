import type { Box } from '../home/mesh-plan.ts';
import type { Vec } from '../home/model.ts';
/** A common pose for renderer, clearance sampling and connected corner hinges. */
export function movingBox(box:Box,progress:number){
  let {x,y}=box.center,angle=box.angle;
  const m=box.motion;
  if(m){
    const fraction=(start=0,end=1)=>Math.max(0,Math.min(1,(progress-start)/(end-start)));
    const p=fraction(m.start,m.end);
    const turn=(pivot:Vec,a:number)=>{
      const dx=x-pivot.x,dy=y-pivot.y;
      x=pivot.x+dx*Math.cos(a)-dy*Math.sin(a);
      y=pivot.y+dy*Math.cos(a)+dx*Math.sin(a);
      angle+=a;
    };
    if(m.kind==='slide'){x+=m.offset.x*p;y+=m.offset.y*p;}
    else{
      if(m.fold)turn(m.fold,m.angle*fraction(0,.45));
      turn(m.pivot,m.angle*(m.fold?fraction(.45):p));
    }
  }
  return {x,y,angle};
}

import type { Panel } from './cabinet.ts';

/** Presentation-only transforms; the calculator's manufacturing pose is never mutated. */
export function panelPresentation(panel:Panel,center:[number,number,number],explode:number,open:number){
  const position=[...panel.pose.positionMm] as [number,number,number];
  const rotation=[...panel.pose.rotationRad] as [number,number,number];
  // Moves run along the carcass leg's own across (ax) and front (az) directions; a corner return is turned by frontYaw.
  const yaw=panel.frontYaw??0,ax=[Math.cos(yaw),0,-Math.sin(yaw)],az=[Math.sin(yaw),0,Math.cos(yaw)];
  const move=(along:number[],by:number)=>{for(let i=0;i<3;i++)position[i]+=along[i]*by;};
  if(panel.role==='door'&&panel.doorKind==='sliding'){
    // Two-track leaves slide past each other; only the front leaf carries travel.
    move(ax,(panel.slideMm??0)*open*(1-explode));
  }else if(panel.role==='door'&&panel.doorKind==='tilt-out'){
    // Shoe bin pivots at its bottom edge and tilts out about 35 degrees.
    const angle=35*Math.PI/180*open*(1-explode),half=panel.heightMm/2,bottom=position[1]-half;
    position[1]=bottom+Math.cos(angle)*half;move(az,Math.sin(angle)*half);rotation[0]+=angle;
  }else if(panel.role==='door'&&panel.doorKind==='drop-down'){
    // Flap swings down and forward about its bottom edge to horizontal.
    const angle=Math.PI/2*open*(1-explode),half=panel.heightMm/2,bottom=position[1]-half;
    position[1]=bottom+Math.cos(angle)*half;move(az,Math.sin(angle)*half);rotation[0]+=angle;
  }else if(panel.role==='door'&&panel.doorKind==='lift-up'){
    // Flap swings up about its top edge to just past horizontal.
    const angle=-Math.PI*.55*open*(1-explode),half=panel.heightMm/2,top=position[1]+half;
    position[1]=top-Math.cos(angle)*half;move(az,-Math.sin(angle)*half);rotation[0]+=angle;
  }else if(panel.role==='door'){
    const left=panel.hingeSide?panel.hingeSide==='left':position[0]<=center[0],angle=(left?-1:1)*Math.PI/2*open*(1-explode);
    const offset=(left?1:-1)*panel.widthMm/2;
    move(ax,-offset+Math.cos(angle)*offset);move(az,-Math.sin(angle)*offset);rotation[1]+=angle;
  }
  if(panel.drawerTravelMm)move(az,panel.drawerTravelMm*open*(1-explode));
  for(let axis=0;axis<3;axis++)position[axis]+=(panel.pose.positionMm[axis]-center[axis])*.5*explode;
  return {position,rotation};
}
export function advancePresentation(current:number,target:number,seconds:number,reducedMotion:boolean){
  if(reducedMotion)return target;
  const next=current+(target-current)*(1-Math.exp(-Math.min(.05,Math.max(0,seconds))*9));
  return Math.abs(target-next)<.001?target:next;
}

/** Viewer-only visibility; drawer parts and manufacturing panels stay intact. */
export function panelVisible(panel:Pick<Panel,'role'>,hideDoors=false,hideBack=false){
 return !(hideDoors&&panel.role==='door')&&!(hideBack&&panel.role==='back');
}
