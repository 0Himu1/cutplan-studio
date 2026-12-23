import {buildComposition,compositionError,detail,lightingSchedule,type BuiltIn} from './built-in.ts';
import type {CornerNotch} from './panel-contour.ts';
import {doorFrameLayout} from './door-frames.ts';
import {BASIN,GLASS_TOP,ROD_HEIGHT_MM,TOP_RAIL_MM,BACK_FIXING_PITCH_MM,BACK_JOINT_PROFILE,EDGE_TRIM_MM,GROOVE,HINGE,MAX_LEAF_WIDTH_MM,PLINTH_RAIL_FROM_MM,STABILITY,TALL_DOOR_MM,fittingsPerJoint,hingePositions,shelfSpanLimitMm} from './construction-rules.ts';
import { materialForPanel,parseMaterialDefaults,parseOverrides, type MaterialDefaults,type PanelOverrides } from './materials.ts';
import {buildCompartments,cabinetCompartments,glassPart,cabinetRearZ,validCompartments,validDrawingLayout,CABINET_OPTION_KEYS,type DrawingLayout,type CabinetAppliance,type CabinetCompartment,type CabinetHardware,type CabinetOpening} from './compartments.ts';
import {HANDLE_TYPES,LEG_MATERIALS,LEG_SECTIONS,LEG_STRETCHERS,WALL_SUBSTRATES,handleItems,hingeItems,legItems,wallMountItems,type LegStand,type HandleType,type PurchasedItem,type WallSubstrate} from './purchased.ts';
/** Pure cabinet mathematics. No browser, renderer, database or provider dependencies.
 * Adapted from the legacy body/door/shelf calculators; see docs/delivery/phase-06-report.md.
 */
export const ENGINE_VERSION = 'cabinet-review-1.0.0';
export const TEMPLATE_KEY = 'cabinet-between-sides-inset-doors-v1';

export type CabinetInput = {
  widthMm: number; heightMm: number; depthMm: number;
  bodyThicknessMm: number; backThicknessMm: number; doorThicknessMm: number;
  shelfCount: number; doorCount: number; skirtingHeightMm: number;
  shelfSideClearanceMm: number; doorGapMm: number; plinthSetbackMm: number;
  /** 'none': open back (partitions, open shelves). */
  backPosition: 'inset' | 'outside' | 'none';
  stockWidthMm: number; stockHeightMm: number; stockMarginMm: number;
  grainAxis: 'none' | 'width' | 'height';
  panelOverrides?: PanelOverrides;
  materialDefaults?:MaterialDefaults;
  doorPosition?: 'inset'|'overlay';
  compartmentMode?: 'auto'|'manual';
  compartments?: CabinetCompartment[];
  // Optional P1 options. Absent keeps the legacy behaviour exactly.
  /** Absent means floor-standing. */
  mounting?: 'floor'|'wall';
  /** Underside height above the finished floor; wall-mounted cabinets only. */
  elevationMm?: number;
  wallSubstrate?: WallSubstrate;
  fixingNotes?: string;
  /** Inset back moved forward from the rear edge, leaving a service void (wiring behind TV units). */
  backSetbackMm?: number;
  /** Single legacy door hinge side. Compartment doors use CabinetCompartment.hingeSide. */
  hingeSide?: 'left'|'right';
  /** Default handle for doors and exposed drawer faces; compartments may override. Absent means none listed. */
  handleType?: HandleType;
  /** Inset back fitting: 'flush' (absent; cut to the opening, fixed at the rear) or 'groove' (slid into grooves in sides, top and bottom). */
  backFitting?: 'flush'|'groove';
  /** Groove back only: groove depth into the carcass and distance of the groove from the rear edge. */
  grooveDepthMm?: number; grooveOffsetMm?: number;
  /** Workshop setting: true when the edgebander does not pre-mill, so cut size = finished size − band thickness. Absent means no deduction. */
  edgeBandDeduct?: boolean;
  /** Drawer runner family. Absent means side-mount ball-bearing slides. */
  slideSystem?: 'side-mount'|'undermount';
  /** Carcass top. Absent means a full top panel. 'rails': front and rear stretcher rails under a worktop or sink (kitchen base units). */
  topStyle?: 'panel'|'rails';
  /** Top sits on the sides and overhangs them (sideMm each side) and the front (frontMm). Absent = top between sides. */
  topOverhang?: {sideMm:number;frontMm:number};
  /** Loose toughened glass plate on the top (bought in). */
  glassTop?: true;
  /** Washbasin on the top (vanities): bought in; drawers near the top keep clear of the waste trap. */
  basin?: {widthMm:number;depthMm:number;heightMm:number};
  /** L-shaped corner unit: a return leg along the adjacent wall, opening into the main carcass. Absent = plain box. */
  corner?: CabinetCorner;
  /** Leg stand instead of a plinth (floor cabinets). Leg height is skirtingHeightMm; sides stop at the bottom panel. */
  legs?: LegStand;
  builtIn?: BuiltIn;
  glassSides?: true;
  arch?: true;
  corniceMm?: number;
  /** Saved positions of section cuts and sheet views. Never changes parts. */
  drawings?: DrawingLayout;
};
export type Panel = {
  panelId: string; componentId: string; label: string;
  role: 'side' | 'top' | 'bottom' | 'back' | 'shelf' | 'door' | 'plinth' | 'divider' | 'drawer';
  materialSlot: 'body' | 'back' | 'front';
  widthMm: number; heightMm: number; thicknessMm: number;
  pose: { positionMm: [number, number, number]; rotationRad: [number, number, number] };
  grainAxis: CabinetInput['grainAxis']; allowedRotationsDeg: (0 | 90)[];
  hingeSide?:'left'|'right';
  /** Yaw (rad) of the carcass leg this part belongs to: the corner return of an L unit. Doors and drawers open along it. */
  frontYaw?:number;
  drawerTravelMm?:number;
  hingeSource?:'side'|'partition'|'frame';
  notches?:CornerNotch[];
  /** Two-track sliding leaf slides; a lift-up flap swings up about its top edge. Absent means side-hinged. */
  doorKind?:'sliding'|'lift-up'|'drop-down'|'tilt-out';
  /** Front face style. 'shaker': routed recessed centre panel inside a raised frame (review-only routing). */
  faceProfile?:'shaker'|'grooved';
  /** Side-by-side face panels (shaker mullions or glazing bars), 2-3. Absent means one. */
  faceColumns?:number;
  /** Stacked face panels: shaker mid rails, or aluminium bands across a slab. Absent means one. */
  faceDivisions?:number;
  /** Bonded mirror on the front face (bought in, listed in purchased). */
  mirror?:true;
  /** Presentation-only travel along X when fully open (front sliding leaf). */
  slideMm?:number;
  /** Set only on bought-in glass parts (Calculation.glassParts), never on sheet parts. */
  glazing?:'alu-frame'|'wood-frame'|'glass-shelf';
  /** Cut size before edge banding, when the workshop deducts band thickness. Absent means cut = finished (widthMm × heightMm). */
  cutMm?:{width:number;height:number};
  /** Review-only machining notes (back grooves). Never sent to CNC without approval. */
  machining?:{kind:'groove';edge:'back';offsetMm:number;widthMm:number;depthMm:number}[];
};
/** Size to cut from the sheet. Finished size stays in widthMm × heightMm for drawings and 3D. */
export const cutSize=(panel:Pick<Panel,'widthMm'|'heightMm'|'cutMm'>)=>({width:panel.cutMm?.width??panel.widthMm,height:panel.cutMm?.height??panel.heightMm});
export type EdgeBandingLine={edgingId:string;thicknessMm?:number;edges:number;lengthMm:number;withTrimMm:number};
export type BoringOperation={id:string;panelId:string;kind:'hinge-cup'|'hinge-plate'|'shelf-pin'|'slide'|'joint'|'cable';diameterMm:number;depthMm:number;count:number;/** Panel-local centres (x along width, y along height) when known. */ pointsMm?:[number,number][];
  /** Shelf-pin line boring in cabinet coordinates, for presentation: carrying faces at x, hole columns at z, rows from y upward. */
  linesMm?:{x:[number,number];z:[number,number];y:number;rows:number;pitchMm:number};note:string};
/** Quick fixes the editor may offer for an issue. */
export type IssueFix='split-section'|'side-mount';
/** One located problem. target is a layout path such as layout/comp-1/section-2/drawer-1. */
export type Issue={severity:'error'|'warning';message:string;field?:string;target?:string;fix?:IssueFix;stock?:boolean};
type IssueLocation={target:string;fix?:IssueFix};
const REVIEW_NOTICE='Proposed construction only. Drawings, joints, hardware and load limits need manufacturing approval. No quotation or CNC release is permitted.';

