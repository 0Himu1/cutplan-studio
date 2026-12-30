/**
 * Turns wall, window and opening boxes into straight runs, then into centre lines that meet at shared nodes.
 * A run always keeps its real faces. Where two runs cannot share a node without moving a face (a step, a change
 * of thickness, a half-covered corner), both stay as they are and a join tells the room finder that they touch. Pure; mm.
 */
import type { RoomJoin, Vec } from '../model.ts';
import { boxHeight, boxWidth, type Box } from './plan-draft.ts';

export type RunPart = { id: string; box: Box; kind: 'wall' | 'parapet' | 'opening' | 'column' };
export type Axis = 'x' | 'y';
/** Along the axis: from..to. Across it: lo..hi (the two faces). */
export type Run = { axis: Axis; kind: 'wall' | 'parapet' | 'column'; lo: number; hi: number; from: number; to: number; parts: RunPart[] };
export type Segment = { start: string; end: string; run: Run; from: number; to: number };
export type WallGraph = { nodes: Record<string, Vec>; segments: Segment[]; joins: RoomJoin[] };

/** Faces or ends this close are the same line in the drawing (rounding). */
const SAME = 0.3;
/** Ends this close touch. Bridged for finding rooms only, never by moving a wall. */
const TOUCH = 10;

const span = (box: Box, axis: Axis) => axis === 'x' ? { from: box.x0, to: box.x1, lo: box.y0, hi: box.y1 } : { from: box.y0, to: box.y1, lo: box.x0, hi: box.x1 };
const toBox = (axis: Axis, from: number, to: number, lo: number, hi: number): Box => axis === 'x' ? { x0: from, x1: to, y0: lo, y1: hi } : { x0: lo, x1: hi, y0: from, y1: to };
const longAxis = (box: Box): Axis => boxWidth(box) >= boxHeight(box) ? 'x' : 'y';

/** What is left of `box` outside `hole`, cut across the box's long side first. */
function subtract(box: Box, hole: Box): Box[] {
  const axis = longAxis(box), a = span(box, axis), h = span(hole, axis);
  const from = Math.max(a.from, h.from), to = Math.min(a.to, h.to), lo = Math.max(a.lo, h.lo), hi = Math.min(a.hi, h.hi);
  if (to - from <= SAME || hi - lo <= SAME) return [box];
  return [toBox(axis, a.from, from, a.lo, a.hi), toBox(axis, to, a.to, a.lo, a.hi), toBox(axis, from, to, a.lo, lo), toBox(axis, from, to, hi, a.hi)].filter(b => boxWidth(b) > SAME && boxHeight(b) > SAME);
}

/** A wall that ends inside a column as wide as itself stops at the column's face, as in a drawing where the column stands between the walls. */
export function stopAtColumns(parts: RunPart[]): RunPart[] {
  const columns = parts.filter(p => p.kind === 'column'), isWall = (p: RunPart) => p.kind === 'wall' || p.kind === 'parapet';
  const stopped = parts.flatMap(part => {
    if (!isWall(part)) return [part];
    const axis = longAxis(part.box), s = span(part.box, axis);
    // Two columns can stand side by side, so the new end is checked again.
    for (let again = true, n = 0; again && n < 4; n++) {
      again = false;
      for (const column of columns) {
        const c = span(column.box, axis);
        if (c.lo > s.lo + 1 || c.hi < s.hi - 1) continue;
        if (c.from <= s.from + SAME && c.to > s.from + SAME) { s.from = c.to; again = true; }
        if (c.to >= s.to - SAME && c.from < s.to - SAME) { s.to = c.from; again = true; }
        if (s.to - s.from <= SAME) return [];
      }
    }
    return [{ ...part, box: toBox(axis, s.from, s.to, s.lo, s.hi) }];
  });
  // Where another wall arrives at a column, the wall that runs through it is two walls that meet the column.
  const busy = columns.filter(({ box: c }) => stopped.some(p => { if (!isWall(p)) return false; const axis = longAxis(p.box), s = span(p.box, axis), k = span(c, axis); return s.lo >= k.lo - 1 && s.hi <= k.hi + 1 && (Math.abs(s.from - k.to) <= SAME || Math.abs(s.to - k.from) <= SAME); }));
  return stopped.flatMap(part => {
    if (!isWall(part)) return [part];
    const axis = longAxis(part.box), { lo, hi, from, to } = span(part.box, axis), cuts = busy.map(c => span(c.box, axis)).filter(c => c.lo <= lo + 1 && c.hi >= hi - 1 && c.from > from + SAME && c.to < to - SAME).sort((a, b) => a.from - b.from);
    let start = from;
    const pieces = cuts.flatMap(c => { const piece = c.from - start > SAME ? [{ ...part, box: toBox(axis, start, c.from, lo, hi) }] : []; start = Math.max(start, c.to); return piece; });
    return [...pieces, { ...part, box: toBox(axis, start, to, lo, hi) }];
  });
}

