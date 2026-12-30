/** Finds doors from their swing arcs, sliding doors from their panels, and openings from their lines. Pure; mm, y up. */
import type { Vec } from '../model.ts';
import { rectOf, touches, type Ink, type Rect } from './drawing.ts';
import { clusters, unionAll } from './outlines.ts';
import { wholeWalls } from './wall-gaps.ts';
import type { PlanSide } from './plan-draft.ts';

export type FoundOpening = { rect: Rect; kind: 'swing' | 'double' | 'sliding' | 'open'; hinge: PlanSide | null; swing: PlanSide | null; guessed?: string };
type Leaf = { rect: Rect; axis: 0 | 1; hinge: Vec; tip: Vec; swing: PlanSide; radius: number };
/** A frame may stand this far between a wall end and the hinge. */
const FRAME = 130;
const SLACK = 5;

/** Centre and radius of an arc, or null when the curve is not part of a circle. */
export function circleOf(points: Vec[]): { centre: Vec; radius: number } | null {
  const a = points[0], b = points[Math.floor(points.length / 2)], c = points[points.length - 1];
  const d = 2 * (a.x * (b.y - c.y) + b.x * (c.y - a.y) + c.x * (a.y - b.y));
  if (Math.abs(d) < 1e-6) return null;
  const s = (p: Vec) => p.x * p.x + p.y * p.y, centre = { x: (s(a) * (b.y - c.y) + s(b) * (c.y - a.y) + s(c) * (a.y - b.y)) / d, y: (s(a) * (c.x - b.x) + s(b) * (a.x - c.x) + s(c) * (b.x - a.x)) / d };
  const radius = Math.hypot(a.x - centre.x, a.y - centre.y);
  return points.every(p => Math.abs(Math.hypot(p.x - centre.x, p.y - centre.y) - radius) <= Math.max(3, radius * 0.02)) ? { centre, radius } : null;
}

