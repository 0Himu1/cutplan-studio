/**
 * Cabinetry placed in a home: a cabinet product = a preset from `src/lib/furniture/presets.ts`
 * plus the user's option choices (door style, sliding/hinged, handles, hinge side). The cabinet input is
 * rebuilt from (preset, size, options) so resizing never breaks it; layouts edited in the advanced form
 * are kept as-is (params.custom = 'yes') and only re-dimensioned. Pure; mm.
 */
import { CABINET_PRESETS, cabinetPreset, presetById, type CabinetPresetId } from '../furniture/presets.ts';
import { calculateFurniture, furnitureInput, type FurnitureInput } from '../furniture/families.ts';
import { panelBounds } from '../furniture/editor.ts';
import { archOutline } from '../furniture/detail-profiles.ts';
import type { Panel } from '../furniture/cabinet.ts';
import type { Furniture, ParamValue } from './model.ts';

export const CABINET_PREFIX = 'cabinet:';

/** Calculations are pure, so cache them per cabinet object (renders re-read the same cabinets many times). */
const calcCache = new WeakMap<FurnitureInput, ReturnType<typeof calculateFurniture>>();
export function calculateCached(input: FurnitureInput) {
  let calc = calcCache.get(input);
  if (!calc) { calc = calculateFurniture(input); calcCache.set(input, calc); }
  return calc;
}
export const isCabinetProduct = (product: string) => product.startsWith(CABINET_PREFIX);
export const cabinetProductId = (preset: CabinetPresetId) => `${CABINET_PREFIX}${preset}`;
export const presetIdOf = (product: string) => (isCabinetProduct(product) ? product.slice(CABINET_PREFIX.length) : '') as CabinetPresetId;

export type DoorStyle = 'preset' | 'slab' | 'shaker' | 'grooved' | 'mirror' | 'glass-alu' | 'glass-wood' | 'none';
export type DoorKind = 'preset' | 'hinged' | 'sliding';
export type HandleStyle = 'preset' | 'knob' | 'bar' | 'profile' | 'push' | 'none';
export const DOOR_STYLES: { value: DoorStyle; label: string; hint: string }[] = [
  { value: 'preset', label: 'As designed', hint: 'The doors this product normally has.' },
  { value: 'slab', label: 'Wooden', hint: 'Solid board doors, cut on the CNC.' },
  { value: 'shaker', label: 'Shaker', hint: 'Board doors with a routed recessed centre panel.' },
  { value: 'grooved', label: 'Grooved', hint: 'Fluted or beadboard fronts with routed vertical grooves.' },
  { value: 'mirror', label: 'Mirror', hint: 'Board doors with a bonded mirror.' },
  { value: 'glass-alu', label: 'Glass · aluminium frame', hint: 'Bought-in glass in an aluminium frame.' },
  { value: 'glass-wood', label: 'Glass · wooden frame', hint: 'Bought-in glass in a timber frame.' },
  { value: 'none', label: 'No doors', hint: 'Open front.' },
];
export const HANDLES: { value: HandleStyle; label: string }[] = [
  { value: 'preset', label: 'As designed' }, { value: 'bar', label: 'Bar' }, { value: 'knob', label: 'Knob' }, { value: 'profile', label: 'Edge profile' }, { value: 'push', label: 'Push to open' }, { value: 'none', label: 'None' },
];
export const DEFAULT_CABINET_PARAMS: Record<string, ParamValue> = { doors: 'preset', doorKind: 'preset', handle: 'preset', hinge: 'auto', custom: 'no' };

/** Presets that can swap into each other as "layouts" of the same kind of product. */
export const LAYOUT_FAMILIES: CabinetPresetId[][] = [
  ['wardrobe-2-door', 'wardrobe-2-door-sliding', 'wardrobe-3-door'], ['showcase', 'crockery-unit'], ['open-shelf', 'study-hutch'], ['bookshelf', 'corner-shelf', 'partition'], ['study-unit', 'dressing-unit'],
  ['custom-hanging', 'custom-shelves', 'custom-drawers', 'custom-open'],
];
export const layoutsFor = (preset: CabinetPresetId) => LAYOUT_FAMILIES.find(family => family.includes(preset)) ?? [preset];

/** Ergonomic hints (soft) for a cabinet's size, in plain language. */
export function cabinetHints(preset: CabinetPresetId, input: FurnitureInput): string[] {
  const hints: string[] = [], d = input.depthMm, h = input.heightMm, top = (input.elevationMm ?? 0) + h;
  if ((preset.startsWith('wardrobe') || preset === 'custom-hanging') && d < 580) hints.push(`Depth ${Math.round(d)} mm is tight for hangers — 580–600 mm keeps clothes clear of the doors.`);
  if (preset === 'study-unit' && (h < 720 || h > 760)) hints.push('Desks are usually 720–750 mm high.');
  if (preset === 'bedside-table' && (h < 450 || h > 650)) hints.push('Bedside tables sit within about 50 mm of the mattress top (450–600 mm).');
  if ((preset === 'bookshelf' || preset === 'corner-shelf') && d > 350) hints.push('Books need only 250–300 mm; deeper shelves waste space.');
  if (preset === 'tv-unit' && (input.elevationMm ?? 0) > 450) hints.push('A floating TV unit usually hangs 200–450 mm above the floor.');
  if (top > 2700) hints.push('The top is above 2.7 m — check the ceiling height.');
  return hints;
}

