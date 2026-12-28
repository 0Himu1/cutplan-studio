/** The A3 drawing sheet: every view at one true scale, laid out on paper in millimetres (y down).
 * Screen, print and PDF all draw the same marks. Moving a view never touches the cabinet's parts. */
import type {Calculation,CabinetInput} from './cabinet.ts';
import {cabinetParts} from './cabinet-actions.ts';
import type {ContentItem} from './contents.ts';
import {drawingBays,cutLetter,frontDrawing,planDrawing,planHeight,sectionCuts,sectionDrawing,withDrawings,type Drawing,type LineKind,type Point} from './drawings.ts';
import {panelBounds} from './editor.ts';
import {isometricDrawing,isoSide,type IsoMeasure} from './isometric.ts';
import {formatMeasurement,UNIT_LABELS,type MeasurementUnit} from '../measurement.ts';

export const SHEET={width:420,height:297,left:20,edge:10} as const;
const FRAME={x0:SHEET.left,y0:SHEET.edge,x1:SHEET.width-SHEET.edge,y1:SHEET.height-SHEET.edge},PAD=7,TITLE={width:128,height:50};
/** Paper scales in common use, largest drawing first. */
export const SCALES=[1,2,5,10,15,20,25,30,40,50,75,100,150,200,250,500,1000,2000] as const;
export type Tone='ink'|'soft'|'size';
export type MarkStyle=LineKind|'glass'|'measure'|'paper'|'frame'|'rule'|'cutline'|'solid';
/** Line weights in paper millimetres. */
export const MARKS:Record<MarkStyle,{stroke?:string;width:number;fill?:string;dash?:readonly [number,number]}>={
  face:{stroke:'#24211f',width:.18,fill:'#ffffff'},edge:{stroke:'#24211f',width:.18},blank:{width:0,fill:'#ffffff'},cut:{stroke:'#24211f',width:.1,fill:'#24211f'},beyond:{stroke:'#6a625b',width:.1},rod:{stroke:'#24211f',width:.12,fill:'#b9b1aa'},
  bought:{stroke:'#6a625b',width:.13,fill:'#f6efea'},content:{stroke:'#b3aba4',width:.1,fill:'#ffffff'},glass:{stroke:'#6a625b',width:.13,fill:'#eef4f6'},dash:{stroke:'#6a625b',width:.13,dash:[1.6,1.1]},ground:{stroke:'#24211f',width:.4},
  measure:{stroke:'#4a4540',width:.1},paper:{width:0,fill:'#ffffff'},frame:{stroke:'#24211f',width:.3,fill:'#ffffff'},rule:{stroke:'#b3aba4',width:.12},cutline:{stroke:'#24211f',width:.25,fill:'#ffffff'},solid:{width:0,fill:'#24211f'},
};
export const TONES:Record<Tone,string>={ink:'#24211f',soft:'#6a625b',size:'#4a4540'};
export type Mark={type:'line';points:Point[];closed:boolean;style:MarkStyle}|{type:'text';text:string;at:Point;size:number;angle:number;anchor:'start'|'middle'|'end';bold?:boolean;tone:Tone};
/** x and y place the view's top left corner. */
export type SheetView={id:string;title:string;x:number;y:number;width:number;height:number;moved:boolean;marks:Mark[]};
export type DrawingSheet={name:string;scale:number;views:SheetView[];title:Mark[];frame:Mark[];overlapping:boolean};
export type SheetOptions={name:string;unit:MeasurementUnit;date?:string;contents?:ContentItem[];labels?:boolean};
type Box={id:string;title:string;width:number;height:number;/** Height above the drawing's lowest line, so views in a row stand on one line. */ base:number;marks:Mark[]};

