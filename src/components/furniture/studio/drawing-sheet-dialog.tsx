'use client';
import {memo,useEffect,useMemo,useRef,useState,type KeyboardEvent,type PointerEvent} from 'react';
import {createPortal} from 'react-dom';
import {Download,FlipHorizontal2,LayoutGrid,Printer,X,ZoomIn,ZoomOut} from 'lucide-react';
import {calculateCabinet,type CabinetInput} from '@/lib/furniture/cabinet';
import {contentItems} from '@/lib/furniture/contents';
import {arrangeViews,drawingSheet,flipIsometric,insideFrame,MARKS,moveView,SHEET,TONES,type DrawingSheet,type Mark,type SheetView} from '@/lib/furniture/drawing-sheet';
import {buttonClass} from '@/components/ui/button';
import {useMeasurementUnit} from '@/components/measurement/unit-provider';
import styles from './drawing-sheet.module.css';

type Move={id:string;x:number;y:number};
const ZOOMS=[1,1.5,2,3],PAGE={viewBox:`0 0 ${SHEET.width} ${SHEET.height}`};

const Marks=memo(function Marks({marks}:{marks:Mark[]}){
  return <>{marks.map((mark,i)=>{
    if(mark.type==='text')return <text key={i} x={mark.at[0]} y={mark.at[1]} fontSize={mark.size} fontWeight={mark.bold?700:400} textAnchor={mark.anchor} fill={TONES[mark.tone]} transform={mark.angle?`rotate(${mark.angle.toFixed(2)} ${mark.at[0]} ${mark.at[1]})`:undefined}>{mark.text}</text>;
    const style=MARKS[mark.style];
    return <path key={i} d={mark.points.map(([x,y],n)=>`${n?'L':'M'}${x.toFixed(3)} ${y.toFixed(3)}`).join('')+(mark.closed?'Z':'')} fill={mark.closed?style.fill??'none':'none'} stroke={style.stroke} strokeWidth={style.width||undefined} strokeDasharray={style.dash?.join(' ')} strokeLinejoin="round"/>;
  })}</>;
});

/** The page itself. Without `edit` it is the plain copy that gets printed. */
function Page({sheet,edit}:{sheet:DrawingSheet;edit?:{moving:Move|null;disabled:boolean;onMove:(move:Move|null)=>void;onDrop:(view:SheetView,move:Move)=>void}}){
  const start=useRef<{id:string;pointer:number;px:number;py:number;scale:number}|null>(null),held=useRef<Move|null>(null);
  const move=(next:Move|null)=>{held.current=next;edit?.onMove(next);};
  function down(event:PointerEvent<SVGGElement>,view:SheetView){
    if(edit?.disabled||event.button!==0)return;
    event.currentTarget.setPointerCapture(event.pointerId);
    start.current={id:view.id,pointer:event.pointerId,px:event.clientX,py:event.clientY,scale:SHEET.width/event.currentTarget.ownerSVGElement!.getBoundingClientRect().width};
  }
  function drag(event:PointerEvent<SVGGElement>,view:SheetView){
    const from=start.current;if(!from||from.id!==view.id||from.pointer!==event.pointerId)return;
    const dx=(event.clientX-from.px)*from.scale,dy=(event.clientY-from.py)*from.scale;
    // A small wobble during a click is not a move.
    if(!held.current&&Math.hypot(event.clientX-from.px,event.clientY-from.py)<4)return;
    const [x,y]=insideFrame(view,view.x+dx,view.y+dy);move({id:view.id,x,y});
  }
  function drop(view:SheetView){start.current=null;const at=held.current;if(at?.id===view.id)edit?.onDrop(view,at);move(null);}
  function key(event:KeyboardEvent<SVGGElement>,view:SheetView){
    const step=event.shiftKey?10:1,way=({ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]} as Record<string,[number,number]>)[event.key];if(!way||edit?.disabled)return;
    event.preventDefault();const from=held.current?.id===view.id?held.current:view,[x,y]=insideFrame(view,from.x+way[0]*step,from.y+way[1]*step);move({id:view.id,x,y});
  }
  return <svg {...PAGE} className={edit?styles.page:styles.printed} role="group" aria-label={`A3 drawing sheet, scale 1:${sheet.scale}`} data-scale={sheet.scale}>
    <rect width={SHEET.width} height={SHEET.height} fill="#fff"/><Marks marks={sheet.frame}/>
    <g data-title><Marks marks={sheet.title}/></g>
    {sheet.views.map(view=>{
      if(!edit)return <g key={view.id} transform={`translate(${view.x} ${view.y})`}><Marks marks={view.marks}/></g>;
      const at=edit.moving?.id===view.id?edit.moving:view;
      return <g key={view.id} transform={`translate(${at.x} ${at.y})`} className={styles.view} data-view={view.id} data-moving={at!==view||undefined} role="button" tabIndex={edit.disabled?-1:0} aria-disabled={edit.disabled} aria-label={`${view.title}. Drag to move, or use the arrow keys.`}
        onPointerDown={event=>down(event,view)} onPointerMove={event=>drag(event,view)} onPointerUp={()=>drop(view)} onPointerCancel={()=>{start.current=null;move(null);}}
        onKeyDown={event=>key(event,view)} onKeyUp={event=>{if(event.key.startsWith('Arrow')&&held.current)drop(view);}} onBlur={()=>{if(held.current&&!start.current)drop(view);}}>
        <Marks marks={view.marks}/><rect className={styles.outline} x={-2} y={-2} width={view.width+4} height={view.height+4}/></g>;
    })}
  </svg>;
}

