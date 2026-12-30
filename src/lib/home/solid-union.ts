/** Joins overlapping and touching outlines into clean areas, without a line where two of them meet. Pure; mm. */
import { cross, dist, dot, lineIntersect, norm, perp, pointInPolygon, signedArea, sub, add, scale } from './geometry.ts';
import type { Vec } from './model.ts';

/** Points closer than this are one point. Beside a line, the areas are read at PROBE from it. */
const SAME = 0.05, PROBE = 0.2;
/** A point this near to a line lies on it. */
export const STRAIGHT = 0.0005;

/** A piece of line with the numbers of the outlines on its left and on its right. */
export type Piece = { a: Vec; b: Vec; left: Set<number>; right: Set<number> };

/** Drawings of other offices are up to a few tenths of a mm uneven. Sides that run nearly level or upright get one place, so that faces that should line up do. */
const UNEVEN = 0.3;
function even(outlines: Vec[][]): Vec[][] {
  const level = (values: number[]) => { let start = -Infinity; return new Map([...new Set(values)].sort((a, b) => a - b).map(v => { if (v - start > UNEVEN) start = v; return [v, start]; })); };
  const sides = outlines.flatMap(o => o.map((a, i) => ({ a, b: o[(i + 1) % o.length] }))), along = (from: 'x' | 'y', to: 'x' | 'y') => level(sides.flatMap(({ a, b }) => Math.abs(a[from] - b[from]) <= UNEVEN && Math.abs(a[to] - b[to]) > 1 ? [a[from], b[from]] : []));
  const x = along('x', 'y'), y = along('y', 'x');
  return outlines.map(o => o.map(p => ({ x: x.get(p.x) ?? p.x, y: y.get(p.y) ?? p.y })));
}

/** Cuts every outline where it meets another one. With `exact`, no point is moved: for areas whose corners are already used elsewhere. */
export function arrange(given: Vec[][], exact = false): Piece[] {
  const outlines = exact ? given : even(given);
  const points: Vec[] = [], cells = new Map<string, number[]>(), cell = Math.floor;
  const at = (p: Vec) => {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const k of cells.get(`${cell(p.x) + i},${cell(p.y) + j}`) ?? []) if (dist(points[k], p) <= SAME) return k;
    const key = `${cell(p.x)},${cell(p.y)}`; points.push(p); cells.set(key, [...cells.get(key) ?? [], points.length - 1]);
    return points.length - 1;
  };
  let lines: [number, number][] = [];
  const once = () => { const seen = new Set<string>(); return (a: number, b: number) => { const key = a < b ? `${a},${b}` : `${b},${a}`; if (a === b || seen.has(key)) return false; seen.add(key); return true; }; };
  const first = once();
  for (const outline of outlines) outline.forEach((p, i) => { const a = at(p), b = at(outline[(i + 1) % outline.length]); if (first(a, b)) lines.push([a, b]); });
  // A cut moves a line a little, to a point that is already there. Then it can meet another line, so this goes on until nothing changes.
  for (let turn = 0; turn < 8; turn++) {
    for (let i = 0; i < lines.length; i++) for (let j = 0; j < i; j++) {
      const [a, b] = lines[i].map(k => points[k]), [c, d] = lines[j].map(k => points[k]);
      if (Math.max(a.x, b.x) < Math.min(c.x, d.x) || Math.max(c.x, d.x) < Math.min(a.x, b.x) || Math.max(a.y, b.y) < Math.min(c.y, d.y) || Math.max(c.y, d.y) < Math.min(a.y, b.y)) continue;
      if (lines[i].some(k => lines[j].includes(k))) continue;
      const u = norm(sub(b, a)), v = norm(sub(d, c)), hit = lineIntersect(a, u, c, v);
      if (hit && dot(sub(hit, a), u) >= 0 && dot(sub(hit, b), u) <= 0 && dot(sub(hit, c), v) >= 0 && dot(sub(hit, d), v) <= 0) at(hit);
    }
    const next: typeof lines = [], fresh = once();
    for (const [from, to] of lines) {
      const a = points[from], b = points[to], d = norm(sub(b, a)), length = dist(a, b), box = [Math.min(a.x, b.x) - SAME, Math.max(a.x, b.x) + SAME, Math.min(a.y, b.y) - SAME, Math.max(a.y, b.y) + SAME], stops: { k: number; t: number }[] = [];
      points.forEach((p, k) => { if (p.x < box[0] || p.x > box[1] || p.y < box[2] || p.y > box[3]) return; const t = dot(d, sub(p, a)); if (k === from || k === to || (t > 0 && t < length && Math.abs(cross(d, sub(p, a))) <= SAME)) stops.push({ k, t }); });
      stops.sort((p, q) => p.t - q.t);
      for (let i = 1; i < stops.length; i++) if (fresh(stops[i - 1].k, stops[i].k)) next.push([stops[i - 1].k, stops[i].k]);
    }
    const done = next.length === lines.length; lines = next; if (done) break;
  }
  const boxes = outlines.map(o => [Math.min(...o.map(p => p.x)), Math.max(...o.map(p => p.x)), Math.min(...o.map(p => p.y)), Math.max(...o.map(p => p.y))]);
  const around = (p: Vec) => new Set(outlines.flatMap((o, i) => p.x >= boxes[i][0] && p.x <= boxes[i][1] && p.y >= boxes[i][2] && p.y <= boxes[i][3] && pointInPolygon(p, o) ? [i] : []));
  // Every area between the lines is read once, beside its longest line. So all its lines agree, also where an area is thinner than PROBE.
  const from = new Map<number, number[]>(), ends = lines.flatMap(([a, b]) => [[a, b], [b, a]]), areas: Set<number>[] = [];
  ends.forEach(([a], i) => { const list = from.get(a); if (list) list.push(i); else from.set(a, [i]); });
  ends.forEach((_, start) => {
    const ring: number[] = [];
    for (let i = start; !areas[i] && !ring.includes(i);) {
      ring.push(i);
      const [a, b] = ends[i], d = sub(points[b], points[a]), turn = (k: number) => { const e = sub(points[ends[k][1]], points[b]); return (k ^ 1) === i ? -Infinity : Math.atan2(cross(d, e), dot(d, e)); };
      i = from.get(b)!.reduce((best, k) => turn(k) > turn(best) ? k : best);
    }
    if (!ring.length) return;
    const size = (i: number) => dist(points[ends[i][0]], points[ends[i][1]]), [a, b] = ends[ring.reduce((best, i) => size(i) > size(best) ? i : best)].map(k => points[k]);
    const area = around(add(scale(add(a, b), 0.5), scale(perp(norm(sub(b, a))), exact ? PROBE / 20 : PROBE))); for (const i of ring) areas[i] = area;
  });
  return lines.map(([a, b], i) => ({ a: points[a], b: points[b], left: areas[i * 2], right: areas[i * 2 + 1] }));
}