/** Every form card path in the layout tree: compartments, sections, divider slots and drawers. */
export function layoutPaths(input:CabinetInput):Set<string>{
  const paths=new Set<string>();
  const walk=(comps:CabinetCompartment[],path:string)=>{for(const comp of comps){const id=path+'/'+comp.id;paths.add(id);for(const section of comp.sections){const sid=id+'/'+section.id;paths.add(sid);for(const drawer of section.drawers??[])paths.add(sid+'/'+drawer.id);if(section.children?.length)walk(section.children,sid);}}};
  if(input.compartmentMode)walk(cabinetCompartments(input),'layout');
  return paths;
}

/** Nearest form card for a panel id: cabinet/layout/main/base/shelf-1 gives layout/main/base. */
export function panelTarget(panelId:string,paths:Set<string>):string|undefined{
  const parts=panelId.replace(/^cabinet\//,'').split('/');
  while(parts.length&&!paths.has(parts.join('/')))parts.pop();
  return parts.length?parts.join('/'):undefined;
}

export function calculateCabinet(value: unknown, shelfFrontGapMm=25.4): Calculation {
  const locate=new Map<string,IssueLocation>();
  const result=calculateCore(value,shelfFrontGapMm,locate);
  const issues:Issue[]=[];
  let paths:Set<string>|undefined;
  const located=(message:string,field?:string):Partial<IssueLocation>=>{const hit=locate.get(message);if(hit)return hit;if(!field?.startsWith('cabinet/layout/'))return {};try{paths??=layoutPaths(value as CabinetInput);}catch{return {};}const target=panelTarget(field,paths);return target?{target}:{};};
  for(const {field,message} of result.blockingErrors)issues.push({severity:'error',message,field,...located(message,field)});
  const stock=new Map((result.stockIssues??[]).map(issue=>[issue.message,issue.field]));
  for(const message of result.warnings){if(message===REVIEW_NOTICE)continue;const field=stock.get(message);issues.push({severity:'warning',message,...(field?{field,stock:true}:{}),...located(message,field)});}
  if(issues.length)result.issues=issues;
  return result;
}

/**
 * Corner return of an L unit. side: which end of the main carcass the return runs forward from. returnWidthMm: overall
 * length of the return along its wall, measured from the main back. returnDepthMm: return carcass depth (default: depthMm).
 * layout: a ready-made return layout (default one door over hanging space). returnCompartments: a custom layout instead,
 * left to right as seen from the return's front.
 */
export type CabinetCorner={side:'left'|'right';returnWidthMm:number;returnDepthMm?:number;layout?:CornerReturnLayout;returnCompartments?:CabinetCompartment[]};

export type Calculation = {
  schemaVersion: 1; engineVersion: string; templateKey: string;
  manufacturingApproved: false; eligibleForQuote: false;
  panels: Panel[]; blockingErrors: { field: string; message: string }[]; warnings: string[];
  stockIssues?: {field:string;message:string}[];
  /** Errors and warnings with the compartment, section or drawer path they belong to, for the editor. Additive. */
  issues?: Issue[];
  hardware?: CabinetHardware[];
  openings?: CabinetOpening[];
  /** Glass & hardware schedule lines (bought in; never nested or CNC-cut). */
  purchased?: PurchasedItem[];
  /** Glass doors and shelves with poses for 3D and presentation only; never sheet parts. */
  glassParts?: Panel[];
  /** Client-supplied appliances in niches, for 3D placeholders only. */
  appliances?: CabinetAppliance[];
  /** Overall envelope including fronts proud of the carcass and sliding-door lanes; handles are excluded. */
  overallMm?: {width:number;height:number;depth:number};
  /** Edge banding metres per edging item (finished edge length, plus trim allowance). */
  edgeBanding?: EdgeBandingLine[];
  /** Review-only drilling schedule: hinge cups, plates, shelf pins, slides, joint fittings. Not CNC output. */
  boring?: BoringOperation[];
};

const numericKeys = ['widthMm', 'heightMm', 'depthMm', 'bodyThicknessMm', 'backThicknessMm', 'doorThicknessMm', 'shelfCount', 'doorCount', 'skirtingHeightMm', 'shelfSideClearanceMm', 'doorGapMm', 'plinthSetbackMm', 'stockWidthMm', 'stockHeightMm', 'stockMarginMm'] as const;
const keys = new Set<string>([...numericKeys, 'backPosition', 'grainAxis', 'panelOverrides','materialDefaults','doorPosition','compartmentMode','compartments',...CABINET_OPTION_KEYS]);

function calculateCore(value: unknown, shelfFrontGapMm:number, locate:Map<string,IssueLocation>): Calculation {
  const result: Calculation = {
    schemaVersion: 1, engineVersion: ENGINE_VERSION, templateKey: TEMPLATE_KEY,
    manufacturingApproved: false, eligibleForQuote: false, panels: [], blockingErrors: [],
    warnings: [REVIEW_NOTICE]
  };
  const error = (field: string, message: string, target?: string) => {result.blockingErrors.push({ field, message });if(target)locate.set(message,{target});};
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    error('configuration', 'Provide a cabinet configuration.'); return result;
  }
  const record = value as Record<string, unknown>;
  for (const key of Object.keys(record)) if (!keys.has(key)) error(key, 'This option is not supported by this construction template.');
  for (const key of numericKeys) {
    if (typeof record[key] !== 'number' || !Number.isFinite(record[key]) || Math.abs(record[key] as number) > 100_000) error(key, 'Enter a finite number within the supported calculation range.');
  }
  if (!['inset', 'outside', 'none'].includes(record.backPosition as string)) error('backPosition', 'Choose an inset, outside or no back.');
  const finite=(v:unknown,min:number,max:number)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
  if(record.mounting!==undefined&&!['floor','wall'].includes(String(record.mounting)))error('mounting','Choose floor-standing or wall-mounted.');
  if(record.elevationMm!==undefined&&!finite(record.elevationMm,0,3000))error('elevationMm','Height above the floor must be 0 to 3000 mm.');
  if(record.wallSubstrate!==undefined&&!WALL_SUBSTRATES.includes(record.wallSubstrate as WallSubstrate))error('wallSubstrate','Choose the wall substrate.');
  if(record.fixingNotes!==undefined&&(typeof record.fixingNotes!=='string'||record.fixingNotes.length>240||/[\u0000-\u001f\u007f]/.test(record.fixingNotes)))error('fixingNotes','Use fixing notes of at most 240 characters without control characters.');
  if(record.backSetbackMm!==undefined&&!finite(record.backSetbackMm,0,150))error('backSetbackMm','Back setback must be 0 to 150 mm.');
  if(record.hingeSide!==undefined&&!['left','right'].includes(String(record.hingeSide)))error('hingeSide','Choose a left or right hinge side.');
  if(record.handleType!==undefined&&!HANDLE_TYPES.includes(record.handleType as HandleType))error('handleType','Choose knob, bar, profile, push-to-open or no handle.');
  if(record.backFitting!==undefined&&!['flush','groove'].includes(String(record.backFitting)))error('backFitting','Choose a flush or grooved back.');
  if(record.grooveDepthMm!==undefined&&!finite(record.grooveDepthMm,3,12))error('grooveDepthMm','Groove depth must be 3 to 12 mm.');
  if(record.grooveOffsetMm!==undefined&&!finite(record.grooveOffsetMm,0,100))error('grooveOffsetMm','Groove offset must be 0 to 100 mm from the rear edge.');
  if(record.edgeBandDeduct!==undefined&&typeof record.edgeBandDeduct!=='boolean')error('edgeBandDeduct','Choose whether edge banding is deducted from cut sizes.');
  if(record.legs!==undefined){
    const l=record.legs as Record<string,unknown>;
    if(!l||typeof l!=='object'||Array.isArray(l)||Object.keys(l).some(k=>!['section','sizeMm','insetMm','material','stretcher'].includes(k))||!LEG_SECTIONS.includes(l.section as LegStand['section'])||!finite(l.sizeMm,20,100)||!finite(l.insetMm,0,150)||!LEG_MATERIALS.includes(l.material as LegStand['material'])||!LEG_STRETCHERS.includes(l.stretcher as LegStand['stretcher']))error('legs','Legs need a square, round or castor section 20-100 mm, an inset of 0-150 mm, steel or timber, and a stretcher choice.');
  }
  if(record.topOverhang!==undefined){const o=record.topOverhang as Record<string,unknown>;if(!o||typeof o!=='object'||Array.isArray(o)||Object.keys(o).some(k=>!['sideMm','frontMm'].includes(k))||!finite(o.sideMm,0,60)||!finite(o.frontMm,0,60))error('topOverhang','Top overhang must be 0 to 60 mm at the sides and front.');}
  if(record.glassTop!==undefined&&record.glassTop!==true)error('glassTop','Choose whether the top has a glass plate.');
  if(record.basin!==undefined){const k=record.basin as Record<string,unknown>;if(!k||typeof k!=='object'||Array.isArray(k)||Object.keys(k).some(key=>!['widthMm','depthMm','heightMm'].includes(key))||!finite(k.widthMm,300,2000)||!finite(k.depthMm,300,700)||!finite(k.heightMm,20,250))error('basin','A washbasin needs a width of 300-2000 mm, a depth of 300-700 mm and a height of 20-250 mm.');}
  if(record.corner!==undefined){
    const k=record.corner as Record<string,unknown>;
    if(!k||typeof k!=='object'||Array.isArray(k)||Object.keys(k).some(key=>!['side','returnWidthMm','returnDepthMm','layout','returnCompartments'].includes(key))||(k.layout!==undefined&&!CORNER_LAYOUTS.includes(k.layout as CornerReturnLayout))||!['left','right'].includes(String(k.side))||!finite(k.returnWidthMm,300,3000)||(k.returnDepthMm!==undefined&&!finite(k.returnDepthMm,250,900))||(k.returnCompartments!==undefined&&!validCompartments(k.returnCompartments)))error('corner','A corner return needs a side, a length of 300-3000 mm, a depth of 250-900 mm and a valid layout.');
  }
  if(record.topStyle!==undefined&&!['panel','rails'].includes(String(record.topStyle)))error('topStyle','Choose a top panel or top rails.');
  if(record.slideSystem!==undefined&&!['side-mount','undermount'].includes(String(record.slideSystem)))error('slideSystem','Choose side-mount or undermount drawer slides.');
  if (!['none', 'width', 'height'].includes(record.grainAxis as string)) error('grainAxis', 'Choose a supported grain direction.');
  if(record.panelOverrides !== undefined && !parseOverrides(record.panelOverrides)) error('panelOverrides','Panel materials are invalid.');
  if(record.materialDefaults!==undefined&&!parseMaterialDefaults(record.materialDefaults))error('materialDefaults','Invalid board defaults or preview colors.');
  if(record.doorPosition!==undefined&&!['inset','overlay'].includes(String(record.doorPosition)))error('doorPosition','Choose inset or overlay doors.');
  if(record.drawings!==undefined&&!validDrawingLayout(record.drawings))error('drawings','The saved drawing layout is invalid.');
  if(record.compartmentMode!==undefined&&!['auto','manual'].includes(String(record.compartmentMode)))error('compartments','Choose automatic or manual compartments.');
  if(record.compartments!==undefined&&!validCompartments(record.compartments))error('compartments','Invalid compartment tree. Use up to 6 compartments, 8 sections per compartment and 3 nested divider levels (64 nodes total).');
  if(record.compartments!==undefined&&record.compartmentMode===undefined)error('compartments','Select a compartment layout mode.');
  if(record.compartmentMode==='manual'&&record.compartments===undefined)error('compartments','Manual layout needs compartments.');
  if (result.blockingErrors.length) return result;
  const c = record as unknown as CabinetInput;
  for(const [slot,key]of [['body','bodyThicknessMm'],['back','backThicknessMm'],['front','doorThicknessMm']] as const){const material=c.materialDefaults?.[slot];if(material?.boardId&&material.thicknessMm!==c[key])error('materialDefaults','Board thickness must match its group. Select the board again.');}
  const advanced=c.compartmentMode!==undefined,overlay=c.doorPosition==='overlay';
  for (const key of ['widthMm', 'heightMm', 'depthMm', 'bodyThicknessMm', 'backThicknessMm', 'doorThicknessMm', 'stockWidthMm', 'stockHeightMm'] as const) {
    if (c[key] <= 0) error(key, 'This measurement must be greater than zero.');
  }
  for (const key of ['skirtingHeightMm', 'shelfSideClearanceMm', 'doorGapMm', 'plinthSetbackMm', 'stockMarginMm'] as const) {
    if (c[key] < 0) error(key, 'This measurement cannot be negative.');
  }
  if (!Number.isInteger(c.shelfCount) || c.shelfCount < 0 || c.shelfCount > 20) error('shelfCount', 'Use a whole shelf count from 0 to 20.');
  if (!Number.isInteger(c.doorCount) || c.doorCount < 0 || c.doorCount > 2) error('doorCount', 'This template supports 0, 1 or 2 inset doors.');
  if (c.doorCount && c.doorGapMm <= 0) error('doorGapMm', 'Inset doors require a positive perimeter and meeting gap.');
  const reason=compositionError(c);
  if(reason)error('builtIn',reason);
  if(result.blockingErrors.length)return result;
  if(c.builtIn||c.corniceMm){
    buildComposition(c,result,input=>calculateCore(input,shelfFrontGapMm,new Map()));
    if(result.blockingErrors.length)return {...result,panels:[],glassParts:[],purchased:[],hardware:[],openings:[],appliances:[],boring:[],edgeBanding:[]};
    result.overallMm=finishedEnvelope(result.panels,result.glassParts??[],result.purchased??[]);
    return result;
  }
  const wall=c.mounting==='wall',elevation=wall?c.elevationMm??0:0;
  if(!wall&&(c.elevationMm??0)>0)error('elevationMm','Floor-standing cabinets sit on the floor. Choose wall-mounted to lift the cabinet.');
  if((c.backSetbackMm??0)>0&&c.backPosition!=='inset')error('backSetbackMm','Only an inset back can be set forward from the rear edge.');
  const groove=c.backFitting==='groove';
  if(groove&&c.backPosition!=='inset')error('backFitting','Only an inset back can sit in grooves.');
  if(groove&&(c.backSetbackMm??0)>0)error('backSetbackMm','A grooved back is placed by its groove offset. Remove the back setback.');
  if(!groove&&(c.grooveDepthMm!==undefined||c.grooveOffsetMm!==undefined))error('backFitting','Groove sizes apply only to a grooved back.');
  if(wall){
    if(c.skirtingHeightMm!==0)error('skirtingHeightMm','Wall-hung cabinets do not have a floor plinth.');
    if(c.widthMm>2400||c.heightMm>2400||c.depthMm>650)error('dimensions','Wall-hung cabinets are limited to 2400 W × 2400 H × 650 D mm pending qualification.');
    if(elevation+c.heightMm>2700)result.warnings.push(`The cabinet top is ${Math.round(elevation+c.heightMm)} mm above the floor. Check the ceiling height and any cornice.`);
    if((c.wallSubstrate??'unknown')==='unknown')result.warnings.push('Wall substrate is unknown. Survey the wall and choose anchors before installation.');
    result.warnings.push('Wall-hung cabinet: a qualified installer must confirm the substrate, anchors and load before use. No load rating is implied.');
  }
  if(c.topOverhang&&c.topStyle==='rails')error('topOverhang','Top rails sit under a worktop; an overhanging top needs a top panel.');
  if(c.topOverhang&&c.corner)error('topOverhang','Corner units do not support an overhanging top yet.');
  if(c.glassTop&&(c.topStyle==='rails'||c.basin))error('glassTop','A glass top needs a plain top panel without a basin.');
  if(c.basin){
    if(c.basin.widthMm>c.widthMm+2*BASIN.maxOverhangMm||c.basin.widthMm<c.widthMm-100)error('basin',`The basin should match the cabinet width: ${Math.round(c.widthMm-100)} to ${Math.round(c.widthMm+2*BASIN.maxOverhangMm)} mm.`);
    if(c.basin.depthMm<c.depthMm-50||c.basin.depthMm>c.depthMm+BASIN.maxOverhangMm+20)error('basin',`The basin should cover the cabinet depth: ${Math.round(c.depthMm-50)} to ${Math.round(c.depthMm+BASIN.maxOverhangMm+20)} mm.`);
    const rim=(c.mounting==='wall'?c.elevationMm??0:0)+c.heightMm+c.basin.heightMm;
    if(rim<780||rim>950)result.warnings.push(`The basin rim is ${Math.round(rim)} mm above the floor. About 850 mm suits most adults.`);
  }
  if(c.legs){
    if(wall)error('legs','Wall-hung cabinets cannot stand on legs.');
    else if(c.skirtingHeightMm<60)error('skirtingHeightMm','Legs need at least 60 mm clear height under the cabinet. Set the raised bottom to the leg height.');
    if(c.legs.insetMm*2+c.legs.sizeMm*2>Math.min(c.widthMm,c.depthMm))error('legs','The legs do not fit under the cabinet at this inset.');
    if(c.heightMm/Math.max(1,c.depthMm)>4.5)result.warnings.push('A tall, shallow cabinet on legs can tip. Fix it to the wall.');
    if(c.legs.section==='caster'){
      if(c.legs.stretcher!=='none')error('legs','Castors take no stretchers. Set stretchers to none.');
      if(c.skirtingHeightMm<c.legs.sizeMm+15)error('skirtingHeightMm',`A ${c.legs.sizeMm} mm castor needs at least ${c.legs.sizeMm+15} mm under the cabinet. Raise the castor height.`);
      if(c.heightMm>900)result.warnings.push('A cabinet over 900 mm on castors can tip when moved. Keep it low or fix it in place.');
    }
  }
  if(c.backPosition==='none')result.warnings.push(`No back panel: the carcass relies on its joints and fixings for rigidity. ${wall?'The hanging rail and hangers must carry the full load.':'Fix tall units to the wall or floor.'}`);
  if (result.blockingErrors.length) return result;
  const { widthMm: w, heightMm: h, depthMm: d, bodyThicknessMm: t, backThicknessMm: b, doorThicknessMm: dt, skirtingHeightMm: s } = c;
  const overrides=c.panelOverrides??{};
  const thickness=(id:string,fallback:number)=>overrides['cabinet/'+id]?.thicknessMm??fallback;
  const leftT=thickness('side-left',t),rightT=thickness('side-right',t),topT=thickness('top',t),bottomT=thickness('bottom',t),backT=thickness('back',b);
  const centerX=leftT+(w-leftT-rightT)/2;
  const innerW = w-leftT-rightT, innerH = h-s-topT-bottomT;
  const zStart = c.backPosition === 'outside' ? backT : 0, rearZ = cabinetRearZ(c), noBack = c.backPosition === 'none';
  const carcassD = d - zStart;
  const doorDepth=Math.max(...Array.from({length:c.doorCount},(_,i)=>thickness('door-'+(i+1),dt)),0);
  const frontReserve = c.doorCount&&!overlay ? doorDepth + c.doorGapMm : 0;
  const shelfD = d - rearZ - frontReserve - shelfFrontGapMm;
  const shelfW = innerW - 2 * c.shelfSideClearanceMm;
  const shelfThicknesses=Array.from({length:c.shelfCount},(_,i)=>thickness('shelf-'+(i+1),t));
  const opening = (innerH - shelfThicknesses.reduce((sum,value)=>sum+value,0)) / (c.shelfCount + 1);
  if (innerW < 50 || innerH < 50 || carcassD < 50 || (!noBack && (c.backPosition === 'outside' ? backT : rearZ) >= carcassD)) error('dimensions', 'The carcass needs usable internal width, height and depth.');
  if (!advanced&&c.shelfCount && (opening < 50 || shelfW < 50 || shelfD < 50)) error('shelfCount', 'Shelves must leave at least 50 mm clear openings and cut faces.');
  if (!advanced&&!overlay&&c.doorCount && (doorDepth + c.doorGapMm >= d - rearZ)) error('doorThicknessMm', 'Door thickness and gap leave no internal depth.');
  if (s > 0 && (s < 50 || d - c.plinthSetbackMm - thickness('plinth-front',t) < backT)) error('skirtingHeightMm', 'A plinth needs a 50 mm face and must fit between the back and front.');
  const usableW = c.stockWidthMm - 2 * c.stockMarginMm;
  const usableH = c.stockHeightMm - 2 * c.stockMarginMm;
  if (usableW <= 0 || usableH <= 0) error('stockMarginMm', 'Margins must leave positive usable stock dimensions.');
  if (result.blockingErrors.length) return result;
  const panels: Panel[] = [];
  const add = (id: string, label: string, role: Panel['role'], slot: Panel['materialSlot'], pw: number, ph: number, pt: number, position: Panel['pose']['positionMm'], rotation: Panel['pose']['rotationRad'],hingeSide?:'left'|'right',drawerTravelMm?:number,hingeSource?:'side'|'partition'|'frame',notches?:CornerNotch[],extras?:Partial<Pick<Panel,'doorKind'|'slideMm'|'faceProfile'|'faceDivisions'|'faceColumns'|'mirror'>>) => {
    if(id.startsWith('layout/')&&overrides['cabinet/'+id]?.thicknessMm!==undefined&&overrides['cabinet/'+id].thicknessMm!==pt)error('panelOverrides','Layout parts must use a board matching the configured body, back or door thickness. Change the configuration thickness first.');
    const assignment=materialForPanel(c,{panelId:'cabinet/'+id,materialSlot:slot});
    panels.push({ panelId: `cabinet/${id}`, componentId: id, label, role, materialSlot: slot, widthMm: pw, heightMm: ph, thicknessMm: pt, pose: { positionMm: position, rotationRad: rotation }, grainAxis: assignment.grainAxis??c.grainAxis, allowedRotationsDeg: (assignment.grainAxis??c.grainAxis) === 'none' ? [0, 90] : [0],...(hingeSide?{hingeSide}:{}),...(drawerTravelMm?{drawerTravelMm}:{}),...(hingeSource?{hingeSource}:{}),...(notches?.length?{notches,allowedRotationsDeg:[0] as (0|90)[]}: {}),...extras });
  };
  // Full-height sides. Top and bottom fit between them. Depth includes the back and inset doors.
  // On legs the sides stop at the bottom panel, so the carcass is a box lifted by the leg height.
  const sideBase=c.legs?s:0,sideH=h-sideBase-(c.topOverhang?topT:0);
  const purchased:PurchasedItem[]=[],glassParts:Panel[]=[],notes=new Set<string>(),boring:BoringOperation[]=[];
  if(c.glassSides){
    // Wide front/rear stiles carry the hinge plates and shelf support rows.
    const stile=90,rail=80,gw=carcassD-2*stile,gh=sideH-2*rail;
    if(gw<80||gh<100||noBack||groove||wall||c.backSetbackMm||c.topStyle==='rails'||c.basin||
       c.compartments?.some(a=>a.sections.some(q=>q.type==='drawer'||q.type==='divider'||q.appliance))){
      error('glassSides','Use framed sides on a floor display with a flush back, full top, at least 260 mm side depth, and no drawers, dividers or appliances.');
      return result;
    }
    for(const side of ['left','right'] as const){
      const pt=side==='left'?leftT:rightT,px=side==='left'?pt/2:w-pt/2;
      const frame=(part:string,pw:number,ph:number,y:number,z:number)=>{
        const id='side-'+side+'/'+part;
        if(thickness(id,pt)!==pt)error('panelOverrides','Keep every side frame member at the side thickness.');
        add(id,side+' side '+part,'side','body',pw,ph,pt,[px,sideBase+y,zStart+z],[0,-Math.PI/2,0]);
      };
      frame('front',stile,sideH,sideH/2,carcassD-stile/2);
      frame('rear',stile,sideH,sideH/2,stile/2);
      frame('lower',gw,rail,rail/2,carcassD/2);
      frame('upper',gw,rail,sideH-rail/2,carcassD/2);
      const id='side-'+side+'/pane';
      glassParts.push({...glassPart(id,'Glass side '+side,'shelf','glass-shelf',gw,gh,6,[px,sideBase+sideH/2,zStart+carcassD/2],[0,-Math.PI/2,0]),role:'side'});
      purchased.push({id:'cabinet/'+id+'/glass',category:'glass',label:'Side glazing',spec:'6 mm glass, confirm final rebate allowance',quantity:1,unit:'pcs',widthMm:gw,heightMm:gh,thicknessMm:6,parentId:'cabinet/'+id},
        {id:'cabinet/'+id+'/clips',category:'fixing',label:'Side glazing and frame fittings',spec:'Matched frame joints, gasket and glazing retainers',quantity:1,unit:'set'});
    }
    notes.add('Framed sides require a structural back. Confirm frame joints and support positions before cutting or drilling.');
  }else{
  add('side-left', 'Left side', 'side', 'body', carcassD, sideH, leftT, [leftT / 2, sideBase+sideH / 2, zStart + carcassD / 2], [0, -Math.PI / 2, 0]);
  add('side-right', 'Right side', 'side', 'body', carcassD, sideH, rightT, [w - rightT / 2, sideBase+sideH / 2, zStart + carcassD / 2], [0, -Math.PI / 2, 0]);
  }
  if(c.topStyle==='rails'){
    // Kitchen base and sink units: a worktop closes the top, so two stretcher rails hold the sides square.
    const railD=Math.min(TOP_RAIL_MM,carcassD/2);
    add('top-rail-front','Front top rail','top','body',innerW,railD,topT,[centerX,h-topT/2,zStart+carcassD-railD/2],[-Math.PI/2,0,0]);
    add('top-rail-rear','Rear top rail','top','body',innerW,railD,topT,[centerX,h-topT/2,zStart+railD/2],[-Math.PI/2,0,0]);
  }else if(c.topOverhang){
    // Dresser and sideboard tops sit on the sides and stand proud of the sides and front.
    const {sideMm,frontMm}=c.topOverhang;
    add('top','Top','top','body',w+2*sideMm,d+frontMm,topT,[w/2,h-topT/2,(d+frontMm)/2],[-Math.PI/2,0,0]);
  }else add('top', 'Top', 'top', 'body', innerW, carcassD, topT, [centerX, h - topT / 2, zStart + carcassD / 2], [-Math.PI / 2, 0, 0]);
  add('bottom', 'Bottom', 'bottom', 'body', innerW, carcassD, bottomT, [centerX, s + bottomT / 2, zStart + carcassD / 2], [-Math.PI / 2, 0, 0]);
  if(c.arch){
    if(innerW<160||innerH<innerW/2+100||c.widthMm>1200||
       (advanced?cabinetCompartments(c).some(a=>a.doorCount||a.sections.some(q=>q.external||q.appliance)):c.doorCount))
      error('arch','Choose an open display between 160 mm clear and 1200 mm overall, without doors, drawer fronts or appliances.');
    else purchased.push(detail('arch','arch','Arched display surround',[w/2,sideBase+sideH/2,d+9],w,sideH,18));
  }
  const appliances:CabinetAppliance[]=[];
  if(c.topStyle==='rails'&&c.mounting==='wall')notes.add('Top rails suit floor units under a worktop. A wall unit shows its top, so use a top panel.');
  let backSplit=false;
  if (!noBack) {
    const outside=c.backPosition==='outside',extra=groove?2*((c.grooveDepthMm??GROOVE.depthMm)-GROOVE.playMm):0;
    const bw=outside?w:innerW+extra,bh=outside?h:innerH+extra,bx=outside?0:leftT-extra/2,by=outside?0:s+bottomT-extra/2;
    const material=materialForPanel(c,{panelId:'cabinet/back',materialSlot:'back'}),rotate=(material.grainAxis??c.grainAxis)==='none';
    const pieces=splitBack(bw,bh,(material.stockWidthMm??c.stockWidthMm)-2*c.stockMarginMm,(material.stockHeightMm??c.stockHeightMm)-2*c.stockMarginMm,rotate,advanced?partitionCentres(c,leftT,innerH,t).map(x=>x-bx):[]);
    backSplit=pieces.length>1;
    pieces.forEach((piece,i)=>add(backSplit?`back-${i+1}`:'back',backSplit?`Back ${i+1}`:'Back','back','back',piece.width,piece.height,backT,[bx+piece.x+piece.width/2,by+piece.y+piece.height/2,rearZ-backT/2],[0,0,0]));
    if(backSplit){
      const profiles=pieces.flatMap(piece=>piece.joints.filter(joint=>!joint.onPartition));
      notes.add(`Back split into ${pieces.length} pieces to fit the sheet.${profiles.length?' Joints without a partition behind them use H-profile joiners.':' Every joint lands on a partition.'}`);
      for(const [i,joint]of profiles.entries())purchased.push({id:`cabinet/back/joint-${i+1}`,category:'fixing',label:'Back joining profile',spec:BACK_JOINT_PROFILE,quantity:1,unit:'pcs',lengthMm:Math.round(joint.lengthMm)});
    }
    if(groove){
      const offset=c.grooveOffsetMm??GROOVE.offsetMm,depth=c.grooveDepthMm??GROOVE.depthMm;
      if(depth>=Math.min(leftT,rightT,topT,bottomT)/2+.001)error('grooveDepthMm','The back groove may cut at most half the carcass board thickness.');
      for(const panel of panels)if(['side','top','bottom'].includes(panel.role)&&panel.componentId!=='top-rail-front')panel.machining=[{kind:'groove',edge:'back',offsetMm:offset,widthMm:backT+.5,depthMm:depth}];
    }
  }
  if(!advanced&&c.shelfCount){const limit=Math.min(...shelfThicknesses.map(value=>shelfSpanLimitMm('particleboard',value)));if(shelfW>limit)notes.add(`Shelves span ${Math.round(shelfW)} mm, more than about ${limit} mm for general storage. Add a divider or use a thicker or stiffer board.`);}
  for (let i = 0; !advanced&&i < c.shelfCount; i++) {
    add(`shelf-${i + 1}`, `Shelf ${i + 1}`, 'shelf', 'body', shelfW, shelfD, shelfThicknesses[i], [centerX, s + bottomT + opening * (i + 1) + shelfThicknesses.slice(0,i).reduce((sum,value)=>sum+value,0) + shelfThicknesses[i] / 2, rearZ + shelfD / 2], [-Math.PI / 2, 0, 0]);
  }
  const doorW = ((overlay?w:innerW) - (c.doorCount + 1) * c.doorGapMm) / (c.doorCount || 1);
  for (let i = 0; !advanced&&i < c.doorCount; i++) {
    const leafT=thickness('door-'+(i+1),dt),leafH=(overlay?h-s-(c.topOverhang?topT:0):innerH) - 2 * c.doorGapMm,position:[number,number,number]=[(overlay?0:leftT) + c.doorGapMm + doorW / 2 + i * (doorW + c.doorGapMm), overlay?s+(h-s)/2:s + bottomT + innerH / 2, overlay?d+c.doorGapMm+leafT/2:d - leafT / 2];
    const chosen=c.doorCount===1?c.hingeSide:undefined,side=chosen??(c.doorCount===1||i===0?'left':'right');
    add(`door-${i + 1}`, `Door ${i + 1}`, 'door', 'front', doorW, leafH, leafT, position, [0, 0, 0], chosen);
    purchased.push(...hingeItems({id:`cabinet/door-${i+1}`,widthMm:doorW,heightMm:leafH,positionMm:position,thicknessMm:leafT,hingeSide:side,doorType:'slab',sliding:false,overlay,hingeSource:'side'}));
    purchased.push(...handleItems(c.handleType??'none',{id:`cabinet/door-${i+1}`,kind:'door',widthMm:doorW,heightMm:leafH,positionMm:position,thicknessMm:leafT,hingeSide:side},elevation));
  }
  const openings:CabinetOpening[]=[];
  const hardware=advanced?buildCompartments(c,add,error,value=>openings.push(value),{buy:item=>purchased.push(item),glass:part=>glassParts.push(part),warn:(message,target,fix)=>{notes.add(message);if(target)locate.set(message,{target,...(fix?{fix}:{})});},bore:operation=>boring.push(operation),appliance:value=>appliances.push(value)}):[];
  if(wall){
    // Steel rail under the top, behind the back when the setback leaves a service void.
    const railPosition:[number,number,number]=[centerX,h-topT-30,(c.backSetbackMm??0)>=15?(c.backSetbackMm??0)/2:rearZ+10];
    hardware.push({id:'mounting/rail',label:'Wall hanging rail',lengthMm:innerW,diameterMm:12,positionMm:railPosition,kind:'hanging-rail'});
    purchased.push(...wallMountItems(innerW,h,c.wallSubstrate??'unknown',railPosition));
  }
  if(panels.length>256)error('compartments','This review supports at most 256 sheet parts. Reduce sections or drawers.');
  if(c.glassTop){
    const top=panels.find(p=>p.componentId==='top')!,gw=top.widthMm-2*GLASS_TOP.insetMm,gd=top.heightMm-2*GLASS_TOP.insetMm,position:[number,number,number]=[top.pose.positionMm[0],h+GLASS_TOP.thicknessMm/2+1,top.pose.positionMm[2]];
    glassParts.push(glassPart('glass-top','Glass top','shelf','glass-shelf',gw,gd,GLASS_TOP.thicknessMm,position,[-Math.PI/2,0,0]));
    purchased.push({id:'cabinet/glass-top/glass',category:'glass',label:'Glass top',spec:`${GLASS_TOP.thicknessMm} mm toughened glass, polished edges, on clear bumper pads`,quantity:1,unit:'pcs',widthMm:Math.round(gw),heightMm:Math.round(gd),thicknessMm:GLASS_TOP.thicknessMm,parentId:'cabinet/glass-top'});
  }
  if(c.basin){
    const {widthMm:bw,depthMm:bd,heightMm:bh}=c.basin;
    purchased.push({id:'cabinet/basin',category:'sanitary',label:'Washbasin',spec:`Ceramic vanity basin ${Math.round(bw)} × ${Math.round(bd)} mm, ${Math.round(bh)} mm deep rim, with tap hole, waste and trap`,quantity:1,unit:'pcs',widthMm:bw,heightMm:bd,thicknessMm:bh,positionMm:[w/2,h+bh/2,bd/2]});
    notes.add('Washbasin: drill the top for the waste, seal the cut edges against water, and check the trap position before assembly.');
  }
  if(c.legs)purchased.push(...legItems(c.legs,{widthMm:w,depthMm:d,zStartMm:0,legHeightMm:s}));
  if (s > 0&&!c.legs) add('plinth-front', 'Recessed plinth', 'plinth', 'body', innerW, s, thickness('plinth-front',t), [centerX, s / 2, d - c.plinthSetbackMm - thickness('plinth-front',t) / 2], [0, 0, 0]);
  if(s>0&&!c.legs&&innerW>PLINTH_RAIL_FROM_MM){
    // Wide plinths: a rear rail plus cross rails under main partitions (or evenly spaced) carry the bottom panel.
    const plinthT=thickness('plinth-front',t),front=d-c.plinthSetbackMm-plinthT,length=front-zStart-t;
    add('plinth-rear','Plinth rear rail','plinth','body',innerW,s,thickness('plinth-rear',t),[centerX,s/2,zStart+t/2],[0,0,0]);
    const centres=advanced?partitionCentres(c,leftT,innerH,t):[],count=Math.ceil(innerW/PLINTH_RAIL_FROM_MM)-1;
    const xs=(centres.length?centres:Array.from({length:count},(_,i)=>leftT+innerW*(i+1)/(count+1))).slice(0,6);
    if(length>=50)xs.forEach((x,i)=>add(`plinth-rail-${i+1}`,`Plinth cross rail ${i+1}`,'plinth','body',length,s,thickness(`plinth-rail-${i+1}`,t),[x,s/2,zStart+t+length/2],[0,-Math.PI/2,0]));
  }
  hingeAndDoorChecks(c,panels,glassParts,purchased,boring,notes,error);
  if(!wall&&(h>STABILITY.heightMm||h/d>STABILITY.ratio)){
    notes.add(`Floor unit ${Math.round(h)} mm high and ${Math.round(d)} mm deep can tip forward. Fix it to the wall with anti-tip straps.`);
    purchased.push({id:'cabinet/mounting/anti-tip',category:'fixing',label:'Anti-tip wall straps',spec:'Steel strap or bracket from the cabinet top to the wall, with wall plugs',quantity:2,unit:'pcs'});
  }
  jointSchedule(panels,purchased,boring);
  result.warnings.push(...notes);
  if(c.corner)cornerReturn(c,{w,d,t,leftT,rightT},{panels,glassParts,purchased,boring,hardware},result,error);
  lightingSchedule(purchased,result.warnings);
  const banding=new Map<string,EdgeBandingLine>();
  for (const panel of panels) {
    if (!Number.isFinite(panel.widthMm)||!Number.isFinite(panel.heightMm)||!Number.isFinite(panel.thicknessMm)||panel.thicknessMm<=0||panel.widthMm < 50 || panel.heightMm < 50) error(panel.panelId, `${panel.label} has an invalid cut face or a face below 50 mm.`);
    const assignment=materialForPanel(c,panel);
    // Edge banding: left/right bands run along the height and shorten the width; top/bottom shorten the height.
    const band=(edge:'top'|'bottom'|'left'|'right')=>assignment.edges?.[edge]?assignment.edgeThicknessMm?.[edge]??0:0;
    for(const edge of ['top','bottom','left','right'] as const){const edgingId=assignment.edges?.[edge];if(!edgingId)continue;
      const length=edge==='top'||edge==='bottom'?panel.widthMm:panel.heightMm,key=edgingId+'|'+(assignment.edgeThicknessMm?.[edge]??'');
      const line=banding.get(key)??{edgingId,...(assignment.edgeThicknessMm?.[edge]!==undefined?{thicknessMm:assignment.edgeThicknessMm[edge]}:{}),edges:0,lengthMm:0,withTrimMm:0};
      line.edges++;line.lengthMm+=length;line.withTrimMm+=length+EDGE_TRIM_MM;banding.set(key,line);}
    if(c.edgeBandDeduct){const cutW=panel.widthMm-band('left')-band('right'),cutH=panel.heightMm-band('top')-band('bottom');if(cutW!==panel.widthMm||cutH!==panel.heightMm)panel.cutMm={width:cutW,height:cutH};}
    const cut=cutSize(panel);
    const panelStockW=assignment?.stockWidthMm?assignment.stockWidthMm-2*c.stockMarginMm:usableW;
    const panelStockH=assignment?.stockHeightMm?assignment.stockHeightMm-2*c.stockMarginMm:usableH;
    const fits = cut.width <= panelStockW && cut.height <= panelStockH;
    const rotatedFits = panel.allowedRotationsDeg.includes(90) && cut.height <= panelStockW && cut.width <= panelStockH;
    if (!fits && !rotatedFits) {
      const message=`${panel.label}: ${Number(panel.widthMm.toFixed(2))} × ${Number(panel.heightMm.toFixed(2))} mm does not fit usable stock ${Number(panelStockW.toFixed(2))} × ${Number(panelStockH.toFixed(2))} mm (${panel.grainAxis} grain). Choose larger stock in Sheets or a suitable board in Materials before cutting.`;
      (result.stockIssues??=[]).push({field:panel.panelId,message});
      result.warnings.push(message);
    }
  }
  for(const id of Object.keys(overrides)) if(!panels.some(panel=>panel.panelId===id)&&!(backSplit&&id==='cabinet/back')) error('panelOverrides','Remove materials from deleted panels before applying this construction change.');
  if (!result.blockingErrors.length) {result.panels = panels;if(openings.length)result.openings=openings;if(hardware.length)result.hardware=hardware;if(purchased.length)result.purchased=purchased;if(glassParts.length)result.glassParts=glassParts;if(appliances.length)result.appliances=appliances;if(boring.length)result.boring=boring;if(banding.size)result.edgeBanding=[...banding.values()].map(line=>({...line,lengthMm:Math.round(line.lengthMm),withTrimMm:Math.round(line.withTrimMm)}));result.overallMm=finishedEnvelope(panels,glassParts,purchased);}
  return result;
}

