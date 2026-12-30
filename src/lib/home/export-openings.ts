/**
 * Doors and windows for a 3D file, built the way the designer builds them: a frame as large as the opening, and inside it
 * leaves or sashes that are separate things with a frame and glass of their own. The sizes were measured in the designer's own models.
 * The 3D view has simpler ones that can move, see mesh-plan.ts. Pure; mm.
 */
import type { Facet } from './export-shell.ts';
import { matched } from './export-shell.ts';
import { fromWallLocal, norm, perp, sub } from './geometry.ts';
import { outwardSide } from './mesh-plan.ts';
import type { Door, HomeData, Opening, Vec, Wall } from './model.ts';
import type { Room } from './rooms.ts';
import { arrange, border, fill, rings } from './solid-union.ts';

const INCH = 25.4;
/** The door frame is as deep as a 5 in wall. In a thicker wall it stands at the face to which the door opens. */
const DOOR_DEPTH = 5 * INCH, LEAF = 2 * INCH, CORE = 0.5 * INCH, WINDOW_DEPTH = 3 * INCH, GLASS = 0.25 * INCH;

/** One solid of an opening. Its corners are [along the wall, height, across the wall], from a low corner of the frame. */
export type OpeningPart = { /** Group inside the door or window: a leaf or a sash. */ inside?: string; name: string; material: 'frame' | 'door' | 'glass' | 'metal'; facets: Facet[] };
/** `place` holds the axes and the zero point of the opening as a column-major matrix, in the home's own mm. */
export type OpeningModel = { place: number[]; parts: OpeningPart[] };

const rect = (u0: number, h0: number, u1: number, h1: number): Vec[] => [{ x: u0, y: h0 }, { x: u1, y: h0 }, { x: u1, y: h1 }, { x: u0, y: h1 }];
const less = (outer: Vec[], ...holes: Vec[][]) => rings(border(arrange([outer, ...holes]), around => around.has(0) && around.size === 1));
const facet = (corners: [number, number, number][], normal: [number, number, number]): Facet => ({ corners, normal, uv: corners.map(([u, h, v]) => normal[2] ? [u, h] : normal[1] ? [u, v] : [v, h]), room: -1 });
const cap = (area: Vec[][], v: number, front: boolean) => fill(area).map(([a, b, c]) => facet((front ? [a, b, c] : [a, c, b]).map(p => [p.x, p.y, v]), [0, 0, front ? 1 : -1]));
const edge = (area: Vec[][], v0: number, v1: number) => area.flatMap(ring => ring.flatMap((a, i) => {
  const b = ring[(i + 1) % ring.length], d = norm(sub(b, a)), normal: [number, number, number] = [d.y, -d.x, 0];
  return [facet([[a.x, a.y, v0], [b.x, b.y, v0], [b.x, b.y, v1]], normal), facet([[a.x, a.y, v0], [b.x, b.y, v1], [a.x, a.y, v1]], normal)];
}));
/** An outline, with or without a hole, that is as deep as v0 to v1. */
const block = (area: Vec[][], v0: number, v1: number) => matched([...cap(area, v0, false), ...cap(area, v1, true), ...edge(area, v0, v1)]);
const box = (u0: number, h0: number, u1: number, h1: number, v0: number, v1: number) => block([rect(u0, h0, u1, h1)], v0, v1);

/** A door leaf with the designer's eight raised panels on both faces. */
function leafSolid(u0: number, u1: number, height: number, v0: number, v1: number): Facet[] {
  const gap = Math.min(INCH / 8, (u1 - u0) / 60), u = [0, 1 / 6, 5 / 6, 1].map(t => u0 + (u1 - u0) * t), h = (row: number) => height * row / 8;
  const panels = ([[0, 0, 2, 1], [0, 1, 1, 8], ...[1, 2, 3, 4, 5, 6].map(row => [1, row, 2, row + 1]), [1, 7, 3, 8], [2, 0, 3, 7]] as [number, number, number, number][]).map(([c0, r0, c1, r1]) => rect(u[c0] + gap, h(r0) + gap, u[c1] - gap, h(r1) - gap));
  const whole = rect(u0, 0, u1, height), groove = less(whole, ...panels), raised = (v1 - v0 - Math.min(CORE, (v1 - v0) / 2)) / 2, low = v0 + raised, high = v1 - raised;
  return matched([...edge([whole], low, high), ...cap(groove, low, false), ...cap(groove, high, true), ...edge(panels, v0, low), ...edge(panels, high, v1), ...cap(panels, v0, false), ...cap(panels, v1, true)]);
}

/** A lever on a round-off plate. `out` is the way it stands out of the leaf, `along` the way it points, from the side of the lock. */
function handle(u: number, height: number, v: number, along: 1 | -1, out: 1 | -1): Facet[] {
  const profile = [[-25, 0], [25, 0], [25, 6], [9, 6], [9, 20], [100, 20], [100, 32], [-9, 32], [-9, 6], [-25, 6]].map(([x, y]) => ({ x: u + along * x, y: v + out * y })), area = less(profile);
  // The profile lies flat, so its own height becomes the way across the wall.
  const turn = ([a, b, c]: [number, number, number]): [number, number, number] => [a, -c, b];
  return block(area, -height - 11, -height + 11).map(f => ({ ...f, corners: f.corners.map(turn), normal: turn(f.normal) }));
}

