/**
 * Turns drawn kitchen counters into kitchens. Each counter keeps its own depth, so each is its own kitchen of one straight run.
 * Only the doors are chosen by the app; every outside size and the place of each sink and hob come from the drawing. Pure; mm.
 */
import { furnitureToPlan, planToFurniture } from '../geometry.ts';
import { kitchenTemplate, opening, type Kitchen, type Opening } from '../kitchen.ts';
import { buildKitchen } from '../kitchen-parts.ts';
import type { DraftFurniture, Note } from './plan-draft.ts';

const ROTATION = { down: 0, left: 90, up: 180, right: 270 } as const;
export const rotationOf = (item: Pick<DraftFurniture, 'front'>): number => ROTATION[item.front];
const COUNTER = /^(kitchen |oven |pantry )?(counter|worktop)\b/i, SINK = /^sink_/, HOB = /^hob_/;
export const COUNTER_HEIGHT = 900;
const MAX_KITCHENS = 12, MIN_BAY = 100, MAX_STORAGE = 900, MAX_BAY = 3000, MAX_BAYS = 16, RIM = 40, EPS = 0.5;
/** Sheet thickness and clearance the kitchen keeps beside a cutout, and its edge in front of and behind one. */
const SIDE = 23.1, EDGE = 50.1;

type Strip = { from: number; to: number; back: number };
type Fitting = { item: DraftFurniture; use: 'sink' | 'hob'; from: number; to: number; v: number; depth: number };
type Piece = { from: number; to: number; use: 'storage' | 'empty' | 'fitting'; fitting?: Fitting };
export type Counters = { kitchens: Kitchen[]; /** Draft id to `kitchen:<id>` or `kitchen:<id>:<bay>`. */ made: Record<string, string[]>; /** Why a counter is not a kitchen. */ refused: Record<string, string>; notes: Note[] };

/** Straight pieces of a counter with one depth each, or null when its front or an edge is not straight. `v` runs from the back of the box to the front. */
function stripsOf(item: DraftFurniture): Strip[] | null {
  if (!item.shape) return [{ from: 0, to: item.width, back: 0 }];
  const pose = { x: item.x, y: item.y, rotation: rotationOf(item) }, points = item.shape.map(p => { const l = planToFurniture(pose, p); return { u: l.x + item.width / 2, v: l.y + item.depth / 2 }; });
  const edges = points.map((a, i) => [a, points[(i + 1) % points.length]] as const);
  if (edges.some(([a, b]) => Math.abs(a.u - b.u) > EPS && Math.abs(a.v - b.v) > EPS)) return null;
  const us = [...points.map(p => p.u)].sort((a, b) => a - b).filter((u, i, all) => i === 0 || u - all[i - 1] > EPS), strips: Strip[] = [];
  for (let i = 1; i < us.length; i++) {
    const middle = (us[i - 1] + us[i]) / 2, crossings = edges.filter(([a, b]) => (a.u < middle) !== (b.u < middle)).map(([a]) => a.v).sort((a, b) => a - b);
    if (crossings.length !== 2 || Math.abs(crossings[1] - item.depth) > EPS) return null;
    const last = strips.at(-1);
    if (last && Math.abs(last.back - crossings[0]) <= EPS) last.to = us[i]; else strips.push({ from: us[i - 1], to: us[i], back: Math.max(0, crossings[0]) });
  }
  return strips;
}

/** Splits a strip into cabinets: one round each sink and hob, reserved space behind another counter, and doors for the rest. */
function bays(strip: Strip, fittings: Fitting[], blocked: [number, number][]): Piece[] | null {
  const pieces: Piece[] = [], inside = [...fittings].sort((a, b) => a.from - b.from);
  let at = strip.from;
  const fill = (to: number) => {
    const cuts = [at, ...blocked.flat().filter(u => u > at + EPS && u < to - EPS), to].sort((a, b) => a - b);
    for (let i = 1; i < cuts.length; i++) if (cuts[i] - cuts[i - 1] > 1e-6) { const middle = (cuts[i - 1] + cuts[i]) / 2; pieces.push({ from: cuts[i - 1], to: cuts[i], use: blocked.some(([a, b]) => middle > a && middle < b) ? 'empty' : 'storage' }); }
    at = to;
  };
  for (const [i, fitting] of inside.entries()) {
    const next = inside[i + 1], previous = i ? at : strip.from;
    if (next && next.from < fitting.to) return null;
    const from = Math.max(previous, fitting.from - RIM), to = Math.min(strip.to, fitting.to + RIM, next ? (fitting.to + next.from) / 2 : Infinity);
    fill(from); pieces.push({ from, to, use: 'fitting', fitting }); at = to;
  }
  fill(strip.to);
  // A cabinet is at least 100 mm wide, so a narrower rest goes to the cabinet beside it.
  for (;;) {
    const i = pieces.findIndex(piece => piece.to - piece.from < MIN_BAY);
    if (i < 0) break;
    const near = [pieces[i - 1], pieces[i + 1]].filter(Boolean).sort((a, b) => Number(a.use === 'fitting') - Number(b.use === 'fitting'))[0];
    if (!near) return null;
    if (pieces[i].use === 'fitting') { near.use = 'fitting'; near.fitting = pieces[i].fitting; }
    near.from = Math.min(near.from, pieces[i].from); near.to = Math.max(near.to, pieces[i].to); pieces.splice(i, 1);
  }
  const out = pieces.flatMap(piece => { const n = piece.use === 'fitting' ? 1 : Math.ceil((piece.to - piece.from) / (piece.use === 'empty' ? MAX_BAY : MAX_STORAGE) - 1e-6), w = (piece.to - piece.from) / n; return Array.from({ length: n }, (_, k): Piece => ({ ...piece, from: piece.from + w * k, to: piece.from + w * (k + 1) })); });
  return out.length > MAX_BAYS || out.some(piece => piece.to - piece.from > MAX_BAY) ? null : out;
}

