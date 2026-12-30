/** Named cabinet product presets (plan section 2). Each returns a complete, buildable `FurnitureInput`
 * in the `cabinet` family with a manual compartment tree and ergonomic defaults. Pure module, mm.
 * Ergonomic references: Neufert, Panero/Zelnik. Defaults are proposals, not manufacturing approval.
 */
import {finishDefaults,templateFinish} from './template-finishes.ts';
import type {FurnitureInput} from './families.ts';
import type {CabinetCompartment,CabinetSection,DrawerConfig} from './compartments.ts';
import type {HandleType} from './purchased.ts';

/** Parts of a custom cabinet. They are not in the template library: the Custom cabinet form makes them. */
export type CustomPartId='custom-hanging'|'custom-shelves'|'custom-drawers'|'custom-open'|'custom-wall'|'custom-loft';
export type CabinetPresetId=CustomPartId|'tv-unit'|'open-shelf'|'corner-shelf'|'bookshelf'|'partition'|'showcase'|'crockery-unit'|'dressing-unit'|'study-unit'|'study-hutch'|'wardrobe-2-door'|'wardrobe-2-door-sliding'|'wardrobe-3-door'|'bedside-table'|'kitchen-base-doors'|'kitchen-base-drawers'|'kitchen-sink'|'kitchen-wall'|'kitchen-wall-lift'|'kitchen-wall-glass'|'bookcase-glass-doors'|'tall-pantry'|'tall-appliance-housing'|'tall-fridge-housing'|'wardrobe-3-door-mirror'|'wardrobe-2-door-panelled'|'wardrobe-sliding-open-ends'|'wardrobe-corner-doors'|'wardrobe-corner-open'|'wardrobe-kids-legs'|'dresser-6-drawer'|'chest-2-4-drawer'|'chest-3-drawer'|'dresser-8-drawer'|'vanity-wall-2-drawer'|'vanity-legs-2-drawer'|'sideboard-2-door-legs'|'sideboard-grooved-open'|'sideboard-4-door-2-drawer'|'sideboard-doors-drawers'|'cupboard-2-door'|'cupboard-with-base'|'cupboard-glass-hutch'|'tv-cube-staggered'|'tv-bench-drop-doors'|'tv-bench-open-drawers'|'tv-cube-storage'|'tv-bench-glass-doors'|'pedestal-5-drawer'|'pedestal-file-drawer'|'drawer-unit-castors'|'shoe-cabinet-2-bins'|'shoe-cabinet-3-bins-open'|'shoe-cabinet-4-bins-legs'|'shoe-cabinet-drawer-bins-legs'|'crockery-wall-recess'|'display-tower-glass'|'crockery-wall-loft'|'display-wall-glass'|'display-niche-drawers'|'dressing-mirror-wall'|'wash-display-wall'|'entry-arch'|'kitchen-stepped'|'kitchen-pantry-wall'|'dining-stepped'|'dining-curved'|'study-bridge'|'tv-bridge'|'wardrobe-lit-glass'|'vitrine-framed'|'arched-shop';
export type PresetRoom='drawing'|'dining'|'bedroom'|'study'|'kitchen'|'bathroom'|'hall';
export type CabinetPreset={id:CabinetPresetId;label:string;rooms:PresetRoom[];description:string;
  /** Default overall size. */
  widthMm:number;heightMm:number;depthMm:number;
  mounting:'floor'|'wall';elevationMm:number;
  /** Proposed editable range for the size fields; presets rebuild their trees inside it. */
  limits:{widthMm:[number,number];heightMm:[number,number];depthMm:[number,number]}};
export type PresetSize=Partial<{widthMm:number;heightMm:number;depthMm:number;elevationMm:number}>;

