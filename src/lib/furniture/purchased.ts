import {DENSITY_KG_M3,hingeCountFor} from './construction-rules.ts';
/** Bought-in items: glass, aluminium/timber door frames, hinges, handles, slides, tracks, rails and fixings.
 * These never become sheet parts and never reach nesting or CNC. Pure module, millimetres throughout.
 * Sizes follow common trade practice and are proposals pending supplier confirmation.
 */
export type DoorType='slab'|'glass-alu'|'glass-wood'|'none';
export type DoorKind='hinged'|'sliding';
export type HandleType='knob'|'bar'|'profile'|'push'|'none';
export type WallSubstrate='unknown'|'masonry'|'concrete'|'stud';
export type PurchasedCategory='glass'|'profile'|'hinge'|'handle'|'slide'|'track'|'rail'|'rod'|'fixing'|'support';
export type PurchasedItem={
  id:string; category:PurchasedCategory; label:string; spec:string;
  quantity:number; unit:'pcs'|'pair'|'set';
  /** Linear items: rails, rods, tracks, profiles (total cut length for a frame set). */
  lengthMm?:number;
  /** Sheet-like items: glass panes. */
  widthMm?:number; heightMm?:number; thicknessMm?:number;
  /** Door, drawer face or glass part the item belongs to (panel ID style). */
  parentId?:string;
  /** Closed-state cabinet coordinates for 3D markers (handles, tracks, rails). */
  positionMm?:[number,number,number];
};

export const DOOR_TYPES:readonly DoorType[]=['slab','glass-alu','glass-wood','none'];
export const DOOR_KINDS:readonly DoorKind[]=['hinged','sliding'];
export const HANDLE_TYPES:readonly HandleType[]=['knob','bar','profile','push','none'];
export const WALL_SUBSTRATES:readonly WallSubstrate[]=['unknown','masonry','concrete','stud'];

/** Aluminium glass-door profile: visible face width and glass engagement per side. */
export const ALU_PROFILE={faceMm:22,engageMm:8,depthMm:20,glassMm:5} as const;
/** Bought-in timber glazed frame: stile/rail width and rebate per side. */
export const WOOD_FRAME={faceMm:60,rebateMm:10,glassMm:5} as const;
export const GLASS_SHELF={thicknessMm:8,sideClearanceMm:2} as const;
/** Two-track sliding layout: leaf overlap at the meeting stiles and the gap between tracks. */
export const SLIDING={overlapMm:30,trackGapMm:6} as const;
/** Ergonomic handle centre height above the finished floor. */
export const HANDLE_HEIGHT_MM=1050;

/** Concealed-hinge count by leaf height (trade rule of thumb; confirm with the hinge maker). */
export function hingeCount(heightMm:number,weightKg=0){return hingeCountFor(heightMm,weightKg);}
/** Leaf weight: board slab, or 5 mm glass plus its frame for glazed leaves. */
export function leafWeightKg(leaf:{widthMm:number;heightMm:number;thicknessMm:number;doorType:DoorType}){
  const area=leaf.widthMm*leaf.heightMm/1e6;
  return leaf.doorType==='glass-alu'||leaf.doorType==='glass-wood'?area*5e-3*DENSITY_KG_M3.glass+2*(leaf.widthMm+leaf.heightMm)/1000*(leaf.doorType==='glass-alu'?.6:1.2):area*leaf.thicknessMm/1000*DENSITY_KG_M3.particleboard;
}

/** Glass pane cut size for a framed leaf. Returns null when the frame leaves no usable pane. */
export function glassPane(type:'glass-alu'|'glass-wood',leafW:number,leafH:number){
  const inset=type==='glass-alu'?ALU_PROFILE.faceMm-ALU_PROFILE.engageMm:WOOD_FRAME.faceMm-WOOD_FRAME.rebateMm;
  const w=leafW-2*inset,h=leafH-2*inset;
  return w>=100&&h>=100?{widthMm:w,heightMm:h,thicknessMm:type==='glass-alu'?ALU_PROFILE.glassMm:WOOD_FRAME.glassMm}:null;
}