export function wallRuns(parts: RunPart[]): Run[] {
  const rank = { opening: 0, wall: 1, parapet: 2, column: 3 }, size = (p: RunPart) => Math.max(boxWidth(p.box), boxHeight(p.box));
  const placed: RunPart[] = [];
  for (const part of [...parts].sort((a, b) => rank[a.kind] - rank[b.kind] || size(b) - size(a))) {
    const pieces = part.kind === 'opening' || part.kind === 'column' ? [part.box] : placed.reduce((rest, other) => rest.flatMap(box => subtract(box, other.box)), [part.box]);
    placed.push(...pieces.map(box => ({ ...part, box })));
  }
  let runs: Run[] = placed.map(part => { const axis = longAxis(part.box); return { axis, kind: part.kind === 'opening' ? 'wall' : part.kind, ...span(part.box, axis), parts: [part] }; });
  /** The same run read along the other axis: only for a bare stub that is really the end of its neighbour. */
  const turned = (run: Run): Run | null => run.parts.some(p => p.kind === 'opening') || run.parts.length > 1 ? null : { ...run, axis: run.axis === 'x' ? 'y' : 'x', from: run.lo, to: run.hi, lo: run.from, hi: run.to };
  const inLine = (a: Run, b: Run) => a.kind !== 'column' && a.axis === b.axis && a.kind === b.kind && Math.abs(a.lo - b.lo) <= SAME && Math.abs(a.hi - b.hi) <= SAME && (Math.abs(a.to - b.from) <= SAME || Math.abs(b.to - a.from) <= SAME);
  const merge = (stubs: boolean) => {
    for (let again = true; again;) {
      again = false;
      search: for (let i = 0; i < runs.length; i++) for (let j = 0; j < runs.length; j++) {
        if (i === j) continue;
        const a = runs[i], b = stubs ? turned(runs[j]) : runs[j];
        if (!b || !inLine(a, b)) continue;
        // The longer piece sets the faces; they differ by rounding only.
        const main = a.to - a.from >= b.to - b.from ? a : b;
        const joined: Run = { axis: a.axis, kind: a.kind, lo: main.lo, hi: main.hi, from: Math.min(a.from, b.from), to: Math.max(a.to, b.to), parts: [...a.parts, ...b.parts] };
        runs = runs.filter((_, k) => k !== i && k !== j);
        runs.push(joined);
        again = true;
        break search;
      }
    }
  };
  merge(false);
  merge(true);
  // A column is read along the direction in which walls or other columns meet both of its ends; otherwise along its long side.
  const ends = (run: Run) => (['from', 'to'] as const).filter(end => runs.some(other => {
    if (other.axis !== run.axis || other.parts[0].id === run.parts[0].id) return false;
    return Math.abs((end === 'from' ? other.to : other.from) - run[end]) <= TOUCH && Math.min(run.hi, other.hi) - Math.max(run.lo, other.lo) > 1;
  })).length;
  return runs.map(run => { const other = run.kind === 'column' ? turned(run) : null; return other && ends(other) > ends(run) ? other : run; });
}