export const T=18;
const base={bodyThicknessMm:T,backThicknessMm:6,doorThicknessMm:18,shelfCount:0,doorCount:0,skirtingHeightMm:0,shelfSideClearanceMm:2,doorGapMm:2,plinthSetbackMm:40,backPosition:'inset',stockWidthMm:1219,stockHeightMm:2438,stockMarginMm:10,grainAxis:'none'} as const;
import {ROD_HEIGHT_MM} from './construction-rules.ts';
export {ROD_HEIGHT_MM};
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
  {id:'tv-unit',label:'TV unit (floating)',rooms:['drawing'],description:'Two floating push-to-open drawers flank a lit media bay with a cable outlet and 50 mm service void.',widthMm:1800,heightMm:400,depthMm:400,mounting:'wall',elevationMm:250,limits:{widthMm:[1200,2400],heightMm:[300,600],depthMm:[350,500]}},
  {id:'open-shelf',label:'Open shelf',rooms:['drawing','bedroom','study'],description:'Wall-hung open box shelf with three cubbies.',widthMm:1200,heightMm:400,depthMm:250,mounting:'wall',elevationMm:1500,limits:{widthMm:[600,2400],heightMm:[250,900],depthMm:[200,350]}},
  {id:'corner-shelf',label:'Corner shelf',rooms:['drawing'],description:'A tall, narrow cabinet with open shelves and integrated lighting for a room corner.',widthMm:450,heightMm:1800,depthMm:300,mounting:'floor',elevationMm:0,limits:{widthMm:[300,600],heightMm:[1200,2100],depthMm:[250,400]}},
  {id:'bookshelf',label:'Bookshelf',rooms:['drawing','study'],description:'Open, top-lit bookcase with two bays and approximately 300–350 mm between shelves.',widthMm:900,heightMm:2100,depthMm:300,mounting:'floor',elevationMm:0,limits:{widthMm:[600,1800],heightMm:[1200,2400],depthMm:[250,400]}},
  {id:'partition',label:'Partition',rooms:['drawing','dining'],description:'Room-divider shelving with no back, open from both sides.',widthMm:1200,heightMm:2100,depthMm:350,mounting:'floor',elevationMm:0,limits:{widthMm:[900,2400],heightMm:[1500,2400],depthMm:[300,450]}},
  {id:'showcase',label:'Showcase / dinner wagon',rooms:['drawing','dining'],description:'A lit glass display with aluminium frames, a drawer row and closed storage below.',widthMm:900,heightMm:1950,depthMm:400,mounting:'floor',elevationMm:0,limits:{widthMm:[700,1000],heightMm:[1600,2200],depthMm:[350,450]}},
  {id:'crockery-unit',label:'Crockery unit',rooms:['dining'],description:'Timber-framed glass doors, lit shelves and drawers above a closed base.',widthMm:1200,heightMm:2100,depthMm:450,mounting:'floor',elevationMm:0,limits:{widthMm:[900,1800],heightMm:[1800,2400],depthMm:[400,500]}},
  {id:'dressing-unit',label:'Dressing unit',rooms:['bedroom'],description:'750 high dressing table: drawer stacks either side of a knee space with a shallow top drawer. Mirror is not modelled yet.',widthMm:1200,heightMm:750,depthMm:450,mounting:'floor',elevationMm:0,limits:{widthMm:[1000,1500],heightMm:[750,900],depthMm:[400,500]}},
  {id:'study-unit',label:'Study unit',rooms:['study','bedroom'],description:'A 750 mm desk with a cable outlet, clear knee space and three side drawers.',widthMm:1200,heightMm:750,depthMm:550,mounting:'floor',elevationMm:0,limits:{widthMm:[1000,1800],heightMm:[720,760],depthMm:[500,650]}},
  {id:'study-hutch',label:'Study shelves (above desk)',rooms:['study','bedroom'],description:'Wall-hung open shelves above a desk, bottom 450 above the desk top.',widthMm:1200,heightMm:600,depthMm:300,mounting:'wall',elevationMm:1200,limits:{widthMm:[600,1800],heightMm:[400,900],depthMm:[250,350]}},
  {id:'wardrobe-2-door',label:'Wardrobe – 2 doors',rooms:['bedroom'],description:'Illuminated hanging space with a top shelf, folded storage and two concealed drawers.',widthMm:1000,heightMm:2100,depthMm:600,mounting:'floor',elevationMm:0,limits:{widthMm:[900,1200],heightMm:[2000,2400],depthMm:[550,650]}},
  {id:'wardrobe-2-door-sliding',label:'Wardrobe – 2 sliding doors',rooms:['bedroom'],description:'Two overlapping sliding leaves over a long hang and a shelves-and-drawers bay; 600 deep.',widthMm:1200,heightMm:2100,depthMm:600,mounting:'floor',elevationMm:0,limits:{widthMm:[1000,1800],heightMm:[2000,2400],depthMm:[550,650]}},
  {id:'wardrobe-3-door',label:'Wardrobe – 3 doors',rooms:['bedroom'],description:'Two plain doors and one fluted door conceal single and double hanging rails, shelves and drawers.',widthMm:1500,heightMm:2100,depthMm:600,mounting:'floor',elevationMm:0,limits:{widthMm:[1350,1800],heightMm:[2100,2400],depthMm:[550,650]}},
  // Reference study B1-B2 (docs/reference-study/tracker.md): kitchen base, sink and wall units, glazed bookcase.
  {id:'kitchen-base-doors',label:'Kitchen base – doors',rooms:['kitchen'],description:'Shaker fronts, an adjustable shelf and top rails for a worktop above a 100 mm plinth.',widthMm:600,heightMm:870,depthMm:560,mounting:'floor',elevationMm:0,limits:{widthMm:[300,1200],heightMm:[750,900],depthMm:[500,600]}},
  {id:'kitchen-base-drawers',label:'Kitchen base – drawers',rooms:['kitchen'],description:'Base unit with a shallow top drawer over two deep pan drawers, top rails, 100 plinth.',widthMm:600,heightMm:870,depthMm:560,mounting:'floor',elevationMm:0,limits:{widthMm:[400,1000],heightMm:[750,900],depthMm:[500,600]}},
  {id:'kitchen-sink',label:'Kitchen sink unit',rooms:['kitchen'],description:'Sink base: open back for pipes, top rails under the worktop and sink, two doors, no shelf.',widthMm:800,heightMm:870,depthMm:560,mounting:'floor',elevationMm:0,limits:{widthMm:[600,1200],heightMm:[750,900],depthMm:[500,600]}},
  {id:'kitchen-wall',label:'Kitchen wall unit',rooms:['kitchen'],description:'A 350 mm deep wall cabinet with shaker doors and two adjustable shelves.',widthMm:600,heightMm:720,depthMm:350,mounting:'wall',elevationMm:1450,limits:{widthMm:[300,1200],heightMm:[400,1000],depthMm:[300,400]}},
  {id:'kitchen-wall-lift',label:'Kitchen wall unit – lift-up',rooms:['kitchen'],description:'Shallow wall unit with one lift-up flap on a stay, push to open.',widthMm:800,heightMm:400,depthMm:350,mounting:'wall',elevationMm:1770,limits:{widthMm:[400,1200],heightMm:[300,600],depthMm:[300,400]}},
  {id:'kitchen-wall-glass',label:'Kitchen wall unit – glass',rooms:['kitchen','dining'],description:'Wall unit with timber-framed glass doors and adjustable glass shelves.',widthMm:800,heightMm:720,depthMm:350,mounting:'wall',elevationMm:1450,limits:{widthMm:[400,1200],heightMm:[400,1000],depthMm:[300,400]}},
  {id:'bookcase-glass-doors',label:'Bookcase – glass doors',rooms:['drawing','study'],description:'Tall bookcase with two stacked pairs of timber-framed glass doors meeting over a fixed shelf.',widthMm:800,heightMm:2020,depthMm:300,mounting:'floor',elevationMm:0,limits:{widthMm:[400,1000],heightMm:[1600,2300],depthMm:[280,400]}},
  // Reference study B3: tall kitchen units.
  {id:'tall-pantry',label:'Tall pantry',rooms:['kitchen'],description:'Floor-to-ceiling larder: doors over adjustable shelves and three external drawers below; 600 deep.',widthMm:600,heightMm:2280,depthMm:600,mounting:'floor',elevationMm:0,limits:{widthMm:[400,1000],heightMm:[2000,2400],depthMm:[550,650]}},
  {id:'tall-appliance-housing',label:'Tall oven / microwave housing',rooms:['kitchen'],description:'Drawers below, an open niche for a compact oven or combi microwave at eye level, doors above.',widthMm:600,heightMm:2280,depthMm:600,mounting:'floor',elevationMm:0,limits:{widthMm:[600,650],heightMm:[2000,2400],depthMm:[580,650]}},
  {id:'tall-fridge-housing',label:'Tall fridge housing',rooms:['kitchen'],description:'Housing for an integrated 1770 fridge-freezer behind a full-height door, with a storage door above and a plinth vent.',widthMm:600,heightMm:2280,depthMm:600,mounting:'floor',elevationMm:0,limits:{widthMm:[600,650],heightMm:[2100,2400],depthMm:[580,650]}},
  // Reference study B4: wardrobes.
  {id:'wardrobe-3-door-mirror',label:'Wardrobe – 3 doors, mirror',rooms:['bedroom'],description:'Shaker doors either side of a full-height mirror door; long hang, shelves and a hanging bay.',widthMm:1170,heightMm:1900,depthMm:550,mounting:'floor',elevationMm:0,limits:{widthMm:[1050,1500],heightMm:[1900,2400],depthMm:[500,650]}},
  {id:'wardrobe-2-door-panelled',label:'Wardrobe – 2 panelled doors',rooms:['bedroom'],description:'Classic two-door wardrobe with two-panel shaker doors and knobs over a long hang and top shelf.',widthMm:900,heightMm:2000,depthMm:580,mounting:'floor',elevationMm:0,limits:{widthMm:[800,1200],heightMm:[1900,2400],depthMm:[550,650]}},
  {id:'wardrobe-sliding-open-ends',label:'Wardrobe – sliding, open ends',rooms:['bedroom'],description:'Two banded sliding doors over a hanging bay, with open shelf bays at both ends.',widthMm:2000,heightMm:2360,depthMm:660,mounting:'floor',elevationMm:0,limits:{widthMm:[1800,2600],heightMm:[2000,2400],depthMm:[600,700]}},
  // Reference study B5: L corner wardrobes and a children's wardrobe on legs.
  {id:'wardrobe-corner-doors',label:'Corner wardrobe – L, doors',rooms:['bedroom'],description:'L-shaped corner unit: open corner hanging, shelves and hanging in the return, panelled doors on both faces.',widthMm:1600,heightMm:2010,depthMm:580,mounting:'floor',elevationMm:0,limits:{widthMm:[1400,1900],heightMm:[1900,2400],depthMm:[550,620]}},
  {id:'wardrobe-corner-open',label:'Corner wardrobe – L, open',rooms:['bedroom'],description:'Open L-shaped walk-in run: corner hanging, a shelf tower, internal drawers and long hang.',widthMm:1900,heightMm:2010,depthMm:580,mounting:'floor',elevationMm:0,limits:{widthMm:[1700,2200],heightMm:[1900,2400],depthMm:[550,620]}},
  {id:'wardrobe-kids-legs',label:"Children's wardrobe – on legs",rooms:['bedroom'],description:'Small two-door wardrobe on timber legs, panelled doors over a low hanging rail, drawer below.',widthMm:800,heightMm:1710,depthMm:550,mounting:'floor',elevationMm:0,limits:{widthMm:[700,1000],heightMm:[1500,1900],depthMm:[500,600]}},
  // Reference study B6: dressers and bathroom vanities.
  {id:'dresser-6-drawer',label:'Dresser – 6 drawers',rooms:['bedroom'],description:'Low chest with two columns of three handle-less drawers on a recessed plinth.',widthMm:1400,heightMm:750,depthMm:480,mounting:'floor',elevationMm:0,limits:{widthMm:[1000,1800],heightMm:[650,900],depthMm:[400,550]}},
  {id:'chest-2-4-drawer',label:'Chest – 2 + 4 drawers',rooms:['bedroom'],description:'Tall chest: two small drawers over four full-width drawers.',widthMm:800,heightMm:1300,depthMm:480,mounting:'floor',elevationMm:0,limits:{widthMm:[600,1000],heightMm:[1100,1500],depthMm:[400,550]}},
  {id:'chest-3-drawer',label:'Chest – 3 drawers',rooms:['bedroom'],description:'Three deep drawers under a slightly overhanging top.',widthMm:800,heightMm:750,depthMm:480,mounting:'floor',elevationMm:0,limits:{widthMm:[500,1000],heightMm:[600,900],depthMm:[400,550]}},
  {id:'dresser-8-drawer',label:'Dresser – 8 drawers on legs',rooms:['bedroom'],description:'Classic dresser on timber legs: four small drawers over four large ones, knobs, overhanging top.',widthMm:1600,heightMm:960,depthMm:500,mounting:'floor',elevationMm:0,limits:{widthMm:[1200,1800],heightMm:[850,1100],depthMm:[450,550]}},
  {id:'vanity-wall-2-drawer',label:'Vanity – wall-hung, 2 drawers',rooms:['bathroom'],description:'Wall-hung vanity with two handle-less drawers under a ceramic basin; the top drawer clears the waste trap.',widthMm:800,heightMm:600,depthMm:480,mounting:'wall',elevationMm:150,limits:{widthMm:[600,1200],heightMm:[500,700],depthMm:[480,550]}},
  {id:'vanity-legs-2-drawer',label:'Vanity – on legs, 2 drawers',rooms:['bathroom'],description:'Floor vanity on timber legs with an open rail top, two drawers with knobs and a basin.',widthMm:800,heightMm:800,depthMm:480,mounting:'floor',elevationMm:0,limits:{widthMm:[600,1200],heightMm:[750,850],depthMm:[480,550]}},
  // Reference study B7: sideboards and storage cupboards.
  {id:'sideboard-2-door-legs',label:'Sideboard – 2 doors on legs',rooms:['dining','drawing'],description:'Low push-to-open sideboard on steel legs, one shelf behind two doors.',widthMm:1200,heightMm:740,depthMm:420,mounting:'floor',elevationMm:0,limits:{widthMm:[800,1400],heightMm:[600,900],depthMm:[350,500]}},
  {id:'sideboard-grooved-open',label:'Sideboard – grooved doors, drawer, open shelves',rooms:['dining','drawing'],description:'Grooved two-door cupboard beside a drawer over open shelves, under an overhanging top.',widthMm:1200,heightMm:900,depthMm:400,mounting:'floor',elevationMm:0,limits:{widthMm:[1000,1600],heightMm:[800,1000],depthMm:[350,500]}},
  {id:'sideboard-4-door-2-drawer',label:'Sideboard – 4 doors, 2 drawers',rooms:['dining'],description:'Two drawers over four doors on a recessed plinth, handle-less grip profiles.',widthMm:1400,heightMm:760,depthMm:450,mounting:'floor',elevationMm:0,limits:{widthMm:[1200,1800],heightMm:[700,900],depthMm:[400,550]}},
  {id:'sideboard-doors-drawers',label:'Sideboard – doors and drawers on legs',rooms:['dining','drawing'],description:'Three-bay sideboard on legs: a door either side of a small and a large drawer.',widthMm:1800,heightMm:740,depthMm:420,mounting:'floor',elevationMm:0,limits:{widthMm:[1500,2100],heightMm:[650,900],depthMm:[400,500]}},
  {id:'cupboard-2-door',label:'Cupboard – 2 panelled doors',rooms:['drawing','study'],description:'Storage cupboard with two-panel doors, bar handles and two shelves.',widthMm:780,heightMm:950,depthMm:410,mounting:'floor',elevationMm:0,limits:{widthMm:[600,1000],heightMm:[800,1200],depthMm:[350,500]}},
  {id:'cupboard-with-base',label:'Cupboard – on a base',rooms:['drawing','dining'],description:'Shaker-door cupboard on a flush base plinth under an overhanging top, with knobs.',widthMm:810,heightMm:890,depthMm:470,mounting:'floor',elevationMm:0,limits:{widthMm:[600,1000],heightMm:[800,1000],depthMm:[400,550]}},
  {id:'cupboard-glass-hutch',label:'Cupboard – glass hutch over doors',rooms:['dining','drawing'],description:'Tall cabinet: glazed doors with glazing bars over shelves, solid shaker doors below, on a base.',widthMm:810,heightMm:2120,depthMm:470,mounting:'floor',elevationMm:0,limits:{widthMm:[600,1000],heightMm:[1800,2300],depthMm:[400,550]}},
  // Reference study B8: TV consoles and TV storage.
  {id:'tv-cube-staggered',label:'TV unit – staggered cubbies',rooms:['drawing'],description:'Open TV unit: two wide bays over four cubbies, no back, standing on the floor.',widthMm:1470,heightMm:600,depthMm:390,mounting:'floor',elevationMm:0,limits:{widthMm:[1100,1800],heightMm:[500,750],depthMm:[350,450]}},
  {id:'tv-bench-drop-doors',label:'TV bench – wall-hung, drop-down doors',rooms:['drawing'],description:'Wall-hung TV bench: three push-to-open drop-down flaps, a cable outlet behind each bay.',widthMm:1800,heightMm:380,depthMm:420,mounting:'wall',elevationMm:250,limits:{widthMm:[1200,2400],heightMm:[300,500],depthMm:[350,500]}},
  {id:'tv-bench-open-drawers',label:'TV bench – open shelf over drawers',rooms:['drawing'],description:'Three bays, each an open shelf over a drawer, on a recessed plinth with cable outlets.',widthMm:1800,heightMm:530,depthMm:410,mounting:'floor',elevationMm:0,limits:{widthMm:[1200,2100],heightMm:[450,650],depthMm:[380,500]}},
  {id:'tv-cube-storage',label:'TV unit – cubbies with doors and drawers',rooms:['drawing'],description:'Open bays over four cubbies: inset doors at the ends and two drawers in each middle cubby.',widthMm:1470,heightMm:600,depthMm:390,mounting:'floor',elevationMm:0,limits:{widthMm:[1100,1800],heightMm:[550,750],depthMm:[350,450]}},
  {id:'tv-bench-glass-doors',label:'TV bench – glazed doors on a base',rooms:['drawing'],description:'Low TV bench with timber-framed glass doors, a shelf behind, a flush base and an overhanging top.',widthMm:1600,heightMm:630,depthMm:470,mounting:'floor',elevationMm:0,limits:{widthMm:[1200,2000],heightMm:[550,750],depthMm:[400,550]}},
  // Reference study B9: office drawer units and shoe cabinets.
  {id:'pedestal-5-drawer',label:'Drawer pedestal – 5 drawers',rooms:['study'],description:'Narrow under-desk pedestal with five drawers and grip-profile fronts.',widthMm:360,heightMm:700,depthMm:580,mounting:'floor',elevationMm:0,limits:{widthMm:[300,500],heightMm:[650,760],depthMm:[450,600]}},
  {id:'pedestal-file-drawer',label:'Drawer pedestal – file drawer',rooms:['study'],description:'Under-desk pedestal: two small drawers over a deep drawer for suspension files.',widthMm:360,heightMm:700,depthMm:580,mounting:'floor',elevationMm:0,limits:{widthMm:[340,500],heightMm:[650,760],depthMm:[450,600]}},
  {id:'drawer-unit-castors',label:'Drawer unit – on castors',rooms:['study'],description:'Wide mobile drawer unit: five shallow drawers on castors, the front pair braked.',widthMm:670,heightMm:660,depthMm:480,mounting:'floor',elevationMm:0,limits:{widthMm:[400,800],heightMm:[600,750],depthMm:[400,550]}},
  {id:'shoe-cabinet-2-bins',label:'Shoe cabinet – 2 tilt-out bins',rooms:['hall'],description:'Shallow shoe cabinet with two tilt-out bins, push to open. Fix it to the wall.',widthMm:490,heightMm:930,depthMm:280,mounting:'floor',elevationMm:0,limits:{widthMm:[450,900],heightMm:[700,1000],depthMm:[200,350]}},
  {id:'shoe-cabinet-3-bins-open',label:'Shoe cabinet – 3 bins, open top',rooms:['hall'],description:'Three shaker tilt-out bins with knobs under an open shelf for keys.',widthMm:610,heightMm:1300,depthMm:300,mounting:'floor',elevationMm:0,limits:{widthMm:[450,900],heightMm:[1100,1450],depthMm:[220,350]}},
  {id:'shoe-cabinet-4-bins-legs',label:'Shoe cabinet – 4 bins on legs',rooms:['hall'],description:'Two columns of tilt-out bins with grip profiles on timber legs.',widthMm:790,heightMm:900,depthMm:290,mounting:'floor',elevationMm:0,limits:{widthMm:[700,1100],heightMm:[800,1000],depthMm:[220,350]}},
  {id:'shoe-cabinet-drawer-bins-legs',label:'Shoe cabinet – drawer over 2 bins on legs',rooms:['hall'],description:'A shallow drawer over two wide tilt-out bins on tapered legs, with knobs.',widthMm:890,heightMm:1270,depthMm:300,mounting:'floor',elevationMm:0,limits:{widthMm:[600,1000],heightMm:[1000,1300],depthMm:[300,350]}},
  // Reference study B10 (own renders): built-in crockery walls.
  {id:'crockery-wall-recess',label:'Crockery wall – counter, lit recess, glass uppers',rooms:['dining','kitchen'],description:'Floor-to-high built-in: drawers and doors under a counter, an open lit recess, lit aluminium-framed glass doors above.',widthMm:1800,heightMm:2350,depthMm:450,mounting:'floor',elevationMm:0,limits:{widthMm:[1200,2400],heightMm:[2100,2600],depthMm:[400,600]}},
  // Reference study B11. Separate front spans share one carcass depth.
  {id:'crockery-wall-loft',label:'Crockery wall with overhead cupboards',rooms:['dining','kitchen'],description:'Four centre drawers between door bases, a lit recess, glazed display doors and solid cupboards above.',widthMm:1650,heightMm:2400,depthMm:450,mounting:'floor',elevationMm:0,limits:{widthMm:[1200,1750],heightMm:[2250,2500],depthMm:[400,600]}},
  {id:'display-wall-glass',label:'Four-door illuminated showcase',rooms:['dining','drawing'],description:'Four full-height glass doors with individually lit fixed shelves.',widthMm:1600,heightMm:2150,depthMm:400,mounting:'floor',elevationMm:0,limits:{widthMm:[1200,2200],heightMm:[1800,2400],depthMm:[300,500]}},
  {id:'display-niche-drawers',label:'Lit open shelves with two drawers',rooms:['dining','drawing','study'],description:'A narrow open display with lighting in each niche and two push-to-open drawers below.',widthMm:450,heightMm:2100,depthMm:400,mounting:'floor',elevationMm:0,limits:{widthMm:[350,600],heightMm:[1800,2400],depthMm:[350,500]}},
  {id:'display-tower-glass',label:'Display tower – glass door, lit',rooms:['dining','drawing'],description:'Narrow full-height display: one aluminium-framed glass door, glass shelves and an LED strip.',widthMm:450,heightMm:2100,depthMm:400,mounting:'floor',elevationMm:0,limits:{widthMm:[350,600],heightMm:[1800,2400],depthMm:[300,500]}},
  // Studio references B12-B22. Overall dimensions include towers and trim.
  {id:'dressing-mirror-wall',label:'Mirror dressing wall',rooms:['bedroom','bathroom'],description:'Floating drawers, a mirror backing, lit tower and overhead storage.',widthMm:1300,heightMm:2200,depthMm:460,mounting:'floor',elevationMm:0,limits:{widthMm:[1050,1550],heightMm:[2000,2400],depthMm:[400,550]}},
  {id:'wash-display-wall',label:'Wash wall with twin displays',rooms:['dining','bathroom'],description:'A mirrored counter with storage and lit glass cases on both sides.',widthMm:1650,heightMm:2300,depthMm:500,mounting:'floor',elevationMm:0,limits:{widthMm:[1400,1850],heightMm:[2050,2400],depthMm:[440,600]}},
  {id:'entry-arch',label:'Arched entry display',rooms:['hall','drawing'],description:'Open shelving with an arched surround and warm lighting.',widthMm:520,heightMm:2100,depthMm:350,mounting:'floor',elevationMm:0,limits:{widthMm:[350,680],heightMm:[1800,2400],depthMm:[300,500]}},
  {id:'kitchen-stepped',label:'Kitchen with shallow wall units',rooms:['kitchen','dining'],description:'A stone worktop, open splash zone and six upper doors above a drawer bank.',widthMm:2100,heightMm:2400,depthMm:580,mounting:'floor',elevationMm:0,limits:{widthMm:[1600,2400],heightMm:[2150,2600],depthMm:[500,650]}},
  {id:'kitchen-pantry-wall',label:'Kitchen with a tall pantry',rooms:['kitchen'],description:'An open pantry beside a stepped kitchen with glazed end cupboards.',widthMm:2400,heightMm:2350,depthMm:600,mounting:'floor',elevationMm:0,limits:{widthMm:[2000,2750],heightMm:[2150,2400],depthMm:[520,650]}},
  {id:'dining-stepped',label:'Dining wall with four glazed uppers',rooms:['dining','kitchen'],description:'Continuous counter, lit mirrored recess, centre drawers and loft doors.',widthMm:1800,heightMm:2350,depthMm:550,mounting:'floor',elevationMm:0,limits:{widthMm:[1400,2100],heightMm:[2150,2600],depthMm:[450,650]}},
  {id:'dining-curved',label:'Dining wall with rounded end shelves',rooms:['dining','drawing'],description:'Glazed tower, four wall cabinets, stone counter and a curved open end.',widthMm:2500,heightMm:2300,depthMm:550,mounting:'floor',elevationMm:0,limits:{widthMm:[2200,2850],heightMm:[2100,2400],depthMm:[450,600]}},
  {id:'study-bridge',label:'Floating desk with book tower',rooms:['study','bedroom'],description:'Two shallow drawers over a clear knee space with overhead doors and a book tower.',widthMm:1550,heightMm:2200,depthMm:580,mounting:'floor',elevationMm:0,limits:{widthMm:[1300,1750],heightMm:[1950,2400],depthMm:[480,650]}},
  {id:'tv-bridge',label:'Media wall with overhead bridge',rooms:['drawing','bedroom'],description:'A floating media bench with cable outlets, side displays and upper cupboards.',widthMm:2600,heightMm:2250,depthMm:460,mounting:'floor',elevationMm:0,limits:{widthMm:[2200,3050],heightMm:[2100,2400],depthMm:[400,550]}},
  {id:'wardrobe-lit-glass',label:'Wardrobe with illuminated hanging bays',rooms:['bedroom'],description:'Glazed central hanging bays flanked by solid doors, with a stepped crown.',widthMm:2100,heightMm:2300,depthMm:600,mounting:'floor',elevationMm:0,limits:{widthMm:[1600,2350],heightMm:[2050,2400],depthMm:[560,650]}},
  {id:'vitrine-framed',label:'Glass-sided display cabinet',rooms:['drawing','dining'],description:'Framed glass sides, glass shelves, a glazed door and a moulded cornice.',widthMm:520,heightMm:1950,depthMm:400,mounting:'floor',elevationMm:0,limits:{widthMm:[400,590],heightMm:[1600,2400],depthMm:[320,500]}},
  {id:'arched-shop',label:'Arched display wall',rooms:['drawing','dining'],description:'A display with lit shelf bays, two arched end towers and a stepped crown.',widthMm:1450,heightMm:2120,depthMm:400,mounting:'floor',elevationMm:0,limits:{widthMm:[1250,1550],heightMm:[1850,2400],depthMm:[350,500]}},
  {id:'bedside-table',label:'Bedside table',rooms:['bedroom'],description:'A single drawer above an illuminated open niche.',widthMm:450,heightMm:500,depthMm:400,mounting:'floor',elevationMm:0,limits:{widthMm:[400,600],heightMm:[450,650],depthMm:[350,450]}},
];

