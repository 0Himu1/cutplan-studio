import type {CornerNotch} from './panel-contour.ts';
import { materialForPanel,parseMaterialDefaults,parseOverrides, type MaterialDefaults,type PanelOverrides } from './materials.ts';
import {buildCompartments,cabinetRearZ,validCompartments,CABINET_OPTION_KEYS,type CabinetCompartment,type CabinetHardware,type CabinetOpening} from './compartments.ts';
import {HANDLE_TYPES,WALL_SUBSTRATES,handleItems,hingeItems,wallMountItems,type HandleType,type PurchasedItem,type WallSubstrate} from './purchased.ts';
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
};
export type Panel = {
  panelId: string; componentId: string; label: string;
  role: 'side' | 'top' | 'bottom' | 'back' | 'shelf' | 'door' | 'plinth' | 'divider' | 'drawer';
  materialSlot: 'body' | 'back' | 'front';
  widthMm: number; heightMm: number; thicknessMm: number;
  pose: { positionMm: [number, number, number]; rotationRad: [number, number, number] };
  grainAxis: CabinetInput['grainAxis']; allowedRotationsDeg: (0 | 90)[];
  hingeSide?:'left'|'right';
  drawerTravelMm?:number;
  hingeSource?:'side'|'partition'|'frame';
  notches?:CornerNotch[];
  /** Two-track sliding leaf; presentation slides instead of swinging. */
  doorKind?:'sliding';
  /** Presentation-only travel along X when fully open (front sliding leaf). */
  slideMm?:number;
  /** Set only on bought-in glass parts (Calculation.glassParts), never on sheet parts. */
  glazing?:'alu-frame'|'wood-frame'|'glass-shelf';
};
export type Calculation = {
  schemaVersion: 1; engineVersion: string; templateKey: string;
  manufacturingApproved: false; eligibleForQuote: false;
  panels: Panel[]; blockingErrors: { field: string; message: string }[]; warnings: string[];
  stockIssues?: {field:string;message:string}[];
  hardware?: CabinetHardware[];
  openings?: CabinetOpening[];
  /** Glass & hardware schedule lines (bought in; never nested or CNC-cut). */
  purchased?: PurchasedItem[];
  /** Glass doors and shelves with poses for 3D and presentation only; never sheet parts. */
  glassParts?: Panel[];
};

const numericKeys = ['widthMm', 'heightMm', 'depthMm', 'bodyThicknessMm', 'backThicknessMm', 'doorThicknessMm', 'shelfCount', 'doorCount', 'skirtingHeightMm', 'shelfSideClearanceMm', 'doorGapMm', 'plinthSetbackMm', 'stockWidthMm', 'stockHeightMm', 'stockMarginMm'] as const;
const keys = new Set<string>([...numericKeys, 'backPosition', 'grainAxis', 'panelOverrides','materialDefaults','doorPosition','compartmentMode','compartments',...CABINET_OPTION_KEYS]);

