/** Finds the separate floor plans in one CAD file and cuts one of them out. It only looks for places; nothing is recognised or changed here. Pure. */
import { inside, rectOf, union, type Drawing, type Ink, type Rect } from './drawing.ts';
import type { Role, Roles } from './layer-roles.ts';

export type PlanPart = { /** In drawing units, without a margin. */ box: Rect; /** Written near the plan, or empty. */ title: string };
/** `frames` holds the places in `inks` of the sheet frames around plans. */
export type FoundPlans = { plans: PlanPart[]; frames: ReadonlySet<number> };

/** Lines closer than CELL belong together; lines further apart than twice CELL do not. mm. */
const CELL = 1200, MAX_CELLS = 1_500_000;
/** A plan has at least this much wall line and is at least this wide and deep. Smaller groups are details. mm. */
const MIN_WALL = 10_000, MIN_SIDE = 3000, MIN_SHARE = 0.15, MANY_SIDES = 30;
/** A sheet frame is larger than this, holds this many shapes and stays this far away from them. */
const FRAME_SIDE = 4000, FRAME_HOLDS = 8, FRAME_CLEAR = 100, MAX_FRAMES = 200;
export const MAX_PLANS = 40;
/** Balconies, steps and names just outside the walls. mm. */
const MARGIN = 1000;
const BUILT = new Set<Role>(['wall', 'column', 'window', 'door', 'open', 'parapet', 'beam', 'stairs']), OPENINGS = new Set<Role>(['window', 'door', 'open']);

const contains = (outer: Rect, r: Rect) => r[0] >= outer[0] && r[1] >= outer[1] && r[2] <= outer[2] && r[3] <= outer[3];
const grow = (r: Rect, by: number): Rect => [r[0] - by, r[1] - by, r[2] + by, r[3] + by];
/** An upright rectangle; sheet frames are often drawn a little out of true. */
const isRectangle = (ink: Ink, r: Rect) => ink.closed && !ink.curve && ink.points.length === 4 && ink.points.every(p => Math.min(Math.abs(p.x - r[0]), Math.abs(p.x - r[2])) <= (r[2] - r[0]) * 0.01 && Math.min(Math.abs(p.y - r[1]), Math.abs(p.y - r[3])) <= (r[3] - r[1]) * 0.01);