const customPart=(id:CustomPartId,label:string,description:string,heightMm:[number,number],depthMm:[number,number],mounting:'floor'|'wall'='floor'):CabinetPreset=>({id,label,rooms:[],description,widthMm:800,heightMm:mounting==='wall'?700:2100,depthMm:mounting==='wall'?350:600,mounting,elevationMm:mounting==='wall'?1500:0,limits:{widthMm:[300,1200],heightMm,depthMm}});
export const CUSTOM_PARTS:(CabinetPreset&{id:CustomPartId})[]=[
  customPart('custom-hanging','Custom part – hanging','A clothes rail with a shelf above it, behind doors.',[2000,2400],[550,650]),
  customPart('custom-shelves','Custom part – shelves','Shelves behind doors.',[400,2400],[250,650]),
  customPart('custom-drawers','Custom part – shelves and drawers','Two drawers with shelves above them, behind doors.',[900,2400],[350,650]),
  customPart('custom-open','Custom part – open shelves','Shelves without doors.',[400,2400],[250,650]),
  customPart('custom-wall','Custom part – wall cabinet','A wall-hung cabinet with shelves behind doors. Also used above tall parts, up to the ceiling.',[250,1200],[200,650],'wall'),
  customPart('custom-loft','Custom part – loft','A separate body without shelves that stands on a tall part, for bags and bedding.',[250,1200],[200,650],'wall'),
] as (CabinetPreset&{id:CustomPartId})[];

