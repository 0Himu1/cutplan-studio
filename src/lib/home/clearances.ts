/**
 * Soft layout checks (never blocking): overlaps, items in walls, walking space around furniture,
 * blocked door swings and TV viewing distance. Values follow Neufert / Panero-Zelnik style guidance.
 * Pure; mm.
 */
import { catalogItem } from './catalog.ts';
import { SOFA, sofaLayout } from './furniture-models.ts';
import { cross, dist, dot, fromWallLocal, furnitureOutline, furnitureToPlan, norm, sub, wallClearances, wallOutline, walls } from './geometry.ts';
import type { Door, Furniture, HomeData, Vec } from './model.ts';

export type LayoutWarning = { id: string; message: string };
type Side = 'front' | 'back' | 'left' | 'right';

/** Separating-axis overlap test for convex polygons (touching edges do not count). */
export function polygonsOverlap(a: Vec[], b: Vec[], margin = 1): boolean {
  for (const poly of [a, b]) for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length], axis = norm({ x: -(q.y - p.y), y: q.x - p.x });
    const project = (points: Vec[]) => points.map(point => dot(point, axis));
    const pa = project(a), pb = project(b);
    if (Math.max(...pa) <= Math.min(...pb) + margin || Math.max(...pb) <= Math.min(...pa) + margin) return false;
  }
  return true;
}

/** Distance along a ray to the first edge of a polygon (∞ if missed). */
function rayToPolygon(from: Vec, dir: Vec, polygon: Vec[]): number {
  let best = Infinity;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i], e = sub(polygon[(i + 1) % polygon.length], a), den = cross(dir, e);
    if (Math.abs(den) < 1e-9) continue;
    const t = cross(sub(a, from), e) / den, u = cross(sub(a, from), dir) / den;
    if (t > -0.5 && u >= 0 && u <= 1) best = Math.min(best, Math.max(0, t));
  }
  return best;
}

const label = (f: Furniture) => `${catalogItem(f.product)?.label ?? 'Item'} ${f.tag}`;
const solid = (f: Furniture) => catalogItem(f.product)?.solid !== false;
/** Vertical extents overlap (a wall TV above a cabinet does not clash with it). */
const stacked = (a: Furniture, b: Furniture) => a.elevation >= b.elevation + b.height || b.elevation >= a.elevation + a.height;

/** Seats that belong under a table or desk, and what they go under. */
const SEATS = ['chair', 'office-chair', 'bar-stool'], TOPS = ['dining-table', 'table', 'counter', 'cabinet:study-unit', 'cabinet:study-bridge', 'cabinet:dressing-unit'];
const tucked = (a: Furniture, b: Furniture) => SEATS.includes(a.product) && TOPS.includes(b.product) || SEATS.includes(b.product) && TOPS.includes(a.product);
/** The floor an item really covers, as convex parts. A corner sofa is an L, so a table can stand in its corner. */
function covers(f: Furniture): Vec[][] {
  const { chaise, mainDepth } = f.product === 'sofa' ? sofaLayout(f) : { chaise: 0, mainDepth: 0 };
  if (!chaise) return [furnitureOutline(f)];
  const w = f.width / 2, d = f.depth / 2, inner = chaise * (w - SOFA.arm - SOFA.chaise), box = (x0: number, y0: number, x1: number, y1: number) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => furnitureToPlan(f, x, y));
  return [box(-w, -d, w, -d + mainDepth), box(Math.min(inner, chaise * w), -d + mainDepth, Math.max(inner, chaise * w), d)];
}

/** Clear space on one side of an item, up to walls and other furniture. */
export function freeSpace(home: HomeData, f: Furniture, side: Side): number {
  const toWall = wallClearances(home, f)[side];
  let best = toWall.distance;
  for (const other of Object.values(home.elements)) {
    if (other.kind !== 'furniture' || other.id === f.id || !solid(other) || stacked(f, other) || tucked(f, other)) continue;
    for (const part of covers(other)) best = Math.min(best, rayToPolygon(toWall.from, toWall.dir, part));
  }
  return best;
}

/** Quarter-circle footprint of a swing door leaf, approximated by its bounding square on the swing side. */
function doorSwing(home: HomeData, door: Door): Vec[] | null {
  const wall = home.elements[door.parentId];
  if (wall?.kind !== 'wall' || door.subtype === 'sliding' || door.subtype === 'open') return null;
  const s = door.swing === 'left' ? 1 : -1, face = s * wall.thickness / 2, reach = door.subtype === 'double-swing' ? door.width / 2 : door.width;
  const u0 = door.offset - door.width / 2, u1 = door.offset + door.width / 2;
  return [fromWallLocal(home, wall, u0, face), fromWallLocal(home, wall, u1, face), fromWallLocal(home, wall, u1, face + s * reach), fromWallLocal(home, wall, u0, face + s * reach)];
}