/** Back pieces that each fit usable stock. Cuts prefer partition centres; other joints need a joining profile. */
export function splitBack(width:number,height:number,stockW:number,stockH:number,rotate:boolean,partitions:number[]){
  const fits=(pw:number,ph:number)=>(pw<=stockW+.01&&ph<=stockH+.01)||(rotate&&ph<=stockW+.01&&pw<=stockH+.01);
  if(fits(width,height)||stockW<=0||stockH<=0)return [{x:0,y:0,width,height,joints:[] as {onPartition:boolean;lengthMm:number}[]}];
  const longSide=rotate?Math.max(stockW,stockH):stockH,rows=Math.max(1,Math.ceil(height/longSide-1e-9)),rowH=height/rows;
  const maxW=Math.max(rowH<=stockH+.01?stockW:0,rotate&&rowH<=stockW+.01?stockH:0);
  const cuts:{x:number;onPartition:boolean}[]=[];
  if(maxW>0){
    let start=0;
    while(width-start>maxW+.01){
      const candidates=partitions.filter(x=>x>start+50&&x-start<=maxW+.01&&width-x>=50);
      const next=candidates.length?{x:Math.max(...candidates),onPartition:true}:{x:start+(width-start)/Math.ceil((width-start)/maxW),onPartition:false};
      cuts.push(next);start=next.x;
    }
  }
  const columns=[0,...cuts.map(cut=>cut.x),width];
  const pieces:{x:number;y:number;width:number;height:number;joints:{onPartition:boolean;lengthMm:number}[]}[]=[];
  for(let r=0;r<rows;r++)for(let k=0;k+1<columns.length;k++){
    const joints=[...(k+1<columns.length-1?[{onPartition:cuts[k].onPartition,lengthMm:rowH}]:[]),...(r+1<rows?[{onPartition:false,lengthMm:columns[k+1]-columns[k]}]:[])];
    pieces.push({x:columns[k],y:r*rowH,width:columns[k+1]-columns[k],height:rowH,joints});
  }
  return pieces;
}
/** X centres of the main compartment partitions, matching buildCompartments' door-frame shift. */
export function partitionCentres(c:CabinetInput,innerX:number,innerH:number,t:number){
  const comps=cabinetCompartments(c),frames=doorFrameLayout(comps,innerH,t,c.doorGapMm),centres:number[]=[];
  let x=innerX;
  comps.forEach((comp,i)=>{if(i)centres.push(x-t/2-(frames[i].leftFrame?t/2:0));x+=comp.widthMm+t;});
  return centres;
}
/** Axis-aligned extents of posed panels in cabinet coordinates (origin at the rear-left base corner). */
function finishedEnvelope(panels:Panel[],glass:Panel[],items:PurchasedItem[]){
  const details=items.filter(i=>i.shape).map(i=>({widthMm:i.widthMm!,heightMm:i.heightMm!,thicknessMm:i.thicknessMm!,pose:{positionMm:i.positionMm!,rotationRad:[0,0,0] as [number,number,number]}}));
  return envelope([...panels,...glass,...details]);
}

