/** Windows drawn as loose glass lines, and doorways that are only a gap between two walls. Used with walls read from loose lines. Pure; mm. */
import { touches, type Ink, type Rect } from './drawing.ts';
import { clusters, straightLines, unionAll } from './outlines.ts';

type Axis = 0 | 1;
/** A gap this wide is a doorway even without a door. Wider ones stay open. */
const DOORWAY = [600, 1300] as const, WINDOW = [300, 6000] as const;
const SLACK = 60, SAME = 40;
type Gap = { rect: Rect; axis: Axis; width: number };

const long = (r: Rect): Axis => r[2] - r[0] >= r[3] - r[1] ? 0 : 1;
const place = (axis: Axis, from: number, to: number, lo: number, hi: number): Rect => axis === 0 ? [from, lo, to, hi] : [lo, from, hi, to];

/** The free space from the end of a wall, straight on to the next wall or column. */
function wallGaps(walls: Rect[], columns: Rect[], most: number): Gap[] {
  const out: Gap[] = [], solids = [...walls, ...columns];
  for (const wall of walls) {
    const axis = long(wall), v = 1 - axis as Axis, lo = wall[v], hi = wall[v + 2];
    if (wall[axis + 2] - wall[axis] < 100) continue;
    for (const end of [0, 2] as const) {
      const stop = wall[axis + end];
      const crossing = walls.some(r => r !== wall && long(r) !== axis && r[axis] <= stop + 10 && r[axis + 2] >= stop - 10 && Math.min(r[v + 2], hi) - Math.max(r[v], lo) > 5);
      // An end that meets a crossing wall is finished: what lies beyond it is a room or a passage.
      if (crossing) continue;
      const ahead = solids.filter(r => r !== wall && Math.min(r[v + 2], hi) - Math.max(r[v], lo) > 5);
      // Something that already stands at this end, such as a column: the gap starts behind it.
      let from = stop;
      for (let n = 0; n < 3; n++) { const next = ahead.find(r => end ? r[axis] <= from + 10 && r[axis + 2] > from + 1 : r[axis + 2] >= from - 10 && r[axis] < from - 1); if (!next) break; from = next[axis + end]; }
      const facing = ahead.filter(r => end ? r[axis] > from : r[axis + 2] < from).map(r => ({ r, width: end ? r[axis] - from : from - r[axis + 2] })).sort((a, b) => a.width - b.width)[0];
      if (!facing || facing.width > most || facing.width < 200) continue;
      // The next wall must hold this wall's whole end, or run on in line with it.
      if (facing.r[v] > lo + SAME || facing.r[v + 2] < hi - SAME) continue;
      const rect = end ? place(axis, from, from + facing.width, lo, hi) : place(axis, from - facing.width, from, lo, hi);
      if (!out.some(g => touches(g.rect, rect, -5))) out.push({ rect, axis, width: facing.width });
    }
  }
  return out;
}

/** Pieces of one wall that touch end to end, as one box. */
export function wholeWalls(walls: Rect[]): Rect[] {
  const out: Rect[] = [];
  for (const axis of [0, 1] as const) for (const r of walls.filter(w => long(w) === axis).sort((a, b) => a[axis] - b[axis])) {
    const v = 1 - axis, before = out.find(o => long(o) === axis && Math.abs(o[v] - r[v]) <= 5 && Math.abs(o[v + 2] - r[v + 2]) <= 5 && r[axis] <= o[axis + 2] + 5);
    if (before) before[axis + 2] = Math.max(before[axis + 2], r[axis + 2]); else out.push([...r]);
  }
  return out;
}

/** `lines` are other lines that belong to no wall: two of them across a whole gap are a window. */
export function gapsAndGlass(walls: Rect[], columns: Rect[], glass: Ink[], lines: Rect[], taken: Rect[], keepOut: Rect[]): { windows: Rect[]; doorways: Rect[]; guessed: Rect[] } {
  const panes = straightLines(glass.filter(i => !i.curve), 2).map(l => ({ axis: l.axis === 'x' ? 0 as const : 1 as const, rect: (l.axis === 'x' ? [l.from, l.at, l.to, l.at] : [l.at, l.from, l.at, l.to]) as Rect }));
  const windows: Rect[] = [], gaps = wallGaps(walls, columns, WINDOW[1]), free = (r: Rect) => ![...taken, ...windows].some(t => touches(t, r, -20));
  for (const axis of [0, 1] as const) for (const group of clusters(panes.filter(l => l.axis === axis), l => l.rect, 130)) {
    const box = unionAll(group.map(l => l.rect)), v = 1 - axis as Axis, from = box[axis], to = box[axis + 2];
    if (to - from < WINDOW[0] || to - from > WINDOW[1] || box[v + 2] - box[v] > 400) continue;
    const beside = (r: Rect) => box[v] >= r[v] - SLACK && box[v + 2] <= r[v + 2] + SLACK;
    // In a gap the window fills the gap. In a wall that runs on behind the glass, it is as wide as the glass.
    const gap = gaps.find(g => g.axis === axis && beside(g.rect) && Math.min(g.rect[axis + 2], to) - Math.max(g.rect[axis], from) >= g.width * 0.6 && to - from <= g.width * 1.3);
    const wall = gap ? null : walls.find(w => long(w) === axis && beside(w) && w[axis] <= from + 5 && w[axis + 2] >= to - 5);
    const rect = gap ? gap.rect : wall ? place(axis, Math.max(from, wall[axis]), Math.min(to, wall[axis + 2]), wall[v], wall[v + 2]) : null;
    if (rect && free(rect)) windows.push(rect);
  }
  const guessed = gaps.filter(g => {
    const v = 1 - g.axis as Axis, across = lines.filter(l => long(l) === g.axis && l[v] >= g.rect[v] - 5 && l[v + 2] <= g.rect[v + 2] + 5 && Math.min(l[g.axis + 2], g.rect[g.axis + 2]) - Math.max(l[g.axis], g.rect[g.axis]) >= g.width * 0.9);
    return g.width >= WINDOW[0] && across.length >= 2 && free(g.rect);
  }).map(g => g.rect);
  windows.push(...guessed);
  // A wall close beside the gap and along all of it means that nobody can walk through.
  const blocked = (g: Gap) => { const v = 1 - g.axis as Axis; return walls.some(w => long(w) === g.axis && Math.max(w[v] - g.rect[v + 2], g.rect[v] - w[v + 2]) <= 350 && Math.min(w[g.axis + 2], g.rect[g.axis + 2]) - Math.max(w[g.axis], g.rect[g.axis]) >= g.width * 0.8); };
  const doorways = gaps.filter(g => !blocked(g) && g.width >= DOORWAY[0] && g.width <= DOORWAY[1] && free(g.rect) && !keepOut.some(r => touches(r, g.rect, -20))).map(g => g.rect);
  return { windows, doorways, guessed };
}