/** `scale` is mm for one drawing unit. */
export function findPlans(drawing: Drawing, roles: Roles, scale: number): FoundPlans {
  const built = drawing.inks.flatMap((ink, index) => BUILT.has(roles[ink.layer]) ? [{ ink, index, rect: rectOf(ink.points) }] : []), side = FRAME_SIDE / scale, clear = FRAME_CLEAR / scale;
  // A frame holds shapes and nothing touches it. The outside of a building always touches its windows, columns or other walls.
  const large = built.filter(({ ink, rect }) => rect[2] - rect[0] > side && rect[3] - rect[1] > side && isRectangle(ink, rect)).sort((a, b) => b.rect[2] - b.rect[0] - (a.rect[2] - a.rect[0])).slice(0, MAX_FRAMES);
  const others = large.length ? built.filter(item => !large.includes(item)) : [];
  const frames = new Set(large.filter(({ rect }) => {
    const outer = grow(rect, clear), inner = grow(rect, -clear - Math.max(rect[2] - rect[0], rect[3] - rect[1]) * 0.01);
    let holds = 0;
    for (const { rect: r } of others) { if (contains(inner, r)) holds++; else if (r[0] <= outer[2] && r[2] >= outer[0] && r[1] <= outer[3] && r[3] >= outer[1]) return false; }
    return holds >= FRAME_HOLDS;
  }).map(item => item.index));

  const shapes = built.filter(item => !frames.has(item.index)), groups = nearby(shapes.map(s => s.ink), CELL / scale);
  let found = groups.map(list => {
    let wall = 0, sides = 0, level = 0, openings = 0, box = shapes[list[0]].rect;
    for (const i of list) {
      const { ink, rect } = shapes[i], role = roles[ink.layer];
      box = union(box, rect);
      if (OPENINGS.has(role)) openings++;
      if (role === 'wall') ink.points.forEach((p, k) => { const q = ink.points[k + 1] ?? (ink.closed ? ink.points[0] : p), length = Math.hypot(q.x - p.x, q.y - p.y); wall += length; if (length) sides++; if (Math.abs(q.x - p.x) > Math.abs(q.y - p.y)) level += length; });
    }
    // Doors and windows can be on layers that are not known yet. Many wall lines in both directions are a plan too; a title block runs one way.
    return { box, wall: wall * scale, real: openings > 0 || sides >= MANY_SIDES && level > wall * 0.25 && level < wall * 0.75 };
  }).filter(({ box, wall }) => wall >= MIN_WALL && Math.min(box[2] - box[0], box[3] - box[1]) * scale >= MIN_SIDE);
  // Bare outlines, stairs and title blocks are not plans.
  if (found.some(g => g.real)) found = found.filter(g => g.real);
  // A part of a plan that stands inside its outline, such as a lift core, is not a second plan.
  found.sort((a, b) => b.wall - a.wall);
  const plans: typeof found = [];
  for (const group of found) if (group.wall >= found[0].wall * MIN_SHARE && !plans.some(p => contains(p.box, group.box))) plans.push(group);
  const boxes = plans.slice(0, MAX_PLANS).map(p => p.box), titles = titlesOf(drawing, boxes);
  return { frames, plans: boxes.map((box, i) => ({ box, title: titles[i] })) };
}

/** Groups strokes that come near each other, by the squares of a grid they pass through. */
function nearby(inks: Ink[], cell: number): number[][] {
  const parent = inks.map((_, i) => i), find = (i: number) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  const steps = (size: number) => inks.reduce((sum, ink) => { const r = rectOf(ink.points); return sum + ink.points.length + 2 * (r[2] - r[0] + r[3] - r[1]) / size * (ink.points.length > 2 ? 2 : 1); }, 0);
  while (steps(cell) > MAX_CELLS) cell *= 2;
  const owner = new Map<string, number>(), join = (a: number, b: number) => { const [x, y] = [find(a), find(b)]; if (x !== y) parent[x] = y; };
  inks.forEach((ink, i) => {
    const visit = (x: number, y: number) => { const key = `${Math.floor(x / cell)},${Math.floor(y / cell)}`, first = owner.get(key); if (first === undefined) owner.set(key, i); else join(i, first); };
    ink.points.forEach((p, k) => {
      const q = ink.points[k + 1] ?? (ink.closed ? ink.points[0] : p), parts = Math.max(1, Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / cell * 2));
      for (let n = 0; n < parts; n++) visit(p.x + (q.x - p.x) * n / parts, p.y + (q.y - p.y) * n / parts);
      visit(q.x, q.y);
    });
  });
  for (const [key, i] of owner) {
    const [x, y] = key.split(',').map(Number);
    for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) { const other = owner.get(`${x + dx},${y + dy}`); if (other !== undefined) join(i, other); }
  }
  const groups = new Map<number, number[]>();
  inks.forEach((_, i) => { const root = find(i), list = groups.get(root); if (list) list.push(i); else groups.set(root, [i]); });
  return [...groups.values()];
}

