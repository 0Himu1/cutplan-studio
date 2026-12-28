/** Turns outlines and loose lines into straight boxes. Pure; mm. */
import type { Vec } from '../model.ts';
import { inside, rectOf, touches, union, type Ink, type Rect } from './drawing.ts';

/** Sizes that differ by less than this are the same line in the drawing. */
const SAME = 0.2;
/** A side may lean this much and still count as straight (plot rounding). */
const LEAN = 3;

/** Groups items whose boxes touch. */
export function clusters<T>(items: T[], rect: (item: T) => Rect, gap: number): T[][] {
  const parent = items.map((_, i) => i), find = (i: number): number => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
  const order = items.map((item, i) => ({ i, r: rect(item) })).sort((a, b) => a.r[0] - b.r[0]);
  for (let a = 0; a < order.length; a++) for (let b = a + 1; b < order.length && order[b].r[0] <= order[a].r[2] + gap; b++) if (touches(order[a].r, order[b].r, gap)) parent[find(order[a].i)] = find(order[b].i);
  const groups = new Map<number, T[]>();
  items.forEach((item, i) => { const root = find(i); groups.set(root, [...(groups.get(root) ?? []), item]); });
  return [...groups.values()];
}

/** Closed outlines, also those drawn as separate lines that meet end to end. `open` holds what never closed. */
export function closedOutlines(inks: Ink[], reach = 1): { loops: Vec[][]; open: Ink[] } {
  const loops = inks.filter(i => i.closed).map(i => i.points), open: Ink[] = [];
  let rest = inks.filter(i => !i.closed);
  const near = (a: Vec, b: Vec) => Math.abs(a.x - b.x) <= reach && Math.abs(a.y - b.y) <= reach;
  while (rest.length) {
    const first = rest[0], used = [first]; let chain = first.points; rest = rest.slice(1);
    for (let grown = true; grown && !(chain.length > 3 && near(chain[0], chain[chain.length - 1]));) {
      grown = false;
      const end = chain[chain.length - 1], k = rest.findIndex(i => near(i.points[0], end) || near(i.points[i.points.length - 1], end));
      if (k < 0) break;
      const next = rest[k], points = near(next.points[0], end) ? next.points : [...next.points].reverse();
      chain = [...chain, ...points.slice(1)]; used.push(next); rest = rest.filter((_, i) => i !== k); grown = true;
    }
    if (chain.length > 3 && near(chain[0], chain[chain.length - 1])) loops.push(chain.slice(0, -1)); else open.push(...used);
  }
  return { loops, open };
}

const isStraight = (loop: Vec[]) => loop.every((p, i) => { const q = loop[(i + 1) % loop.length]; return Math.min(Math.abs(p.x - q.x), Math.abs(p.y - q.y)) <= LEAN; });
const holds = (loop: Vec[], x: number, y: number) => { let hit = false; for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) { const a = loop[i], b = loop[j]; if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) hit = !hit; } return hit; };
const lines = (values: number[]) => values.sort((a, b) => a - b).filter((v, i, all) => i === 0 || v - all[i - 1] > SAME);

/**
 * Cuts solid outlines into straight boxes along each wall. An outline inside another one is a hole (a room), and an
 * outline inside a hole is solid again. `odd` holds outlines with slanted or curved sides.
 */