const textWidth=(text:string,size:number)=>text.length*size*.56;
const line=(style:MarkStyle,points:Point[],closed=false):Mark=>({type:'line',style,points,closed});
const words=(text:string,at:Point,size:number,extra:Partial<Extract<Mark,{type:'text'}>>={}):Mark=>({type:'text',text,at,size,angle:0,anchor:'middle',tone:'ink',...extra});
const turned=([x,y]:Point,angle:number):Point=>{const a=angle*Math.PI/180;return [x*Math.cos(a)-y*Math.sin(a),x*Math.sin(a)+y*Math.cos(a)];};
const patch=(at:Point,w:number,h:number,angle:number):Mark=>line('paper',([[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]] as Point[]).map(p=>{const [x,y]=turned(p,angle);return [at[0]+x,at[1]+y] as Point;}),true);
/** Centred text on a small white patch, readable over lines. */
function plate(text:string,at:Point,size:number,angle=0,tone:Tone='size'):Mark[]{
  const [dx,dy]=turned([0,size*.36],angle);
  return [patch(at,textWidth(text,size)+.5,size*1.04,angle),words(text,[at[0]+dx,at[1]+dy],size,{angle,tone})];
}

const TEXT=2,ROW=5;
/** One drawing at 1:scale with its measurements, title and scale. */
function drawView(drawing:Drawing,scale:number,show:(mm:number)=>string,extra:{measures?:IsoMeasure[];labels?:{at:Point;text:string}[];cuts?:number[]}={}):Box{
  const X=(mm:number)=>mm/scale,Y=(mm:number)=>-mm/scale,marks:Mark[]=drawing.shapes.map(shape=>line(shape.glass?'glass':shape.kind,shape.points.map(([x,y]):Point=>[X(x),Y(y)]),shape.closed));
  const top=Y(drawing.max[1]),right=X(drawing.max[0]),tick=.8;
  for(const {at,text} of extra.labels??[])marks.push(...plate(text,[X(at[0]),Y(at[1])],1.7,0,'ink'));
  for(const d of drawing.dimensions){
    const text=show(d.to-d.from),length=(d.to-d.from)/scale,fits=length>=textWidth(text,TEXT)+1;
    if(d.axis==='x'){
      const y=top-3.5-d.row*ROW,a=X(d.from),b=X(d.to);marks.push(line('measure',[[a,y],[b,y]]),line('measure',[[a,y-tick],[a,y+tick]]),line('measure',[[b,y-tick],[b,y+tick]]));
      if(fits)marks.push(words(text,[(a+b)/2,y-.8],TEXT,{tone:'size'}));
      continue;
    }
    const x=d.side==='in'?X(d.at??0):right+4+d.row*ROW,a=Y(d.from),b=Y(d.to),mid=(a+b)/2;
    marks.push(line('measure',[[x,a],[x,b]]),line('measure',[[x-tick,a],[x+tick,a]]),line('measure',[[x-tick,b],[x+tick,b]]));
    if(fits)marks.push(...(d.side==='in'?plate(text,[x,mid],TEXT,-90):[words(text,[x-.8,mid],TEXT,{angle:-90,tone:'size'})]));
    // A gap too short for upright text still gets its number, written level beside the line.
    else if(length>=1.6)marks.push(words(text,[x-1.1,mid+.6],1.6,{anchor:'end',tone:'size'}));
  }
  for(const m of extra.measures??[]){
    const size=Math.hypot(...m.out)||1,out:Point=[m.out[0]/size,-m.out[1]/size],shift=([x,y]:Point,by:number):Point=>[X(x)+out[0]*by,Y(y)+out[1]*by],a=shift(m.from,5),b=shift(m.to,5);
    let angle=Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI;if(angle>89)angle-=180;if(angle<-91)angle+=180;
    marks.push(line('measure',[a,b]),line('measure',[shift(m.from,1.2),shift(m.from,5.8)]),line('measure',[shift(m.to,1.2),shift(m.to,5.8)]),...plate(show(m.mm),[(a[0]+b[0])/2,(a[1]+b[1])/2],TEXT,angle));
  }
  const foot=Y(drawing.min[1]);
  extra.cuts?.forEach((mm,i)=>{
    const x=X(mm),y=foot+4.6,r=2.3;
    marks.push(line('cutline',[[x,top-1],[x,y-r]]),line('solid',[[x-r*1.75,y],[x,y-r*1.25],[x,y+r*1.25]],true),line('cutline',Array.from({length:32},(_,k):Point=>[x+Math.cos(k*Math.PI/16)*r,y+Math.sin(k*Math.PI/16)*r]),true),words(cutLetter(i),[x,y+.75],2.1,{bold:true}));
  });
  // Paper used by everything drawn, estimated for text, then the caption below it.
  const reach=marks.flatMap((mark):Point[]=>{
    if(mark.type==='line')return mark.points;
    const w=textWidth(mark.text,mark.size),from=mark.anchor==='middle'?-w/2:mark.anchor==='end'?-w:0;
    return ([[from,-mark.size*.8],[from+w,-mark.size*.8],[from,mark.size*.25],[from+w,mark.size*.25]] as Point[]).map(p=>{const [x,y]=turned(p,mark.angle);return [mark.at[0]+x,mark.at[1]+y];});
  });
  const edge=(k:0|1,f:(...v:number[])=>number)=>reach.reduce((best,p)=>f(best,p[k]),reach[0]?.[k]??0),x0=edge(0,Math.min),y0=edge(1,Math.min),x1=Math.max(edge(0,Math.max),x0+textWidth(drawing.title,3.2)),y1=edge(1,Math.max);
  marks.push(words(drawing.title,[x0,y1+5.4],3.2,{anchor:'start',bold:true}),words(`Scale 1:${scale}`,[x0,y1+9],2.3,{anchor:'start',tone:'soft'}));
  const moved=([x,y]:Point):Point=>[x-x0,y-y0];
  return {id:drawing.id,title:drawing.title,width:x1-x0,height:y1+10-y0,base:foot-y0,marks:marks.map(mark=>mark.type==='line'?{...mark,points:mark.points.map(moved)}:{...mark,at:moved(mark.at)})};
}

