/** Offline catalogue renderer. Run after editing presets, hardware or palettes.
 * Node uses the same triangles as GLB, without needing a browser or graphics driver.
 */
import {mkdir} from 'node:fs/promises';
import sharp from 'sharp';
import {Matrix4,Vector3,Box3} from 'three';
import {CABINET_PRESETS,cabinetPreset} from '../src/lib/furniture/presets.ts';
import {buildExportModel} from '../src/lib/furniture/model-export.ts';

const folder='public/cabinet-templates',W=960,H=720;
const clamp=n=>Math.min(255,Math.max(0,n));
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
function render(model,input,inside){
 const view=new Matrix4().makeRotationX(inside?(input.heightMm>1600?.095:.34):.22).multiply(new Matrix4().makeRotationY(input.corner?-.62:inside?-.22:-.44));
 const box=new Box3(),faces=[];
 const doors=/\/door-\d+(\/|$)/;
 const openDrawer=!model.parts.some(p=>doors.test(p.id));
 for(const part of model.parts){
  if(inside&&doors.test(part.id))continue;
  const world=new Matrix4().fromArray(part.matrix);
  const drawer=part.id.match(/(.*)\/drawer-1\/(?!separator)/);
  if(inside&&openDrawer&&drawer){
   world.elements[14]+=input.depthMm*.55;
  }
  const matrix=view.clone().multiply(world),vertices=[];
  for(let i=0;i<part.positions.length;i+=3){
   const v=new Vector3().fromArray(part.positions,i).applyMatrix4(matrix);
   vertices.push(v);box.expandByPoint(v);
  }
  for(const {material,indices} of part.triangles){
   const mat=model.materials[material];
   for(let i=0;i<indices.length;i+=3){
    const a=vertices[indices[i]],b=vertices[indices[i+1]],c=vertices[indices[i+2]];
    const n=new Vector3().subVectors(b,a).cross(new Vector3().subVectors(c,a)).normalize();
    if(n.z<=0)continue;
    faces.push({a,b,c,n,mat});
   }
  }
 }
 const size=box.getSize(new Vector3()),mid=box.getCenter(new Vector3()),scale=Math.min(.86*W/size.x,.83*H/size.y);
 const z=new Float32Array(W*H).fill(-1e6),glass=new Float32Array(W*H).fill(-1e6);
 const pixels=Buffer.alloc(W*H*3),light=new Vector3(-.45,.72,.78).normalize();
 const lights=model.parts.filter(part=>part.name.startsWith('Lights ')).map(part=>{
  const centre=new Vector3().setFromMatrixPosition(new Matrix4().fromArray(part.matrix)).applyMatrix4(view);
  const length=Math.max(...part.positions.map(Math.abs));
  return {x:(centre.x-mid.x)*scale+W/2,y:(mid.y-centre.y)*scale+H*.488,d:(centre.z-mid.z)*scale,length:length*scale};
 });
 const channels=model.materials.map(m=>rgb(m.color));
 const output=(i,r,g,b)=>{pixels[i*3]=clamp(r);pixels[i*3+1]=clamp(g);pixels[i*3+2]=clamp(b);};
 for(const {a,b,c,n,mat} of faces){
  const ax=(a.x-mid.x)*scale+W/2,ay=(mid.y-a.y)*scale+H*.488;
  const bx=(b.x-a.x)*scale,by=(a.y-b.y)*scale,cx=(c.x-a.x)*scale,cy=(a.y-c.y)*scale;
  const det=bx*cy-by*cx;
  if(Math.abs(det)<1e-6)continue;
  const x0=Math.floor(ax+Math.min(0,bx,cx)),x1=Math.ceil(ax+Math.max(0,bx,cx));
  const y0=Math.floor(ay+Math.min(0,by,cy)),y1=Math.ceil(ay+Math.max(0,by,cy));
  const k=.68+.39*Math.max(0,light.dot(n))+.13*n.y;
  const [red,green,blue]=channels[model.materials.indexOf(mat)],mirror=mat.name==='Mirror';
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
   const u=((x-ax)*cy-(y-ay)*cx)/det,v=((y-ay)*bx-(x-ax)*by)/det;
   if(u<0||v<0||u+v>1)continue;
   const i=y*W+x,d=(a.z+u*(b.z-a.z)+v*(c.z-a.z)-mid.z)*scale;
   if(mat.opacity<1){glass[i]=Math.max(glass[i],d);continue;}
   if(d<z[i])continue;
   z[i]=d;
   const tone=k*(1.06-.1*y/H);
   if(mat.emissive)output(i,255,240,187);
   else if(mirror){
    const t=177+34*Math.sin(x*.015+y*.01)+25*Math.sin(x*.034+y*.016);
    output(i,t,t+11,t+16);
   }else if(mat.metal){
    const t=.58+.35*n.y+.14*Math.sin((x+y)*.042);
    output(i,red*t,green*t,blue*t);
   }else output(i,red*tone,green*tone,blue*tone);
  }
 }
 // Depth differences darken seams and inside corners. Screen-space offsets are in supersampled pixels.
 const offsets=[-1,1,-W,W,-5,5,-5*W,5*W,-16,16,-16*W,16*W,-45,45,-45*W,45*W];
 const ground=H*.488+size.y*scale/2;
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const i=y*W+x,d=z[i];
  if(d===-1e6){
   const dx=(x-W*.51)/(size.x*scale*.42),dy=(y-ground+size.z*scale*.05)/24;
   const shade=244-6*y/H-42*Math.exp(-dx*dx-dy*dy);
   output(i,shade+3,shade+1,shade-4);
  }else{
   let ao=0;
   for(let j=0;j<offsets.length;j++){
    const delta=z[i+offsets[j]]-d;
    const threshold=[3,9,25,62][j>>2];
    if(delta>threshold)ao+=j<4?.125:.047*Math.min(1,(delta-threshold)/threshold);
   }
   const factor=1-Math.min(.54,ao);
   let glow=0;
   for(const lamp of lights){
    const dx=Math.max(0,Math.abs(x-lamp.x)-lamp.length*.83);
    const dy=y-lamp.y-.21*(x-lamp.x)*(inside?.2:.45);
    const dz=d-lamp.d-(x-lamp.x)*(inside?.22:.46);
    if(dy<0||dy>200*scale||dx>90*scale||dz>40*scale)continue;
    glow+=Math.max(0,1-(dy+dx+Math.abs(dz)*.22)/(175*scale))**2;
   }
   output(i,pixels[i*3]*factor+glow*150,pixels[i*3+1]*factor+glow*91,pixels[i*3+2]*factor+glow*38);
  }
  if(glass[i]>d){
   const f=.25+.06*Math.sin(.012*x+.009*y);
   output(i,pixels[i*3]*(1-f)+158*f,pixels[i*3+1]*(1-f)+195*f,pixels[i*3+2]*(1-f)+203*f);
  }
 }
 return sharp(pixels,{raw:{width:W,height:H,channels:3}}).resize(480,360).webp({quality:91});
}

