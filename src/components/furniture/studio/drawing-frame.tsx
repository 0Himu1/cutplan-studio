'use client';
import {useLayoutEffect,useRef,useState,type MouseEvent,type ReactNode,type SVGProps} from 'react';
import type {Dimension,Drawing,Point,Shape} from '@/lib/furniture/drawings';
import {useMeasurementUnit} from '@/components/measurement/unit-provider';
import {formatMeasurement} from '@/lib/measurement';
import styles from './cabinet-studio.module.css';

/** Millimetres to screen pixels. Text and line weights stay the same size whatever the cabinet measures. */
export type Frame={x:(mm:number)=>number;y:(mm:number)=>number;scale:number;width:number;height:number;at:(event:Pointing)=>Point};
type Pointing={clientX:number;clientY:number;currentTarget:Element};
export type Marking={id:string;at:Point;text:string};
const ROW=16;

export function DrawingFrame({drawing,label,foot=0,shape,markings=[],children,...svg}:{drawing:Drawing;label:string;
  /** Pixels kept free below the drawing, for markers. */ foot?:number;
  /** Extra attributes for one shape, such as selection and click. */ shape?:(shape:Shape)=>SVGProps<SVGPolygonElement>&Record<`data-${string}`,string|boolean|undefined>;
  markings?:Marking[];children?:(frame:Frame)=>ReactNode}&Omit<SVGProps<SVGSVGElement>,'children'|'ref'>){
  const box=useRef<HTMLDivElement>(null),{unit}=useMeasurementUnit(),[[width,height],setSize]=useState<Point>([0,0]);
  useLayoutEffect(()=>{
    const element=box.current!,measure=()=>setSize([element.clientWidth,element.clientHeight]);
    const watch=new ResizeObserver(measure);watch.observe(element);measure();return()=>watch.disconnect();
  },[]);
  const EDGE=16,rows=(side:Dimension['side'])=>Math.max(0,...drawing.dimensions.filter(d=>d.side===side).map(d=>d.row+1))*ROW;
  const top=rows('top')+8,right=rows('right')+EDGE-6,left=12,bottom=foot+10,w=Math.max(1,drawing.max[0]-drawing.min[0]),h=Math.max(1,drawing.max[1]-drawing.min[1]);
  const scale=Math.max(.001,Math.min((width-left-right)/w,(height-top-bottom)/h)),ox=left+(width-left-right-w*scale)/2,oy=top+(height-top-bottom-h*scale)/2;
  const x=(mm:number)=>ox+(mm-drawing.min[0])*scale,y=(mm:number)=>oy+(drawing.max[1]-mm)*scale;
  const at=(event:Pointing):Point=>{const r=event.currentTarget.closest('svg')!.getBoundingClientRect();return [(event.clientX-r.left-ox)/scale+drawing.min[0],drawing.max[1]-(event.clientY-r.top-oy)/scale];};
  const points=(list:Point[])=>list.map(p=>`${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join(' ');
  const value=(mm:number)=>formatMeasurement(Math.round(mm*10)/10,unit).replace(/ (mm|cm|m|in)$/,'');
  const measure=(d:Dimension)=>{
    const text=value(d.to-d.from),length=(d.to-d.from)*scale,room=length>=text.length*5.4+4,tick=3;
    if(d.axis==='x'){
      const line=y(drawing.max[1])-8-d.row*ROW,a=x(d.from),b=x(d.to);
      return <g key={d.id}><path d={`M${a} ${line}H${b}M${a} ${line-tick}V${line+tick}M${b} ${line-tick}V${line+tick}`}/>{room&&<text x={(a+b)/2} y={line-3}>{text}</text>}</g>;
    }
    const line=d.side==='in'?x(d.at??0):x(drawing.max[0])+EDGE+d.row*ROW,a=y(d.from),b=y(d.to);
    return <g key={d.id}><path d={`M${line} ${a}V${b}M${line-tick} ${a}H${line+tick}M${line-tick} ${b}H${line+tick}`}/>{room&&<text transform={`translate(${line-3} ${(a+b)/2}) rotate(-90)`}>{text}</text>}</g>;
  };
  return <div ref={box} className={styles.frame}>{width>0&&height>0&&<svg {...svg} width={width} height={height} role={svg.role??'img'} aria-label={label} data-drawing={drawing.id}>
    {drawing.shapes.map(item=>{const extra=shape?.(item),props={points:points(item.points),className:styles[item.kind],'data-glass':item.glass,...extra};
      return item.closed?<polygon key={item.id} {...props}/>:<polyline key={item.id} {...props as SVGProps<SVGPolylineElement>}/>;})}
    <g className={styles.measure} aria-hidden="true">{drawing.dimensions.map(measure)}</g>
    {markings.map(mark=><text key={mark.id} className={styles.marking} x={x(mark.at[0])} y={y(mark.at[1])}>{mark.text}</text>)}
    {children?.({x,y,scale,width,height,at})}
  </svg>}</div>;
}
/** Right-click handler that keeps the general menu from opening as well. */
export const ownMenu=(run:(at:{x:number;y:number})=>void)=>(event:MouseEvent)=>{event.preventDefault();event.stopPropagation();run({x:event.clientX,y:event.clientY});};
