/** Supplier profiles in local millimetres. Rounded shelves use X/Z, arches X/Y. */
type Point=[number,number];
export function roundedOutline(w:number,d:number,left:boolean):Point[]{
 const r=Math.min(w,d),pts:Point[]=[[0,0],[w,0]];
 if(d>r)pts.push([w,d-r]);
 for(let i=0;i<=24;i++){
  const a=i*Math.PI/48;
  if(i===0)continue;
  pts.push([w-r+r*Math.cos(a),d-r+r*Math.sin(a)]);
 }
 if(w>r)pts.push([0,d]);
 return left?pts.map(([x,z])=>[w-x,z]):pts;
}

export function archOutline(w:number,h:number):Point[]{
 const rim=Math.min(42,w*.11),radius=w/2-rim,spring=h-rim-radius;
 const pts:Point[]=[[0,0],[0,h],[w,h],[w,0],[w-rim,0]];
 for(let i=0;i<=48;i++){
  const a=Math.PI*i/48;
  pts.push([w/2+radius*Math.cos(a),spring+radius*Math.sin(a)]);
 }
 pts.push([rim,0]);
 return pts;
}