await mkdir(folder,{recursive:true});
const requested=process.argv.slice(2);
for(const {id,label} of CABINET_PRESETS){
 if(requested.length&&!requested.includes(id))continue;
 const input=cabinetPreset(id);
 const model=buildExportModel(input,{items:[],compatibility:[]},{name:label});
 if(!model.parts.length)throw new Error('Empty cabinet '+id);
 for(const inside of [false,true])await render(model,input,inside).toFile(folder+'/'+id+(inside?'-inside':'')+'.webp');
 console.log(id);
}


if(!requested.length)await catalogueSheet();
async function catalogueSheet(){
 const cells=[];
 const escape=text=>text.replaceAll('&','&amp;').replaceAll('<','&lt;');
 const tile=(w,h,text)=>Buffer.from(`<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg" font-family="Arial" fill="#362f29">${text}</svg>`);
 cells.push({input:tile(1500,54,'<text x="0" y="32" font-size="28" font-weight="bold">CutPlan Studio · Cabinet templates</text>'),left:24,top:16});
 const rooms=['bedroom','drawing','dining','study','kitchen','bathroom','hall'];
 let index=0;
 for(const room of rooms)for(const p of CABINET_PRESETS.filter(item=>item.rooms[0]===room)){
  const left=24+(index%8)*196,top=74+Math.floor(index/8)*194;
  const thumbnail=await sharp(folder+'/'+p.id+'.webp').resize(184,138).png().toBuffer();
  cells.push({input:thumbnail,top,left});
  const lines=[''];
  for(const word of p.label.split(' ')){
   if(lines.at(-1).length+word.length>26)lines.push('');
   lines[lines.length-1]+=' '+word;
  }
  const text=lines.map((line,n)=>`<text x="92" y="${16+n*15}" font-size="12" text-anchor="middle">${escape(line.trim())}</text>`).join('');
  cells.push({input:tile(184,54,text),top:top+138,left});
  index++;
 }
 await sharp({create:{width:1604,height:78+Math.ceil(index/8)*194,channels:3,background:'white'}}).composite(cells).png().toFile('docs/reference-study/template-library.png');
}