export function solidBoxes(all: Vec[][]): { boxes: Rect[]; odd: Rect[] } {
  const boxes: Rect[] = [], seen = new Set<string>();
  const loops = all.filter(isStraight).map(points => ({ points, rect: rectOf(points) })).filter(({ points, rect }) => {
    // The same outline drawn twice (fill and line) counts once.
    const key = `${rect.map(v => Math.round(v))}|${Math.round(area(points) / 100)}`;
    return rect[2] - rect[0] > SAME && rect[3] - rect[1] > SAME && !seen.has(key) && !!seen.add(key);
  });
  for (const group of clusters(loops, l => l.rect, SAME)) {
    const xs = lines(group.flatMap(l => l.points.map(p => p.x))), ys = lines(group.flatMap(l => l.points.map(p => p.y))), nx = xs.length - 1, ny = ys.length - 1;
    const solid = new Uint8Array(nx * ny), sizes = group.map(l => area(l.points));
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x = (xs[i] + xs[i + 1]) / 2, y = (ys[j] + ys[j + 1]) / 2, around = group.map((l, k) => ({ l, k })).filter(({ l }) => x > l.rect[0] && x < l.rect[2] && y > l.rect[1] && y < l.rect[3] && holds(l.points, x, y)).sort((a, b) => sizes[a.k] - sizes[b.k]);
      if (!around.length) continue;
      const inner = around[0].l.rect, depth = around.slice(1).filter(({ l, k }) => sizes[k] > sizes[around[0].k] && l.rect[0] <= inner[0] + SAME && l.rect[1] <= inner[1] + SAME && l.rect[2] >= inner[2] - SAME && l.rect[3] >= inner[3] - SAME && around[0].l.points.every(p => holds(l.points, p.x, p.y) || onEdge(l.points, p))).length;
      if (depth % 2 === 0) solid[j * nx + i] = 1;
    }
    boxes.push(...cut(xs, ys, solid));
  }
  // A solid fill is often plotted as triangles. They lie wholly in walls that are already found, so they are not walls themselves.
  const filled = (loop: Vec[]) => { const c = { x: loop.reduce((s, p) => s + p.x, 0) / loop.length, y: loop.reduce((s, p) => s + p.y, 0) / loop.length };
    return [c, ...loop, ...loop.map((p, i) => { const q = loop[(i + 1) % loop.length]; return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }; })].every(p => boxes.some(b => inside(b, p.x, p.y, LEAN))); };
  return { boxes, odd: all.filter(l => !isStraight(l) && !filled(l)).map(rectOf) };
}
const area = (loop: Vec[]) => Math.abs(loop.reduce((sum, p, i) => { const q = loop[(i + 1) % loop.length]; return sum + p.x * q.y - q.x * p.y; }, 0)) / 2;
const onEdge = (loop: Vec[], p: Vec) => loop.some((a, i) => { const b = loop[(i + 1) % loop.length]; return p.x >= Math.min(a.x, b.x) - SAME && p.x <= Math.max(a.x, b.x) + SAME && p.y >= Math.min(a.y, b.y) - SAME && p.y <= Math.max(a.y, b.y) + SAME; });

function cut(xs: number[], ys: number[], solid: Uint8Array): Rect[] {
  const nx = xs.length - 1, ny = ys.length - 1, at = (i: number, j: number) => i >= 0 && j >= 0 && i < nx && j < ny && solid[j * nx + i] === 1;
  // Each cell belongs to the wall that is longest there.
  const lying = new Uint8Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (at(i, j)) {
    let a = i, b = i, c = j, d = j; while (at(a - 1, j)) a--; while (at(b + 1, j)) b++; while (at(i, c - 1)) c--; while (at(i, d + 1)) d++;
    lying[j * nx + i] = xs[b + 1] - xs[a] >= ys[d + 1] - ys[c] ? 1 : 2;
  }
  const strips = (way: 1 | 2): Rect[] => {
    const out: Rect[] = [], [m, n, u, v] = way === 1 ? [nx, ny, xs, ys] : [ny, nx, ys, xs], is = (p: number, q: number) => lying[way === 1 ? q * nx + p : p * nx + q] === way;
    for (let q = 0; q < n; q++) for (let p = 0; p < m; p++) {
      if (!is(p, q) || is(p - 1, q) && p > 0) continue;
      let e = p; while (e + 1 < m && is(e + 1, q)) e++;
      const strip = [u[p], v[q], u[e + 1], v[q + 1]], under = out.find(r => r[0] === strip[0] && r[2] === strip[2] && r[3] === strip[1]);
      if (under) under[3] = strip[3]; else out.push(strip as Rect);
    }
    return way === 1 ? out : out.map(([a, b, c, d]) => [b, a, d, c]);
  };
  return throughWalls(strips(1), strips(2));
}

