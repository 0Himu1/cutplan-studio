/** Room finishes and ceiling lights. Pure. */
import { add, cross, dist, dot, norm, perp, pointInPolygon, scale, signedArea, sub } from './geometry.ts';
import type { RoomLight, Vec, WallFinish } from './model.ts';

export const WALL_FINISH_LABELS: Record<WallFinish | 'paint', string> = { paint: 'Paint', tile: 'Tile', wood: 'Wood panel', stone: 'Stone' };
export const LIGHT_LABELS: Record<RoomLight, string> = { warm: 'Warm white', neutral: 'Neutral white', cool: 'Cool white', off: 'No light' };
export const LIGHT_COLOURS: Record<Exclude<RoomLight, 'off'>, string> = { warm: '#ffd2a0', neutral: '#ffefdc', cool: '#e3eeff' };
/** Colour of a wall finish when the room has no colour of its own. */
export const WALL_FINISH_COLOURS: Record<WallFinish, string> = { tile: '#e8eaec', wood: '#c39a6b', stone: '#cfc8bc' };

const PROBE = 10, NEAR = 30;

/**
 * Tell which room each side of a solid looks at. Sides that pass more than one room are cut at the room corners.
 * `sides[i]` belongs to the side from point i to the next one; -1 means that no room is there.
 */
export function sideRooms(solid: Vec[], rooms: Vec[][]): { polygon: Vec[]; sides: number[] } {
  const polygon: Vec[] = [], sides: number[] = [], outward = signedArea(solid) >= 0 ? -1 : 1;
  solid.forEach((a, i) => {
    const b = solid[(i + 1) % solid.length], length = dist(a, b);
    if (length < 0.01) return;
    const d = norm(sub(b, a)), out = scale(perp(d), outward * PROBE);
    const cuts = rooms.flat().filter(p => Math.abs(cross(d, sub(p, a))) < NEAR).map(p => dot(d, sub(p, a))).filter(t => t > 1 && t < length - 1).sort((p, q) => p - q);
    const stops = [0, ...cuts.filter((t, n) => n === 0 || t - cuts[n - 1] > 1), length];
    let last = NaN;
    for (let n = 0; n + 1 < stops.length; n++) {
      const probe = add(add(a, scale(d, (stops[n] + stops[n + 1]) / 2)), out), room = rooms.findIndex(face => pointInPolygon(probe, face));
      if (room === last) continue;
      polygon.push(n === 0 ? a : add(a, scale(d, stops[n]))); sides.push(room); last = room;
    }
  });
  return { polygon, sides };
}

/** The room at or beside a thing in the plan, for its light. */
export function roomNear(center: Vec, reach: number, rooms: Vec[][]): number {
  const inside = rooms.findIndex(face => pointInPolygon(center, face));
  if (inside >= 0) return inside;
  for (const [x, y] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
    const near = rooms.findIndex(face => pointInPolygon({ x: center.x + x * reach, y: center.y + y * reach }, face));
    if (near >= 0) return near;
  }
  return -1;
}

const SAMPLES = 16, LAMP_AREA = 12_000_000, LAMP_SPACING = 5000, MAX_LAMPS = 6;

/** Ceiling lamp places: spread evenly, always inside the room. */
export function roomLamps(face: Vec[]): Vec[] {
  const xs = face.map(p => p.x), ys = face.map(p => p.y), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, d = Math.max(...ys) - y0;
  const points: Vec[] = [];
  for (let i = 0; i < SAMPLES; i++) for (let j = 0; j < SAMPLES; j++) { const p = { x: x0 + w * (i + 0.5) / SAMPLES, y: y0 + d * (j + 0.5) / SAMPLES }; if (pointInPolygon(p, face)) points.push(p); }
  if (!points.length) return [];
  const count = Math.min(MAX_LAMPS, Math.max(1, Math.round(Math.abs(signedArea(face)) / LAMP_AREA), Math.round(Math.max(w, d) / LAMP_SPACING)));
  const mean = (list: Vec[]) => scale(list.reduce(add, { x: 0, y: 0 }), 1 / list.length);
  const nearest = (p: Vec, list: Vec[]) => list.reduce((best, q) => dist(p, q) < dist(p, best) ? q : best);
  const lamps = count === 1 ? [mean(points)] : [points[0]], rounds = count === 1 ? 0 : 12;
  while (lamps.length < count) lamps.push(points.reduce((best, p) => dist(p, nearest(p, lamps)) > dist(best, nearest(best, lamps)) ? p : best));
  for (let round = 0; round < rounds; round++) lamps.forEach((lamp, i) => { const own = points.filter(p => nearest(p, lamps) === lamp); if (own.length) lamps[i] = mean(own); });
  return lamps.map(lamp => pointInPolygon(lamp, face) ? lamp : nearest(lamp, points));
}