function bayOf(piece: Piece, strip: Strip, depth: number, id: string): Opening {
  const width = piece.to - piece.from, base = { ...opening(id, width, piece.fitting ? piece.fitting.use : piece.use === 'empty' ? 'empty' : 'storage'), hideMiddle: true, hideLoft: true };
  if (!piece.fitting) return base;
  const { from, to, v, depth: pd, use } = piece.fitting, middle = (from + to) / 2, cy = v - strip.back, pw = to - from;
  const cutW = Math.min(pw - 30, 2 * (Math.min(middle - piece.from, piece.to - middle) - SIDE)), cutD = Math.min(pd - 30, 2 * (Math.min(cy, depth - cy) - EDGE));
  return { ...base, product: [pw, use === 'sink' ? 180 : 50, pd], cutW, cutD, cutX: middle - (piece.from + piece.to) / 2, cutY: cy - depth / 2 };
}

export function kitchenCounters(furniture: DraftFurniture[], newId: () => string, plain: string[] = []): Counters {
  const out: Counters = { kitchens: [], made: {}, refused: {}, notes: [] }, all = furniture.filter(item => item.builtIn && COUNTER.test(item.name)), counters = all.filter(item => !plain.includes(item.id));
  const fittings = furniture.filter(item => item.item && (SINK.test(item.item) || HOB.test(item.item)) && !plain.includes(item.id));
  const corners = (item: DraftFurniture) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => furnitureToPlan({ x: item.x, y: item.y, rotation: rotationOf(item) }, x * item.width / 2, y * item.depth / 2));
  for (const counter of counters) {
    const pose = { x: counter.x, y: counter.y, rotation: rotationOf(counter) }, strips = stripsOf(counter), refuse = (reason: string) => { out.refused[counter.id] = reason; };
    if (!strips) { refuse('its edges are not straight'); continue; }
    if (strips.some(s => s.to - s.from < MIN_BAY || counter.depth - s.back < 200 || counter.depth - s.back > 2000)) { refuse('a part of it is too small or too deep for the kitchen tool'); continue; }
    if (out.kitchens.length + strips.length > MAX_KITCHENS) { refuse(`a home holds ${MAX_KITCHENS} kitchens`); continue; }
    const local = (item: DraftFurniture) => { const list = corners(item).map(p => planToFurniture(pose, p)).map(p => ({ u: p.x + counter.width / 2, v: p.y + counter.depth / 2 })); return { u0: Math.min(...list.map(p => p.u)), u1: Math.max(...list.map(p => p.u)), v0: Math.min(...list.map(p => p.v)), v1: Math.max(...list.map(p => p.v)) }; };
    const blocked = all.filter(other => other !== counter).map(local).filter(b => b.v0 < counter.depth + 100 && b.v1 > counter.depth + 100).map((b): [number, number] => [b.u0, b.u1]);
    const kitchens: Kitchen[] = [], made: Record<string, string[]> = { [counter.id]: [] };
    let good = true;
    for (const strip of strips) {
      const depth = counter.depth - strip.back, id = newId(), own = fittings.flatMap((item): Fitting[] => {
        const b = local(item), pd = b.v1 - b.v0;
        if (b.u0 < strip.from - EPS || b.u1 > strip.to + EPS || b.v0 < strip.back - EPS || b.v1 > counter.depth + EPS || pd < 150 || b.u1 - b.u0 < 150) return [];
        return [{ item, use: SINK.test(item.item!) ? 'sink' : 'hob', from: Math.max(strip.from, b.u0), to: Math.min(strip.to, b.u1), v: (b.v0 + b.v1) / 2, depth: pd }];
      });
      const pieces = bays(strip, own, blocked);
      if (!pieces) { good = false; break; }
      const at = furnitureToPlan(pose, strip.from - counter.width / 2, strip.back - counter.depth / 2);
      const kitchen: Kitchen = { ...kitchenTemplate(0, id), ...at, angle: pose.rotation, slab: false, thickness: 38, height: COUNTER_HEIGHT, depth, runs: [{ id: 'A', corner: 'closed', bays: pieces.map((piece, i) => bayOf(piece, strip, depth, `A${i + 1}`)) }] };
      if (buildKitchen(kitchen).errors.length) { good = false; break; }
      kitchens.push(kitchen); made[counter.id].push(`kitchen:${id}`);
      pieces.forEach((piece, i) => { if (piece.fitting) made[piece.fitting.item.id] = [`kitchen:${id}:A${i + 1}`]; });
    }
    if (!good) { refuse('the kitchen tool cannot hold its sizes'); continue; }
    out.kitchens.push(...kitchens); Object.assign(out.made, made);
    if (/oven/i.test(counter.name)) out.notes.push({ id: counter.id, text: `${counter.name}: the drawing does not show where the oven is. It has plain doors.` });
  }
  return out;
}
