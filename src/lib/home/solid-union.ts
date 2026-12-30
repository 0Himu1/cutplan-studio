/** Joins overlapping and touching outlines into clean areas, without a line where two of them meet. Pure; mm. */
import { cross, dist, dot, lineIntersect, norm, perp, pointInPolygon, signedArea, sub, add, scale } from './geometry.ts';
import type { Vec } from './model.ts';

/** Points closer than this are one point. Beside a line, the areas are read at PROBE from it. */
const SAME = 0.05, PROBE = 0.2;

/** A piece of line with the numbers of the outlines on its left and on its right. */
export type Piece = { a: Vec; b: Vec; left: Set<number>; right: Set<number> };

/** Gives values that differ by almost nothing one value, so that faces that should line up do. */
function level(values: number[]): Map<number, number> {
  let start = -Infinity;
  return new Map([...new Set(values)].sort((a, b) => a - b).map(v => { if (v - start > SAME) start = v; return [v, start]; }));
}

/** Cuts every outline where it meets another one. */
export function arrange(given: Vec[][]): Piece[] {
  const x = level(given.flat().map(p => p.x)), y = level(given.flat().map(p => p.y)), outlines = given.map(o => o.map(p => ({ x: x.get(p.x)!, y: y.get(p.y)! })));
  const points: Vec[] = [], cells = new Map<string, number[]>(), cell = Math.floor;
  const at = (p: Vec) => {
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const k of cells.get(`${cell(p.x) + i},${cell(p.y) + j}`) ?? []) if (dist(points[k], p) <= SAME) return k;
    const key = `${cell(p.x)},${cell(p.y)}`; points.push(p); cells.set(key, [...cells.get(key) ?? [], points.length - 1]);
    return points.length - 1;
  };
  const lines: [number, number][] = [], seen = new Set<string>(), once = (a: number, b: number) => { const key = a < b ? `${a},${b}` : `${b},${a}`; if (a === b || seen.has(key)) return false; seen.add(key); return true; };
  for (const outline of outlines) outline.forEach((p, i) => { const a = at(p), b = at(outline[(i + 1) % outline.length]); if (once(a, b)) lines.push([a, b]); });
  for (let i = 0; i < lines.length; i++) for (let j = 0; j < i; j++) {
    const [a, b] = lines[i].map(k => points[k]), [c, d] = lines[j].map(k => points[k]);
    if (Math.max(a.x, b.x) < Math.min(c.x, d.x) || Math.max(c.x, d.x) < Math.min(a.x, b.x) || Math.max(a.y, b.y) < Math.min(c.y, d.y) || Math.max(c.y, d.y) < Math.min(a.y, b.y)) continue;
    const u = norm(sub(b, a)), v = norm(sub(d, c)), hit = lineIntersect(a, u, c, v);
    if (hit && dot(sub(hit, a), u) >= 0 && dot(sub(hit, b), u) <= 0 && dot(sub(hit, c), v) >= 0 && dot(sub(hit, d), v) <= 0) at(hit);
  }
  const pieces: Piece[] = [], boxes = outlines.map(o => [Math.min(...o.map(p => p.x)), Math.max(...o.map(p => p.x)), Math.min(...o.map(p => p.y)), Math.max(...o.map(p => p.y))]);
  const around = (p: Vec) => new Set(outlines.flatMap((o, i) => p.x >= boxes[i][0] && p.x <= boxes[i][1] && p.y >= boxes[i][2] && p.y <= boxes[i][3] && pointInPolygon(p, o) ? [i] : []));
  seen.clear();
  for (const [from, to] of lines) {
    const a = points[from], d = norm(sub(points[to], a)), length = dist(a, points[to]);
    const stops = points.flatMap((p, k) => { const t = dot(d, sub(p, a)); return t >= -SAME && t <= length + SAME && Math.abs(cross(d, sub(p, a))) <= SAME ? [{ k, t }] : []; }).sort((p, q) => p.t - q.t);
    for (let i = 1; i < stops.length; i++) {
      const p = stops[i - 1].k, q = stops[i].k; if (!once(p, q)) continue;
      const middle = scale(add(points[p], points[q]), 0.5), side = scale(perp(norm(sub(points[q], points[p]))), PROBE);
      pieces.push({ a: points[p], b: points[q], left: around(add(middle, side)), right: around(sub(middle, side)) });
    }
  }
  return pieces;
}

/** Border of the area where `inside` is true, with the area on the left of every line. `beyond` is what lies on the other side. */
export function border(pieces: Piece[], inside: (outlines: Set<number>) => boolean): { a: Vec; b: Vec; beyond: Set<number> }[] {
  return pieces.flatMap(({ a, b, left, right }) => { const l = inside(left); return l === inside(right) ? [] : [l ? { a, b, beyond: right } : { a: b, b: a, beyond: left }]; });
}

/** Closed rings of a border. Points in the middle of a straight side are left out. */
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
    const corners = ring.filter((p, i) => { const before = ring[(i - 1 + ring.length) % ring.length], after = ring[(i + 1) % ring.length]; return Math.abs(cross(norm(sub(p, before)), norm(sub(after, p)))) > 1e-4; });
    if (corners.length > 2) out.push(corners);
  }
  return out;
}

/**
 * Triangles that fill the rings, each with a positive area. Rings that run the other way are holes.
 * The area is cut into strips between two sides. The usual ear cutting lays triangles over each other when many holes line up.
 */
export function fill(all: Vec[][]): [Vec, Vec, Vec][] {
  const lines = all.flatMap(ring => ring.map((p, i) => { const q = ring[(i + 1) % ring.length]; return p.x < q.x ? { a: p, b: q } : { a: q, b: p }; })).filter(l => l.b.x > l.a.x), out: [Vec, Vec, Vec][] = [];
  type Line = typeof lines[number];
  const at = ({ a, b }: Line, x: number): Vec => x === a.x ? a : x === b.x ? b : { x, y: a.y + (b.y - a.y) * (x - a.x) / (b.x - a.x) };
  const stops = [...new Set(all.flat().map(p => p.x))].sort((a, b) => a - b);
  let open: { low: Line; high: Line; from: number }[] = [];
  const close = ({ low, high, from }: typeof open[number], to: number) => {
    const [a, b, c, d] = [at(low, from), at(low, to), at(high, to), at(high, from)];
    for (const t of [[a, b, c], [a, c, d]] as [Vec, Vec, Vec][]) if (signedArea(t) > 1e-6) out.push(t);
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