export function envelope(panels:Pick<Panel,'widthMm'|'heightMm'|'thicknessMm'|'pose'>[]){
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(const p of panels){
    const [rx,ry,rz]=p.pose.rotationRad,cx=Math.cos(rx),sx=Math.sin(rx),cy=Math.cos(ry),sy=Math.sin(ry),cz=Math.cos(rz),sz=Math.sin(rz);
    // Rotation matrix for Euler XYZ (three.js default order).
    const m=[[cy*cz,-cy*sz,sy],[cx*sz+sx*sy*cz,cx*cz-sx*sy*sz,-sx*cy],[sx*sz-cx*sy*cz,sx*cz+cx*sy*sz,cx*cy]];
    const half=[p.widthMm/2,p.heightMm/2,p.thicknessMm/2];
    for(let a=0;a<3;a++){const e=Math.abs(m[a][0])*half[0]+Math.abs(m[a][1])*half[1]+Math.abs(m[a][2])*half[2];lo[a]=Math.min(lo[a],p.pose.positionMm[a]-e);hi[a]=Math.max(hi[a],p.pose.positionMm[a]+e);}
  }
  if(!panels.length)return {width:0,height:0,depth:0};
  const r=(v:number)=>Math.round(v*10)/10;
  return {width:r(hi[0]-Math.min(lo[0],0)),height:r(hi[1]-Math.min(lo[1],0)),depth:r(hi[2]-Math.min(lo[2],0))};
}

