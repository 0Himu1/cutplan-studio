/**
 * Custom cabinet: any width, height and depth on one wall, made of parts that the workshop can build.
 * Every part is a normal cabinet of the home, so its cut list, drawings and later edits work as usual. Pure; mm.
 */
import { catalogItem, reconcile } from './catalog.ts';
import { buildCabinet, cabinetProductId, presetIdOf, syncCabinet } from './cabinetry.ts';
import { faceGeometry, freeSpans, type Face } from './elevation.ts';
import { deleteElements } from './geometry.ts';
import type { Furniture, HomeData, ParamValue } from './model.ts';
import { newFurniture, nextTag, withAnchor } from './placement.ts';
import { presetById, type CustomPartId } from '../furniture/presets.ts';

export type PartInside = Exclude<CustomPartId, 'custom-wall'>;
export const PART_INSIDES: { value: PartInside; label: string }[] = [
  { value: 'custom-hanging', label: 'Hanging' }, { value: 'custom-shelves', label: 'Shelves' }, { value: 'custom-drawers', label: 'Shelves and drawers' }, { value: 'custom-open', label: 'Open shelves' },
];
export const PART_WIDTH = { min: 300, max: 1200, usual: 900 };
export const MAX_PARTS = 20;
/** Tallest floor part: a side is cut from a sheet of 2438 mm. */
const TALL = 2400;
const LOFT = { min: 300, max: 1000 };

/** A part with a width typed by the user keeps it (`width`); the others share what is left. */
export type CustomPart = { inside: PartInside; width?: number };
export interface CustomCabinet {
  /** Where the cabinet starts, in view x of the wall. */
  from: number; width: number; height: number; depth: number;
  /** Height above the floor; more than 0 makes a wall-hung cabinet. */
  elevation: number;
  /** A door style, or KEEP to leave the doors of the placed parts as they are. */
  doors: string; parts: CustomPart[];
}
export const KEEP = 'keep';
export type Problem = { error: string };
const isProblem = <T extends object>(value: T | Problem): value is Problem => 'error' in value;
const text = (mm: number) => `${Math.round(mm)} mm`;

export const partCount = (width: number) => Math.min(MAX_PARTS, Math.max(1, Math.ceil(width / PART_WIDTH.usual - 1e-6)));

/** Widths of the parts. They add up to the whole width. */
export function partWidths(width: number, parts: CustomPart[], show = text): number[] | Problem {
  const fixed = parts.reduce((sum, part) => sum + (part.width ?? 0), 0), open = parts.filter(part => part.width === undefined).length, each = open ? (width - fixed) / open : 0;
  if (!parts.length) return { error: 'Add a part.' };
  if (!open && Math.abs(fixed - width) > 1) return { error: `The parts are ${show(fixed)} wide together, but the cabinet is ${show(width)}. Clear one width, and it takes the rest.` };
  const widths = parts.map(part => part.width ?? each);
  if (!open) widths[widths.length - 1] += width - fixed;
  const wrong = widths.findIndex(w => w < PART_WIDTH.min - 0.01 || w > PART_WIDTH.max + 0.01);
  if (wrong >= 0) return { error: `Part ${wrong + 1} would be ${show(Math.max(0, widths[wrong]))} wide. A part can be ${show(PART_WIDTH.min)} to ${show(PART_WIDTH.max)}.` };
  return widths;
}

/** Height of the parts from the bottom up. A tall cabinet gets a loft, a second row above it. */
export function partRows(height: number, hung: boolean, show = text): number[] | Problem {
  if (hung) { const [min, max] = presetById('custom-wall')!.limits.heightMm; return height < min || height > max ? { error: `A wall-hung cabinet can be ${show(min)} to ${show(max)} high.` } : [height]; }
  if (height <= TALL) return [height];
  const loft = Math.max(LOFT.min, height - TALL);
  return loft > LOFT.max ? { error: `The height can be up to ${show(TALL + LOFT.max)}.` } : [height - loft, loft];
}

type Piece = { row: number; column: number; product: string; x: number; width: number; height: number; elevation: number };
/** Parts to build, or the first reason why they cannot be built. */
export function customPieces(cabinet: CustomCabinet, show = text): Piece[] | Problem {
  const hung = cabinet.elevation > 0, widths = partWidths(cabinet.width, cabinet.parts, show), rows = partRows(cabinet.height, hung, show);
  if (isProblem(widths)) return widths;
  if (isProblem(rows)) return rows;
  const pieces: Piece[] = [];
  let z = cabinet.elevation;
  for (const [row, height] of rows.entries()) {
    let x = cabinet.from;
    for (const [i, width] of widths.entries()) {
      const id: CustomPartId = hung || row > 0 ? 'custom-wall' : cabinet.parts[i].inside, { depthMm: [d0, d1], heightMm: [h0, h1] } = presetById(id)!.limits;
      const name = id === 'custom-wall' ? 'A wall-hung part' : `“${PART_INSIDES.find(p => p.value === id)!.label}”`;
      if (cabinet.depth < d0 || cabinet.depth > d1) return { error: `${name} can be ${show(d0)} to ${show(d1)} deep.` };
      if (height < h0 || height > h1) return { error: `${name} can be ${show(h0)} to ${show(h1)} high.` };
      const piece = { row, column: i, product: cabinetProductId(id), x, width, height, elevation: z };
      const { errors } = buildCabinet(piece.product, { ...piece, depth: cabinet.depth }, partParams(id, cabinet.doors));
      if (errors.length) return { error: `Part ${i + 1}: ${errors[0]}` };
      pieces.push(piece); x += width;
    }
    z += height;
  }
  return pieces;
}
const partParams = (id: CustomPartId, doors: string): Record<string, ParamValue> => ({ ...catalogItem(cabinetProductId(id))!.defaults.params, ...(id === 'custom-open' || doors === KEEP ? {} : { doors }) });