export const presetById=(id:string):CabinetPreset|undefined=>CABINET_PRESETS.find(p=>p.id===id)??CUSTOM_PARTS.find(p=>p.id===id);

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
  const shell=(o:{plinth?:number;handle?:HandleType;overlay?:boolean;back?:'inset'|'none';setback?:number;rails?:boolean})=>({
    ...base,materialDefaults:finishDefaults(templateFinish(id)),widthMm:W,heightMm:H,depthMm:D,skirtingHeightMm:o.plinth??0,backPosition:o.back??'inset',
    ...(o.overlay?{doorPosition:'overlay' as const}:{}),compartmentMode:'manual' as const,
    mounting:preset.mounting,...(wall?{elevationMm:clamp(size.elevationMm,[0,2400],preset.elevationMm),wallSubstrate:'unknown' as const,fixingNotes:''}:{}),
    ...(o.setback?{backSetbackMm:o.setback}:{}),...(o.handle?{handleType:o.handle}:{}),...(o.rails?{topStyle:'rails' as const}:{}),
  });
  const KICK=100,leaves=W>=600?2:1;
  switch(id){
    case 'tv-unit':{
      const ih=innerHeight(H,0),side=Math.min(500,(innerW-2*T)/3),[a,b,c]=splitWidths(innerW,[side,null,side]);
      const drawerBay=(cid:string,w:number)=>comp(cid,w,0,[sec('drawer','drawer',{external:true,heightMm:ih,drawers:drawers(ih)})]);
      return {...shell({handle:'push',overlay:true,setback:50}),compartments:[drawerBay('left',a),comp('bay',b,0,[sec('open','open',{lit:true})],{cableOutlet:true}),drawerBay('right',c)]};
    }
    case 'open-shelf':{
      const widths=splitWidths(innerW,[null,null,null]);
      return {...shell({}),compartments:widths.map((w,i)=>comp('cubby-'+(i+1),w,0,[sec('open','open')]))};
    }
    case 'corner-shelf':{
      const ih=innerHeight(H,PLINTH),shelves=Math.max(1,Math.round((ih+T)/(320+T))-1);
      return {...shell({plinth:PLINTH}),compartments:[comp('shelves',innerW,0,[sec('shelves','shelf',{shelfCount:shelves,lit:true,litShelves:true})])]};
    }
    case 'bookshelf':{
      // Spacing target 300–350 mm; two bays keep 18 mm board spans under about 720 mm.
      const ih=innerHeight(H,PLINTH),shelves=Math.max(1,Math.round((ih+T)/(325+T))-1),bays=innerW>760?2:1;
      return {...shell({plinth:PLINTH}),compartments:splitWidths(innerW,Array(bays).fill(null)).map((w,i)=>comp('bay-'+(i+1),w,0,[sec('shelves','shelf',{shelfCount:shelves,lit:true})]))};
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
        sec('display','shelf',{shelfCount:3,shelfMaterial:'glass',shelfLoad:'light',lit:true,doorType:'glass-alu'}),
      ])]};
    }
    case 'crockery-unit':{
      const lowH=850-PLINTH-T,[a,b]=splitWidths(innerW,[null,null]);
      const bay=(cid:string,w:number)=>comp(cid,w,2,[
        sec('base','shelf',{heightMm:lowH,shelfCount:1}),
        sec('drawer-row','drawer',{external:true,heightMm:150,drawers:drawers(150)}),
        sec('display','shelf',{shelfCount:3,lit:true,litShelves:true,doorType:'glass-wood'}),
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
      return {...shell({handle:'bar'}),compartments:[comp('knee',knee,0,[sec('knee','open')],{cableOutlet:true}),comp('pedestal',pedestal,0,[sec('drawers','drawer',{external:true,heightMm:ih,drawers:drawers(...fillDrawers(ih,3))})])]};
    }
    case 'study-hutch':{
      const bays=innerW>760?2:1;
      return {...shell({}),compartments:splitWidths(innerW,Array(bays).fill(null)).map((w,i)=>comp('bay-'+(i+1),w,0,[sec('shelves','shelf',{shelfCount:1})]))};
    }
    case 'wardrobe-2-door':{
      const [a,b]=splitWidths(innerW,[null,null]);
      return {...shell({plinth:PLINTH,overlay:true,handle:'bar'}),compartments:[
        comp('long-hang',a,1,longHang('long',PLINTH).map(section=>section.type==='hanging'?{...section,lit:true as const}:section)),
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
        comp('shelves',c,1,shelvesOverDrawers(3),{hingeSide:'right',doorType:'grooved'}),
      ]};
    }
    case 'kitchen-base-doors':
      return {...shell({plinth:KICK,overlay:true,handle:'bar',rails:true}),compartments:[comp('main',innerW,leaves,[sec('shelves','shelf',{shelfCount:1,shelfMode:'adjustable'})],{doorType:'shaker'})]};
    case 'kitchen-base-drawers':{
      // Shallow cutlery drawer over two equal pan drawers, filling the clear height exactly.
      const ih=innerHeight(H,KICK),top=150,pan=(ih-top-2*T)/2;
      return {...shell({plinth:KICK,overlay:true,handle:'bar',rails:true}),compartments:[comp('main',innerW,0,[sec('drawers','drawer',{external:true,heightMm:ih,drawers:drawers(pan,pan,top)})])]};
    }
    case 'kitchen-sink':
      return {...shell({plinth:KICK,overlay:true,handle:'bar',rails:true,back:'none'}),compartments:[comp('main',innerW,leaves,[sec('sink','open')])]};
    case 'kitchen-wall':
      return {...shell({overlay:true,handle:'bar'}),compartments:[comp('main',innerW,leaves,[sec('shelves','shelf',{shelfCount:2,shelfMode:'adjustable'})],{doorType:'shaker'})]};
    case 'kitchen-wall-lift':
      return {...shell({overlay:true,handle:'push'}),compartments:[comp('main',innerW,1,[sec('shelf','shelf',{shelfCount:1,shelfMode:'adjustable'})],{doorKind:'lift-up'})]};
    case 'kitchen-wall-glass':
      return {...shell({overlay:true,handle:'bar'}),compartments:[comp('main',innerW,leaves,[sec('shelves','shelf',{shelfCount:2,lit:true,shelfMode:'adjustable',shelfMaterial:'glass',shelfLoad:'light'})],{doorType:'glass-wood'})]};
    case 'bookcase-glass-doors':{
      const lowH=Math.round((innerHeight(H,PLINTH)-T)*.4),shelves=(h:number)=>Math.max(1,Math.round((h+T)/(330+T))-1),highH=innerHeight(H,PLINTH)-lowH-T;
      return {...shell({plinth:PLINTH,overlay:true,handle:'knob'}),compartments:[comp('main',innerW,leaves,[
        sec('low','shelf',{heightMm:lowH,shelfCount:shelves(lowH),shelfMode:'adjustable',shelfLoad:'books'}),
        sec('high','shelf',{lit:true,shelfCount:shelves(highH),shelfMode:'adjustable',shelfLoad:'books',doorBreak:true}),
      ],{doorType:'glass-wood'})]};
    }
    case 'tall-pantry':{
      const drawerH=600;
      return {...shell({plinth:KICK,overlay:true,handle:'bar'}),compartments:[comp('main',innerW,leaves,[
        sec('drawers','drawer',{external:true,heightMm:drawerH,drawers:drawers(...fillDrawers(drawerH,3))}),
        sec('larder','shelf',{shelfCount:5,lit:true,shelfMode:'adjustable'}),
      ])]};
    }
    case 'tall-appliance-housing':{
      // Niche floor about 900 above the floor puts the oven door at a comfortable height.
      const drawerH=900-KICK-2*T,niche=460;
      return {...shell({plinth:KICK,overlay:true,handle:'bar'}),compartments:[comp('main',innerW,2,[
        sec('drawers','drawer',{external:true,heightMm:drawerH,drawers:drawers(...fillDrawers(drawerH,3))}),
        sec('oven','open',{heightMm:niche,openFront:true,appliance:'compact-oven'}),
        sec('top','shelf',{shelfCount:2,shelfMode:'adjustable'}),
      ])]};
    }
    case 'tall-fridge-housing':
      return {...shell({plinth:KICK,overlay:true,handle:'bar'}),compartments:[comp('main',innerW,1,[
        sec('fridge','open',{heightMm:1780,appliance:'fridge-freezer'}),
        sec('top','shelf',{shelfCount:1,doorBreak:true}),
      ],{hingeSide:'right'})]};
    case 'wardrobe-3-door-mirror':{
      const [a,b,c]=splitWidths(innerW,[null,null,null]);
      return {...shell({plinth:PLINTH,overlay:true,handle:'bar'}),compartments:[
        comp('left',a,1,longHang('long',PLINTH),{hingeSide:'left',doorType:'shaker'}),
        comp('mirror',b,1,[sec('shelves','shelf',{shelfCount:4,shelfMode:'adjustable'})],{hingeSide:'right',doorType:'mirror'}),
        comp('right',c,1,longHang('long2',PLINTH),{hingeSide:'right',doorType:'shaker'}),
      ]};
    }
    case 'wardrobe-2-door-panelled':
      return {...shell({plinth:PLINTH,overlay:true,handle:'knob'}),compartments:[comp('main',innerW,2,longHang('long',PLINTH),{doorType:'shaker',faceDivisions:2})]};
    case 'wardrobe-sliding-open-ends':{
      const ih=innerHeight(H,PLINTH),end=Math.min(400,(innerW-2*T)*.18),[a,b,c]=splitWidths(innerW,[end,null,end]),shelves=Math.max(2,Math.round((ih+T)/(330+T))-1);
      const openEnd=(cid:string,w:number)=>comp(cid,w,0,[sec('shelves','shelf',{shelfCount:shelves,lit:true,shelfMode:'adjustable'})]);
      return {...shell({plinth:PLINTH,handle:'bar'}),compartments:[openEnd('left',a),comp('hang',b,2,[sec('interior','divider',{children:[
        comp('long',(b-T)/2,0,longHang('long',PLINTH)),
        comp('double',(b-T)/2,0,doubleHang(ih,PLINTH)),
      ]})],{doorKind:'sliding',faceDivisions:4}),openEnd('right',c)]};
    }
    case 'wardrobe-corner-doors':{
      // The compartment behind the return stays open into it; its partition lines up with the return front.
      const corner=D-T,ih=innerHeight(H,PLINTH),[a,b,c]=splitWidths(innerW,[corner,null,null]),panelled={doorType:'shaker' as const,faceDivisions:2};
      return {...shell({plinth:PLINTH,overlay:true,handle:'knob'}),corner:{side:'left' as const,returnWidthMm:D+620,layout:'shelves-hang-doors' as const},compartments:[
        comp('corner',a,0,longHang('long',PLINTH)),
        comp('tower',b,1,[sec('drawers','drawer',{heightMm:3*170+2*T,drawers:drawers(170,170,170)}),sec('shelves','shelf',{shelfCount:Math.max(2,Math.round((ih-550)/350)),shelfMode:'adjustable'})],{...panelled,hingeSide:'left'}),
        comp('hang',c,1,longHang('long2',PLINTH),{...panelled,hingeSide:'right'}),
      ]};
    }
    case 'wardrobe-corner-open':{
      const corner=D-T,ih=innerHeight(H,PLINTH),[a,b,c]=splitWidths(innerW,[corner,Math.min(500,(innerW-corner)/3),null]);
      return {...shell({plinth:PLINTH}),corner:{side:'left' as const,returnWidthMm:D+900,layout:'shelves-hang-open' as const},compartments:[
        comp('corner',a,0,longHang('long',PLINTH)),
        comp('tower',b,0,[sec('drawers','drawer',{heightMm:4*160+3*T,drawers:drawers(160,160,160,160)}),sec('shelves','shelf',{shelfCount:Math.max(2,Math.round((ih-700)/330)),shelfMode:'adjustable'})]),
        comp('hang',c,0,doubleHang(ih,PLINTH)),
      ]};
    }
    case 'wardrobe-kids-legs':{
      const legH=200,drawerH=180;
      return {...shell({plinth:legH,overlay:true,handle:'knob'}),legs:{section:'square' as const,sizeMm:45,insetMm:15,material:'timber' as const,stretcher:'perimeter' as const},compartments:[
        comp('main',innerW,2,[sec('drawer-row','drawer',{external:true,heightMm:drawerH,drawers:drawers(drawerH)}),sec('hang','hanging',{rodOffsetMm:54}),sec('top','open',{heightMm:Math.max(200,Math.min(300,H*.15))})],{doorType:'shaker'}),
      ]};
    }
    case 'dresser-6-drawer':{
      const plinth=50,ih=innerHeight(H,plinth),dh=(ih-2*T)/3,[a,b]=splitWidths(innerW,[null,null]);
      const column=(cid:string,w:number)=>comp(cid,w,0,[sec('drawers','drawer',{external:true,heightMm:ih,drawers:drawers(dh,dh,dh)})]);
      return {...shell({plinth,overlay:true,handle:'profile'}),compartments:[column('left',a),column('right',b)]};
    }
    case 'chest-2-4-drawer':{
      const plinth=50,ih=innerHeight(H,plinth),small=Math.min(200,(ih-5*T)/6),big=(ih-small-5*T)/4,half=(innerW-T)/2;
      const row=(cid:string)=>({id:cid,widthMm:half,doorCount:0,sections:[sec('d','drawer',{external:true,drawers:drawers(small)})]});
      return {...shell({plinth,overlay:true,handle:'profile'}),compartments:[comp('main',innerW,0,[
        sec('big','drawer',{external:true,heightMm:4*big+3*T,drawers:drawers(big,big,big,big)}),
        sec('small','divider',{heightMm:small,children:[row('left'),row('right')]}),
      ])]};
    }
    case 'chest-3-drawer':{
      const plinth=50,ih=innerHeight(H,plinth),dh=(ih-2*T)/3;
      return {...shell({plinth,overlay:true,handle:'profile'}),topOverhang:{sideMm:5,frontMm:10},compartments:[comp('main',innerW,0,[sec('drawers','drawer',{external:true,heightMm:ih,drawers:drawers(dh,dh,dh)})])]};
    }
    case 'dresser-8-drawer':{
      const legH=110,ih=innerHeight(H,legH),small=150,big=(ih-small-2*T)/2,[a,b]=splitWidths(innerW,[null,null]),half=(w:number)=>(w-T)/2;
      const column=(cid:string,w:number)=>comp(cid,w,0,[
        sec('big','drawer',{external:true,heightMm:2*big+T,drawers:drawers(big,big)}),
        sec('small','divider',{heightMm:small,children:[{id:cid+'-l',widthMm:half(w),doorCount:0,sections:[sec('d','drawer',{external:true,drawers:drawers(small)})]},{id:cid+'-r',widthMm:half(w),doorCount:0,sections:[sec('d','drawer',{external:true,drawers:drawers(small)})]}]}),
      ]);
      return {...shell({plinth:legH,overlay:true,handle:'knob'}),legs:{section:'square' as const,sizeMm:45,insetMm:10,material:'timber' as const,stretcher:'none' as const},topOverhang:{sideMm:20,frontMm:25},compartments:[column('left',a),column('right',b)]};
    }
    case 'vanity-wall-2-drawer':{
      const ih=innerHeight(H,0),dh=(ih-T)/2;
      return {...shell({overlay:true,handle:'profile'}),basin:{widthMm:W+10,depthMm:D+10,heightMm:100},compartments:[comp('main',innerW,0,[sec('drawers','drawer',{external:true,heightMm:ih,drawers:drawers(dh,dh)})])]};
    }
    case 'vanity-legs-2-drawer':{
      const legH=150,ih=innerHeight(H,legH),dh=(ih-T)/2;
      return {...shell({plinth:legH,overlay:true,handle:'knob',rails:true}),legs:{section:'square' as const,sizeMm:40,insetMm:0,material:'timber' as const,stretcher:'none' as const},basin:{widthMm:W+10,depthMm:D+10,heightMm:60},compartments:[comp('main',innerW,0,[sec('drawers','drawer',{external:true,heightMm:ih,drawers:drawers(dh,dh)})])]};
    }
    case 'sideboard-2-door-legs':{
      const legH=110;
      // Two bays keep 18 mm shelf spans under about 700 mm, as in modular sideboards.
      const bays=innerW>700?splitWidths(innerW,[null,null]):[innerW];
      return {...shell({plinth:legH,overlay:true,handle:'push'}),legs:{section:'square' as const,sizeMm:30,insetMm:30,material:'steel' as const,stretcher:'none' as const},compartments:bays.map((w,i)=>comp('bay-'+(i+1),w,1,[sec('shelves','shelf',{shelfCount:1,shelfMode:'adjustable'})],bays.length>1?{hingeSide:i===0?'left' as const:'right' as const}:{}))};
    }
    case 'sideboard-grooved-open':{
      const plinth=50,ih=innerHeight(H,plinth),[a,b]=splitWidths(innerW,[null,Math.min(450,innerW*.4)]),drawerH=150;
      return {...shell({plinth,overlay:true,handle:'bar'}),topOverhang:{sideMm:15,frontMm:20},compartments:[
        comp('doors',a,2,[sec('shelves','shelf',{shelfCount:2,shelfMode:'adjustable'})],{doorType:'grooved'}),
        comp('open',b,0,[sec('shelves','shelf',{heightMm:ih-drawerH-T,shelfCount:2}),sec('drawer','drawer',{external:true,heightMm:drawerH,drawers:drawers(drawerH)})]),
      ]};
    }
    case 'sideboard-4-door-2-drawer':{
      const plinth=PLINTH,ih=innerHeight(H,plinth),drawerH=140,[a,b]=splitWidths(innerW,[null,null]);
      const bay=(cid:string,w:number)=>comp(cid,w,2,[sec('shelves','shelf',{heightMm:ih-drawerH-T,shelfCount:1,shelfMode:'adjustable'}),sec('drawer','drawer',{external:true,heightMm:drawerH,drawers:drawers(drawerH)})]);
      return {...shell({plinth,overlay:true,handle:'profile'}),compartments:[bay('left',a),bay('right',b)]};
    }
    case 'sideboard-doors-drawers':{
      const legH=110,ih=innerHeight(H,legH),small=Math.round(ih*.3),large=ih-small-T,[a,b,c]=splitWidths(innerW,[null,null,null]);
      return {...shell({plinth:legH,overlay:true,handle:'push'}),legs:{section:'round' as const,sizeMm:35,insetMm:25,material:'timber' as const,stretcher:'none' as const},compartments:[
        comp('left',a,1,[sec('shelves','shelf',{shelfCount:1,shelfMode:'adjustable'})],{hingeSide:'left',doorType:'grooved'}),
        comp('drawers',b,0,[sec('drawers','drawer',{external:true,heightMm:ih,drawers:drawers(large,small)})]),
        comp('right',c,1,[sec('shelves','shelf',{shelfCount:1,shelfMode:'adjustable'})],{hingeSide:'right',doorType:'grooved'}),
      ]};
    }
    case 'cupboard-2-door':
      return {...shell({plinth:60,overlay:true,handle:'bar'}),compartments:[comp('main',innerW,2,[sec('shelves','shelf',{shelfCount:2,shelfMode:'adjustable'})],{doorType:'shaker',faceDivisions:2})]};
    case 'cupboard-with-base':
      return {...shell({plinth:90,overlay:true,handle:'knob'}),plinthSetbackMm:0,topOverhang:{sideMm:15,frontMm:20},compartments:[comp('main',innerW,2,[sec('shelves','shelf',{shelfCount:1,shelfMode:'adjustable'})],{doorType:'shaker'})]};
    case 'cupboard-glass-hutch':{
      const plinth=90,ih=innerHeight(H,plinth),lowH=Math.round(ih*.36);
      return {...shell({plinth,overlay:true,handle:'knob'}),plinthSetbackMm:0,topOverhang:{sideMm:15,frontMm:20},compartments:[comp('main',innerW,2,[
        sec('low','shelf',{heightMm:lowH,shelfCount:1,shelfMode:'adjustable',doorType:'shaker'}),
        sec('display','shelf',{shelfCount:3,lit:true,shelfMode:'adjustable',shelfMaterial:'glass',doorBreak:true}),
      ],{doorType:'glass-wood',faceDivisions:2,faceColumns:2})]};
    }
    case 'tv-cube-staggered':{
      const ih=innerHeight(H,0),lowH=Math.round((ih-T)*.55),lower=splitWidths(innerW,[null,null,null,null]),upper=splitWidths(innerW,[null,null]);
      const row=(cid:string,widths:number[])=>widths.map((w,i)=>({id:cid+'-'+(i+1),widthMm:w,doorCount:0,sections:[sec('o','open')]}));
      return {...shell({back:'none'}),compartments:[comp('main',innerW,0,[sec('low','divider',{heightMm:lowH,children:row('cubby',lower)}),sec('high','divider',{children:row('bay',upper)})])]};
    }
    case 'tv-bench-drop-doors':{
      const bays=splitWidths(innerW,Array(Math.max(2,Math.round(innerW/600))).fill(null));
      return {...shell({overlay:true,handle:'push',setback:50}),compartments:bays.map((w,i)=>comp('bay-'+(i+1),w,1,[sec('shelf','shelf',{shelfCount:1,shelfMode:'adjustable'})],{doorKind:'drop-down',cableOutlet:true}))};
    }
    case 'tv-bench-open-drawers':{
      const plinth=50,ih=innerHeight(H,plinth),drawerH=Math.min(180,Math.round(ih*.4)),bays=splitWidths(innerW,[null,null,null]);
      return {...shell({plinth,overlay:true,handle:'bar'}),compartments:bays.map((w,i)=>comp('bay-'+(i+1),w,0,[sec('drawer','drawer',{external:true,heightMm:drawerH,drawers:drawers(drawerH)}),sec('open','open')],{cableOutlet:true}))};
    }
    case 'tv-cube-storage':{
      const ih=innerHeight(H,0),lowH=Math.round((ih-T)*.6),cubeW=(innerW-3*T)/4,dh=(lowH-T)/2;
      const cube=(cid:string,kind:'door'|'drawers')=>({id:cid,widthMm:cubeW,doorCount:0,sections:[kind==='door'?sec('s','shelf',{shelfCount:0}):sec('d','drawer',{external:true,drawers:drawers(dh,dh)})]});
      // Inset fronts per cubby: the end cubbies carry a door through a door break, the middle ones carry drawers.
      return {...shell({handle:'knob'}),compartments:[
        comp('end-left',cubeW,1,[sec('low','shelf',{heightMm:lowH,shelfCount:0}),sec('high','open',{openFront:true})],{hingeSide:'left'}),
        comp('middle',2*cubeW+T,0,[sec('low','divider',{heightMm:lowH,children:[cube('m1','drawers'),cube('m2','drawers')]}),sec('high','open')]),
        comp('end-right',cubeW,1,[sec('low','shelf',{heightMm:lowH,shelfCount:0}),sec('high','open',{openFront:true})],{hingeSide:'right'}),
      ]};
    }
    case 'tv-bench-glass-doors':{
      const plinth=90,[a,b]=splitWidths(innerW,[null,null]);
      // Leaves stay under 600 mm: one per bay on narrow benches, a pair on wide ones.
      const bay=(cid:string,w:number,side:'left'|'right')=>comp(cid,w,w>560?2:1,[sec('shelf','shelf',{shelfCount:1,shelfMode:'adjustable'})],{doorType:'glass-wood',...(w>560?{}:{faceColumns:2,hingeSide:side}),cableOutlet:true});
      return {...shell({plinth,overlay:true,handle:'knob'}),plinthSetbackMm:0,topOverhang:{sideMm:15,frontMm:20},compartments:[bay('left',a,'left'),bay('right',b,'right')]};
    }
    case 'pedestal-5-drawer':{
      const plinth=50,ih=innerHeight(H,plinth),small=Math.round((ih-2*T)*.17),rest=ih-3*small-4*T,big=Math.round(rest/2);
      return {...shell({plinth,overlay:true,handle:'profile'}),compartments:[comp('main',innerW,0,[sec('drawers','drawer',{external:true,heightMm:ih,drawers:drawers(big,rest-big,small,small,small)})])]};
    }
    case 'pedestal-file-drawer':{
      const plinth=50,ih=innerHeight(H,plinth),file=300,small=Math.round((ih-file-2*T)/2);
      const set=drawers(file,small,ih-file-small-2*T).map((d,i)=>i===0?{...d,files:true as const}:d);
      return {...shell({plinth,overlay:true,handle:'profile'}),compartments:[comp('main',innerW,0,[sec('drawers','drawer',{external:true,heightMm:ih,drawers:set})])]};
    }
    case 'drawer-unit-castors':{
      const legH=70,ih=innerHeight(H,legH),n=5,each=Math.round((ih-(n-1)*T)/n);
      return {...shell({plinth:legH,overlay:true,handle:'profile'}),legs:{section:'caster' as const,sizeMm:50,insetMm:20,material:'steel' as const,stretcher:'none' as const},compartments:[comp('main',innerW,0,[sec('drawers','drawer',{external:true,heightMm:ih,drawers:drawers(...Array(n-1).fill(each),ih-(n-1)*(each+T))})])]};
    }
    case 'shoe-cabinet-2-bins':{
      const plinth=50,ih=innerHeight(H,plinth),lowH=Math.round((ih-T)/2);
      return {...shell({plinth,overlay:true,handle:'push'}),compartments:[comp('main',innerW,1,[sec('low','open',{heightMm:lowH}),sec('high','open',{doorBreak:true})],{doorKind:'tilt-out'})]};
    }
    case 'shoe-cabinet-3-bins-open':{
      const plinth=50,ih=innerHeight(H,plinth),openH=180,bin=Math.round((ih-openH-3*T)/3);
      return {...shell({plinth,overlay:true,handle:'knob'}),compartments:[comp('main',innerW,1,[sec('b1','open',{heightMm:bin}),sec('b2','open',{heightMm:bin,doorBreak:true}),sec('b3','open',{heightMm:bin,doorBreak:true}),sec('top','open',{openFront:true})],{doorKind:'tilt-out',doorType:'shaker'})]};
    }
    case 'shoe-cabinet-4-bins-legs':{
      const legH=150,ih=innerHeight(H,legH),lowH=Math.round((ih-T)/2),[a,b]=splitWidths(innerW,[null,null]);
      const col=(cid:string,w:number)=>comp(cid,w,1,[sec('low','open',{heightMm:lowH}),sec('high','open',{doorBreak:true})],{doorKind:'tilt-out'});
      return {...shell({plinth:legH,overlay:true,handle:'profile'}),legs:{section:'square' as const,sizeMm:40,insetMm:20,material:'timber' as const,stretcher:'none' as const},compartments:[col('left',a),col('right',b)]};
    }
    case 'shoe-cabinet-drawer-bins-legs':{
      const legH=250,ih=innerHeight(H,legH),drawerH=110,bin=Math.round((ih-drawerH-2*T)/2);
      return {...shell({plinth:legH,overlay:true,handle:'knob'}),legs:{section:'round' as const,sizeMm:35,insetMm:20,material:'timber' as const,stretcher:'none' as const},topOverhang:{sideMm:15,frontMm:20},compartments:[comp('main',innerW,1,[
        sec('b1','open',{heightMm:bin}),sec('b2','open',{heightMm:bin,doorBreak:true}),sec('drawer','drawer',{external:true,drawers:drawers(drawerH)}),
      ],{doorKind:'tilt-out'})]};
    }
    case 'crockery-wall-recess':{
      const plinth=100,baseH=740,recessH=500,bays=splitWidths(innerW,Array(Math.max(2,Math.round(innerW/600))).fill(null));
      const drawerH=Math.round((baseH-2*T)/3);
      const upper=()=>sec('upper','shelf',{shelfCount:2,shelfMode:'adjustable',doorType:'glass-alu',lit:true});
      const recess=()=>sec('recess','open',{heightMm:recessH,openFront:true,lit:true});
      return {...shell({plinth,overlay:true,handle:'profile'}),compartments:bays.map((w,i)=>i===bays.length-1
        ?comp('bay-'+(i+1),w,2,[sec('drawers','drawer',{external:true,heightMm:baseH,drawers:drawers(drawerH,drawerH,baseH-2*drawerH-2*T)}),recess(),upper()])
        :comp('bay-'+(i+1),w,2,[sec('base','shelf',{heightMm:baseH,shelfCount:1,shelfMode:'adjustable'}),recess(),{...upper(),doorBreak:true}]))};
    }
    case 'crockery-wall-loft':{
      const baseH=740,drawerH=(baseH-3*T)/4;
      const bays=splitWidths(innerW,[null,null,null]);
      return {...shell({plinth:100,overlay:true,handle:'push'}),compartments:bays.map((w,i)=>comp('bay-'+(i+1),w,1,[
        i===1?sec('drawers','drawer',{heightMm:baseH,external:true,drawers:drawers(drawerH,drawerH,drawerH,drawerH)})
          :sec('base','shelf',{heightMm:baseH,shelfCount:1,shelfMode:'adjustable'}),
        sec('recess','open',{heightMm:450,openFront:true,lit:true}),
        sec('display','shelf',{shelfCount:1,doorType:'glass-alu',lit:true,litShelves:true}),
        sec('loft','open',{heightMm:320,doorBreak:true}),
      ]))};
    }
    case 'display-wall-glass':
      return {...shell({plinth:100,overlay:true,handle:'profile'}),compartments:splitWidths(innerW,[null,null,null,null]).map((w,i)=>
        comp('bay-'+(i+1),w,1,[sec('display','shelf',{shelfCount:4,lit:true,litShelves:true})],{doorType:'glass-alu',hingeSide:i%2?'right':'left'}))};
    case 'display-niche-drawers':
      return {...shell({plinth:80,overlay:true,handle:'push'}),compartments:[comp('main',innerW,0,[
        sec('drawers','drawer',{heightMm:360+T,external:true,drawers:drawers(180,180)}),
        sec('display','shelf',{shelfCount:4,lit:true,litShelves:true}),
      ])]};
    case 'display-tower-glass':
      return {...shell({plinth:100,overlay:true,handle:'profile'}),compartments:[comp('main',innerW,1,[sec('display','shelf',{shelfCount:4,shelfMode:'adjustable',shelfMaterial:'glass',lit:true})],{doorType:'glass-alu',hingeSide:'right'})]};
    case 'entry-arch':
    case 'arched-shop':{
      const bank=id==='arched-shop',tower={widthMm:440,depthMm:D,style:'arch' as const,shelves:4,lit:true as const};
      return {...shell({}),...(bank?{builtIn:{left:tower,right:{...tower},baseHeightMm:H-65},corniceMm:65}:{arch:true as const}),
        compartments:[comp('display',innerW-(bank?880:0),0,[sec('shelves','shelf',{shelfCount:4,lit:true,litShelves:true})])]};
    }
    case 'vitrine-framed':
      return {...shell({plinth:80,overlay:true,handle:'knob'}),corniceMm:65,glassSides:true,
        compartments:[comp('case',innerW,1,[sec('shelves','shelf',{shelfCount:4,shelfMaterial:'glass',lit:true})],{doorType:'glass-wood'})]};
    case 'wardrobe-lit-glass':{
      const widths=splitWidths(innerW,[null,null,null,null]);
      return {...shell({plinth:80,overlay:true,handle:'bar'}),corniceMm:65,compartments:widths.map((w,i)=>{
        const display=i===1||i===2,sections=longHang('rail',80);
        if(display)sections[0].lit=true;
        return comp('bay-'+(i+1),w,1,sections,{doorType:display?'glass-alu':'slab',hingeSide:i%2?'right':'left'});
      })};
    }
    case 'dressing-mirror-wall':
    case 'study-bridge':
    case 'tv-bridge':{
      const tv=id==='tv-bridge',desk=id==='study-bridge',side=tv?390:340;
      const tower={widthMm:side,depthMm:Math.min(360,D),style:'open' as const,shelves:5,lit:true as const};
      const lift=tv?190:590,base=tv?510:775,bays=tv?3:2;
      const widths=splitWidths(innerW-(tv?2:1)*side,Array(bays).fill(null));
      return {...shell({overlay:true,handle:'push'}),builtIn:{baseHeightMm:base,liftMm:lift,right:tower,
        ...(tv?{left:{...tower,style:'glass-alu' as const}}:{}),
        upper:{depthMm:300,gapMm:tv?1180:820,bays,shelves:0,style:'slab'},recessLight:true,
        ...(!desk?{backdrop:tv?'timber' as const:'mirror' as const}:{})},
        compartments:widths.map((w,i)=>comp('bay-'+(i+1),w,tv?1:0,tv?
          [sec('media','open')]:[sec('drawer','drawer',{external:true,drawers:drawers(base-lift-2*T)})],
          tv?{cableOutlet:true,doorKind:'drop-down'}:{}))};
    }
    case 'kitchen-stepped':
    case 'kitchen-pantry-wall':
    case 'dining-stepped':
    case 'dining-curved':
    case 'wash-display-wall':{
      const wash=id==='wash-display-wall',pantry=id==='kitchen-pantry-wall',curve=id==='dining-curved',kitchen=pantry||id==='kitchen-stepped';
      const glass={widthMm:380,depthMm:360,style:'glass-alu' as const,shelves:5,lit:true as const};
      const left=wash||curve?glass:pantry?{widthMm:420,depthMm:D,style:'open' as const,shelves:6,lit:true as const}:undefined;
      const right=wash?{...glass}:curve?{widthMm:320,depthMm:320,style:'rounded' as const,shelves:5}:undefined;
      const plinth=90,base=wash?810:870,dh=base-plinth-2*T-20;
      const widths=splitWidths(innerW-(left?.widthMm??0)-(right?.widthMm??0),Array(wash?2:3).fill(null));
      return {...shell({plinth,overlay:true,handle:'push'}),builtIn:{baseHeightMm:base,counter:'stone',
        ...(left?{left}:{}),...(right?{right}:{}),backdrop:kitchen?'stone':'mirror',
        ...(!wash?{recessLight:true as const,upper:{depthMm:330,gapMm:kitchen?590:480,bays:kitchen?6:4,shelves:1,
          style:kitchen?'slab' as const:'glass-alu' as const,lit:true as const,loftMm:300,...(kitchen?{loftDepthMm:Math.min(D,550)}:{}),...(pantry?{outerStyle:'glass-alu' as const}:{})}}:{})},
        compartments:widths.map((w,i)=>!wash&&i===1?
          comp('drawers',w,0,[sec('stack','drawer',{external:true,drawers:drawers(...fillDrawers(dh,kitchen?3:4))})]):
          comp('base-'+(i+1),w,w>560?2:1,[sec('storage','shelf',{shelfCount:1,shelfMode:'adjustable'})]))};
    }
    case 'custom-hanging':case 'custom-shelves':case 'custom-drawers':case 'custom-open':case 'custom-wall':case 'custom-loft':{
      // A wide part gets two bays, because one shelf over the whole width would bend.
      const plinth=wall?0:PLINTH,ih=innerHeight(H,plinth),split=innerW>720&&id!=='custom-loft',widths=splitWidths(innerW,Array(split?2:1).fill(null)),doors=id==='custom-open'?0:split?1:leaves;
      const shelves=(clear:number)=>Math.max(0,Math.round((clear+T)/(350+T))-1),shelved=(clear:number)=>shelves(clear)?sec('shelves','shelf',{shelfCount:shelves(clear)}):sec('open','open');
      const inside=()=>id==='custom-loft'?[sec('open','open')]:id==='custom-hanging'?longHang('long',plinth):id==='custom-drawers'?[sec('drawers','drawer',{heightMm:2*180+T,drawers:drawers(180,180)}),shelved(ih-2*180-2*T)]:[shelved(ih)];
      return {...shell({plinth,overlay:true,handle:'bar'}),compartments:widths.map((w,i)=>comp('bay-'+(i+1),w,doors,inside()))};
    }
    case 'bedside-table':{
      return {...shell({handle:'knob'}),compartments:[comp('main',innerW,0,[sec('niche','open',{lit:true}),sec('drawer','drawer',{external:true,heightMm:150,drawers:drawers(150)})])]};
    }
  }
}