const horizontal=(p:Panel)=>Math.abs(p.pose.rotationRad[0]+Math.PI/2)<1e-9&&p.pose.rotationRad[1]===0;
/** Hinge heights per hinged leaf, moved clear of fixed shelves on the hinge side; leaf size warnings; hinge boring. */
export function hingeAndDoorChecks(c:CabinetInput,panels:Panel[],glassParts:Panel[],purchased:PurchasedItem[],boring:BoringOperation[],notes:Set<string>,error:(field:string,message:string)=>void){
  const fixed=panels.filter(p=>horizontal(p)&&['shelf','top','bottom'].includes(p.role)&&!p.label.startsWith('Adjustable'));
  for(const leaf of [...panels,...glassParts].filter(p=>p.role==='door')){
    if(!leaf.doorKind&&leaf.widthMm>MAX_LEAF_WIDTH_MM)notes.add(`${leaf.label}: ${Math.round(leaf.widthMm)} mm wide. Hinged leaves over ${MAX_LEAF_WIDTH_MM} mm sag and strain the hinges; add a leaf or narrow the compartment.`);
    if(!leaf.glazing&&leaf.heightMm>TALL_DOOR_MM){
      notes.add(`Doors over ${TALL_DOOR_MM} mm tall can warp. A concealed door straightener is listed for each tall board leaf.`);
      purchased.push({id:leaf.panelId+'/straightener',category:'fixing',label:'Door straightener',spec:`Concealed aluminium straightener routed into the back of a ${Math.round(leaf.heightMm)} mm leaf`,quantity:1,unit:'pcs',parentId:leaf.panelId});
    }
    const hinges=purchased.find(item=>item.parentId===leaf.panelId&&item.category==='hinge');
    if(!hinges||leaf.doorKind)continue;
    // Legacy single-carcass leaves carry no saved side: use the door-animation rule, and only warn on shelf clashes
    // so designs saved before hinge boring existed stay valid.
    const legacy=!leaf.hingeSide,side:'left'|'right'=leaf.hingeSide??(leaf.pose.positionMm[0]<=c.widthMm/2?'left':'right');
    const bottom=leaf.pose.positionMm[1]-leaf.heightMm/2,edge=leaf.pose.positionMm[0]+(side==='left'?-1:1)*leaf.widthMm/2;
    const blockers=fixed.filter(p=>{const lo=p.pose.positionMm[0]-p.widthMm/2,hi=p.pose.positionMm[0]+p.widthMm/2;return side==='left'?lo<=edge+50&&hi>=edge+1:hi>=edge-50&&lo<=edge-1;});
    const clear=(y:number)=>blockers.every(p=>Math.abs(bottom+y-p.pose.positionMm[1])>=p.thicknessMm/2+HINGE.shelfClearanceMm);
    const placed:number[]=[];
    for(const ideal of hingePositions(leaf.heightMm,hinges.quantity)){
      const options=[0,...Array.from({length:8},(_,i)=>[(i+1)*16,-(i+1)*16]).flat()].map(delta=>ideal+delta).filter(y=>y>=HINGE.cupDiameterMm&&y<=leaf.heightMm-HINGE.cupDiameterMm&&placed.every(other=>Math.abs(other-y)>=2*HINGE.cupDiameterMm));
      const y=options.find(clear);
      if(y===undefined){const message=`${leaf.label}: a hinge near ${Math.round(ideal)} mm meets a fixed shelf. Move the shelf or use an adjustable shelf.`;if(legacy)notes.add(message);else error(leaf.panelId,message);continue;}
      placed.push(y);
    }
    const x=side==='left'?HINGE.cupEdgeMm+HINGE.cupDiameterMm/2:leaf.widthMm-HINGE.cupEdgeMm-HINGE.cupDiameterMm/2,points=placed.map(y=>[Math.round(x*10)/10,Math.round(y*10)/10] as [number,number]);
    if(!leaf.glazing)boring.push({id:leaf.componentId+'/hinge-cups',panelId:leaf.panelId,kind:'hinge-cup',diameterMm:HINGE.cupDiameterMm,depthMm:HINGE.cupDepthMm,count:points.length,pointsMm:points,note:`${HINGE.cupDiameterMm} mm cups, ${HINGE.cupEdgeMm} mm from the ${side} edge.`});
    boring.push({id:leaf.componentId+'/hinge-plates',panelId:leaf.panelId,kind:'hinge-plate',diameterMm:5,depthMm:10,count:2*points.length,pointsMm:points,note:`Mounting plates on the carcass at the same heights (measured from the leaf bottom), screw holes ${HINGE.plateSetbackMm} mm from the front edge${c.doorPosition==='overlay'?'':' plus the door thickness for inset doors'}.`});
  }
}
/** Cam-and-dowel fittings per carcass joint and back fixings by perimeter. Review quantities only. */
export function jointSchedule(panels:Panel[],purchased:PurchasedItem[],boring:BoringOperation[]){
  let fittings=0,backFixings=0;
  for(const p of panels){
    if(p.role==='back'){backFixings+=Math.ceil(2*(p.widthMm+p.heightMm)/BACK_FIXING_PITCH_MM);continue;}
    if(p.role==='drawer'||p.role==='door'||p.label.startsWith('Adjustable')||p.role==='side')continue;
    const length=horizontal(p)?p.heightMm:p.role==='plinth'?p.heightMm:p.widthMm,count=2*fittingsPerJoint(length);
    fittings+=count;
    boring.push({id:p.componentId+'/joints',panelId:p.panelId,kind:'joint',diameterMm:15,depthMm:12.5,count,note:`${count/2} cam-and-dowel fittings at each end (${Math.round(length)} mm joint).`});
  }
  if(fittings)purchased.push({id:'cabinet/fittings/cams',category:'fixing',label:'Cam fittings with 8 mm dowels',spec:'15 mm cam housing, connecting bolt and 8 × 30 mm dowel',quantity:fittings,unit:'set'});
  if(backFixings)purchased.push({id:'cabinet/fittings/back',category:'fixing',label:'Back panel fixings',spec:`Screws or nails every ${BACK_FIXING_PITCH_MM} mm around the back`,quantity:backFixings,unit:'pcs'});
}


