/**
 * Parts of one custom cabinet stay together: they move, turn, copy and lock as one item.
 * Size, doors and inside stay edits of a single part. Pure; mm.
 */
import { catalogItem } from './catalog.ts';
import { dot, furnitureToPlan, planToFurniture, sub, toWallLocal, updateElement, wallDir } from './geometry.ts';
import { faceGeometry, freeSpans } from './elevation.ts';
import { isFiller, removeFillers } from './fillers.ts';
import type { Furniture, HomeData } from './model.ts';
import { nextTag, withAnchor } from './placement.ts';

/** All parts of the cabinet that holds this item, or nothing for a single item. */
export function groupOf(home: HomeData, id: string | null): Furniture[] {
  const f = id ? home.elements[id] : undefined;
  if (f?.kind !== 'furniture' || !f.group) return [];
  const parts = Object.values(home.elements).filter((e): e is Furniture => e.kind === 'furniture' && e.group === f.group);
  return parts.length > 1 ? parts : [];
}
/** The item itself, with the other parts of its cabinet. */
export const wholeOf = (home: HomeData, id: string): string[] => { const parts = groupOf(home, id); return parts.length ? parts.map(part => part.id) : [id]; };

/** One item around all parts, in the direction of `f`. */
export function groupBox(home: HomeData, f: Furniture, parts: Furniture[]): Furniture {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const part of parts) {
    const c = planToFurniture(f, part);
    x0 = Math.min(x0, c.x - part.width / 2); x1 = Math.max(x1, c.x + part.width / 2); y0 = Math.min(y0, c.y - part.depth / 2); y1 = Math.max(y1, c.y + part.depth / 2);
    z0 = Math.min(z0, part.elevation); z1 = Math.max(z1, part.elevation + part.height);
  }
  const box: Furniture = { ...f, ...furnitureToPlan(f, (x0 + x1) / 2, (y0 + y1) / 2), width: x1 - x0, depth: y1 - y0, elevation: z0, height: z1 - z0 };
  const wall = f.anchor && home.elements[f.anchor.wallId];
  if (f.anchor && wall?.kind === 'wall') box.anchor = { ...f.anchor, offset: toWallLocal(home, wall, box).u, gap: Math.max(0, f.anchor.gap + y0 + f.depth / 2) };
  return box;
}

/** Put the parts where they belong when the box around them goes from `from` to `to`. */
function follow(home: HomeData, parts: Furniture[], from: Furniture, to: Furniture): Furniture[] {
  const wall = to.anchor && home.elements[to.anchor.wallId];
  return parts.map(part => {
    const c = planToFurniture(from, part), at = furnitureToPlan(to, c.x, c.y), { anchor: _old, ...loose } = part;
    void _old;
    const moved: Furniture = { ...loose, x: at.x, y: at.y, rotation: (((part.rotation + to.rotation - from.rotation) % 360) + 360) % 360, elevation: Math.max(0, part.elevation + to.elevation - from.elevation), locked: to.locked };
    if (!to.anchor || wall?.kind !== 'wall') return moved;
    const offset = to.anchor.offset + dot(sub(at, to), wallDir(home, wall)), gap = Math.max(0, to.anchor.gap + c.y - part.depth / 2 + from.depth / 2);
    return withAnchor(home, moved, { ...to.anchor, offset, gap }) ?? moved;
  });
}
const put = (home: HomeData, parts: Furniture[]): HomeData => parts.reduce((next, part) => updateElement(next, part), home);

/** Move, turn or lock an item, with the whole cabinet when it is a part of one. */
export function moveWhole(home: HomeData, f: Furniture, move: (item: Furniture) => Furniture): HomeData {
  const parts = groupOf(home, f.id);
  if (!parts.length) return updateElement(home, move(f));
  const box = groupBox(home, f, parts);
  return put(home, follow(home, parts, box, move(box)));
}

/** Copy an item, or a whole cabinet, next to itself. Without space on the wall the copy of a cabinet stands free in front of it. */
export function copyWhole(home: HomeData, f: Furniture, newId: () => string): { home: HomeData; id: string } {
  const group = groupOf(home, f.id), parts = group.length ? group : [f], box = group.length ? groupBox(home, f, parts) : f, name = group.length ? newId() : undefined;
  const wall = box.anchor && home.elements[box.anchor.wallId], offset = (box.anchor?.offset ?? 0) + box.width + 100;
  const g = group.length && box.anchor ? faceGeometry(home, box.anchor) : null, at = g ? g.toX(offset) : 0;
  const fits = wall?.kind === 'wall' && (!g || freeSpans(g, box.elevation, box.elevation + box.height).some(([a, b]) => at - box.width / 2 >= a - 1 && at + box.width / 2 <= b + 1));
  const to = (fits ? withAnchor(home, box, { ...box.anchor!, offset }) : null) ?? { ...box, anchor: undefined, ...(group.length ? furnitureToPlan(box, 0, box.depth + 300) : { x: box.x + 300, y: box.y + 300 }) };
  let next = home, id = f.id;
  for (const part of follow(home, parts, box, { ...to, locked: undefined })) {
    const copy: Furniture = { ...part, id: newId(), tag: nextTag(next, catalogItem(part.product)!.tagPrefix) };
    if (name) copy.group = name; else delete copy.group;
    if (part.id === f.id) id = copy.id;
    next = { ...next, elements: { ...next.elements, [copy.id]: copy } };
  }
  return { home: updateElement(next, next.elements[id]), id };
}

/** Make single items of the parts. Filler strips belong to the whole, so they go. */
export const separate = (home: HomeData, id: string): HomeData => put(removeFillers(home, groupOf(home, id)), groupOf(home, id).filter(part => !isFiller(part)).map(part => { const { group: _group, ...single } = part; void _group; return single; }));

/** Single custom parts that touch this one on the same wall. */
export function touching(home: HomeData, id: string): Furniture[] {
  const start = home.elements[id];
  if (start?.kind !== 'furniture' || !start.anchor || !start.product.startsWith('cabinet:custom-') || groupOf(home, id).length) return [];
  const { wallId, side } = start.anchor;
  const others = Object.values(home.elements).filter((e): e is Furniture => e.kind === 'furniture' && e.product.startsWith('cabinet:custom-') && e.anchor?.wallId === wallId && e.anchor.side === side && !groupOf(home, e.id).length);
  const near = (a0: number, a1: number, b0: number, b1: number, by: number) => Math.min(a1, b1) - Math.max(a0, b0) > by;
  const found = new Set([start]);
  for (const a of found) for (const b of others) {
    const row = [a.anchor!.offset - a.width / 2, a.anchor!.offset + a.width / 2, b.anchor!.offset - b.width / 2, b.anchor!.offset + b.width / 2] as const, rise = [a.elevation, a.elevation + a.height, b.elevation, b.elevation + b.height] as const;
    if (near(...row, -2) && near(...rise, -2) && (near(...row, 2) || near(...rise, 2))) found.add(b);
  }
  return found.size > 1 ? [...found] : [];
}
/** The parts that “Change whole cabinet” works on: the group, or custom parts side by side, or one custom part alone. */
export function partsOf(home: HomeData, id: string | null): Furniture[] {
  const f = id ? home.elements[id] : undefined, group = groupOf(home, id);
  if (group.length || f?.kind !== 'furniture' || !f.product.startsWith('cabinet:custom-')) return group;
  const beside = touching(home, f.id);
  return beside.length ? beside : [f];
}
export const join = (home: HomeData, id: string, group: string): HomeData => put(home, touching(home, id).map(part => ({ ...part, group })));
