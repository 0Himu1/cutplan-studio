/** Named cabinet product presets (plan section 2). Each returns a complete, buildable `FurnitureInput`
 * in the `cabinet` family with a manual compartment tree and ergonomic defaults. Pure module, mm.
 * Ergonomic references: Neufert, Panero/Zelnik. Defaults are proposals, not manufacturing approval.
 */
import type {FurnitureInput} from './families.ts';
import type {CabinetCompartment,CabinetSection,DrawerConfig} from './compartments.ts';
import type {HandleType} from './purchased.ts';

export type CabinetPresetId='tv-unit'|'open-shelf'|'corner-shelf'|'bookshelf'|'partition'|'showcase'|'crockery-unit'|'dressing-unit'|'study-unit'|'study-hutch'|'wardrobe-2-door'|'wardrobe-2-door-sliding'|'wardrobe-3-door'|'bedside-table';
export type PresetRoom='drawing'|'dining'|'bedroom'|'study';
export type CabinetPreset={id:CabinetPresetId;label:string;rooms:PresetRoom[];description:string;
  /** Default overall size. */
  widthMm:number;heightMm:number;depthMm:number;
  mounting:'floor'|'wall';elevationMm:number;
  /** Proposed editable range for the size fields; presets rebuild their trees inside it. */
  limits:{widthMm:[number,number];heightMm:[number,number];depthMm:[number,number]}};
export type PresetSize=Partial<{widthMm:number;heightMm:number;depthMm:number;elevationMm:number}>;

export const T=18;
const base={bodyThicknessMm:T,backThicknessMm:6,doorThicknessMm:18,shelfCount:0,doorCount:0,skirtingHeightMm:0,shelfSideClearanceMm:2,doorGapMm:2,plinthSetbackMm:40,backPosition:'inset',stockWidthMm:1219,stockHeightMm:2438,stockMarginMm:10,grainAxis:'none'} as const;
/** Single-rod hanging height and double-hang rod heights above the cabinet bottom (wardrobes). */
export const ROD_HEIGHT_MM={single:1750,doubleUpper:2050,doubleLower:1050} as const;
const PLINTH=80;

type SectionOptions=Partial<Omit<CabinetSection,'id'|'type'>>;
const sec=(id:string,type:CabinetSection['type'],o:SectionOptions={}):CabinetSection=>({id,heightMm:0,type,shelfCount:0,shelfMode:'fixed',external:false,rodOffsetMm:50,slideClearanceMm:12.7,drawers:[],children:[],...o});
const drawers=(...heights:number[]):DrawerConfig[]=>heights.map((heightMm,i)=>({id:'drawer-'+(i+1),heightMm,depthMm:0}));
const comp=(id:string,widthMm:number,doorCount:number,sections:CabinetSection[],o:Partial<CabinetCompartment>={}):CabinetCompartment=>({id,widthMm,doorCount,sections,...o});
/** Compartment widths that exactly fill `innerW` after (n-1) partitions; fixed entries keep their width. */
export function splitWidths(innerW:number,parts:(number|null)[],t=T){
  const clear=innerW-(parts.length-1)*t,fixed=parts.reduce<number>((sum,v)=>sum+(v??0),0),free=parts.filter(v=>v===null).length;
  return parts.map(v=>v??(clear-fixed)/free);
}
/** Drawer heights that fill a section exactly: n drawers plus (n-1) supports. */
export function fillDrawers(sectionH:number,n:number,t=T){const each=Math.floor((sectionH-(n-1)*t)/n);return [...Array.from({length:n-1},()=>each),sectionH-(n-1)*t-each*(n-1)];}
const innerHeight=(h:number,plinth:number)=>h-plinth-2*T;

