import {PDFDocument,StandardFonts,degrees,rgb} from 'pdf-lib';
import {MARKS,SHEET,TONES,type DrawingSheet,type Mark} from './drawing-sheet.ts';
import type {Point} from './drawings.ts';

const PT=72/25.4;
const color=(hex:string)=>rgb(parseInt(hex.slice(1,3),16)/255,parseInt(hex.slice(3,5),16)/255,parseInt(hex.slice(5,7),16)/255);
const plain=(text:string)=>text.replace(/[′]/g,"'").replace(/[″]/g,'"').replace(/−/g,'-').replace(/(\d)?([⅛⅜⅝⅞])/g,(_,whole:string|undefined,part:string)=>`${whole?whole+' ':''}${({'⅛':'1/8','⅜':'3/8','⅝':'5/8','⅞':'7/8'} as Record<string,string>)[part]}`);
/** Text the built-in PDF fonts cannot write, such as a Bangla project name, supplied as a PNG with its size in ems. */
export type TextPicture=(text:string,bold:boolean)=>Promise<{png:Uint8Array;width:number;height:number;baseline:number}|null>;

/** One A3 page of vector lines and real text, from the same marks as the screen. */
export async function sheetPdf(sheet:DrawingSheet,picture?:TextPicture,created=new Date()):Promise<Uint8Array>{
  const pdf=await PDFDocument.create();pdf.setTitle(`${sheet.name} - drawing sheet`);pdf.setCreator('CutPlan Studio');pdf.setCreationDate(created);pdf.setModificationDate(created);
  const regular=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold),height=SHEET.height*PT,page=pdf.addPage([SHEET.width*PT,height]);
  async function draw(marks:Mark[],[ox,oy]:Point){
    for(const mark of marks){
      if(mark.type==='line'){
        const style=MARKS[mark.style],path=mark.points.map(([x,y],i)=>`${i?'L':'M'}${((x+ox)*PT).toFixed(2)} ${((y+oy)*PT).toFixed(2)}`).join(' ')+(mark.closed?' Z':'');
        page.drawSvgPath(path,{x:0,y:height,...(style.fill&&mark.closed?{color:color(style.fill)}:{}),...(style.stroke?{borderColor:color(style.stroke),borderWidth:style.width*PT}:{}),...(style.dash?{borderDashArray:style.dash.map(v=>v*PT)}:{})});
        continue;
      }
      const font=mark.bold?bold:regular,size=mark.size*PT,text=plain(mark.text),a=mark.angle*Math.PI/180;
      // Move back along the text direction for centred and right-aligned text.
      const place=(width:number)=>{const back=mark.anchor==='middle'?width/2:mark.anchor==='end'?width:0;return {x:(mark.at[0]+ox)*PT-back*Math.cos(a),y:height-(mark.at[1]+oy)*PT+back*Math.sin(a)};};
      let known=true;try{font.encodeText(text);}catch{known=false;}
      const image=known?null:await picture?.(mark.text,Boolean(mark.bold));
      if(image){const {x,y}=place(image.width*size);page.drawImage(await pdf.embedPng(image.png),{x,y:y-(image.height-image.baseline)*size,width:image.width*size,height:image.height*size});continue;}
      const safe=known?text:[...text].map(c=>{try{font.encodeText(c);return c;}catch{return '?';}}).join('');
      page.drawText(safe,{...place(font.widthOfTextAtSize(safe,size)),size,font,color:color(TONES[mark.tone]),rotate:degrees(-mark.angle)});
    }
  }
  await draw(sheet.frame,[0,0]);
  for(const view of sheet.views)await draw(view.marks,[view.x,view.y]);
  await draw(sheet.title,[0,0]);
  return pdf.save();
}