type Spot={x:number;y:number};
type Area=Spot&{width:number;height:number};
const TITLE_AREA:Area={x:FRAME.x1-TITLE.width,y:FRAME.y1-TITLE.height,...TITLE};
const meets=(a:Area,b:Area,gapX=0,gapY=0)=>a.x+a.width+gapX>b.x&&b.x+b.width+gapX>a.x&&a.y+a.height+gapY>b.y&&b.y+b.height+gapY>a.y;
/** Each view takes the highest, then leftmost, free place. Fronts and sections beside each other share a floor line. */
function arrange(boxes:Box[],order:number[],gapX:number,gapY:number):Spot[]|null{
  const placed:(Area&{base:number;floor:boolean})[]=[],spots:Spot[]=[],left=FRAME.x0+PAD,top=FRAME.y0+PAD;
  for(const i of order){
    const {id,width,height,base}=boxes[i],floor=/^(front|section)/.test(id);
    const rows=floor?placed.filter(p=>p.floor).map(p=>p.y+p.base-base):[],ys=[...new Set([...rows,...(rows.length?[]:[top]),...placed.map(p=>p.y+p.height+gapY)])].filter(y=>y>=FRAME.y0+2).sort((a,b)=>a-b),xs=[left,...placed.map(p=>p.x+p.width+gapX)].sort((a,b)=>a-b);
    const spot=ys.flatMap(y=>xs.map(x=>({x,y}))).find(({x,y})=>{
      const area={x,y,width,height};
      return x+width<=FRAME.x1-3&&y+height<=FRAME.y1-3&&!meets(area,TITLE_AREA,3,3)&&!placed.some(p=>meets(area,p,gapX-.01,gapY-.01));
    });
    if(!spot)return null;
    spots[i]=spot;placed.push({...spot,width,height,base,floor});
  }
  return spots;
}