const mm = (value: number) => `${Math.round(value)} mm`;

export function layoutWarnings(home: HomeData): LayoutWarning[] {
  const items = Object.values(home.elements).filter((e): e is Furniture => e.kind === 'furniture');
  const out: LayoutWarning[] = [];
  const wallShapes = walls(home).map(wall => wallOutline(home, wall));
  const swings = Object.values(home.elements).flatMap(e => e.kind === 'door' ? [doorSwing(home, e)].filter((s): s is Vec[] => s !== null) : []);

  items.forEach((f, i) => {
    if (!solid(f)) return;
    const outline = furnitureOutline(f), item = catalogItem(f.product);
    // 1. Overlaps with other furniture at the same height.
    for (const other of items.slice(i + 1)) if (solid(other) && !stacked(f, other) && !tucked(f, other) && covers(f).some(a => covers(other).some(b => polygonsOverlap(a, b, 5))))
      out.push({ id: f.id, message: `${label(f)} overlaps ${label(other)}.` }, { id: other.id, message: `${label(other)} overlaps ${label(f)}.` });
    // 2. Into a wall (more than a 5 mm touch).
    if (wallShapes.some(shape => polygonsOverlap(outline, shape, 5))) out.push({ id: f.id, message: `${label(f)} runs into a wall.` });
    // 3. Blocks a door swing (floor-standing items only).
    if (f.elevation < 1200 && swings.some(swing => polygonsOverlap(outline, swing, 5))) out.push({ id: f.id, message: `${label(f)} is in the way of a door opening.` });
    // 4. Walking / use space around the item.
    const clearance = item?.clearance;
    if (clearance) for (const side of ['front', 'back', 'left', 'right'] as const) {
      const need = clearance[side];
      if (!need || (side === 'back' && f.anchor)) continue;
      const free = freeSpace(home, f, side);
      // A side pushed right against a wall (0 mm) is treated as intentional, e.g. a single bed in a corner.
      if (free < need && free > 0.5) out.push({ id: f.id, message: `${label(f)}: only ${mm(free)} at the ${side} — ${mm(need)} recommended. ${clearance.reason}.` });
    }
  });

  // 5. TV viewing distance to the nearest seat facing it (sofa or armchair), 1.2–1.63 × the diagonal.
  for (const tv of items.filter(f => f.product === 'tv')) {
    const seats = items.filter(f => f.product === 'sofa' || f.product === 'armchair');
    const screen = furnitureToPlan(tv, 0, tv.depth / 2);
    const facing = seats.map(seat => ({ seat, d: dist(screen, furnitureToPlan(seat, 0, seat.depth / 2 - 450)) })).filter(({ seat }) => dot(sub(screen, seat), sub(furnitureToPlan(seat, 0, 1), seat)) > 0).sort((a, b) => a.d - b.d)[0];
    if (!facing) continue;
    const diagonal = Number(tv.params.diagonal ?? 55) * 25.4, near = 1.2 * diagonal, far = 1.63 * diagonal;
    if (facing.d < near || facing.d > far) out.push({ id: tv.id, message: `TV ${tv.tag} is ${(facing.d / 1000).toFixed(1)} m from ${label(facing.seat)}; a ${tv.params.diagonal ?? 55}″ screen suits ${(near / 1000).toFixed(1)}–${(far / 1000).toFixed(1)} m.` });
  }
  return out;
}

/** Use/walking zones drawn as light hatching when "Clearances" is on (local rectangles → plan polygons). */
export function clearanceZones(f: Furniture): Vec[][] {
  const c = catalogItem(f.product)?.clearance;
  if (!c) return [];
  const w = f.width / 2, d = f.depth / 2, zone = (x0: number, y0: number, x1: number, y1: number) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => furnitureToPlan(f, x, y));
  const zones: Vec[][] = [];
  if (c.front) zones.push(zone(-w, d, w, d + c.front));
  if (c.back && !f.anchor) zones.push(zone(-w, -d - c.back, w, -d));
  if (c.left) zones.push(zone(-w - c.left, -d, -w, d));
  if (c.right) zones.push(zone(w, -d, w + c.right, d));
  return zones;
}