export const CORNER_LAYOUTS=['hang-door','hang-open','shelves-hang-open','shelves-hang-doors'] as const;
export type CornerReturnLayout=typeof CORNER_LAYOUTS[number];
/**
 * Ready-made return layouts. The end next to the corner is open, so it holds hanging space; shelves sit at the far end
 * between the end side and a partition. Compartments run left to right as seen from the return's front.
 */
export function cornerReturnCompartments(c:Pick<CabinetInput,'depthMm'|'heightMm'|'skirtingHeightMm'|'bodyThicknessMm'>&{corner:Pick<CabinetCorner,'side'|'returnWidthMm'>},layout:CornerReturnLayout):CabinetCompartment[]{
  const t=c.bodyThicknessMm,inner=c.corner.returnWidthMm-c.depthMm-t,left=c.corner.side==='left',hinge:'left'|'right'=left?'left':'right';
  const section=(id:string,type:'hanging'|'shelf',o:Partial<CabinetCompartment['sections'][number]>={})=>({id,heightMm:0,type,shelfCount:type==='shelf'?5:0,shelfMode:'adjustable' as const,external:false,rodOffsetMm:50,slideClearanceMm:12.7,drawers:[],children:[],...o});
  // Full-height hanging with the rail at the standard height. A hat shelf would bear on the open corner end, so there is none.
  const hanging=[section('section-1','hanging',{rodOffsetMm:Math.max(50,c.heightMm-t-ROD_HEIGHT_MM.single)})];
  if(layout==='hang-door'||layout==='hang-open')return [{id:'return-1',widthMm:inner,doorCount:layout==='hang-door'?1:0,hingeSide:hinge,sections:hanging}];
  const shelfW=Math.min(400,Math.max(200,(inner-t)/2)),hangW=inner-t-shelfW,doors=layout==='shelves-hang-doors'?1:0;
  const shelves={id:'return-shelves',widthMm:shelfW,doorCount:doors,hingeSide:hinge,sections:[section('section-1','shelf')]};
  const hang={id:'return-hang',widthMm:hangW,doorCount:doors,hingeSide:(left?'right':'left') as 'left'|'right',sections:hanging};
  return left?[shelves,hang]:[hang,shelves];
}