const count=(n:number,one:string,many=one+'s')=>n?[`${n} ${n===1?one:many}`]:[];
/** What the cabinet holds, for the title block. */
export function sheetSummary(input:CabinetInput,calculation:Calculation):string{
  const all=[...calculation.panels,...calculation.glassParts??[]],rackBoards=new Set(cabinetParts(input,calculation).filter(part=>part.kind==='rack').flatMap(part=>part.panelIds)),shelves=all.filter(p=>p.role==='shelf'&&!rackBoards.has(p.panelId));
  const doors=all.filter(p=>p.role==='door'&&/door-\d+$/.test(p.panelId)),sliding=doors.length>0&&doors.every(p=>p.doorKind==='sliding'),racks=all.filter(p=>/\/rack-\d+\/front$/.test(p.panelId));
  return [...count(doors.length,sliding?'sliding door':'door'),...count(all.filter(p=>p.role==='drawer'&&p.panelId.endsWith('/face')).length,'drawer'),...count(shelves.length,'shelf','shelves'),...count(racks.length,'shoe rack'),...count((calculation.hardware??[]).filter(h=>h.id.endsWith('/rod')).length,'rail')].join(' · ')||'Open cabinet';
}
const shorten=(text:string,width:number,size:number)=>textWidth(text,size)<=width?text:text.slice(0,Math.max(1,Math.floor(width/(size*.56))-1)).trimEnd()+'…';
function titleBlock(input:CabinetInput,calculation:Calculation,scale:number,options:SheetOptions):Mark[]{
  const x=FRAME.x1-TITLE.width,y=FRAME.y1-TITLE.height,half=TITLE.width/2,full=TITLE.width-8,show=(mm:number)=>formatMeasurement(Math.round(mm*10)/10,options.unit).replace(/ mm$/,'');
  const cell=(at:number,top:number,label:string,value:string,width=half-6):Mark[]=>[words(label,[x+at,y+top],1.9,{anchor:'start',tone:'soft'}),words(shorten(value,width,2.5),[x+at,y+top+3.9],2.5,{anchor:'start'})];
  const rule=(top:number):Mark=>line('rule',[[x,y+top],[x+TITLE.width,y+top]]);
  return [
    line('frame',[[x,y],[x+TITLE.width,y],[x+TITLE.width,y+TITLE.height],[x,y+TITLE.height]],true),
    words(shorten(options.name,full-34,4.4),[x+4,y+7.4],4.4,{anchor:'start',bold:true}),words('CutPlan Studio',[x+TITLE.width-4,y+7.2],2.5,{anchor:'end',bold:true,tone:'soft'}),rule(11),
    ...cell(4,15,'Width × depth × height',`${show(input.widthMm)} × ${show(input.depthMm)} × ${show(input.heightMm)}`),...cell(half+2,15,'Measurements in',UNIT_LABELS[options.unit]),rule(21),
    ...cell(4,25,'Scale',`1:${scale}`,24),...cell(34,25,'Sheet','A3 · 420 × 297 mm',34),...cell(half+18,25,'Date',options.date??'',half-22),rule(31),
    ...cell(4,35,'Configuration',sheetSummary(input,calculation),full),rule(41),
    words('Proposed design. Not approved for manufacture. Check every size before cutting.',[x+4,y+46.6],2.1,{anchor:'start',tone:'soft'}),
  ];
}

const LABELLED=new Set(['drawer','rack','shelf','shelves','rail']);
function partLabels(input:CabinetInput,calculation:Calculation):{at:Point;text:string}[]{
  return cabinetParts(input,calculation).filter(part=>LABELLED.has(part.kind)).flatMap(part=>{
    const rod=part.kind==='rail'&&calculation.hardware?.find(item=>item.id===part.path+'/rod');if(rod)return [{at:[rod.positionMm[0],rod.positionMm[1]] as Point,text:part.label}];
    const boxes=calculation.panels.filter(p=>part.panelIds.includes(p.panelId)).map(panelBounds);if(!boxes.length)return [];
    const middle=(k:0|1)=>(Math.min(...boxes.map(b=>b.min[k]))+Math.max(...boxes.map(b=>b.max[k])))/2;return [{at:[middle(0),middle(1)] as Point,text:part.label}];
  });
}
const clamp=(value:number,low:number,high:number)=>Math.max(low,Math.min(Math.max(low,high),value));
/** Keep a whole view inside the border. */
export const insideFrame=(view:{width:number;height:number},x:number,y:number):Point=>[clamp(x,FRAME.x0+1,FRAME.x1-1-view.width),clamp(y,FRAME.y0+1,FRAME.y1-1-view.height)];