/** Glass pane and frame profile for one glazed door leaf. */
export function glazedLeafItems(id:string,type:'glass-alu'|'glass-wood',leafW:number,leafH:number):PurchasedItem[]{
  const pane=glassPane(type,leafW,leafH);
  const r=(n:number)=>Math.round(n*10)/10;
  const frame:PurchasedItem=type==='glass-alu'
    ?{id:id+'/profile',category:'profile',label:'Aluminium door frame',spec:`${ALU_PROFILE.depthMm} × ${ALU_PROFILE.faceMm} mm profile, mitred: 2 × ${r(leafH)} + 2 × ${r(leafW)} mm`,quantity:1,unit:'set',lengthMm:r(2*(leafW+leafH)),parentId:id}
    :{id:id+'/frame',category:'profile',label:'Timber glazed door frame (bought in)',spec:`${WOOD_FRAME.faceMm} mm stiles and rails, ${WOOD_FRAME.rebateMm} mm glass rebate: 2 × ${r(leafH)} + 2 × ${r(leafW)} mm`,quantity:1,unit:'set',lengthMm:r(2*(leafW+leafH)),parentId:id};
  return pane?[{id:id+'/glass',category:'glass',label:'Door glass',spec:`${pane.thicknessMm} mm toughened glass, polished edges`,quantity:1,unit:'pcs',widthMm:r(pane.widthMm),heightMm:r(pane.heightMm),thicknessMm:pane.thicknessMm,parentId:id},frame]:[frame];
}

export type Leaf={id:string;widthMm:number;heightMm:number;positionMm:[number,number,number];thicknessMm:number;hingeSide?:'left'|'right';doorType:DoorType;sliding:boolean;overlay:boolean;hingeSource?:'side'|'partition'|'frame'};

/** Hinges for one hinged leaf. Sliding leaves use rollers listed with the track. */
export function hingeItems(leaf:Leaf):PurchasedItem[]{
  if(leaf.sliding)return [];
  const count=hingeCount(leaf.heightMm,leafWeightKg(leaf)),mount=leaf.overlay?(leaf.hingeSource==='side'?'full overlay':'half overlay'):'inset';
  const label=leaf.doorType==='glass-alu'?'Aluminium-frame hinge':'35 mm concealed hinge, soft-close';
  return [{id:leaf.id+'/hinges',category:'hinge',label,spec:`${mount}, ${leaf.hingeSide??'auto'}-hand, leaf ${Math.round(leaf.heightMm)} mm high`,quantity:count,unit:'pcs',parentId:leaf.id}];
}

/** Handle (or latch) for a door leaf or drawer face. `elevationMm` lifts the cabinet above the floor. */
export function handleItems(type:HandleType,front:{id:string;kind:'door'|'drawer';widthMm:number;heightMm:number;positionMm:[number,number,number];thicknessMm:number;hingeSide?:'left'|'right';sliding?:boolean;pullSide?:'left'|'right'},elevationMm:number,warn?:(message:string)=>void):PurchasedItem[]{
  if(type==='none')return [];
  const [x,y,z]=front.positionMm,face=z+front.thicknessMm/2+15,bottom=y-front.heightMm/2,top=y+front.heightMm/2;
  const edgeX=front.kind==='drawer'?x:front.sliding?(front.pullSide==='left'?x-front.widthMm/2+40:x+front.widthMm/2-40):front.hingeSide==='right'?x-front.widthMm/2+40:x+front.widthMm/2-40;
  const doorY=Math.min(top-60,Math.max(bottom+60,HANDLE_HEIGHT_MM-elevationMm));
  const at:[number,number,number]=[edgeX,front.kind==='drawer'?y:doorY,face];
  if(front.sliding&&type!=='profile'){
    warn?.('Sliding leaves overlap, so surface handles and push latches are replaced by recessed flush pulls.');
    return [{id:front.id+'/handle',category:'handle',label:'Flush pull (recessed)',spec:'Recessed sliding-door pull, routed into the leaf',quantity:1,unit:'pcs',parentId:front.id,positionMm:[x+(front.pullSide==='left'?-1:1)*(front.widthMm/2-60),doorY,face]}];
  }
  if(type==='knob')return [{id:front.id+'/handle',category:'handle',label:'Cabinet knob',spec:'Single-screw knob',quantity:1,unit:'pcs',parentId:front.id,positionMm:at}];
  if(type==='bar'){
    const cc=front.kind==='drawer'?(front.widthMm>=600?192:front.widthMm>=350?128:96):front.heightMm>1200?320:128;
    return [{id:front.id+'/handle',category:'handle',label:'Bar handle',spec:`${cc} mm hole centres`,quantity:1,unit:'pcs',parentId:front.id,positionMm:at}];
  }
  if(type==='profile'){
    const length=Math.round(front.kind==='drawer'?front.widthMm:front.heightMm);
    return [{id:front.id+'/handle',category:'handle',label:'Edge handle profile',spec:front.kind==='drawer'?'Fixed to the top edge of the drawer face':'Fixed to the opening edge of the door',quantity:1,unit:'pcs',lengthMm:length,parentId:front.id,positionMm:front.kind==='drawer'?[x,top,face]:[front.hingeSide==='right'?x-front.widthMm/2:x+front.widthMm/2,y,face]}];
  }
  // Push-to-open: drawers use push-to-open slides (see slideItems); doors get a latch.
  return front.kind==='drawer'?[]:[{id:front.id+'/latch',category:'handle',label:'Push-to-open latch',spec:'Magnetic push latch, fixed to the carcass behind the opening edge',quantity:1,unit:'pcs',parentId:front.id,positionMm:[edgeX,y,z-front.thicknessMm/2-10]}];
}