/** Door style of the first main compartment with doors, so ready-made return fronts match the main ones. */
function frontStyle(c:CabinetInput):Partial<CabinetCompartment>{
  const source=cabinetCompartments(c).find(comp=>comp.doorCount>0);
  if(!source)return {};
  const style:Partial<CabinetCompartment>={};
  if(source.doorType)style.doorType=source.doorType;
  if(source.handleType)style.handleType=source.handleType;
  if(source.faceDivisions)style.faceDivisions=source.faceDivisions;
  return style;
}

/** Euler XYZ (three.js order) to a row-major rotation matrix, and back. */
function eulerMatrix([rx,ry,rz]:[number,number,number]){
  const cx=Math.cos(rx),sx=Math.sin(rx),cy=Math.cos(ry),sy=Math.sin(ry),cz=Math.cos(rz),sz=Math.sin(rz);
  return [[cy*cz,-cy*sz,sy],[cx*sz+sx*sy*cz,cx*cz-sx*sy*sz,-sx*cy],[sx*sz-cx*sy*cz,sx*cz+cx*sy*sz,cx*cy]];
}
function matrixEuler(m:number[][]):[number,number,number]{
  const clean=(v:number)=>Math.abs(v)<1e-12?0:v,y=Math.asin(Math.max(-1,Math.min(1,m[0][2])));
  return Math.abs(m[0][2])<.9999999?[clean(Math.atan2(-m[1][2],m[2][2])),clean(y),clean(Math.atan2(-m[0][1],m[0][0]))]:[clean(Math.atan2(m[2][1],m[1][1])),clean(y),0];
}

