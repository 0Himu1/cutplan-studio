/**
 * Reads walls that are drawn as two loose faces instead of a closed outline. Two level or upright lines a usual wall
 * thickness apart, with nothing between them, are one wall. The usual thicknesses come from the drawing itself. Pure; mm.
 */
import { rectOf, type Ink, type Rect } from './drawing.ts';
import { closedOutlines, clusters, solidBoxes, straightLines } from './outlines.ts';

type Line = { axis: 'x' | 'y'; at: number; from: number; to: number };
type Span = [number, number];
export type LooseWalls = { boxes: Rect[]; /** Pieces of line, as thin boxes, that belong to no wall. */ left: Rect[]; /** Share of the straight line length that belongs to a wall. */ explained: number; odd: Rect[] };

/** Walls are this thick. An outline thicker than SOLID is a room or a sheet, not a wall. */
const THIN = 50, THICK = 400, SOLID = 600;
/** Thicknesses this close are the same (1/2 inch), and one with less than this share of the length is an accident. */
const STEP = 12.7, MIN_SHARE = 0.04;
const SHORT = 50, BREAK = 300, NEAR = 15, MAX_LINES = 6000;

const overlap = (a: Span, b: Span): Span => [Math.max(a[0], b[0]), Math.min(a[1], b[1])];
/** What is left of a span outside some others. */
function without(span: Span, taken: Span[]): Span[] {
  let rest = [span];
  for (const [from, to] of taken) rest = rest.flatMap(([a, b]): Span[] => to <= a || from >= b ? [[a, b]] : [[a, from] as Span, [to, b] as Span].filter(([p, q]) => q > p));
  return rest;
}
const thin = (r: Rect) => Math.min(r[2] - r[0], r[3] - r[1]);

/** Four or more lines of one length at one distance are stairs or steps; for short lines a step apart, three are enough. Gives each such line the number of its row. */
function rows(lines: Line[]): Map<Line, number> {
  const found = new Map<Line, number>(), sorted = [...lines].sort((a, b) => a.at - b.at);
  let row = 0;
  const alike = (a: Line, b: Line) => { const [p, q] = [a.to - a.from, b.to - b.from]; return Math.min(p, q) >= Math.max(p, q) * 0.75 && Math.min(a.to, b.to) - Math.max(a.from, b.from) >= Math.max(p, q) * 0.7; };
  for (const axis of ['x', 'y'] as const) {
    const list = sorted.filter(l => l.axis === axis);
    for (let i = 0; i < list.length; i++) {
      if (found.has(list[i])) continue;
      for (let j = i + 1; j < list.length && list[j].at - list[i].at <= THICK; j++) {
        const step = list[j].at - list[i].at;
        if (step < 100 || !alike(list[i], list[j])) continue;
        const run = [list[i], list[j]];
        for (let k = j + 1; k < list.length && list[k].at - run[run.length - 1].at <= step * 1.05 + 1; k++) if (Math.abs(list[k].at - run[run.length - 1].at - step) <= step * 0.05 + 1 && alike(run[run.length - 1], list[k])) run.push(list[k]);
        if (run.length >= (step >= 200 && run.every(l => l.to - l.from <= 1500) ? 3 : 4)) { row++; for (const line of run) found.set(line, row); break; }
      }
    }
  }
  return found;
}

/** Equal boxes side by side at one distance are slats, not walls. */
function withoutSlats(boxes: Rect[]): Rect[] {
  const drop = new Set<Rect>();
  for (const [u, v] of [[0, 1], [1, 0]] as const) {
    const list = boxes.filter(r => r[v + 2] - r[v] > r[u + 2] - r[u]).sort((a, b) => a[u] - b[u]);
    for (let i = 0; i < list.length; i++) {
      if (drop.has(list[i])) continue;
      const same = list.slice(i).filter(r => [v, v + 2].every(k => Math.abs(r[k] - list[i][k]) <= NEAR) && Math.abs(r[u + 2] - r[u] - (list[i][u + 2] - list[i][u])) <= 5), run = [same[0]];
      for (const next of same.slice(1)) { const step = next[u] - run[run.length - 1][u]; if (step > 900 || run.length > 1 && Math.abs(step - (run[1][u] - run[0][u])) > NEAR) break; run.push(next); }
      if (run.length >= 5) for (const r of run) drop.add(r);
    }
  }
  return boxes.filter(r => !drop.has(r));
}

