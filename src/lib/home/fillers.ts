/**
 * Filler strips: boards that close the space between a cabinet and the ceiling, a side wall or a neighbour.
 * They are parts of the cabinet, so they move, copy and delete with it. Also the cut list and the fitting notes
 * of the whole cabinet. Pure; mm.
 */
import { cutSize } from '../furniture/cabinet.ts';
import { calculateCached } from './cabinetry.ts';
import { catalogItem } from './catalog.ts';
import { faceGeometry, type FaceGeometry } from './elevation.ts';
import type { Furniture, HomeData } from './model.ts';
import { newFurniture, withAnchor } from './placement.ts';

export const FILLER = 'filler';
export const isFiller = (f: Furniture) => f.product === FILLER;
/** Widest space that a strip closes, and the smallest one that needs a strip. */
export const FILLER_GAP = { min: 3, max: 100 };
const THICKNESS = 18;
/** Longest strip: it is cut from a sheet of 2438 mm. */
const LONGEST = 2400;
/** Extra width of the cut strip. The fitter trims it to the line of the wall or ceiling. */
export const TRIM = 10;

export type Side = 'left' | 'right' | 'top';
export interface Fit {
  /** Free space at each side. `null`: a door or window is beside it. */
  gaps: Record<Side, number | null>;
  strips: { side: Side; x: number; z: number; width: number; height: number; under: Furniture }[];
}
const closes = (gap: number | null): gap is number => gap !== null && gap >= FILLER_GAP.min && gap <= FILLER_GAP.max;

/** The space around a cabinet on a wall, and the strips that close it. */
export function fitOf(home: HomeData, whole: Furniture[]): (Fit & { g: FaceGeometry }) | null {
  const parts = whole.filter(part => !isFiller(part)), anchor = parts[0]?.anchor, g = anchor && faceGeometry(home, { wallId: anchor.wallId, side: anchor.side });
  if (!g) return null;
  const items = g.items.filter(item => parts.some(part => part.id === item.id));
  if (items.length !== parts.length) return null;
  const x0 = Math.min(...items.map(i => i.x0)), x1 = Math.max(...items.map(i => i.x1)), z0 = Math.min(...items.map(i => i.z0)), z1 = Math.max(...items.map(i => i.z1));
  const beside = [
    ...g.items.filter(i => !whole.some(part => part.id === i.id)).map(i => ({ ...i, opening: false })), ...g.openings.map(o => ({ ...o, opening: true })),
  ].filter(o => o.z0 < z1 - 1 && o.z1 > z0 + 1);
  const near = (list: { at: number; opening: boolean }[]) => { const first = list.sort((a, b) => a.at - b.at)[0]; return first.opening ? null : Math.max(0, first.at); };
  const left = near([{ at: x0 - g.clear[0], opening: false }, ...beside.filter(o => o.x1 <= x0 + 1).map(o => ({ at: x0 - o.x1, opening: o.opening }))]);
  const right = near([{ at: g.clear[1] - x1, opening: false }, ...beside.filter(o => o.x0 >= x1 - 1).map(o => ({ at: o.x0 - x1, opening: o.opening }))]);
  const top = Math.max(0, g.height - z1), strips: Fit['strips'] = [];
  for (const [side, gap] of [['left', left], ['right', right]] as const) if (closes(gap))
    // One strip beside each body, so the joint between the bodies goes on in the strip.
    for (const i of items.filter(item => side === 'left' ? item.x0 < x0 + 1 : item.x1 > x1 - 1).sort((a, b) => a.z0 - b.z0)) strips.push({ side, x: side === 'left' ? x0 - gap : x1, z: i.z0, width: gap, height: i.z1 - i.z0, under: i.f });
  if (closes(top)) {
    const row = items.filter(item => item.z1 > z1 - 1).sort((a, b) => a.x0 - b.x0), runs: { x0: number; x1: number; under: Furniture }[] = [];
    row.forEach((i, n) => {
      const a = i.x0 - (n === 0 && i.x0 < x0 + 1 && closes(left) ? left : 0), b = i.x1 + (n === row.length - 1 && i.x1 > x1 - 1 && closes(right) ? right : 0), run = runs.at(-1);
      if (run && a - run.x1 < 1 && b - run.x0 <= LONGEST && Math.abs(run.under.depth - i.f.depth) < 1) run.x1 = b; else runs.push({ x0: a, x1: b, under: i.f });
    });
    for (const run of runs) strips.push({ side: 'top', x: run.x0, z: z1, width: run.x1 - run.x0, height: top, under: run.under });
  }
  return { g, gaps: { left, right, top }, strips };
}

const drop = (home: HomeData, ids: string[]): HomeData => ({ ...home, elements: Object.fromEntries(Object.entries(home.elements).filter(([id]) => !ids.includes(id))) });
export const removeFillers = (home: HomeData, whole: Furniture[]): HomeData => drop(home, whole.filter(isFiller).map(f => f.id));