/**
 * L corner units: the return is calculated as its own carcass (same boards, fronts and rules), its end next to the corner
 * is left open into the main carcass, and every part is turned 90° onto the adjacent wall. Return top and bottom butt the
 * main carcass front edge, so the main compartments that sit behind the return must stay open (no doors or drawer fronts).
 */
function cornerReturn(c:CabinetInput,box:{w:number;d:number;t:number;leftT:number;rightT:number},out:{panels:Panel[];glassParts:Panel[];purchased:PurchasedItem[];boring:BoringOperation[];hardware:CabinetHardware[]},result:Calculation,error:(field:string,message:string,target?:string)=>void){
  const corner=c.corner!,{w,d,t,leftT,rightT}=box,left=corner.side==='left',rd=corner.returnDepthMm??d,rw=corner.returnWidthMm;
  if(c.mounting==='wall')return error('corner','Corner returns are floor-standing only for now.');
  if(rw<d+2*t+100)return error('corner',`The return must run at least ${Math.ceil(d+2*t+100)} mm from the main back so it has a usable opening.`);
  if(rd>w-leftT-rightT-100)return error('corner','The main cabinet must be at least 100 mm wider than the return depth.');
  // Main compartments behind the return must stay open into it.
  const comps=cabinetCompartments(c);
  let x=leftT;const spans=comps.map(comp=>{const span={comp,from:x,to:x+comp.widthMm};x+=comp.widthMm+t;return span;});
  const behind=spans.filter(span=>left?span.from<rd-1:span.to>w-rd+1);
  for(const {comp} of behind){
    const fronted=(comp.doorCount??0)>0||comp.sections.some(sec=>sec.external);
    if(fronted)error('corner',`Compartment ${comps.indexOf(comp)+1} sits behind the corner return. Remove its doors and drawer fronts so it opens into the return.`,`layout/${comp.id}`);
  }
  if(!c.compartmentMode&&c.doorCount)error('corner','Corner units need a compartment layout with the compartment behind the return left open. Switch to compartments first.');
  const edge=behind.length?(left?behind[behind.length-1].to:behind[0].from):left?leftT:w-rightT,gap=left?edge-rd:(w-rd)-edge;
  if(gap>20)result.warnings.push(`About ${Math.round(gap)} mm of the main cabinet between the return and the next door is open. Set the corner compartment so its partition lines up with the return front.`);
  const removed=left?'side-right':'side-left',hinge:'left'|'right'=left?'left':'right';
  const lw=rw-d+t,rest={...c};delete rest.corner;
  const overrides=Object.fromEntries(Object.entries(c.panelOverrides??{}).filter(([id])=>id.startsWith('cabinet/return-')).map(([id,v])=>['cabinet/'+id.slice(15),v]));
  const ret:CabinetInput={...rest,widthMm:lw,depthMm:rd,shelfCount:0,doorCount:0,panelOverrides:overrides,compartmentMode:'manual',
    compartments:corner.returnCompartments??cornerReturnCompartments({...c,corner},corner.layout??'hang-door').map(comp=>comp.doorCount?{...comp,...frontStyle(c)}:comp)};
  const r=calculateCabinet(ret);
  if(r.blockingErrors.length){for(const e of r.blockingErrors)error('corner',`Corner return: ${e.message}`);return;}
  // Overlay fronts on the main carcass stand proud of its front edge: trim return leaves at the corner end to clear them.
  if(c.doorPosition==='overlay'){
    const limit=left?lw-t-c.doorThicknessMm-c.doorGapMm:t+c.doorThicknessMm+c.doorGapMm;
    for(const leaf of [...r.panels,...(r.glassParts??[])]){
      if(leaf.role!=='door')continue;
      const edge=leaf.pose.positionMm[0]+(left?1:-1)*leaf.widthMm/2,cut=left?edge-limit:limit-edge;
      if(cut<=0)continue;
      leaf.widthMm-=cut;leaf.pose.positionMm[0]+=(left?-1:1)*cut/2;
      if(!left)for(const op of r.boring??[])if(op.panelId===leaf.panelId&&op.pointsMm)op.pointsMm=op.pointsMm.map(([px,py])=>[px-cut,py]);
      for(const item of r.purchased??[])if(item.parentId===leaf.panelId&&item.category==='handle'&&item.positionMm&&(left?item.positionMm[0]>leaf.pose.positionMm[0]:item.positionMm[0]<leaf.pose.positionMm[0]))item.positionMm=[item.positionMm[0]+(left?-1:1)*cut,item.positionMm[1],item.positionMm[2]];
    }
  }
  const yaw=left?Math.PI/2:-Math.PI/2,turn=eulerMatrix([0,yaw,0]);
  const point=([px,py,pz]:[number,number,number]):[number,number,number]=>left?[pz,py,rw-px]:[w-pz,py,d-t+px];
  const vector=([vx,vy,vz]:[number,number,number]):[number,number,number]=>left?[vz,vy,-vx]:[-vz,vy,vx];
  const rename=(id:string)=>id.startsWith('cabinet/')?'cabinet/return-'+id.slice(8):'return-'+id;
  const pose=(p:Panel):Panel=>{const m=eulerMatrix(p.pose.rotationRad),turned=turn.map(row=>[0,1,2].map(j=>row[0]*m[0][j]+row[1]*m[1][j]+row[2]*m[2][j]));
    return {...p,panelId:rename(p.panelId),componentId:'return-'+p.componentId,label:'Return – '+p.label,frontYaw:yaw,pose:{positionMm:point(p.pose.positionMm),rotationRad:matrixEuler(turned)}};};
  // Shelves, separators, pins, slides or hinges that would bear on the missing end side have nothing to carry them.
  const gone='cabinet/'+removed,openEnd=left?lw-t:t,reaches=(p:Panel)=>horizontal(p)&&['shelf','divider'].includes(p.role)&&Math.abs(p.pose.positionMm[0]+(left?1:-1)*p.widthMm/2-openEnd)<5;
  const blocked=r.boring?.some(op=>op.panelId===gone&&op.kind!=='joint')||r.panels.some(reaches);
  if(blocked)return error('corner',`Corner return: the end next to the corner is open, so it cannot carry shelf pins, drawer slides or hinges. Use hanging or open space there, or hinge the return door on the ${hinge} side.`);
  out.panels.push(...r.panels.filter(p=>p.panelId!==gone).map(pose));
  out.glassParts.push(...(r.glassParts??[]).map(pose));
  out.boring.push(...(r.boring??[]).filter(op=>op.panelId!==gone).map(op=>{const moved={...op,id:rename(op.id),panelId:rename(op.panelId)};delete moved.linesMm;return moved;}));
  out.purchased.push(...(r.purchased??[]).filter(i=>i.parentId!==gone&&i.id!=='cabinet/lighting/driver').map(i=>({...i,id:rename(i.id),...(i.parentId?{parentId:rename(i.parentId)}:{}),...(i.positionMm?{positionMm:point(i.positionMm)}:{}),...(i.directionMm?{directionMm:vector(i.directionMm)}:{})})));
  out.hardware.push(...(r.hardware??[]).map(h=>({...h,id:rename(h.id),positionMm:point(h.positionMm),axis:'z' as const})));
  out.purchased.push({id:'cabinet/corner/connectors',category:'fixing',label:'Corner connector bolts',spec:'Join the return top, bottom and back edge to the main carcass front',quantity:6,unit:'pcs'});
  // Leaf-width warnings were raised before the corner trim; re-check against the trimmed leaves.
  const wide=r.panels.some(p=>p.role==='door'&&!p.doorKind&&p.widthMm>MAX_LEAF_WIDTH_MM);
  for(const warning of r.warnings)if(!warning.startsWith('LED lighting:')&&!result.warnings.includes(warning)&&(wide||!/Hinged leaves over/.test(warning)))result.warnings.push(`Corner return: ${warning}`);
  result.warnings.push('Corner unit: the home planner places it by its main footprint; check the return against the side wall.');
}