/** Rebuild a cabinet from its preset, size and option choices; errors come back in plain language. */
export function buildCabinet(product: string, size: { width: number; height: number; depth: number; elevation: number }, params: Record<string, ParamValue>): { input: FurnitureInput; errors: string[] } {
  const preset = presetById(presetIdOf(product));
  if (!preset) return { input: cabinetPreset('open-shelf'), errors: ['Unknown cabinet product.'] };
  const input = cabinetPreset(preset.id, { widthMm: size.width, heightMm: size.height, depthMm: size.depth, ...(preset.mounting === 'wall' ? { elevationMm: size.elevation } : {}) });
  const doors = String(params.doors ?? 'preset') as DoorStyle, kind = String(params.doorKind ?? 'preset') as DoorKind, handle = String(params.handle ?? 'preset') as HandleStyle, hinge = String(params.hinge ?? 'auto');
  const errors: string[] = [];
  let extraDoors = false;
  if (input.builtIn && doors !== 'preset') {
    const style = doors === 'none' ? 'open' : doors;
    const { upper, left, right } = input.builtIn;
    if (upper) {
      if (upper.style !== 'open') { upper.style = style; extraDoors = true; }
      if (upper.outerStyle && upper.outerStyle !== 'open') { upper.outerStyle = style; extraDoors = true; }
    }
    for (const tower of [left, right]) {
      if (tower && !['rounded', 'arch', 'hanging', 'open'].includes(tower.style)) { tower.style = style; extraDoors = true; }
    }
  }
  if (input.compartments) {
    const withDoors = input.compartments.filter(c => c.doorCount > 0);
    input.compartments = input.compartments.map(c => {
      if (c.doorCount === 0) return c;
      let next = { ...c };
      if (doors !== 'preset') next = { ...next, doorType: doors, sections: next.sections.map(s => { const { doorType: _preset, ...rest } = s; void _preset; return rest; }) };
      if (kind !== 'preset') next = c.doorCount === 2 ? { ...next, doorKind: kind } : next;
      if (hinge !== 'auto' && c.doorCount === 1) next = { ...next, hingeSide: hinge as 'left' | 'right' };
      if (handle !== 'preset') { const { handleType: _own, ...rest } = next; void _own; next = rest; }
      return next;
    });
    if (kind === 'sliding' && !withDoors.some(c => c.doorCount === 2)) errors.push('Sliding doors need a bay with two doors. Pick a layout with paired doors.');
    if (doors !== 'preset' && doors !== 'none' && !withDoors.length && !extraDoors) errors.push('This layout is open-fronted; there are no doors to change.');
  }
  if (handle !== 'preset') input.handleType = handle;
  if (hinge !== 'auto') input.hingeSide = hinge as 'left' | 'right';
  const calc = calculateFurniture(input);
  return { input, errors: [...errors, ...calc.blockingErrors.map(e => e.message)] };
}

/** Keep a placed cabinet's input in step with its footprint, height above floor and options. */
export function syncCabinet(f: Furniture): { item: Furniture; errors: string[] } {
  if (!isCabinetProduct(f.product)) return { item: f, errors: [] };
  if (f.params.custom === 'yes' && f.cabinet) {
    const preset = presetById(presetIdOf(f.product));
    const input = furnitureInput({ ...f.cabinet, widthMm: f.width, heightMm: f.height, depthMm: f.depth, ...(preset?.mounting === 'wall' ? { elevationMm: f.elevation } : {}) });
    if (!input) return { item: f, errors: ['These sizes do not work with the custom layout. Undo, or reset the layout.'] };
    const calc = calculateFurniture(input);
    return { item: { ...f, cabinet: input }, errors: calc.blockingErrors.map(e => e.message) };
  }
  const { input, errors } = buildCabinet(f.product, f, f.params);
  return { item: { ...f, cabinet: input }, errors };
}