/** Drawer slide pair at the longest standard length that fits the drawer box. */
export function slideItems(id:string,boxDepthMm:number,push:boolean,system:'side-mount'|'undermount'='side-mount'):PurchasedItem[]{
  const length=Math.max(250,Math.min(600,Math.floor(boxDepthMm/50)*50));
  const kind=system==='undermount'?'undermount concealed, full extension (inside box width = opening − 42 mm)':'side-mount ball-bearing, full extension';
  return [{id:id+'/slides',category:'slide',label:push?'Drawer slides, push-to-open':'Drawer slides, soft-close',spec:`${length} mm ${kind}`,quantity:1,unit:'pair',lengthMm:length,parentId:id}];
}

/** Wall-hung fixings for the cabinet family: steel hanging rail, adjustable hangers and anchors. */
export function wallMountItems(railLengthMm:number,cabinetHeightMm:number,substrate:WallSubstrate,railPosition:[number,number,number]):PurchasedItem[]{
  const anchors=Math.max(3,Math.ceil(railLengthMm/300)+1);
  const anchor=substrate==='masonry'?'8 mm frame plug and 5 × 70 mm screw':substrate==='concrete'?'M8 sleeve anchor':substrate==='stud'?'5 × 70 mm screw into each stud (add noggins between studs)':'Anchor type to be chosen by the installer after a wall survey';
  const items:PurchasedItem[]=[
    {id:'cabinet/mounting/rail',category:'rail',label:'Steel wall hanging rail',spec:'Pre-drilled rail for adjustable cabinet hangers',quantity:1,unit:'pcs',lengthMm:Math.round(railLengthMm),positionMm:railPosition},
    {id:'cabinet/mounting/hangers',category:'fixing',label:'Adjustable cabinet hangers',spec:'Concealed hangers fixed inside the top corners of both sides',quantity:1,unit:'pair'},
    {id:'cabinet/mounting/anchors',category:'fixing',label:'Rail wall anchors',spec:anchor,quantity:anchors,unit:'pcs'},
  ];
  if(cabinetHeightMm>1200)items.push({id:'cabinet/mounting/bottom-brackets',category:'fixing',label:'Bottom fixing brackets',spec:'Anti-tilt angle brackets at the bottom rear corners',quantity:2,unit:'pcs'});
  return items;
}

/** Schedule rows: identical label+spec+unit lines summed, linear lengths totalled. */
export function scheduleTotals(items:PurchasedItem[]){
  const rows=new Map<string,{category:PurchasedCategory;label:string;spec:string;unit:PurchasedItem['unit'];quantity:number;totalLengthMm?:number;widthMm?:number;heightMm?:number;thicknessMm?:number}>();
  for(const item of items){
    const key=[item.category,item.label,item.spec,item.unit,item.widthMm??'',item.heightMm??'',item.thicknessMm??''].join('|');
    const row=rows.get(key)??{category:item.category,label:item.label,spec:item.spec,unit:item.unit,quantity:0,...(item.widthMm!==undefined?{widthMm:item.widthMm,heightMm:item.heightMm,thicknessMm:item.thicknessMm}:{})};
    row.quantity+=item.quantity;
    if(item.lengthMm!==undefined)row.totalLengthMm=(row.totalLengthMm??0)+item.lengthMm*item.quantity;
    rows.set(key,row);
  }
  return [...rows.values()];
}