/** Where a wall ends between two pieces of one straight wall, the straight wall runs through and the other one stops at its face. */
function throughWalls(lying: Rect[], standing: Rect[]): Rect[] {
  const join = (through: Rect[], stems: Rect[], u: 0 | 1) => {
    const v = 1 - u as 0 | 1, same = (a: number, b: number) => Math.abs(a - b) <= SAME;
    for (const stem of stems) {
      for (const end of [v, v + 2]) {
        const left = through.find(r => same(r[u + 2], stem[u]) && (end === v ? same(r[v], stem[v]) && r[v + 2] < stem[v + 2] : same(r[v + 2], stem[v + 2]) && r[v] > stem[v]));
        const right = left && through.find(r => same(r[u], stem[u + 2]) && same(r[v], left[v]) && same(r[v + 2], left[v + 2]));
        if (!left || !right) continue;
        stem[end] = end === v ? left[v + 2] : left[v];
        left[u + 2] = right[u + 2]; through.splice(through.indexOf(right), 1);
      }
    }
  };
  join(lying, standing, 0); join(standing, lying, 1);
  return [...lying, ...standing];
}

type Line = { axis: 'x' | 'y'; at: number; from: number; to: number };
/** Straight level and upright lines. Dashes in one line are joined over gaps of up to `gap`. */
export function straightLines(inks: Ink[], gap = 120): Line[] {
  const parts: Line[] = [];
  for (const ink of inks) if (!ink.curve) for (let i = 1; i < ink.points.length + (ink.closed ? 1 : 0); i++) {
    const a = ink.points[i - 1], b = ink.points[i % ink.points.length], dx = Math.abs(a.x - b.x), dy = Math.abs(a.y - b.y);
    if (dy <= 1 && dx > 1) parts.push({ axis: 'x', at: (a.y + b.y) / 2, from: Math.min(a.x, b.x), to: Math.max(a.x, b.x) });
    else if (dx <= 1 && dy > 1) parts.push({ axis: 'y', at: (a.x + b.x) / 2, from: Math.min(a.y, b.y), to: Math.max(a.y, b.y) });
  }
  const out: Line[] = [];
  for (const part of parts.sort((a, b) => a.from - b.from)) {
    const before = out.find(l => l.axis === part.axis && Math.abs(l.at - part.at) <= 1.5 && part.from <= l.to + gap);
    if (before) before.to = Math.max(before.to, part.to); else out.push({ ...part });
  }
  return out;
}

/** Boxes drawn as two equal lines side by side. With `ends`, both short sides must be drawn too. */
export function linePairs(inks: Ink[], maxWidth: number, ends = false): Rect[] {
  const all = straightLines(inks), pairs: { a: Line; b: Line; width: number }[] = [], close = (a: number, b: number) => Math.abs(a - b) <= 8;
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const [a, b] = all[i].at <= all[j].at ? [all[i], all[j]] : [all[j], all[i]], width = b.at - a.at;
    if (a.axis !== b.axis || width < 30 || width > maxWidth || !close(a.from, b.from) || !close(a.to, b.to) || (!ends && a.to - a.from < width)) continue;
    if (ends && ![a.from, a.to].every(at => all.some(l => l.axis !== a.axis && close(l.at, at) && l.from <= a.at + 8 && l.to >= b.at - 8))) continue;
    pairs.push({ a, b, width });
  }
  const used = new Set<Line>(), out: Rect[] = [];
  for (const { a, b } of pairs.sort((p, q) => p.width - q.width)) {
    if (used.has(a) || used.has(b)) continue;
    used.add(a); used.add(b);
    const from = Math.min(a.from, b.from), to = Math.max(a.to, b.to), box: Rect = a.axis === 'x' ? [from, a.at, to, b.at] : [a.at, from, b.at, to];
    if (!out.some(r => r.every((v, i) => Math.abs(v - box[i]) <= 8))) out.push(box);
  }
  return out;
}
export const unionAll = (rects: Rect[]) => rects.reduce(union);