export const CABINET_PRESETS:readonly CabinetPreset[]=[
  {id:'tv-unit',label:'TV unit (floating)',rooms:['drawing'],description:'Wall-hung media unit: two drawers and an open bay, push-to-open, 50 mm service void behind the back for wiring.',widthMm:1800,heightMm:400,depthMm:400,mounting:'wall',elevationMm:250,limits:{widthMm:[1200,2400],heightMm:[300,600],depthMm:[350,500]}},
  {id:'open-shelf',label:'Open shelf',rooms:['drawing','bedroom','study'],description:'Wall-hung open box shelf with three cubbies.',widthMm:1200,heightMm:400,depthMm:250,mounting:'wall',elevationMm:1500,limits:{widthMm:[600,2400],heightMm:[250,900],depthMm:[200,350]}},
  {id:'corner-shelf',label:'Corner shelf',rooms:['drawing'],description:'Tall narrow open shelf for a room corner. Rectangular stand-in until the corner (L-shaped) family exists.',widthMm:450,heightMm:1800,depthMm:300,mounting:'floor',elevationMm:0,limits:{widthMm:[300,600],heightMm:[1200,2100],depthMm:[250,400]}},
  {id:'bookshelf',label:'Bookshelf',rooms:['drawing','study'],description:'Open bookshelf, 300 deep, shelves about 300–350 apart, two bays to limit shelf span.',widthMm:900,heightMm:2100,depthMm:300,mounting:'floor',elevationMm:0,limits:{widthMm:[600,1800],heightMm:[1200,2400],depthMm:[250,400]}},
  {id:'partition',label:'Partition',rooms:['drawing','dining'],description:'Room-divider shelving with no back, open from both sides.',widthMm:1200,heightMm:2100,depthMm:350,mounting:'floor',elevationMm:0,limits:{widthMm:[900,2400],heightMm:[1500,2400],depthMm:[300,450]}},
  {id:'showcase',label:'Showcase / dinner wagon',rooms:['drawing','dining'],description:'Aluminium-frame glass doors and glass shelves on top, a drawer row, solid doors below; 400 deep.',widthMm:900,heightMm:1950,depthMm:400,mounting:'floor',elevationMm:0,limits:{widthMm:[700,1000],heightMm:[1600,2200],depthMm:[350,450]}},
  {id:'crockery-unit',label:'Crockery unit',rooms:['dining'],description:'Two bays: timber-framed glass doors over board shelves, a drawer row, solid doors below.',widthMm:1200,heightMm:2100,depthMm:450,mounting:'floor',elevationMm:0,limits:{widthMm:[900,1800],heightMm:[1800,2400],depthMm:[400,500]}},
  {id:'dressing-unit',label:'Dressing unit',rooms:['bedroom'],description:'750 high dressing table: drawer stacks either side of a knee space with a shallow top drawer. Mirror is not modelled yet.',widthMm:1200,heightMm:750,depthMm:450,mounting:'floor',elevationMm:0,limits:{widthMm:[1000,1500],heightMm:[750,900],depthMm:[400,500]}},
  {id:'study-unit',label:'Study unit',rooms:['study','bedroom'],description:'750 high desk with a 600 wide knee space and a three-drawer pedestal.',widthMm:1200,heightMm:750,depthMm:550,mounting:'floor',elevationMm:0,limits:{widthMm:[1000,1800],heightMm:[720,760],depthMm:[500,650]}},
  {id:'study-hutch',label:'Study shelves (above desk)',rooms:['study','bedroom'],description:'Wall-hung open shelves above a desk, bottom 450 above the desk top.',widthMm:1200,heightMm:600,depthMm:300,mounting:'wall',elevationMm:1200,limits:{widthMm:[600,1800],heightMm:[400,900],depthMm:[250,350]}},
  {id:'wardrobe-2-door',label:'Wardrobe – 2 doors',rooms:['bedroom'],description:'Long hang (rod at about 1750) with a top shelf, plus shelves over two internal drawers; 600 deep.',widthMm:1000,heightMm:2100,depthMm:600,mounting:'floor',elevationMm:0,limits:{widthMm:[900,1200],heightMm:[2000,2400],depthMm:[550,650]}},
  {id:'wardrobe-2-door-sliding',label:'Wardrobe – 2 sliding doors',rooms:['bedroom'],description:'Two overlapping sliding leaves over a long hang and a shelves-and-drawers bay; 600 deep.',widthMm:1200,heightMm:2100,depthMm:600,mounting:'floor',elevationMm:0,limits:{widthMm:[1000,1800],heightMm:[2000,2400],depthMm:[550,650]}},
  {id:'wardrobe-3-door',label:'Wardrobe – 3 doors',rooms:['bedroom'],description:'Long hang, double hang (rods about 2050 and 1050) and shelves over drawers; 600 deep.',widthMm:1500,heightMm:2100,depthMm:600,mounting:'floor',elevationMm:0,limits:{widthMm:[1350,1800],heightMm:[2100,2400],depthMm:[550,650]}},
  {id:'bedside-table',label:'Bedside table',rooms:['bedroom'],description:'500 high, 450 × 400, a drawer over an open niche.',widthMm:450,heightMm:500,depthMm:400,mounting:'floor',elevationMm:0,limits:{widthMm:[400,600],heightMm:[450,650],depthMm:[350,450]}},
];

export const presetById=(id:string)=>CABINET_PRESETS.find(p=>p.id===id);