/** Panels of a placed cabinet, in the furniture's local frame: x across (centred), y back→front (centred), z up from the floor. */
export type CabinetBox = { round?: 'left' | 'right'; lx: number; ly: number; z0: number; z1: number; w: number; d: number; role: 'body' | 'front' | 'back' | 'glass' | 'rod' };
export function cabinetBoxes(f: Pick<Furniture, 'width' | 'depth' | 'elevation' | 'cabinet'>): CabinetBox[] {
  if (!f.cabinet) return [];
  const calc = calculateCached(f.cabinet), out: CabinetBox[] = [];
  const box = (panel: Panel, role: CabinetBox['role']) => {
    const { min, max } = panelBounds(panel);
    out.push({ lx: (min[0] + max[0]) / 2 - f.width / 2, ly: (min[2] + max[2]) / 2 - f.depth / 2, z0: f.elevation + min[1], z1: f.elevation + max[1], w: max[0] - min[0], d: max[2] - min[2], role });
  };
  for (const panel of calc.panels) box(panel, panel.role === 'door' || panel.panelId.endsWith('/face') || panel.role === 'plinth' ? 'front' : panel.role === 'back' ? 'back' : 'body');
  for (const glass of calc.glassParts ?? []) box(glass, 'glass');
  for (const rod of calc.hardware ?? []) out.push({ lx: rod.positionMm[0] - f.width / 2, ly: rod.positionMm[2] - f.depth / 2, z0: f.elevation + rod.positionMm[1] - rod.diameterMm / 2, z1: f.elevation + rod.positionMm[1] + rod.diameterMm / 2, w: rod.axis==='z'?rod.diameterMm:rod.lengthMm, d: rod.axis==='z'?rod.lengthMm:rod.diameterMm, role: 'rod' });
  for (const item of calc.purchased ?? []) {
    if (!item.positionMm) continue;
    if (item.category==='leg' && f.cabinet.legs && item.lengthMm && !item.directionMm) {
      const [x,y,z]=item.positionMm, side=f.cabinet.legs.sizeMm;
      out.push({lx:x-f.width/2, ly:z-f.depth/2, z0:f.elevation+y-item.lengthMm/2, z1:f.elevation+y+item.lengthMm/2, w:side, d:side, role:'rod'});
    }
    if (!item.shape) continue;
    const [x, y, z] = item.positionMm, w = item.widthMm!, h = item.heightMm!, d = item.thicknessMm!;
    const base: CabinetBox = { lx: x - f.width/2, ly: z - f.depth/2, z0: f.elevation+y-h/2, z1: f.elevation+y+h/2, w, d, role: item.shape === 'mirror' ? 'glass' : 'front' };
    if (item.shape === 'arch') {
      // The home viewer extrudes upright boxes. Slice the curved head along the profile.
      const arc = archOutline(w, h).slice(5, -1), rim = w - arc[0][0];
      for (const sign of [-1, 1]) out.push({...base, lx: base.lx + sign*(w-rim)/2, w: rim});
      for (let i=1; i<arc.length; i++) {
        const [a, ay] = arc[i-1], [b, by] = arc[i];
        out.push({...base, lx: base.lx+(a+b-w)/2, w: a-b, z0: base.z0+(ay+by)/2});
      }
    } else {
      if (item.shape === 'round-left' || item.shape === 'round-right') base.round = item.shape === 'round-left' ? 'left' : 'right';
      out.push(base);
    }
  }
  return out;
}

/** Front elevation rectangles (x from the left edge, y up from the cabinet bottom) for previews and thumbnails. */
export type FrontRect = { x: number; y: number; w: number; h: number; role: CabinetBox['role']; z: number };
export function cabinetFront(input: FurnitureInput): FrontRect[] {
  const boxes = cabinetBoxes({width: input.widthMm, depth: input.depthMm, elevation: 0, cabinet: input});
  const rects:FrontRect[] = boxes.map(b => ({
    x: b.lx + (input.widthMm-b.w)/2, y: b.z0, w: b.w, h: b.z1-b.z0,
    role: b.role, z: b.ly + (input.depthMm+b.d)/2
  }));
  for (const panel of calculateCached(input).panels) {
    if (!panel.mirror && !panel.faceProfile) continue;
    const {min,max}=panelBounds(panel), w=max[0]-min[0], h=max[1]-min[1];
    if (w<80) continue;
    const columns=panel.faceProfile==='grooved'?Math.min(12,Math.floor(w/35)):panel.faceColumns??1;
    const rows=panel.faceDivisions??1;
    const inset=panel.faceProfile==='grooved'?5:Math.min(42,w/columns/5,h/rows/5);
    for(let col=0;col<columns;col++)for(let row=0;row<rows;row++){
      rects.push({x:min[0]+col*w/columns+inset,y:min[1]+row*h/rows+inset,w:w/columns-2*inset,h:h/rows-2*inset,
        role:panel.mirror?'glass':'front',z:max[2]+.01});
    }
  }
  return rects.sort((a,b)=>a.z-b.z);
}

/** Everything the inspector's Review step shows. */
export function cabinetReview(input: FurnitureInput) {
  const calc = calculateFurniture(input);
  const boring = new Map<string, number>();
  for (const op of calc.boring ?? []) boring.set(op.kind, (boring.get(op.kind) ?? 0) + op.count);
  const proud = calc.overallMm ? calc.overallMm.depth - input.depthMm : 0;
  return { panels: calc.panels.length, purchased: calc.purchased ?? [], warnings: [...calc.warnings.filter(w => !w.startsWith('Proposed construction')), ...(proud > .1 ? [`Fronts stand ${Math.round(proud)} mm in front of the ${Math.round(input.depthMm)} mm carcass. Keep that space clear in front of the unit.`] : [])], errors: calc.blockingErrors.map(e => e.message),
    overall: calc.overallMm, edgeBanding: calc.edgeBanding ?? [], boring: [...boring].map(([kind, holes]) => ({ kind, holes })) };
}

export { CABINET_PRESETS };