/** Read a placed cabinet back, so that it can be changed as a whole. */
export function readCustom(home: HomeData, parts: Furniture[]): { face: Face; cabinet: CustomCabinet } | Problem {
  const anchor = parts[0]?.anchor, face = anchor && { wallId: anchor.wallId, side: anchor.side }, g = face && faceGeometry(home, face), items = g ? g.items.filter(item => parts.some(part => part.id === item.id)) : [];
  if (!face || items.length !== parts.length) return { error: 'Attach the cabinet to a wall to change it as a whole.' };
  if (parts.some(part => !part.product.startsWith('cabinet:custom-'))) return { error: 'One part is another kind of cabinet now, so the whole cannot be changed. Change its parts one by one.' };
  const elevation = Math.min(...items.map(item => item.z0)), row = items.filter(item => item.z0 < elevation + 1).sort((a, b) => a.x0 - b.x0), from = Math.min(...items.map(item => item.x0)), width = Math.max(...items.map(item => item.x1)) - from;
  // Widths that differ were typed; the ones like the last part share the rest.
  const last = row.at(-1)!.f.width, doors = [...new Set(parts.filter(part => part.product !== cabinetProductId('custom-open')).map(part => String(part.params.doors ?? 'preset')))];
  const list = row.map(({ f }): CustomPart => { const id = presetIdOf(f.product) as CustomPartId; return { inside: id === 'custom-wall' ? 'custom-shelves' : id, ...(Math.abs(f.width - last) > 0.5 ? { width: f.width } : {}) }; });
  return { face, cabinet: { from, width, height: Math.max(...items.map(item => item.z1)) - elevation, depth: Math.max(...row.map(item => item.f.depth)), elevation, doors: doors.length === 1 ? doors[0] : KEEP, parts: list } };
}

/** The placed parts by row and column, to keep what the user changed in them. */
function placedParts(old: Furniture[], g: { toX: (u: number) => number }): Furniture[][] {
  const rows: Furniture[][] = [];
  for (const part of [...old].sort((a, b) => a.elevation - b.elevation)) { const row = rows.at(-1); if (row && part.elevation - row[0].elevation < 1) row.push(part); else rows.push([part]); }
  return rows.map(row => row.sort((a, b) => g.toX(a.anchor?.offset ?? 0) - g.toX(b.anchor?.offset ?? 0)));
}

/**
 * Place the whole cabinet on a wall face. With `old`, the parts of a placed cabinet are changed instead:
 * a part of the same kind at the same place keeps its tag, its options and a layout made by hand.
 */
export function placeCustom(home: HomeData, face: Face, cabinet: CustomCabinet, newId: () => string, show = text, old: Furniture[] = []): { home: HomeData; ids: string[] } | Problem {
  if (old.length) home = deleteElements(home, old.map(part => part.id));
  const g = faceGeometry(home, face);
  if (!g) return { error: 'That wall no longer exists.' };
  const end = cabinet.from + cabinet.width, top = cabinet.elevation + cabinet.height;
  if (top > g.height + 1) return { error: `The top would be ${show(top)} above the floor, but the wall is ${show(g.height)} high.` };
  if (!freeSpans(g, cabinet.elevation, top).some(([a, b]) => cabinet.from >= a - 1 && end <= b + 1)) return { error: 'There is not enough free space here. A door, a window, another item or the end of the wall is in the way.' };
  const pieces = customPieces(cabinet, show);
  if (isProblem(pieces)) return pieces;
  let next = home;
  const ids: string[] = [], before = placedParts(old, g), group = old[0]?.group ?? newId();
  for (const piece of pieces) {
    const item = catalogItem(piece.product)!, there = before[piece.row]?.[piece.column], same = there?.product === item.id ? there : undefined, id = same?.id ?? newId(), base = same ?? newFurniture(next, item, id, { x: 0, y: 0 });
    const params = partParams(item.cabinet as CustomPartId, cabinet.doors);
    const sized = reconcile(item, { ...base, width: piece.width, height: piece.height, depth: cabinet.depth, elevation: piece.elevation, params: same ? { ...same.params, ...(cabinet.doors === KEEP || item.cabinet === 'custom-open' ? {} : { doors: cabinet.doors }) } : params, tag: same?.tag ?? nextTag({ ...next, elements: { ...next.elements, ...Object.fromEntries(old.map(part => [part.id, part])) } }, item.tagPrefix) }, 'size');
    const { errors } = syncCabinet(sized);
    if (errors.length) return { error: `${sized.tag}: ${errors[0]}` };
    if (pieces.length > 1) sized.group = group; else delete sized.group;
    const placed = withAnchor(next, sized, { wallId: face.wallId, side: face.side, offset: g.toU(piece.x + piece.width / 2), gap: 0 });
    if (!placed) return { error: 'Could not attach the cabinet to this wall.' };
    next = { ...next, elements: { ...next.elements, [id]: placed } };
    ids.push(id);
  }
  return { home: next, ids };
}