/** Whether the wall lines of a drawing need this reader: a good part never closes, or an outline is far too thick for a wall. */
export function areLoose(all: Ink[], open: Ink[], boxes: Rect[]): boolean {
  const length = (inks: Ink[]) => inks.reduce((sum, ink) => sum + ink.points.reduce((s, p, i) => { const q = ink.points[i + 1] ?? (ink.closed ? ink.points[0] : p); return s + Math.hypot(q.x - p.x, q.y - p.y); }, 0), 0);
  return boxes.some(r => thin(r) > SOLID * 1.5) || length(open) > length(all) * 0.1;
}

export function looseWalls(inks: Ink[]): LooseWalls {
  const straight = inks.filter(ink => !ink.curve), every = straight.length > MAX_LINES * 3 ? [] : straightLines(straight, 2);
  if (!every.length || every.length > MAX_LINES) return { boxes: [], left: [], explained: 0, odd: [] };
  const row = rows(every), inRow = (ink: Ink) => { if (ink.closed || ink.points.length !== 2) return false; const [a, b, c, d] = rectOf(ink.points), axis = c - a >= d - b ? 'x' : 'y', [at, from, to] = axis === 'x' ? [(b + d) / 2, a, c] : [(a + c) / 2, b, d]; for (const line of row.keys()) if (line.axis === axis && Math.abs(line.at - at) <= 2 && line.from <= from + 2 && line.to >= to - 2) return true; return false; };

  // Outlines that close and are as thin as a wall are walls already. The others are only faces.
  const { loops, open } = closedOutlines(straight.filter(ink => !inRow(ink))), solid: Rect[] = [], odd: Rect[] = [], faces: Ink[] = [...open];
  for (const group of clusters(loops, l => rectOf(l), 0.2)) {
    const read = solidBoxes(group);
    if (read.boxes.length && read.boxes.every(r => thin(r) <= SOLID)) { solid.push(...read.boxes); odd.push(...read.odd); }
    else for (const points of group) faces.push({ layer: '', points, closed: true, curve: false });
  }

  const lines = straightLines(faces, 2).sort((a, b) => a.at - b.at), rowOf = rows(lines);
  type Pair = { a: Line; b: Line; thick: number; spans: Span[] };
  const pairs: Pair[] = [];
  for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length && lines[j].at - lines[i].at <= THICK; j++) {
    const a = lines[i], b = lines[j], thick = b.at - a.at;
    if (a.axis !== b.axis || thick < THIN || rowOf.has(a) && rowOf.get(a) === rowOf.get(b)) continue;
    const both = overlap([a.from, a.to], [b.from, b.to]);
    if (both[1] - both[0] < SHORT) continue;
    // Another line between the two faces means that they are not the faces of one wall there.
    const between = lines.slice(i + 1, j).filter(c => c.axis === a.axis && c.at > a.at + 20 && c.at < b.at - 20).map((c): Span => [c.from, c.to]);
    const spans = without(both, between).filter(([p, q]) => q - p >= SHORT);
    if (spans.length) pairs.push({ a, b, thick, spans });
  }
  // The thicknesses that carry most of the length are the walls of this drawing.
  const sizes = [...pairs.map(p => ({ thick: p.thick, length: p.spans.reduce((s, [f, t]) => s + t - f, 0) })), ...solid.map(r => ({ thick: thin(r), length: Math.max(r[2] - r[0], r[3] - r[1]) }))];
  const total = sizes.reduce((sum, s) => sum + s.length, 0), usual: { thick: number; length: number }[] = [];
  for (const { thick, length } of sizes) {
    const group = usual.find(u => Math.abs(u.thick - thick) <= STEP / 2);
    if (group) { group.thick = (group.thick * group.length + thick * length) / (group.length + length); group.length += length; } else usual.push({ thick, length });
  }
  const weight = (thick: number) => usual.reduce((best, u) => Math.abs(u.thick - thick) <= STEP / 2 && u.length > best ? u.length : best, 0);
  // Each stretch of a face belongs to one wall. The most usual thickness chooses first, so the gap between two walls is not a third one.
  const used = new Map<Line, Span[]>(lines.map(l => [l, []]));
  type Piece = { a: Line; b: Line; thick: number; from: number; to: number };
  const pieces: Piece[] = [];
  for (const { a, b, thick, spans } of pairs.filter(p => weight(p.thick) >= total * MIN_SHARE).sort((p, q) => weight(q.thick) - weight(p.thick))) for (const span of spans) for (const [from, to] of without(span, [...used.get(a)!, ...used.get(b)!])) {
    if (to - from < SHORT) continue;
    used.get(a)!.push([from, to]); used.get(b)!.push([from, to]);
    pieces.push({ a, b, thick, from, to });
  }
  // One face is broken for a short way and the other runs on: the wall runs on too. No door is this narrow.
  const long = new Map(pieces.map(p => [p, p.to - p.from]));
  for (const p of pieces) for (const q of pieces) if (p !== q && q.from - p.to <= Math.min(long.get(p)!, long.get(q)!) && (p.a === q.a || p.b === q.b) && Math.abs(p.thick - q.thick) <= 3 && q.from > p.to && q.from - p.to <= BREAK) p.to = q.from;
  let boxes = pieces.map(({ a, thick, from, to }): Rect => a.axis === 'x' ? [from, a.at, to, a.at + thick] : [a.at, from, a.at + thick, to]);
  boxes = fillCrossings([...solid, ...withoutSlats(boxes)], solid.length);

  // What no wall explains. Short wall ends count as explained when they lie on a wall.
  const left: Rect[] = [];
  let length = 0, missing = 0;
  for (const line of every) {
    const on = boxes.filter(r => line.axis === 'x' ? line.at >= r[1] - 3 && line.at <= r[3] + 3 : line.at >= r[0] - 3 && line.at <= r[2] + 3).map((r): Span => line.axis === 'x' ? [r[0] - 3, r[2] + 3] : [r[1] - 3, r[3] + 3]);
    length += line.to - line.from;
    for (const [from, to] of without([line.from, line.to], on)) { missing += to - from; if (to - from > THICK) left.push(line.axis === 'x' ? [from, line.at, to, line.at] : [line.at, from, line.at, to]); }
  }
  return { boxes, left, explained: length ? 1 - missing / length : 0, odd };
}