/** The largest text that names a plan, above or below it. Each text names only the nearest plan. */
function titlesOf(drawing: Drawing, boxes: Rect[]): string[] {
  const best = boxes.map(() => ({ text: '', height: 0 }));
  for (const label of drawing.labels) {
    if (!/\b(plan|floor|lay\s?-?out|level|storey|roof|setting)\b/i.test(label.text) || label.text.length > 80) continue;
    let nearest = -1, distance = Infinity;
    boxes.forEach((box, i) => {
      const reach = Math.max(box[2] - box[0], box[3] - box[1]) * 0.35;
      if (!inside(grow(box, reach), label.x, label.y)) return;
      const away = Math.hypot(Math.max(box[0] - label.x, 0, label.x - box[2]), Math.max(box[1] - label.y, 0, label.y - box[3]));
      if (away < distance) { distance = away; nearest = i; }
    });
    if (nearest >= 0 && label.height > best[nearest].height) best[nearest] = { text: label.text, height: label.height };
  }
  return best.map(b => b.text);
}

export type Cropped = { drawing: Drawing; /** Objects not taken, the cut ones too. */ outside: number; /** Objects that cross the edge. */ cut: number };
/** Takes everything that lies wholly in the box. Objects that cross its edge are left out, never cut in two. */
export function cropDrawing(drawing: Drawing, box: Rect, scale: number, frames: ReadonlySet<number>, margin = MARGIN): Cropped {
  const around = grow(box, margin / scale);
  let cut = 0;
  const inks = drawing.inks.filter((ink, i) => {
    if (frames.has(i)) return false;
    const r = rectOf(ink.points);
    if (contains(around, r)) return true;
    if (r[0] < box[2] && r[2] > box[0] && r[1] < box[3] && r[3] > box[1]) cut++;
    return false;
  });
  const labels = drawing.labels.filter(l => inside(around, l.x, l.y)), used = new Set([...inks, ...labels].map(item => item.layer));
  return { drawing: { ...drawing, inks, labels, layers: drawing.layers.filter(l => used.has(l)) }, outside: drawing.inks.length - inks.length, cut };
}

/** Whether one plan must be cut out before it is read: there are several, or it stands in a frame or among many other objects. */
export function needsCrop(drawing: Drawing, { plans, frames }: FoundPlans, scale: number): boolean {
  if (plans.length !== 1) return plans.length > 1;
  return frames.size > 0 || cropDrawing(drawing, plans[0].box, scale, frames).outside > drawing.inks.length / 2;
}

export type Part = { inks: { ink: Ink; box: Rect }[]; box: Rect };
/** Cuts a drawing where there is a wide empty band across it. One sheet often holds several plans, and stray objects far away. */
export function partsOf(inks: Ink[], gap: number): Part[] {
  const done: Part[] = [], open = [inks.map(ink => ({ ink, box: rectOf(ink.points) }))];
  while (open.length) {
    const group = open.pop()!;
    let cut: typeof open | null = null;
    for (const low of [0, 1]) {
      group.sort((a, b) => a.box[low] - b.box[low]);
      const pieces: typeof open = [[]];
      let end = Infinity;
      for (const item of group) { if (item.box[low] > end + gap) pieces.push([]); end = pieces.at(-1)!.length ? Math.max(end, item.box[low + 2]) : item.box[low + 2]; pieces.at(-1)!.push(item); }
      if (pieces.length > 1) { cut = pieces; break; }
    }
    if (cut) open.push(...cut); else done.push({ inks: group, box: group.map(g => g.box).reduce(union) });
  }
  return done.sort((a, b) => b.inks.length - a.inks.length);
}
/** A usual empty band when the size of the drawing is not known. */
export const usualGap = (inks: Ink[]) => { const sizes = inks.map(ink => { const [a, b, c, d] = rectOf(ink.points); return Math.max(c - a, d - b); }).sort((a, b) => a - b); return sizes[Math.floor(sizes.length * 0.9)] * 3; };
/** The part with the most lines, so that one stray object does not make the picture tiny. */
export function mainPart(drawing: Drawing): { inks: Ink[]; box: Rect; apart: number } {
  const [first] = partsOf(drawing.inks, usualGap(drawing.inks));
  return { inks: first.inks.map(item => item.ink), box: first.box, apart: drawing.inks.length - first.inks.length };
}