/** Border of the area where `inside` is true, with the area on the left of every line. `beyond` is what lies on the other side. */
export function border(pieces: Piece[], inside: (outlines: Set<number>) => boolean): { a: Vec; b: Vec; beyond: Set<number> }[] {
  return pieces.flatMap(({ a, b, left, right }) => { const l = inside(left); return l === inside(right) ? [] : [l ? { a, b, beyond: right } : { a: b, b: a, beyond: left }]; });
}

/** Closed rings of a border. Points in the middle of a straight side are left out, but never one that is beside it: the area next to it keeps that point too. */
export function rings(lines: { a: Vec; b: Vec }[]): Vec[][] {
  const from = new Map<Vec, { a: Vec; b: Vec }[]>(), out: Vec[][] = [], left = new Set(lines);
  for (const line of lines) from.set(line.a, [...from.get(line.a) ?? [], line]);
  for (const first of lines) {
    if (!left.has(first)) continue;
    const ring: Vec[] = [];
    for (let line: typeof first | undefined = first; line && left.has(line);) {
      left.delete(line); ring.push(line.a);
      // Where two corners touch, the sharpest left turn stays on the same area.
      const d = norm(sub(line.b, line.a)), turn = (next: { a: Vec; b: Vec }) => { const e = norm(sub(next.b, next.a)); return Math.atan2(cross(d, e), dot(d, e)); };
      line = (from.get(line.b) ?? []).filter(next => left.has(next)).sort((p, q) => turn(q) - turn(p))[0];
    }
    const corners = ring.filter((p, i) => { const before = ring[(i - 1 + ring.length) % ring.length], after = ring[(i + 1) % ring.length]; return Math.abs(cross(norm(sub(after, before)), sub(p, before))) > STRAIGHT || dot(sub(p, before), sub(after, p)) < 0; });
    if (corners.length > 2) out.push(corners);
  }
  return out;
}

/**
 * Triangles that fill the rings, each with a positive area. Rings that run the other way are holes.
 * The area is cut into strips between two sides. The usual ear cutting lays triangles over each other when many holes line up.
 * `turn` is the direction of the strips in degrees. A side that is almost upright in them gives needles, so a caller can try another one.
 */
export function fill(given: Vec[][], turn = 0): [Vec, Vec, Vec][] {
  const along = { x: Math.cos(turn * Math.PI / 180), y: Math.sin(turn * Math.PI / 180) }, up = perp(along), own = new Map<Vec, Vec>(), round = (v: number) => Math.round(v * 1e6) / 1e6;
  const all = !turn ? given : given.map(ring => ring.map(p => { const q = { x: round(dot(p, along)), y: round(dot(p, up)) }; own.set(q, p); return q; })), back = (p: Vec) => !turn ? p : own.get(p) ?? add(scale(along, p.x), scale(up, p.y));
  const lines = all.flatMap(ring => ring.map((p, i) => { const q = ring[(i + 1) % ring.length]; return p.x < q.x ? { a: p, b: q } : { a: q, b: p }; })).filter(l => l.b.x > l.a.x), out: [Vec, Vec, Vec][] = [];
  type Line = typeof lines[number];
  const at = ({ a, b }: Line, x: number): Vec => x === a.x ? a : x === b.x ? b : { x, y: a.y + (b.y - a.y) * (x - a.x) / (b.x - a.x) };
  const stops = [...new Set(all.flat().map(p => p.x))].sort((a, b) => a - b);
  let open: { low: Line; high: Line; from: number }[] = [];
  const close = ({ low, high, from }: typeof open[number], to: number) => {
    const [a, b, c, d] = [at(low, from), at(low, to), at(high, to), at(high, from)];
    for (const t of [[a, b, c], [a, c, d]] as [Vec, Vec, Vec][]) if (signedArea(t) > 1e-6) out.push(t.map(back) as [Vec, Vec, Vec]);
  };
  stops.forEach((x, i) => {
    const next = stops[i + 1], middle = (x + next) / 2, across = next === undefined ? [] : lines.filter(l => l.a.x <= x && l.b.x >= next).sort((p, q) => at(p, middle).y - at(q, middle).y);
    const now: typeof open = [];
    for (let k = 0; k + 1 < across.length; k += 2) now.push(open.find(o => o.low === across[k] && o.high === across[k + 1]) ?? { low: across[k], high: across[k + 1], from: x });
    for (const o of open) if (!now.includes(o)) close(o, x);
    open = now;
  });
  return out;
}