/** Text the PDF's built-in fonts cannot write, drawn with the browser's own fonts. */
async function textPicture(text:string,bold:boolean){
  const size=120,canvas=document.createElement('canvas'),context=canvas.getContext('2d');if(!context)return null;
  const font=`${bold?700:400} ${size}px ${getComputedStyle(document.body).fontFamily}`;context.font=font;
  const measured=context.measureText(text),up=Math.ceil(measured.actualBoundingBoxAscent)+4,down=Math.ceil(measured.actualBoundingBoxDescent)+4;
  canvas.width=Math.ceil(measured.width)+4;canvas.height=up+down;context.font=font;context.fillStyle=TONES.ink;context.fillText(text,0,up);
  const blob=await new Promise<Blob|null>(done=>canvas.toBlob(done,'image/png'));if(!blob)return null;
  return {png:new Uint8Array(await blob.arrayBuffer()),width:canvas.width/size,height:canvas.height/size,baseline:up/size};
}

export function DrawingSheetDialog({input,name,disabled,onCommit,onTravel,onClose}:{input:CabinetInput;name:string;disabled:boolean;onCommit:(input:CabinetInput)=>void;onTravel:(direction:'undo'|'redo')=>void;onClose:()=>void}){
  const {unit}=useMeasurementUnit(),box=useRef<HTMLDialogElement>(null),[date]=useState(()=>new Date().toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}));
  const [labels,setLabels]=useState(false),[filled,setFilled]=useState(true),[zoom,setZoom]=useState(0),[moving,setMoving]=useState<Move|null>(null),[working,setWorking]=useState(false),[message,setMessage]=useState('');
  useEffect(()=>{const dialog=box.current,trigger=document.activeElement as HTMLElement|null;dialog?.showModal();return()=>{dialog?.close();if(trigger?.isConnected)trigger.focus();};},[]);
  const model=useMemo(()=>{const calculation=calculateCabinet(input);return {calculation,contents:contentItems(input,calculation)};},[input]);
  const sheet=useMemo(()=>drawingSheet(input,model.calculation,{name,unit,date,labels,contents:filled?model.contents:[]}),[input,model,name,unit,date,labels,filled]);
  const arranged=sheet.views.every(view=>!view.moved);
  async function save(){
    setWorking(true);setMessage('');
    try{
      const {sheetPdf}=await import('@/lib/furniture/sheet-pdf'),bytes=await sheetPdf(sheet,textPicture),url=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:'application/pdf'})),link=document.createElement('a');
      link.href=url;link.download=`${name.trim().toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu,'-').replace(/^-|-$/g,'')||'cabinet'}-drawing-sheet.pdf`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
      setMessage(`Downloaded ${link.download}.`);
    }catch{setMessage('The PDF could not be made. Try again, or use Print and choose Save as PDF.');}
    finally{setWorking(false);}
  }
  const chip=(label:string,pressed:boolean,toggle:()=>void)=><button type="button" className={styles.chip} aria-pressed={pressed} onClick={toggle}><i aria-hidden="true"/>{label}</button>;
  return <><dialog ref={box} className={styles.dialog} aria-label="Drawing sheet" onKeyDown={event=>{if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='z'&&!disabled){event.preventDefault();onTravel(event.shiftKey?'redo':'undo');}}} onCancel={event=>{if(event.target!==event.currentTarget)return;event.preventDefault();onClose();}}>
    <header className={styles.bar}><h2>Drawing sheet</h2><span className={styles.facts}>A3 · 1:{sheet.scale}</span>
      <div role="group" aria-label="Arrange">
        <button type="button" disabled={disabled||arranged} onClick={()=>onCommit(arrangeViews(input))}><LayoutGrid size={16}/><span>Auto-arrange</span></button>
        <button type="button" disabled={disabled} aria-label="Turn isometric" title="Show the isometric from the other side" onClick={()=>onCommit(flipIsometric(input))}><FlipHorizontal2 size={16}/><span>Turn isometric</span></button>
        {chip('Labels',labels,()=>setLabels(value=>!value))}{model.contents.length>0&&chip('Contents',filled,()=>setFilled(value=>!value))}
      </div>
      <div role="group" aria-label="Zoom"><button type="button" aria-label="Zoom out" disabled={!zoom} onClick={()=>setZoom(value=>value-1)}><ZoomOut size={16}/></button><button type="button" aria-label="Zoom in" disabled={zoom===ZOOMS.length-1} onClick={()=>setZoom(value=>value+1)}><ZoomIn size={16}/></button></div>
      <div role="group" aria-label="Output"><button type="button" onClick={()=>window.print()}><Printer size={16}/><span>Print</span></button><button type="button" className={buttonClass('main')} disabled={working} onClick={()=>void save()}><Download size={16}/><span>{working?'Preparing…':'Save PDF'}</span></button></div>
      <button type="button" aria-label="Close drawing sheet" title="Close" onClick={onClose}><X size={18}/></button>
    </header>
    <div className={styles.desk} style={{'--zoom':ZOOMS[zoom]} as React.CSSProperties}><Page sheet={sheet} edit={{moving,disabled,onMove:setMoving,onDrop:(view,at)=>{setMessage('');onCommit(moveView(input,view,at.x,at.y));}}}/></div>
    <p className={styles.note} role="status">{message||(sheet.overlapping?'Some views overlap. Drag them apart, or choose Auto-arrange.':disabled?'':'Drag a view to move it. Print at 100% on A3 to keep the scale true.')}</p>
  </dialog>
  {createPortal(<div className={styles.print} aria-hidden="true"><style>{'@page{size:420mm 297mm;margin:0}'}</style><Page sheet={sheet}/></div>,document.body)}</>;
}
