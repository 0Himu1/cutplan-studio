/**
 * A loft above a wardrobe that is already placed. The wardrobe becomes the lower body, and separate empty bodies
 * stand on it up to the ceiling, with their door lines above the door lines below. Pure; mm.
 */
import { cabinetBoxes, cabinetProductId, presetIdOf, syncCabinet, DOOR_STYLES } from './cabinetry.ts';
import { catalogItem, reconcile } from './catalog.ts';
import { CEILING_GAP, LOFT, MAIN_HEIGHT, PART_WIDTH, partCount } from './custom-cabinet.ts';
import { faceGeometry, freeSpans } from './elevation.ts';
import { updateElement } from './geometry.ts';
import type { Furniture, HomeData, ParamValue } from './model.ts';
import { newFurniture, withAnchor } from './placement.ts';

const LOFT_ITEM = catalogItem(cabinetProductId('custom-loft'))!;
const text = (mm: number) => `${Math.round(mm)} mm`;

/** A straight wardrobe on the floor, against a wall, without a loft on it. */
function takesLoft(home: HomeData, f: Furniture): boolean {
  const item = catalogItem(f.product);
  if (!item || !presetIdOf(f.product).startsWith('wardrobe-') || !f.cabinet || f.cabinet.corner || !f.anchor || f.elevation > 0) return false;
  if (item.limits.height.min > MAIN_HEIGHT || item.limits.height.max < MAIN_HEIGHT) return false;
  const { wallId, side, offset } = f.anchor;
  return !Object.values(home.elements).some(e => e.kind === 'furniture' && e.product === LOFT_ITEM.id && e.anchor?.wallId === wallId && e.anchor.side === side && Math.abs(e.anchor.offset - offset) < (e.width + f.width) / 2 - 2);
}

/** The wardrobe and those side by side with it that can take a loft; nothing when this item cannot. */
export function loftRow(home: HomeData, id: string): Furniture[] {
  const start = home.elements[id];
  if (start?.kind !== 'furniture' || !takesLoft(home, start)) return [];
  const others = Object.values(home.elements).filter((e): e is Furniture => e.kind === 'furniture' && e.anchor?.wallId === start.anchor!.wallId && e.anchor.side === start.anchor!.side && takesLoft(home, e));
  const row = new Set([start]);
  for (const a of row) for (const b of others) if (Math.abs(a.anchor!.offset - b.anchor!.offset) <= (a.width + b.width) / 2 + 2) row.add(b);
  return [...row];
}

/** Widths of the loft bodies above one wardrobe, from left to right: one or two of its doors each. */
export function loftWidths(f: Furniture): number[] {
  const doors = cabinetBoxes(f).filter(b => (b.role === 'front' || b.role === 'glass') && b.z1 > f.height - 200 && b.w > 200 && b.z1 - b.z0 > 300).map(b => [b.lx + (f.width - b.w) / 2, b.lx + (f.width + b.w) / 2]).sort((a, b) => a[0] - b[0])
    // The frame and the glass of one door start at nearly the same place.
    .filter((door, i, list) => !i || door[0] - list[i - 1][0] > 100);
  const cuts = [0];
  if (doors.length && doors[0][0] > 50) cuts.push(doors[0][0]);
  for (let i = 1; i < doors.length; i++) cuts.push((doors[i - 1][1] + doors[i][0]) / 2);
  if (doors.length && f.width - doors.at(-1)![1] > 50) cuts.push(doors.at(-1)![1]);
  cuts.push(f.width);
  const leaves = cuts.slice(1).map((x, i) => x - cuts[i]), widths: number[] = [];
  // Two doors of nearly the same width share a body: its own two doors then meet at the same line.
  for (let i = 0; i < leaves.length; i++) {
    const pair = leaves[i] + (leaves[i + 1] ?? Infinity);
    if (pair >= 600 && pair <= PART_WIDTH.max + 0.01 && Math.abs(leaves[i] - leaves[i + 1]) <= 12) { widths.push(pair); i++; } else widths.push(leaves[i]);
  }
  if (widths.every(w => w >= PART_WIDTH.min && w <= PART_WIDTH.max + 0.01)) return widths;
  const count = partCount(f.width);
  return Array(count).fill(f.width / count);
}

/** The loft has the doors of the wardrobe. A door style that only the wardrobe's own design has is taken over when all its doors are plain boards. */
function loftParams(f: Furniture): Record<string, ParamValue> {
  const chosen = String(f.params.doors ?? 'preset'), own = f.cabinet?.compartments?.find(c => c.doorCount > 0)?.doorType;
  const doors = chosen === 'none' ? 'preset' : chosen !== 'preset' ? chosen : own === 'shaker' || own === 'grooved' ? own : 'preset';
  return { ...LOFT_ITEM.defaults.params, doors: DOOR_STYLES.some(style => style.value === doors) ? doors : 'preset', handle: f.params.handle ?? 'preset' };
}

/** Make these wardrobes the lower body and put a loft on them, up to the ceiling. All of it becomes one cabinet. */
export function addLoft(home: HomeData, wardrobes: Furniture[], newId: () => string, show = text): { home: HomeData; height: number; ids: string[] } | { error: string } {
  const anchor = wardrobes[0]?.anchor, g = anchor && faceGeometry(home, { wallId: anchor.wallId, side: anchor.side });
  if (!g) return { error: 'Attach the wardrobe to a wall first.' };
  const top = g.height - CEILING_GAP, height = top - MAIN_HEIGHT;
  if (height < LOFT.min) return { error: `There is too little space for a loft: the wall is ${show(g.height)} high.` };
  if (height > LOFT.max) return { error: `The loft would be ${show(height)} high. It can be up to ${show(LOFT.max)}.` };
  const free = freeSpans(g, MAIN_HEIGHT, top, wardrobes.map(f => f.id)), group = wardrobes.find(f => f.group)?.group ?? newId(), ids: string[] = [];
  let next = home;
  for (const f of wardrobes) {
    const at = g.items.find(item => item.id === f.id);
    if (!at || !free.some(([a, b]) => at.x0 >= a - 1 && at.x1 <= b + 1)) return { error: `Something is in the way above ${f.tag}.` };
    const { item: lower, errors } = syncCabinet({ ...reconcile(catalogItem(f.product)!, { ...f, height: MAIN_HEIGHT }, 'size'), group });
    if (errors.length) return { error: `${f.tag} cannot be ${show(MAIN_HEIGHT)} high: ${errors[0]}` };
    next = updateElement(next, lower);
    let x = at.x0;
    for (const width of loftWidths(lower)) {
      const base = newFurniture(next, LOFT_ITEM, newId(), { x: 0, y: 0 });
      const { item: loft, errors } = syncCabinet({ ...base, width, height, depth: Math.min(lower.depth, LOFT_ITEM.limits.depth.max), elevation: MAIN_HEIGHT, params: loftParams(lower), group });
      if (errors.length) return { error: `Loft above ${f.tag}: ${errors[0]}` };
      const placed = withAnchor(next, loft, { ...f.anchor!, offset: g.toU(x + width / 2) });
      if (!placed) return { error: 'Could not attach the loft to this wall.' };
      next = { ...next, elements: { ...next.elements, [placed.id]: placed } }; ids.push(placed.id); x += width;
    }
  }
  return { home: next, height, ids };
}