/** Long hang: the rod sits `rodHeight` above the cabinet bottom, 54 mm under a fixed top shelf. */
function longHang(id:string,plinth:number,rodHeight:number=ROD_HEIGHT_MM.single):CabinetSection[]{
  const hangH=rodHeight+54-plinth-T;
  return [sec(id+'-hang','hanging',{heightMm:hangH,rodOffsetMm:54}),sec(id+'-top','open')];
}
/** Double hang: lower rod near `lower`, upper rod near `upper` (clamped to fit under the top). */
function doubleHang(innerH:number,plinth:number):CabinetSection[]{
  const lowerTop=ROD_HEIGHT_MM.doubleLower+50,lowerH=lowerTop-plinth-T,upperH=innerH-lowerH-T,upperTop=plinth+T+innerH;
  return [sec('lower-hang','hanging',{heightMm:lowerH,rodOffsetMm:50}),sec('upper-hang','hanging',{rodOffsetMm:Math.min(Math.max(32,upperTop-ROD_HEIGHT_MM.doubleUpper),upperH-12.5)})];
}
/** Shelves over two internal drawers (behind the door). */
function shelvesOverDrawers(shelves:number):CabinetSection[]{
  return [sec('drawers','drawer',{heightMm:2*180+T,drawers:drawers(180,180)}),sec('shelves','shelf',{shelfCount:shelves})];
}