export function drawingSheet(input:CabinetInput,calculation:Calculation,options:SheetOptions):DrawingSheet{
  const contents=options.contents??[],cuts=sectionCuts(input,drawingBays(input,calculation)),show=(mm:number)=>formatMeasurement(Math.round(mm*10)/10,options.unit).replace(/ (mm|cm|m|in)$/,'');
  const hasDoors=[...calculation.panels,...calculation.glassParts??[]].some(p=>p.role==='door'),iso=isometricDrawing(input,calculation,isoSide(input)),front=frontDrawing(input,calculation,false,contents),labels=options.labels?partLabels(input,calculation):[];
  const parts:[Drawing,Parameters<typeof drawView>[3]?][]=[
    ...(hasDoors?[[frontDrawing(input,calculation,true)] as [Drawing]]:[]),[hasDoors?front:{...front,title:'Front'},{labels}],
    ...cuts.map((x,i):[Drawing]=>[sectionDrawing(input,calculation,x,i,contents)]),[planDrawing(input,calculation,planHeight(input)),{cuts}],[iso.drawing,{measures:iso.measures}],
  ];
  let scale:number=SCALES[SCALES.length-1],boxes:Box[]=[],spots:Spot[]|null=null;
  for(const next of SCALES){
    // Drawings bigger than the paper need no layout attempt.
    if(Math.max(input.widthMm/next/(FRAME.x1-FRAME.x0),input.heightMm/next/(FRAME.y1-FRAME.y0))>1)continue;
    scale=next;boxes=parts.map(([drawing,extra])=>drawView(drawing,next,show,extra));
    // Plan and isometric come last; trying both orders often allows a larger scale.
    const order=boxes.map((_,i)=>i),swapped=[...order.slice(0,-2),order.length-1,order.length-2];
    for(const [x,y] of [[20,12],[14,9],[9,6],[6,3]])if((spots=arrange(boxes,order,x,y)??arrange(boxes,swapped,x,y)))break;
    if(spots)break;
  }
  const saved=input.drawings?.sheet??{};
  const views=boxes.map((box,i):SheetView=>{
    const at=saved[box.id],[x,y]=insideFrame(box,at?at[0]-box.width/2:spots?.[i].x??FRAME.x0+PAD,at?at[1]-box.height/2:spots?.[i].y??FRAME.y0+PAD);
    return {id:box.id,title:box.title,width:box.width,height:box.height,marks:box.marks,x,y,moved:Boolean(at)};
  });
  const overlapping=views.some((view,i)=>meets(view,TITLE_AREA,-.5,-.5)||views.slice(i+1).some(other=>meets(view,other,-.5,-.5)));
  return {name:options.name,scale,views,overlapping,frame:[line('frame',[[FRAME.x0,FRAME.y0],[FRAME.x1,FRAME.y0],[FRAME.x1,FRAME.y1],[FRAME.x0,FRAME.y1]],true)],title:titleBlock(input,calculation,scale,options)};
}

/** Save a view's new place. The centre is kept, so a later change of scale leaves it where it was put. */
export function moveView(input:CabinetInput,view:SheetView,x:number,y:number):CabinetInput{
  const [left,top]=insideFrame(view,x,y),round=(v:number)=>Math.round(v*2)/2;
  return withDrawings(input,{sheet:{...input.drawings?.sheet,[view.id]:[round(left+view.width/2),round(top+view.height/2)]}});
}
export const arrangeViews=(input:CabinetInput)=>withDrawings(input,{sheet:undefined});
export const flipIsometric=(input:CabinetInput)=>withDrawings(input,{isoSide:isoSide(input)==='left'?'right':'left'});