export function readDoors(inks: Ink[], openings: Rect[], solids: Rect[], /** Walls from loose lines often run on behind a door. */ loose = false): { openings: FoundOpening[]; problems: { rect: Rect; text: string }[] } {
  const found: FoundOpening[] = [], problems: { rect: Rect; text: string }[] = [], used = new Set<Ink>(), leaves: Leaf[] = [];
  const flat = inks.filter(i => !i.curve), rects = new Map(inks.map(i => [i, rectOf(i.points)]));

  /** Wall ends on both sides of a line along `axis` at height `level`, between `from` and `to`. */
  const gap = (axis: 0 | 1, level: number, from: number, to: number) => {
    const across = 1 - axis as 0 | 1, beside = solids.filter(r => r[across] <= level + SLACK && r[across + 2] >= level - SLACK);
    const before = beside.filter(r => Math.abs(r[axis + 2] - from) <= FRAME && r[axis] < from).sort((a, b) => b[axis + 2] - a[axis + 2])[0], after = beside.filter(r => Math.abs(r[axis] - to) <= FRAME && r[axis + 2] > to).sort((a, b) => a[axis] - b[axis])[0];
    return { before, after };
  };
  /** One wall that runs on behind the whole door. */
  const whole = loose ? wholeWalls(solids) : [];
  const behind = (axis: 0 | 1, level: number, from: number, to: number) => whole.find(r => { const across = 1 - axis as 0 | 1; return r[axis + 2] - r[axis] > r[across + 2] - r[across] && r[across] <= level + FRAME && r[across + 2] >= level - FRAME && r[axis] <= from + SLACK && r[axis + 2] >= to - SLACK; });
  const leafAlong = (hinge: Vec, end: Vec) => loose && flat.some(i => { const r = rects.get(i)!; return [hinge, end].every(p => p.x >= r[0] - FRAME / 2 && p.x <= r[2] + FRAME / 2 && p.y >= r[1] - FRAME / 2 && p.y <= r[3] + FRAME / 2) && Math.min(r[2] - r[0], r[3] - r[1]) <= 80; });

  const arcs = inks.filter(i => i.curve && !i.closed), endsOf = (i: Ink) => [i.points[0], i.points[i.points.length - 1]];
  for (const arc of arcs) {
    const circle = circleOf(arc.points), ends = endsOf(arc);
    if (!circle || circle.radius < 200 || circle.radius > 2500) continue;
    used.add(arc);
    // A door block that is stretched in one direction has no true circle. Its hinge is the corner between both ends of the swing.
    const corner = loose ? [{ x: ends[0].x, y: ends[1].y }, { x: ends[1].x, y: ends[0].y }].find(p => Math.hypot(p.x - circle.centre.x, p.y - circle.centre.y) <= circle.radius * 0.12) : undefined;
    const centre = corner ?? circle.centre, radius = corner ? Math.max(...ends.map(p => Math.hypot(p.x - corner.x, p.y - corner.y))) : circle.radius;
    // The closed end of the swing lies along the wall, with wall on both sides of the opening.
    const choices = ends.flatMap((tip, k) => {
      const axis = Math.abs(tip.x - centre.x) >= Math.abs(tip.y - centre.y) ? 0 as const : 1 as const, c = [centre.x, centre.y], t = [tip.x, tip.y], other = [ends[1 - k].x, ends[1 - k].y];
      if (Math.abs(t[1 - axis] - c[1 - axis]) > radius * 0.05) return [];
      const { before, after } = gap(axis, c[1 - axis], Math.min(c[axis], t[axis]), Math.max(c[axis], t[axis]));
      const up = other[1 - axis] > c[1 - axis], swing: PlanSide = axis === 0 ? up ? 'up' : 'down' : up ? 'right' : 'left';
      const hingeWall = c[axis] < t[axis] ? before : after, tipWall = c[axis] < t[axis] ? after : before;
      // The two leaves of a double door meet at their tips.
      const meets = arcs.some(o => o !== arc && endsOf(o).some(p => Math.hypot(p.x - tip.x, p.y - tip.y) <= 60));
      return [{ axis, tip, swing, before, after, score: (behind(axis, c[1 - axis], Math.min(c[axis], t[axis]), Math.max(c[axis], t[axis])) ? 3 : (hingeWall ? 2 : 0) + (tipWall || meets ? 1 : 0)) + (leafAlong(centre, ends[1 - k]) ? 0.5 : 0) }];
    }).sort((a, b) => b.score - a.score);
    const best = choices[0];
    if (!best || best.score < 2 || !best.before && !best.after && best.score < 3) { problems.push({ rect: rects.get(arc)!, text: 'A door swing is not beside a wall, so this door is not built.' }); continue; }
    leaves.push({ rect: [0, 0, 0, 0], axis: best.axis, hinge: centre, tip: best.tip, swing: best.swing, radius });
  }

  // Two leaves that meet in the middle are one double door.
  const taken = new Set<Leaf>();
  for (const leaf of leaves) {
    if (taken.has(leaf)) continue;
    taken.add(leaf);
    const axis = leaf.axis, across = 1 - axis as 0 | 1, h = [leaf.hinge.x, leaf.hinge.y], t = [leaf.tip.x, leaf.tip.y];
    const mate = leaves.find(o => !taken.has(o) && o.axis === axis && o.swing === leaf.swing && Math.abs([o.hinge.x, o.hinge.y][across] - h[across]) <= SLACK && Math.abs([o.tip.x, o.tip.y][axis] - t[axis]) <= 60 && Math.sign([o.hinge.x, o.hinge.y][axis] - t[axis]) !== Math.sign(h[axis] - t[axis]));
    if (mate) taken.add(mate);
    const far = mate ? [mate.hinge.x, mate.hinge.y][axis] : t[axis], from = Math.min(h[axis], far), to = Math.max(h[axis], far), level = h[across], { before, after } = gap(axis, level, from, to);
    const wall = behind(axis, level, from, to);
    if (wall) {
      const hinge: PlanSide = axis === 0 ? h[axis] < t[axis] ? 'left' : 'right' : h[axis] < t[axis] ? 'down' : 'up';
      found.push({ rect: axis === 0 ? [from, wall[1], to, wall[3]] : [wall[0], from, wall[2], to], kind: mate ? 'double' : 'swing', hinge: mate ? null : hinge, swing: leaf.swing });
      for (const i of flat) if (touches(rects.get(i)!, axis === 0 ? [from, level - leaf.radius, to, level + leaf.radius] : [level - leaf.radius, from, level + leaf.radius, to], 60)) used.add(i);
      continue;
    }
    const out = leaf.swing === 'up' || leaf.swing === 'right' ? 1 : -1;
    // Frames and sills stay on the wall's side of the hinge line; the leaf stands on the other side.
    const still = flat.filter(i => { const r = rects.get(i)!; return r[axis] >= from - FRAME && r[axis + 2] <= to + FRAME && r[axis] <= to + SLACK && r[axis + 2] >= from - SLACK && (out > 0 ? r[across + 2] <= level + SLACK && r[across] >= level - 600 : r[across] >= level - SLACK && r[across + 2] <= level + 600); });
    const frame = still.length ? unionAll(still.map(i => rects.get(i)!)) : null, near = [before, after].filter(r => r !== undefined);
    const start = before?.[axis + 2] ?? frame?.[axis] ?? from, end = after?.[axis] ?? frame?.[axis + 2] ?? to;
    // The wall beside the door gives the thickness; a column is often thicker, so the thinner one counts.
    const host = near.sort((a, b) => a[across + 2] - a[across] - (b[across + 2] - b[across]))[0];
    // A drawn frame around the whole door is the opening itself, even where a wall end reaches behind it.
    const full = frame && frame[axis] <= from + SLACK && frame[axis + 2] >= to - SLACK && frame[across + 2] - frame[across] > 30;
    const lo = full ? frame[across] : host[across], hi = full ? frame[across + 2] : host[across + 2];
    const a = full ? frame[axis] : start, b = full ? frame[axis + 2] : end, rect: Rect = axis === 0 ? [a, lo, b, hi] : [lo, a, hi, b];
    const hinge: PlanSide = axis === 0 ? h[axis] < t[axis] ? 'left' : 'right' : h[axis] < t[axis] ? 'down' : 'up';
    found.push({ rect, kind: mate ? 'double' : 'swing', hinge: mate ? null : hinge, swing: leaf.swing });
    for (const i of still) used.add(i);
    for (const one of mate ? [leaf, mate] : [leaf]) for (const i of flat) {
      const r = rects.get(i)!, p = [one.hinge.x, one.hinge.y];
      // The leaf starts at the hinge and is as long as the arc's radius.
      if (r[0] <= p[0] + SLACK && r[2] >= p[0] - SLACK && r[1] <= p[1] + SLACK && r[3] >= p[1] - SLACK && Math.abs(Math.max(r[2] - r[0], r[3] - r[1]) - one.radius) <= one.radius * 0.1) used.add(i);
    }
  }

  // What is left on the door layer, between two walls and without a swing, slides.
  const panels = flat.filter(i => i.closed && !used.has(i));
  for (const group of clusters(panels, i => rects.get(i)!, SLACK)) {
    const rect = unionAll(group.map(i => rects.get(i)!)), wide = rect[2] - rect[0] >= rect[3] - rect[1], axis = wide ? 0 : 1, { before, after } = gap(axis, (rect[1 - axis] + rect[3 - axis]) / 2, rect[axis], rect[axis + 2]);
    // The posts of a door frame, whose door is read from its swing.
    if (loose && Math.max(rect[2] - rect[0], rect[3] - rect[1]) < 300) continue;
    if (!before && !after) { problems.push({ rect, text: 'A shape on the door layer is not between walls, so it is not built.' }); continue; }
    found.push({ rect, kind: 'sliding', hinge: null, swing: null, ...(group.length < 2 ? { guessed: 'A door is drawn without a swing, so it is read as a sliding door.' } : {}) });
  }
  for (const rect of openings) if (!found.some(f => touches(f.rect, rect, -SLACK))) found.push({ rect, kind: 'open', hinge: null, swing: null });
  return { openings: found, problems };
}