/** Put strips in all spaces that a strip can close, in place of the strips the cabinet has. */
export function addFillers(home: HomeData, whole: Furniture[], newId: () => string): HomeData {
  const fit = fitOf(home, whole), parts = whole.filter(part => !isFiller(part)), item = catalogItem(FILLER)!;
  let next = removeFillers(home, whole);
  if (!fit?.strips.length) return next;
  const group = parts.find(part => part.group)?.group ?? newId();
  next = { ...next, elements: { ...next.elements, ...Object.fromEntries(parts.map(part => [part.id, { ...part, group }])) } };
  for (const strip of fit.strips) {
    const { under } = strip, base = newFurniture(next, item, newId(), { x: 0, y: 0 });
    // Behind the doors, in line with the front edge of the sides, so the doors can open past it.
    const placed = withAnchor(next, { ...base, width: strip.width, height: strip.height, depth: THICKNESS, elevation: strip.z, group }, { ...under.anchor!, offset: fit.g.toU(strip.x + strip.width / 2), gap: under.anchor!.gap + under.depth - THICKNESS });
    if (placed) next = { ...next, elements: { ...next.elements, [placed.id]: placed } };
  }
  return next;
}

/** False when the cabinet was moved or changed after its strips were made. */
export function fillersFit(home: HomeData, whole: Furniture[]): boolean {
  const fit = fitOf(home, whole), have = whole.filter(isFiller);
  if (!fit || fit.strips.length !== have.length) return !have.length;
  return fit.strips.every(s => have.some(f => { const at = fit.g.items.find(i => i.id === f.id); return at && [at.x0 - s.x, at.z0 - s.z, f.width - s.width, f.height - s.height].every(d => Math.abs(d) < 0.5); }));
}

export interface CutRow { cabinet: string; part: string; material: string; length: number; width: number; thickness: number; quantity: number; note: string }
const round = (mm: number) => Math.round(mm * 10) / 10;

/** All boards and glass of the whole cabinet, with the strips. Equal boards of one body are one row. */
export function cutList(whole: Furniture[]): CutRow[] {
  const rows = new Map<string, CutRow>();
  const add = (row: Omit<CutRow, 'quantity'>) => { const key = JSON.stringify(row), old = rows.get(key); if (old) old.quantity++; else rows.set(key, { ...row, quantity: 1 }); };
  for (const f of whole) {
    if (isFiller(f)) { const [short, long] = [f.width, f.height].sort((a, b) => a - b); add({ cabinet: f.tag, part: 'Filler strip', material: 'front', length: round(long), width: round(short + TRIM), thickness: THICKNESS, note: `${TRIM} mm wider than the space of ${round(short)} mm. Trim on site.` }); continue; }
    if (!f.cabinet) continue;
    const { panels, glassParts } = calculateCached(f.cabinet);
    for (const p of panels) { const { width, height } = cutSize(p); add({ cabinet: f.tag, part: p.label.replace(/ [\d.]+$/, ''), material: p.materialSlot, length: round(height), width: round(width), thickness: p.thicknessMm, note: p.mirror ? 'With mirror' : '' }); }
    for (const p of glassParts ?? []) add({ cabinet: f.tag, part: p.label.replace(/ [\d.]+$/, ''), material: 'glass', length: round(p.heightMm), width: round(p.widthMm), thickness: p.thicknessMm, note: 'Bought in' });
  }
  return [...rows.values()];
}

/** What the fitter does, in order. Proposed: the app does not know the wall or the load. */
export function fittingNotes(whole: Furniture[]): string[] {
  const parts = whole.filter(part => !isFiller(part)), low = Math.min(...parts.map(part => part.elevation)), lofts = parts.filter(part => part.elevation > low + 1), row = parts.filter(part => part.elevation <= low + 1), hung = low > 0;
  return [
    hung ? 'Fix the first body to the wall and level it.' : 'Stand the lower bodies in place. Level them with each other before anything goes on top.',
    ...(row.length > 1 ? ['Clamp neighbouring bodies with their front edges in line. Screw them together through the sides, from the inside. Two sides of 18 mm are 36 mm, so use 30 mm screws.'] : []),
    ...(lofts.length ? ['Lift each empty loft body on the lower body, with its doors off. Bring the front edges in line and screw down through the loft bottom into the top below, near the four corners, with 30 mm screws.'] : []),
    ...(lofts.length > 1 ? ['Screw neighbouring loft bodies together through the sides, in the same way.'] : []),
    `Fix ${lofts.length ? 'every lower body and every loft body' : 'every body'} to the wall near the top, so that it cannot tip. The fitter checks the wall and chooses the anchors.`,
    ...(whole.some(isFiller) ? [`Fit the filler strips last. They are cut ${TRIM} mm too wide: mark the line of the wall or ceiling on them, trim, and screw them on from inside the cabinet or to a batten.`] : []),
    'Hang and adjust the doors at the end.',
  ];
}

/** Text for a spreadsheet. A cell that starts like a formula is kept as text. */
export function cutListCsv(whole: Furniture[]): string {
  const cell = (value: string | number) => typeof value === 'number' ? String(value) : `"${(/^[=+\-@\t\r]/.test(value) ? `'${value}` : value).replace(/"/g, '""')}"`;
  const lines = [['Cabinet', 'Part', 'Material', 'Length mm', 'Width mm', 'Thickness mm', 'Quantity', 'Note'], ...cutList(whole).map(r => [r.cabinet, r.part, r.material, r.length, r.width, r.thickness, r.quantity, r.note]),
    [], ['Fitting'], ...fittingNotes(whole).map((note, i) => [`${i + 1}. ${note}`]), [], ['Proposed construction. The workshop and the fitter must check sizes, joints, wall fixings and loads.']];
  return '\uFEFF' + lines.map(line => line.map(cell).join(',')).join('\r\n');
}