/** A ring frame with glass in the middle of its depth. */
const pane = (u0: number, h0: number, u1: number, h1: number, rim: number, v0: number, v1: number): Omit<OpeningPart, 'inside'>[] => {
  const middle = (v0 + v1) / 2, glass = Math.min(GLASS, (v1 - v0) / 2) / 2;
  return [{ name: 'Frame', material: 'frame', facets: block(less(rect(u0, h0, u1, h1), rect(u0 + rim, h0 + rim, u1 - rim, h1 - rim)), v0, v1) },
    { name: 'Glass', material: 'glass', facets: box(u0 + rim, h0 + rim, u1 - rim, h1 - rim, middle - glass, middle + glass) }];
};
const between = (value: number, least: number, most: number) => Math.min(most, Math.max(least, value));

function doorParts(door: Door, depth: number, front: boolean): OpeningPart[] {
  const { width: w, height: h } = door, side = Math.min(between(w / 14, 2 * INCH, 3 * INCH), w / 10), head = h - Math.min(3 * INCH, h / 10), thick = Math.min(LEAF, depth), [v0, v1] = front ? [depth - thick, depth] : [0, thick];
  const parts: OpeningPart[] = [{ name: 'Frame', material: 'frame', facets: block([[{ x: 0, y: 0 }, { x: side, y: 0 }, { x: side, y: head }, { x: w - side, y: head }, { x: w - side, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }]], 0, depth) }];
  const pair = door.subtype === 'double-swing', leaves = pair ? [{ u0: side, u1: w / 2, lock: 1 as const }, { u0: w / 2, u1: w - side, lock: -1 as const }] : [{ u0: side, u1: w - side, lock: door.hinge === 'left' ? 1 as const : -1 as const }];
  leaves.forEach(({ u0, u1, lock }, i) => {
    const inside = pair ? `Leaf ${i + 1}` : 'Leaf', from = Math.min(2.5 * INCH, (u1 - u0) / 4), u = lock > 0 ? u1 - from : u0 + from, height = Math.min(41 * INCH, head / 2);
    parts.push({ inside, name: 'Leaf', material: 'door', facets: leafSolid(u0, u1, head, v0, v1) });
    if (u1 - u0 >= 300) parts.push({ inside, name: 'Handle', material: 'metal', facets: handle(u, height, v1, lock > 0 ? -1 : 1, 1) }, { inside, name: 'Handle', material: 'metal', facets: handle(u, height, v0, lock > 0 ? -1 : 1, -1) });
  });
  return parts;
}

function windowParts(opening: Opening, depth: number, front: boolean): OpeningPart[] {
  const { width: w, height: h, subtype } = opening, rim = Math.min(between(w / 30, INCH, 2 * INCH), Math.min(w, h) / 10), outer = pane(0, 0, w, h, rim, 0, depth);
  if (subtype === 'fixed') return outer;
  if (subtype === 'vent') {
    const parts: OpeningPart[] = [outer[0]], count = Math.max(1, Math.floor((h - 2 * rim) / 70)), step = (h - 2 * rim) / count, slat = Math.min(20, step / 2);
    for (let i = 0; i < count; i++) { const middle = rim + step * (i + 0.5); parts.push({ inside: 'Louvres', name: 'Louvre', material: 'metal', facets: box(rim, middle - slat / 2, w - rim, middle + slat / 2, depth * 0.1, depth * 0.9) }); }
    return parts;
  }
  // Sliding sashes run in two tracks and meet in the middle. Hinged ones close in the outer track.
  const clear = w - 2 * rim, half = depth / 2, track = (own: boolean): [number, number] => own === front ? [half, depth] : [0, half], both = subtype === 'sliding' || clear >= 900;
  return [outer[0], ...(both ? [[rim, w / 2], [w / 2, w - rim]] : [[rim, w - rim]]).flatMap(([u0, u1], i) => pane(u0, rim, u1, h - rim, rim, ...track(subtype !== 'sliding' || i === 0)).map((part): OpeningPart => ({ ...part, inside: both ? `Sash ${i + 1}` : 'Sash' })))];
}

/** The model of a door or window, exactly as large as its opening. A passage without a door has none. */
export function openingModel(home: HomeData, wall: Wall, opening: Opening, rooms: Room[]): OpeningModel | null {
  if (opening.kind === 'door' && opening.subtype === 'open') return null;
  const swings = opening.kind === 'door' && opening.subtype !== 'sliding', depth = Math.min(wall.thickness, swings ? DOOR_DEPTH : WINDOW_DEPTH);
  // A door stands at the face to which it opens, a window at the outer face.
  const front = opening.kind === 'door' && swings ? opening.swing === 'left' : outwardSide(home, wall, opening.offset, rooms) > 0;
  const d = norm(sub(home.nodes[wall.endNode], home.nodes[wall.startNode])), across = perp(d), zero = fromWallLocal(home, wall, opening.offset - opening.width / 2, front ? wall.thickness / 2 - depth : -wall.thickness / 2);
  return {
    place: [d.x, 0, d.y, 0, 0, 1, 0, 0, across.x, 0, across.y, 0, zero.x, opening.kind === 'window' ? opening.sill : 0, zero.y, 1],
    parts: opening.kind === 'door' && swings ? doorParts(opening, depth, front) : windowParts(opening, depth, front),
  };
}