export function calculateCabinet(value: unknown, shelfFrontGapMm=25.4): Calculation {
  const result: Calculation = {
    schemaVersion: 1, engineVersion: ENGINE_VERSION, templateKey: TEMPLATE_KEY,
    manufacturingApproved: false, eligibleForQuote: false, panels: [], blockingErrors: [],
    warnings: ['Proposed construction only. Drawings, joints, hardware and load limits need manufacturing approval. No quotation or CNC release is permitted.']
  };
  const error = (field: string, message: string) => result.blockingErrors.push({ field, message });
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
  if (!['none', 'width', 'height'].includes(record.grainAxis as string)) error('grainAxis', 'Choose a supported grain direction.');
  if(record.panelOverrides !== undefined && !parseOverrides(record.panelOverrides)) error('panelOverrides','Panel materials are invalid.');
  if(record.materialDefaults!==undefined&&!parseMaterialDefaults(record.materialDefaults))error('materialDefaults','Invalid board defaults or preview colors.');
  if(record.doorPosition!==undefined&&!['inset','overlay'].includes(String(record.doorPosition)))error('doorPosition','Choose inset or overlay doors.');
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
  const wall=c.mounting==='wall',elevation=wall?c.elevationMm??0:0;
  if(!wall&&(c.elevationMm??0)>0)error('elevationMm','Floor-standing cabinets sit on the floor. Choose wall-mounted to lift the cabinet.');
  if((c.backSetbackMm??0)>0&&c.backPosition!=='inset')error('backSetbackMm','Only an inset back can be set forward from the rear edge.');
  if(wall){
    if(c.skirtingHeightMm!==0)error('skirtingHeightMm','Wall-hung cabinets do not have a floor plinth.');
    if(c.widthMm>2400||c.heightMm>2400||c.depthMm>650)error('dimensions','Wall-hung cabinets are limited to 2400 W × 2400 H × 650 D mm pending qualification.');
    if(elevation+c.heightMm>2700)result.warnings.push(`The cabinet top is ${Math.round(elevation+c.heightMm)} mm above the floor. Check the ceiling height and any cornice.`);
    if((c.wallSubstrate??'unknown')==='unknown')result.warnings.push('Wall substrate is unknown. Survey the wall and choose anchors before installation.');
    result.warnings.push('Wall-hung cabinet: a qualified installer must confirm the substrate, anchors and load before use. No load rating is implied.');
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
  const add = (id: string, label: string, role: Panel['role'], slot: Panel['materialSlot'], pw: number, ph: number, pt: number, position: Panel['pose']['positionMm'], rotation: Panel['pose']['rotationRad'],hingeSide?:'left'|'right',drawerTravelMm?:number,hingeSource?:'side'|'partition'|'frame',notches?:CornerNotch[],extras?:Pick<Panel,'doorKind'|'slideMm'>) => {
    if(id.startsWith('layout/')&&overrides['cabinet/'+id]?.thicknessMm!==undefined&&overrides['cabinet/'+id].thicknessMm!==pt)error('panelOverrides','Layout parts must use a board matching the configured body, back or door thickness. Change the configuration thickness first.');
    const assignment=materialForPanel(c,{panelId:'cabinet/'+id,materialSlot:slot});
    panels.push({ panelId: `cabinet/${id}`, componentId: id, label, role, materialSlot: slot, widthMm: pw, heightMm: ph, thicknessMm: pt, pose: { positionMm: position, rotationRad: rotation }, grainAxis: assignment.grainAxis??c.grainAxis, allowedRotationsDeg: (assignment.grainAxis??c.grainAxis) === 'none' ? [0, 90] : [0],...(hingeSide?{hingeSide}:{}),...(drawerTravelMm?{drawerTravelMm}:{}),...(hingeSource?{hingeSource}:{}),...(notches?.length?{notches,allowedRotationsDeg:[0] as (0|90)[]}: {}),...extras });
  };
  // Full-height sides. Top and bottom fit between them. Depth includes the back and inset doors.
  add('side-left', 'Left side', 'side', 'body', carcassD, h, leftT, [leftT / 2, h / 2, zStart + carcassD / 2], [0, -Math.PI / 2, 0]);
  add('side-right', 'Right side', 'side', 'body', carcassD, h, rightT, [w - rightT / 2, h / 2, zStart + carcassD / 2], [0, -Math.PI / 2, 0]);
  add('top', 'Top', 'top', 'body', innerW, carcassD, topT, [centerX, h - topT / 2, zStart + carcassD / 2], [-Math.PI / 2, 0, 0]);
  add('bottom', 'Bottom', 'bottom', 'body', innerW, carcassD, bottomT, [centerX, s + bottomT / 2, zStart + carcassD / 2], [-Math.PI / 2, 0, 0]);
  if (!noBack) add('back', 'Back', 'back', 'back', c.backPosition === 'outside' ? w : innerW, c.backPosition === 'outside' ? h : innerH, backT, [c.backPosition === 'outside'?w/2:centerX, c.backPosition === 'outside' ? h / 2 : s + bottomT + innerH / 2, rearZ - backT / 2], [0, 0, 0]);
  for (let i = 0; !advanced&&i < c.shelfCount; i++) {
    add(`shelf-${i + 1}`, `Shelf ${i + 1}`, 'shelf', 'body', shelfW, shelfD, shelfThicknesses[i], [centerX, s + bottomT + opening * (i + 1) + shelfThicknesses.slice(0,i).reduce((sum,value)=>sum+value,0) + shelfThicknesses[i] / 2, rearZ + shelfD / 2], [-Math.PI / 2, 0, 0]);
  }
  const doorW = ((overlay?w:innerW) - (c.doorCount + 1) * c.doorGapMm) / (c.doorCount || 1);
  const purchased:PurchasedItem[]=[],glassParts:Panel[]=[],notes=new Set<string>();
  for (let i = 0; !advanced&&i < c.doorCount; i++) {
    const leafT=thickness('door-'+(i+1),dt),leafH=(overlay?h-s:innerH) - 2 * c.doorGapMm,position:[number,number,number]=[(overlay?0:leftT) + c.doorGapMm + doorW / 2 + i * (doorW + c.doorGapMm), overlay?s+(h-s)/2:s + bottomT + innerH / 2, overlay?d+c.doorGapMm+leafT/2:d - leafT / 2];
    const chosen=c.doorCount===1?c.hingeSide:undefined,side=chosen??(c.doorCount===1||i===0?'left':'right');
    add(`door-${i + 1}`, `Door ${i + 1}`, 'door', 'front', doorW, leafH, leafT, position, [0, 0, 0], chosen);
    purchased.push(...hingeItems({id:`cabinet/door-${i+1}`,widthMm:doorW,heightMm:leafH,positionMm:position,thicknessMm:leafT,hingeSide:side,doorType:'slab',sliding:false,overlay,hingeSource:'side'}));
    purchased.push(...handleItems(c.handleType??'none',{id:`cabinet/door-${i+1}`,kind:'door',widthMm:doorW,heightMm:leafH,positionMm:position,thicknessMm:leafT,hingeSide:side},elevation));
  }
  const openings:CabinetOpening[]=[];
  const hardware=advanced?buildCompartments(c,add,error,value=>openings.push(value),{buy:item=>purchased.push(item),glass:part=>glassParts.push(part),warn:message=>notes.add(message)}):[];
  result.warnings.push(...notes);
  if(wall){
    // Steel rail under the top, behind the back when the setback leaves a service void.
    const railPosition:[number,number,number]=[centerX,h-topT-30,(c.backSetbackMm??0)>=15?(c.backSetbackMm??0)/2:rearZ+10];
    hardware.push({id:'mounting/rail',label:'Wall hanging rail',lengthMm:innerW,diameterMm:12,positionMm:railPosition,kind:'hanging-rail'});
    purchased.push(...wallMountItems(innerW,h,c.wallSubstrate??'unknown',railPosition));
  }
  if(panels.length>256)error('compartments','This review supports at most 256 sheet parts. Reduce sections or drawers.');
  if (s > 0) add('plinth-front', 'Recessed plinth', 'plinth', 'body', innerW, s, thickness('plinth-front',t), [centerX, s / 2, d - c.plinthSetbackMm - thickness('plinth-front',t) / 2], [0, 0, 0]);
  for (const panel of panels) {
    if (!Number.isFinite(panel.widthMm)||!Number.isFinite(panel.heightMm)||!Number.isFinite(panel.thicknessMm)||panel.thicknessMm<=0||panel.widthMm < 50 || panel.heightMm < 50) error(panel.panelId, `${panel.label} has an invalid cut face or a face below 50 mm.`);
    const assignment=materialForPanel(c,panel);
    const panelStockW=assignment?.stockWidthMm?assignment.stockWidthMm-2*c.stockMarginMm:usableW;
    const panelStockH=assignment?.stockHeightMm?assignment.stockHeightMm-2*c.stockMarginMm:usableH;
    const fits = panel.widthMm <= panelStockW && panel.heightMm <= panelStockH;
    const rotatedFits = panel.allowedRotationsDeg.includes(90) && panel.heightMm <= panelStockW && panel.widthMm <= panelStockH;
    if (!fits && !rotatedFits) {
      const message=`${panel.label}: ${Number(panel.widthMm.toFixed(2))} × ${Number(panel.heightMm.toFixed(2))} mm does not fit usable stock ${Number(panelStockW.toFixed(2))} × ${Number(panelStockH.toFixed(2))} mm (${panel.grainAxis} grain). Choose larger stock in Sheets or a suitable board in Materials before cutting.`;
      (result.stockIssues??=[]).push({field:panel.panelId,message});
      result.warnings.push(message);
    }
  }
  for(const id of Object.keys(overrides)) if(!panels.some(panel=>panel.panelId===id)) error('panelOverrides','Remove materials from deleted panels before applying this construction change.');
  if (!result.blockingErrors.length) {result.panels = panels;if(openings.length)result.openings=openings;if(hardware.length)result.hardware=hardware;if(purchased.length)result.purchased=purchased;if(glassParts.length)result.glassParts=glassParts;}
  return result;
}