/** Build a preset at its default size, or at an overridden size inside its limits. */
export function cabinetPreset(id:CabinetPresetId,size:PresetSize={}):FurnitureInput{
  const preset=presetById(id);
  if(!preset)throw new Error('Unknown cabinet preset: '+id);
  const clamp=(v:number|undefined,[min,max]:[number,number],d:number)=>Math.min(max,Math.max(min,v??d));
  const W=clamp(size.widthMm,preset.limits.widthMm,preset.widthMm),H=clamp(size.heightMm,preset.limits.heightMm,preset.heightMm),D=clamp(size.depthMm,preset.limits.depthMm,preset.depthMm);
  const innerW=W-2*T,wall=preset.mounting==='wall';
  const shell=(o:{plinth?:number;handle?:HandleType;overlay?:boolean;back?:'inset'|'none';setback?:number})=>({
    ...base,widthMm:W,heightMm:H,depthMm:D,skirtingHeightMm:o.plinth??0,backPosition:o.back??'inset',
    ...(o.overlay?{doorPosition:'overlay' as const}:{}),compartmentMode:'manual' as const,
    mounting:preset.mounting,...(wall?{elevationMm:clamp(size.elevationMm,[0,2400],preset.elevationMm),wallSubstrate:'unknown' as const,fixingNotes:''}:{}),
    ...(o.setback?{backSetbackMm:o.setback}:{}),...(o.handle?{handleType:o.handle}:{}),
  });
  switch(id){
    case 'tv-unit':{
      const ih=innerHeight(H,0),side=Math.min(500,(innerW-2*T)/3),[a,b,c]=splitWidths(innerW,[side,null,side]);
      const drawerBay=(cid:string,w:number)=>comp(cid,w,0,[sec('drawer','drawer',{external:true,heightMm:ih,drawers:drawers(ih)})]);
      return {...shell({handle:'push',overlay:true,setback:50}),compartments:[drawerBay('left',a),comp('bay',b,0,[sec('open','open')]),drawerBay('right',c)]};
    }
    case 'open-shelf':{
      const widths=splitWidths(innerW,[null,null,null]);
      return {...shell({}),compartments:widths.map((w,i)=>comp('cubby-'+(i+1),w,0,[sec('open','open')]))};
    }
    case 'corner-shelf':{
      const ih=innerHeight(H,PLINTH),shelves=Math.max(1,Math.round((ih+T)/(320+T))-1);
      return {...shell({plinth:PLINTH}),compartments:[comp('shelves',innerW,0,[sec('shelves','shelf',{shelfCount:shelves})])]};
    }
    case 'bookshelf':{
      // Spacing target 300–350 mm; two bays keep 18 mm board spans under about 720 mm.
      const ih=innerHeight(H,PLINTH),shelves=Math.max(1,Math.round((ih+T)/(325+T))-1),bays=innerW>760?2:1;
      return {...shell({plinth:PLINTH}),compartments:splitWidths(innerW,Array(bays).fill(null)).map((w,i)=>comp('bay-'+(i+1),w,0,[sec('shelves','shelf',{shelfCount:shelves})]))};
    }
    case 'partition':{
      const ih=innerHeight(H,PLINTH),shelves=Math.max(1,Math.round((ih+T)/(380+T))-1),bays=Math.max(2,Math.ceil(innerW/600));
      return {...shell({plinth:PLINTH,back:'none'}),compartments:splitWidths(innerW,Array(bays).fill(null)).map((w,i)=>comp('bay-'+(i+1),w,0,[sec('shelves','shelf',{shelfCount:shelves})]))};
    }
    case 'showcase':{
      // Bottom doors to about 850 above the floor, a drawer row, glass doors and glass shelves above.
      const lowH=850-PLINTH-T;
      return {...shell({plinth:PLINTH,overlay:true,handle:'bar'}),compartments:[comp('main',innerW,2,[
        sec('base','shelf',{heightMm:lowH,shelfCount:1}),
        sec('drawer-row','drawer',{external:true,heightMm:150,drawers:drawers(150)}),
        sec('display','shelf',{shelfCount:3,shelfMaterial:'glass',shelfLoad:'light',doorType:'glass-alu'}),
      ])]};
    }
    case 'crockery-unit':{
      const lowH=850-PLINTH-T,[a,b]=splitWidths(innerW,[null,null]);
      const bay=(cid:string,w:number)=>comp(cid,w,2,[
        sec('base','shelf',{heightMm:lowH,shelfCount:1}),
        sec('drawer-row','drawer',{external:true,heightMm:150,drawers:drawers(150)}),
        sec('display','shelf',{shelfCount:3,doorType:'glass-wood'}),
      ]);
      return {...shell({plinth:PLINTH,overlay:true,handle:'bar'}),compartments:[bay('left',a),bay('right',b)]};
    }
    case 'dressing-unit':{
      const ih=innerHeight(H,0),[a,knee,c]=splitWidths(innerW,[300,null,300]);
      const stack=(cid:string,w:number)=>comp(cid,w,0,[sec('drawers','drawer',{external:true,heightMm:ih,drawers:drawers(...fillDrawers(ih,3))})]);
      return {...shell({handle:'knob'}),compartments:[stack('left',a),comp('knee',knee,0,[sec('knee','open'),sec('top-drawer','drawer',{external:true,heightMm:120,drawers:drawers(120)})]),stack('right',c)]};
    }
    case 'study-unit':{
      // Knee space at least 600 wide; usable depth exceeds the 450 minimum at 550 deep.
      const ih=innerHeight(H,0),[knee,pedestal]=splitWidths(innerW,[Math.max(600,innerW-T-450),null]);
      return {...shell({handle:'bar'}),compartments:[comp('knee',knee,0,[sec('knee','open')]),comp('pedestal',pedestal,0,[sec('drawers','drawer',{external:true,heightMm:ih,drawers:drawers(...fillDrawers(ih,3))})])]};
    }
    case 'study-hutch':{
      const bays=innerW>760?2:1;
      return {...shell({}),compartments:splitWidths(innerW,Array(bays).fill(null)).map((w,i)=>comp('bay-'+(i+1),w,0,[sec('shelves','shelf',{shelfCount:1})]))};
    }
    case 'wardrobe-2-door':{
      const [a,b]=splitWidths(innerW,[null,null]);
      return {...shell({plinth:PLINTH,overlay:true,handle:'bar'}),compartments:[
        comp('long-hang',a,1,longHang('long',PLINTH)),
        comp('shelves',b,1,shelvesOverDrawers(3)),
      ]};
    }
    case 'wardrobe-2-door-sliding':{
      // One compartment carries both sliding leaves; the interior is split with nested bays.
      const [a,b]=splitWidths(innerW,[null,null]);
      return {...shell({plinth:PLINTH,handle:'bar'}),compartments:[comp('main',innerW,2,[sec('interior','divider',{children:[
        comp('long-hang',a,0,longHang('long',PLINTH)),
        comp('shelves',b,0,shelvesOverDrawers(3)),
      ]})],{doorKind:'sliding'})]};
    }
    case 'wardrobe-3-door':{
      const ih=innerHeight(H,PLINTH),[a,b,c]=splitWidths(innerW,[null,null,null]);
      return {...shell({plinth:PLINTH,overlay:true,handle:'bar'}),compartments:[
        comp('long-hang',a,1,longHang('long',PLINTH),{hingeSide:'left'}),
        comp('double-hang',b,1,doubleHang(ih,PLINTH),{hingeSide:'right'}),
        comp('shelves',c,1,shelvesOverDrawers(3),{hingeSide:'right'}),
      ]};
    }
    case 'bedside-table':{
      return {...shell({handle:'knob'}),compartments:[comp('main',innerW,0,[sec('niche','open'),sec('drawer','drawer',{external:true,heightMm:150,drawers:drawers(150)})])]};
    }
  }
}