/** At a corner, a junction or a crossing the faces stop before the square where the two walls meet. The end of one wall fills it. */
function fillCrossings(all: Rect[], fixed: number): Rect[] {
  const boxes = all.map(r => [...r] as Rect), axisOf = (r: Rect) => r[2] - r[0] >= r[3] - r[1] ? 0 : 1;
  const holds = (r: Rect, x: number, y: number) => x > r[0] && x < r[2] && y > r[1] && y < r[3];
  // Both readings of a short piece are tried, because a stub can be thicker than it is long.
  for (let i = fixed; i < boxes.length; i++) for (const u of (axisOf(boxes[i]) === 0 ? [0, 1] as const : [1, 0] as const).slice(0, Math.max(boxes[i][2] - boxes[i][0], boxes[i][3] - boxes[i][1]) <= THICK ? 2 : 1)) for (const end of [0, 2] as const) {
    const box = boxes[i], v = 1 - u, stop = box[u + end];
    for (const other of boxes) {
      if (other === box) continue;
      const beside = end ? Math.abs(other[u] - stop) <= NEAR : Math.abs(other[u + 2] - stop) <= NEAR, wide = other[u + 2] - other[u];
      if (!beside || wide > THICK || !(Math.abs(other[v] - box[v + 2]) <= NEAR || Math.abs(other[v + 2] - box[v]) <= NEAR)) continue;
      const to = end ? other[u + 2] : other[u], c = [0, 0]; c[u] = (stop + to) / 2; c[v] = (box[v] + box[v + 2]) / 2;
      if (boxes.some(r => holds(r, c[0], c[1]))) continue;
      box[u + end] = to; break;
    }
  }
  return boxes;
}