type EndKey = 'from' | 'to';
export function wallGraph(runs: Run[]): WallGraph {
  const centre = (r: Run) => (r.lo + r.hi) / 2, half = (r: Run) => (r.hi - r.lo) / 2;
  const solidAt = (r: Run, a: number, b: number) => r.parts.every(p => { if (p.kind !== 'opening') return true; const s = span(p.box, r.axis); return b <= s.from + SAME || a >= s.to - SAME; });
  /** Shared: a crossing run ends on this centre line at `at`. Meet: a join arrives here. */
  type Cut = { at: number; stems: Run[]; meets: number };
  const cuts = new Map<Run, Cut[]>(runs.map(r => [r, []]));
  const attached = new Map<string, { host: Run; cut: Cut }>();
  type Join = { run: Run; end: EndKey; host: Run; cut?: Cut; hostEnd?: EndKey };
  const joins: Join[] = [];
  const index = new Map(runs.map((r, i) => [r, i])), key = (r: Run, end: EndKey) => `${index.get(r)}:${end}`;
  const cutAt = (r: Run, at: number) => { const list = cuts.get(r)!; let cut = list.find(c => Math.abs(c.at - at) <= 0.01); if (!cut) { cut = { at, stems: [], meets: 0 }; list.push(cut); } return cut; };

  type Contact = { run: Run; end: EndKey; host: Run; overlap: number; gap: number };
  const contacts: Contact[] = [], isColumn = (r: Run) => r.kind === 'column';
  for (const run of runs) for (const end of ['from', 'to'] as const) for (const host of runs) {
    if (host === run) continue;
    const stop = run[end], outward = end === 'from' ? -1 : 1;
    // A wall may be drawn some way into a column; its end is then inside.
    const mixed = isColumn(run) || isColumn(host);
    if (host.axis !== run.axis) {
      const gap = mixed && stop >= host.lo && stop <= host.hi ? 0 : Math.abs(stop - (outward < 0 ? host.hi : host.lo)), overlap = Math.min(run.hi, host.to) - Math.max(run.lo, host.from);
      // Two pieces that meet only at a corner point still close a room.
      if (gap <= TOUCH && overlap > -SAME) contacts.push({ run, end, host, overlap, gap });
    } else if (Math.min(run.hi, host.hi) - Math.max(run.lo, host.lo) > 1) {
      if (Math.abs(stop - (outward < 0 ? host.to : host.from)) <= TOUCH) { if (end === 'to') joins.push({ run, end, host, hostEnd: 'from' }); }
      else if (mixed && stop > host.from && stop < host.to) joins.push({ run, end, host });
    }
  }
  // Meeting at a corner point counts only for an end that touches nothing else.
  const met = new Set([...contacts.filter(c => c.overlap > 1).map(c => key(c.run, c.end)), ...joins.flatMap(j => [key(j.run, j.end), ...(j.hostEnd ? [key(j.host, j.hostEnd)] : [])])]);
  const firm = contacts.filter(c => c.overlap > 1 || !met.has(key(c.run, c.end)));
  contacts.splice(0, contacts.length, ...firm);
  // Walls side by side: the end of one that leads somewhere steps across to the other.
  const leads = new Set([...contacts.flatMap(c => [c.run, c.host]), ...joins.flatMap(j => [j.run, j.host])]), busy = new Set([...contacts.map(c => key(c.run, c.end)), ...joins.flatMap(j => [key(j.run, j.end), ...(j.hostEnd ? [key(j.host, j.hostEnd)] : [])])]);
  for (const run of runs) if (leads.has(run)) for (const end of ['from', 'to'] as const) if (!busy.has(key(run, end))) for (const host of runs) {
    if (host === run || host.axis !== run.axis || Math.min(Math.abs(run.hi - host.lo), Math.abs(host.hi - run.lo)) > TOUCH) continue;
    if (run[end] >= host.from - TOUCH && run[end] <= host.to + TOUCH) joins.push({ run, end, host });
  }
  // Clean T-junctions and corners share a node; everything else gets a join.
  for (const c of contacts.sort((a, b) => a.gap - b.gap || b.overlap - a.overlap)) {
    const at = centre(c.run), { host, run } = c;
    const inside = run.lo >= host.from - SAME && run.hi <= host.to + SAME && c.gap <= SAME && solidAt(host, run.lo, run.hi);
    const crowded = cuts.get(host)!.some(cut => cut.stems.length > 0 && Math.abs(cut.at - at) > 0.01 && cut.stems.some(stem => Math.abs(cut.at - at) < half(stem) + half(run)));
    if (isColumn(run) || isColumn(host)) { if (!attached.has(key(run, c.end))) joins.push({ run, end: c.end, host }); }
    else if (inside && !crowded && !attached.has(key(run, c.end))) {
      const cut = cutAt(host, at);
      cut.stems.push(run);
      attached.set(key(run, c.end), { host, cut });
    } else joins.push({ run, end: c.end, host });
  }
  for (const join of joins) if (!join.hostEnd) {
    // Nearest place on the host where a node may sit: an existing node, a wall end, or solid wall beside an opening.
    const { host, run } = join, at = Math.min(host.to, Math.max(host.from, host.axis === run.axis ? run[join.end] : centre(run)));
    const edges = host.parts.filter(p => p.kind === 'opening').flatMap(p => { const s = span(p.box, host.axis); return [s.from, s.to]; });
    const options = [...cuts.get(host)!.map(c => c.at), host.from, host.to, ...edges, ...(solidAt(host, at, at) ? [at] : [])];
    const nearest = options.reduce((best, x) => Math.abs(x - at) < Math.abs(best - at) ? x : best);
    // An existing crossing close by is better than a very short piece of wall.
    const crossing = cuts.get(host)!.find(c => c.stems.length > 0 && Math.abs(c.at - at) < half(run) + half(c.stems[0]));
    if (!crossing && Math.abs(nearest - host.from) <= SAME) join.hostEnd = 'from';
    else if (!crossing && Math.abs(nearest - host.to) <= SAME) join.hostEnd = 'to';
    else { join.cut = crossing ?? cutAt(host, nearest); join.cut.meets++; }
  }

  // Where a corner's outer square is already covered by the mitre, the short piece past the crossing is dropped.
  const busyEnds = new Set([...joins.map(j => key(j.run, j.end)), ...joins.flatMap(j => j.hostEnd ? [key(j.host, j.hostEnd)] : [])]);
  const dropped = new Map<string, Cut>();
  for (const run of runs) for (const end of ['from', 'to'] as const) {
    if (attached.has(key(run, end)) || busyEnds.has(key(run, end))) continue;
    const list = cuts.get(run)!, limit = run[end];
    const last = list.length ? list.reduce((best, c) => Math.abs(c.at - limit) < Math.abs(best.at - limit) ? c : best) : null;
    if (last && last.stems.length && last.stems.every(stem => Math.abs((end === 'from' ? stem.lo : stem.hi) - limit) <= SAME)) dropped.set(key(run, end), last);
  }

  const nodes: Record<string, Vec> = {}, segments: Segment[] = [], pairs: RoomJoin[] = [];
  const point = (r: Run, at: number): Vec => r.axis === 'x' ? { x: at, y: centre(r) } : { x: centre(r), y: at };
  const cutNode = (r: Run, cut: Cut) => { const id = `n${index.get(r)}c${cuts.get(r)!.indexOf(cut)}`; nodes[id] ??= point(r, cut.at); return id; };
  const endNode = (r: Run, end: EndKey): string => {
    const drop = dropped.get(key(r, end)), on = attached.get(key(r, end));
    if (drop) return cutNode(r, drop);
    if (on) return cutNode(on.host, on.cut);
    const id = `n${index.get(r)}${end}`;
    nodes[id] ??= point(r, r[end]);
    return id;
  };
  for (const run of runs) {
    const at = (end: EndKey) => dropped.get(key(run, end))?.at ?? (attached.has(key(run, end)) ? centre(attached.get(key(run, end))!.host) : run[end]);
    const inner = cuts.get(run)!.filter(c => c !== dropped.get(key(run, 'from')) && c !== dropped.get(key(run, 'to'))).sort((a, b) => a.at - b.at);
    const stops = [{ id: endNode(run, 'from'), at: at('from') }, ...inner.map(c => ({ id: cutNode(run, c), at: c.at })), { id: endNode(run, 'to'), at: at('to') }];
    if (isColumn(run)) {
      // A column is not a wall: only the stretch between the walls it links is kept, as a line for finding rooms.
      const used = [...(busyEnds.has(key(run, 'from')) ? [stops[0]] : []), ...stops.slice(1, -1), ...(busyEnds.has(key(run, 'to')) ? [stops[stops.length - 1]] : [])];
      for (let i = 0; i + 1 < used.length; i++) if (used[i].id !== used[i + 1].id) pairs.push([used[i].id, used[i + 1].id, run.hi - run.lo]);
      continue;
    }
    for (let i = 0; i + 1 < stops.length; i++) segments.push({ start: stops[i].id, end: stops[i + 1].id, run, from: stops[i].at, to: stops[i + 1].at });
  }
  const corners: string[] = [];
  joins.forEach((join, i) => {
    const a = endNode(join.run, join.end), b = join.hostEnd ? endNode(join.host, join.hostEnd) : cutNode(join.host, join.cut!);
    if (a === b) return;
    // Step sideways from the wall end first, so the line follows the faces that touch.
    const from = nodes[a], to = nodes[b], corner = join.run.axis === 'x' ? { x: from.x, y: to.y } : { x: to.x, y: from.y };
    const near = (p: Vec) => Math.hypot(p.x - corner.x, p.y - corner.y) < 0.01;
    if (near(from) || near(to)) { pairs.push([a, b]); return; }
    const id = corners.find(id => near(nodes[id])) ?? `j${i}`;
    if (!nodes[id]) { nodes[id] = corner; corners.push(id); }
    pairs.push([a, id], [id, b]);
  });
  // Two ends at one point are one node; a line without length has no direction.
  const same = new Map<string, string>(), rootOf = (id: string): string => { const next = same.get(id); return next ? rootOf(next) : id; };
  for (const [a, b] of pairs) { const p = rootOf(a), q = rootOf(b); if (p !== q && Math.hypot(nodes[p].x - nodes[q].x, nodes[p].y - nodes[q].y) < 0.01) same.set(q, p); }
  return {
    nodes, segments: segments.map(s => ({ ...s, start: rootOf(s.start), end: rootOf(s.end) })),
    joins: pairs.map(([a, b, thickness]): RoomJoin => thickness === undefined ? [rootOf(a), rootOf(b)] : [rootOf(a), rootOf(b), thickness]).filter(([a, b]) => a !== b),
  };
}
