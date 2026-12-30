/**
 * The bare building for a 3D file: one floor slab, all walls as one solid without seams, and the 2D plan on the floor.
 * A designer builds on these three, so each is one clean thing. Pure; plan (x, y) with heights in mm.
 */
import { balconyOutline, beamOutline, columnOutline, dist, dot, norm, pointInPolygon, scale, add, sub, perp, fromWallLocal, furnitureToPlan, incidentWalls, nodeCorners, toWallLocal, wallLength, wallOutline, walls } from './geometry.ts';
import { roomNear } from './finishes.ts';
import { planSymbol } from './furniture-models.ts';
import { outlines } from './kitchen.ts';
import { textLines } from './line-text.ts';
import { clipToSpan, cutColumns, type Primitive, type Prism } from './mesh-plan.ts';
import { childrenOf, isOpening, type Column, type HomeData, type Vec } from './model.ts';
import type { Room } from './rooms.ts';
import { arrange, border, fill, rings } from './solid-union.ts';

/** One flat triangle: corners as [x, height, y], the way it looks, its place in the texture in mm, and its room (-1: none). */
export type Facet = { corners: [number, number, number][]; normal: [number, number, number]; uv: [number, number][]; room: number };
type Side = { a: Vec; b: Vec; z0: number; z1: number; room: number };

const level = (triangles: [Vec, Vec, Vec][], height: number, up: boolean, room = -1): Facet[] => triangles.map(([a, b, c]) => {
  const order = up ? [a, c, b] : [a, b, c];
  return { corners: order.map(p => [p.x, height, p.y]), normal: [0, up ? 1 : -1, 0], uv: order.map(p => [p.x, p.y]), room };
});

/** Joins the sides that lie in one plane and look at one room, so that an opening is a hole in one face. */
function upright(sides: Side[]): Facet[] {
  const planes: { d: Vec; at: number; room: number; boxes: Vec[][] }[] = [];
  for (const { a, b, z0, z1, room } of sides) {
    const d = norm(sub(b, a)), at = dot(a, perp(d));
    let plane = planes.find(p => p.room === room && Math.abs(p.at - at) < 0.1 && dot(p.d, d) > 1 - 1e-9);
    if (!plane) planes.push(plane = { d, at, room, boxes: [] });
    const u0 = dot(a, plane.d), u1 = dot(b, plane.d); plane.boxes.push([{ x: u0, y: z0 }, { x: u1, y: z0 }, { x: u1, y: z1 }, { x: u0, y: z1 }]);
  }
  return planes.flatMap(({ d, at, room, boxes }) => fill(rings(border(arrange(boxes), around => around.size > 0))).map(([a, b, c]): Facet => {
    const order = [a, c, b], place = (u: number) => add(scale(d, u), scale(perp(d), at));
    return { corners: order.map(p => { const q = place(p.x); return [q.x, p.y, q.y]; }), normal: [d.y, 0, -d.x], uv: order.map(p => [p.x, p.y]), room };
  }));
}

/** Cuts a triangle where a corner of another one lies on its side. SketchUp needs the same points on both, or the solid stays open. */
export function matched(facets: Facet[]): Facet[] {
  const points = [...new Map(facets.flatMap(f => f.corners).map(p => [p.map(v => Math.round(v * 100)).join(), p])).values()];
  const away = (p: number[], a: number[], b: number[]) => { const d = b.map((v, k) => v - a[k]), e = p.map((v, k) => v - a[k]), t = (e[0] * d[0] + e[1] * d[1] + e[2] * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2); return Math.hypot(...e.map((v, k) => v - d[k] * t)); };
  const cut = (facet: Facet): Facet[] => {
    for (let i = 0; i < 3; i++) {
      const j = (i + 1) % 3, a = facet.corners[i], b = facet.corners[j], c = facet.corners[(i + 2) % 3], d = b.map((v, k) => v - a[k]), length = Math.hypot(...d);
      for (const p of points) {
        const e = p.map((v, k) => v - a[k]), t = (e[0] * d[0] + e[1] * d[1] + e[2] * d[2]) / length;
        if (t < 0.1 || t > length - 0.1) continue;
        // At a sharp corner a point can be near two sides. It belongs to the nearest one.
        const off = away(p, a, b); if (off > 0.001 || off > away(p, b, c) + 1e-9 || off > away(p, c, a) + 1e-9) continue;
        const uv = facet.uv[i].map((v, k) => v + (facet.uv[j][k] - v) * t / length) as [number, number], part = (corner: number): Facet => ({ ...facet, corners: facet.corners.map((q, k) => k === corner ? p : q), uv: facet.uv.map((q, k) => k === corner ? uv : q) });
        return [...cut(part(j)), ...cut(part(i))];
      }
    }
    return [facet];
  };
  return facets.flatMap(cut);
}

/** Walls meet at a corner in a slant. Above a lower wall, such as a parapet, the higher wall needs a square end instead. */
function squareEnds(home: HomeData): Prism[] {
  const out: Prism[] = [], topOf = (w: { baseOffset: number; height: number }) => w.baseOffset + w.height;
  for (const id of Object.keys(home.nodes)) {
    const here = incidentWalls(home, id).map(e => e.wall).filter(w => wallLength(home, w) >= 1), low = Math.min(...here.map(topOf));
    if (here.length < 2 || here.every(w => topOf(w) - low < 1)) continue;
    const corners = [...nodeCorners(home, id).values()].flatMap(c => [c.left, c.right]);
    for (const wall of here.filter(w => topOf(w) - low >= 1)) {
      const atEnd = wall.endNode === id, length = wallLength(home, wall), along = (p: Vec) => { const { u } = toWallLocal(home, wall, p); return atEnd ? length - u : u; };
      const reach = corners.map(along), openings = childrenOf(home, wall.id).filter(isOpening).map(o => (atEnd ? length - o.offset : o.offset) - o.width / 2);
      const from = Math.min(0, ...reach), to = Math.min(Math.max(0, ...reach), ...openings); if (to - from < 0.1) continue;
      const u = (t: number) => atEnd ? length - t : t, half = wall.thickness / 2;
      out.push({ type: 'prism', elementId: wall.id, material: 'wall', z0: Math.max(low, wall.baseOffset), z1: topOf(wall), polygon: [[from, -half], [to, -half], [to, half], [from, half]].map(([t, v]) => fromWallLocal(home, wall, u(t), v)) });
    }
  }
  return cutColumns(out, Object.values(home.elements).filter((e): e is Column => e.kind === 'column'));
}

/** Every wall as one solid. `parts` are the wall prisms of the 3D view, already open at doors, windows and columns. */
export function wallSolid(home: HomeData, rooms: Room[], drawn: Prism[]): Facet[] {
  const parts = [...drawn, ...squareEnds(home)];
  const painted = rooms.some(room => room.wall || room.wallFinish), faces = painted ? rooms.map(room => room.inner) : [], whole = painted ? walls(home).filter(w => wallLength(home, w) >= 1).map(w => wallOutline(home, w)) : [];
  const pieces = arrange([...parts.map(p => p.polygon), ...faces, ...whole]), firstRoom = parts.length, firstWall = firstRoom + faces.length;
  const heights = parts.flatMap(p => [p.z0, p.z1]).sort((a, b) => a - b).filter((z, i, all) => i === 0 || z - all[i - 1] > 0.01);
  const solidAt = heights.slice(1).map((z, i) => { const middle = (z + heights[i]) / 2, active = new Set(parts.flatMap((p, k) => p.z0 < middle && p.z1 > middle ? [k] : [])); return (around: Set<number>) => { for (const k of around) if (active.has(k)) return true; return false; }; });
  const none = () => false, sides: Side[] = [], out: Facet[] = [];
  const looksAt = (a: Vec, b: Vec, beyond: Set<number>) => {
    if (!painted) return -1;
    for (const k of beyond) if (k >= firstRoom && k < firstWall) return k - firstRoom;
    // Inside an opening no room is beside the wall, so the nearest one gives the colour.
    for (const k of beyond) if (k >= firstWall) return roomNear(scale(add(a, b), 0.5), dist(a, b) / 2 + 100, faces);
    return -1;
  };
  heights.forEach((z, i) => {
    const under = solidAt[i - 1] ?? none, over = solidAt[i] ?? none;
    out.push(...level(fill(rings(border(pieces, s => under(s) && !over(s)))), z, true), ...level(fill(rings(border(pieces, s => over(s) && !under(s)))), z, false));
    if (solidAt[i]) for (const { a, b, beyond } of border(pieces, over)) sides.push({ a, b, z0: z, z1: heights[i + 1], room: looksAt(a, b, beyond) });
  });
  return matched([...out, ...upright(sides)]);
}

/** One slab under the whole home, also under the walls. Its top has the floor of each room; `room` tells which. */
export function floorSlab(home: HomeData, rooms: Room[]): Facet[] {
  const columns = Object.values(home.elements).flatMap(e => e.kind === 'column' ? [columnOutline(e)] : []);
  const cover = [...walls(home).filter(w => wallLength(home, w) >= 1).map(w => wallOutline(home, w)), ...columns, ...rooms.flatMap(room => [room.face, room.inner])];
  // Ducts and other small gaps between walls are closed.
  const outside = rings(border(arrange(cover), around => around.size > 0)).filter(ring => ringArea(ring) > 0);
  if (!outside.length) return [];
  const all = [...outside, ...rooms.map(room => room.inner)], pieces = arrange(all), depth = -home.level.slabThickness, slab = (s: Set<number>) => { for (const k of s) if (k < outside.length) return true; return false; };
  const roomAt = (s: Set<number>) => { for (const k of s) if (k >= outside.length) return k - outside.length; return -1; };
  return matched([
    ...rooms.flatMap((_, i) => level(fill(rings(border(pieces, s => slab(s) && roomAt(s) === i))), 0, true, i)),
    ...level(fill(rings(border(pieces, s => slab(s) && roomAt(s) < 0))), 0, true),
    ...level(fill(rings(border(pieces, slab))), depth, false),
    ...upright(border(pieces, slab).map(({ a, b }) => ({ a, b, z0: depth, z1: 0, room: -1 }))),
  ]);
}
const ringArea = (ring: Vec[]) => ring.reduce((sum, p, i) => { const q = ring[(i + 1) % ring.length]; return sum + p.x * q.y - q.x * p.y; }, 0);

export type PlanLines = { name: string; lines: [Vec, Vec][] }[];
const ARC = 12, TEXT = 170, DASH = 150, GAP = 100;

/** A name on one to three lines, whichever gives the largest letters. */
function nameLines(name: string, center: Vec, width: number): [Vec, Vec][] {
  const words = name.split(/\s+/).filter(Boolean), size = (rows: string[]) => Math.min(TEXT, 6 * width / Math.max(...rows.map(r => r.length * 6 - 2)));
  let best = [words.join(' ')];
  for (const count of [2, 3]) for (let limit = 1; limit <= name.length; limit++) {
    const rows: string[] = []; for (const word of words) { const last = rows.at(-1); if (last !== undefined && `${last} ${word}`.length <= limit) rows[rows.length - 1] = `${last} ${word}`; else rows.push(word); }
    if (rows.length === count && size(rows) > size(best) + 1) best = rows;
  }
  const height = size(best);
  return best.flatMap((row, i) => textLines(row, { x: center.x, y: center.y + (i - (best.length - 1) / 2) * height * 1.7 }, height, width));
}

/** The 2D plan as lines, so that the place of a wall stays visible after the wall is deleted. */
export function planLines(home: HomeData, rooms: Room[], parts: Primitive[]): PlanLines {
  const around = (ring: Vec[]): [Vec, Vec][] => ring.map((p, i) => [p, ring[(i + 1) % ring.length]]);
  const bodies: Vec[][] = [], gaps: Vec[][] = [], openings: [Vec, Vec][] = [];
  for (const wall of walls(home)) {
    if (wallLength(home, wall) < 1) continue;
    const outline = wallOutline(home, wall), along = norm(sub(home.nodes[wall.endNode], home.nodes[wall.startNode])); bodies.push(outline);
    for (const child of childrenOf(home, wall.id).filter(isOpening)) {
      const gap = clipToSpan(home, wall, outline, child.offset - child.width / 2, child.offset + child.width / 2); if (gap.length < 3) continue;
      gaps.push(gap);
      if (child.kind === 'window') openings.push(...around(gap).filter(([a, b]) => dist(a, b) > 1 && Math.abs(dot(norm(sub(b, a)), along)) > 0.99));
    }
  }
  const isWall = (s: Set<number>) => { let body = false; for (const k of s) { if (k >= bodies.length) return false; body = true; } return body; };
  const solid = rings(border(arrange([...bodies, ...gaps]), isWall)).flatMap(around);
  for (const part of parts) {
    const owner = home.elements[part.elementId];
    if (part.type !== 'box' || (owner?.kind !== 'door' && owner?.kind !== 'window') || (part.material !== 'door' && part.material !== 'glass')) continue;
    if (part.material === 'door' && part.motion?.kind === 'swing') {
      // The leaf stands open, with the way it turns.
      const { pivot, angle } = part.motion, arm = scale(sub(part.center, pivot), 2), turn = (t: number): Vec => { const c = Math.cos(angle * t), s = Math.sin(angle * t); return { x: pivot.x + arm.x * c - arm.y * s, y: pivot.y + arm.x * s + arm.y * c }; };
      openings.push([pivot, turn(1)]); for (let i = 0; i < ARC; i++) openings.push([turn(i / ARC), turn((i + 1) / ARC)]);
    } else { const half = scale({ x: Math.cos(part.angle), y: Math.sin(part.angle) }, part.size.x / 2); openings.push([sub(part.center, half), add(part.center, half)]); }
  }
  const columns = Object.values(home.elements).flatMap(e => e.kind !== 'column' ? [] : around(e.shape === 'round' ? Array.from({ length: 28 }, (_, i) => ({ x: e.x + Math.cos(i / 14 * Math.PI) * e.width / 2, y: e.y + Math.sin(i / 14 * Math.PI) * e.width / 2 })) : columnOutline(e)));
  const balconies = Object.values(home.elements).flatMap(e => e.kind === 'balcony' ? around(balconyOutline(home, e) ?? []) : []);
  const beams = Object.values(home.elements).flatMap(e => e.kind !== 'beam' || dist(e.start, e.end) < 1 ? [] : around(beamOutline(e)).flatMap(([a, b]) => {
    const length = dist(a, b), d = norm(sub(b, a)), out: [Vec, Vec][] = [];
    for (let t = 0; t < length; t += DASH + GAP) out.push([add(a, scale(d, t)), add(a, scale(d, Math.min(length, t + DASH)))]);
    return out;
  }));
  // The furniture layout, with the symbols of the 2D view.
  const circle = (x: number, y: number, r: number) => Array.from({ length: 16 }, (_, i) => ({ x: x + Math.cos(i / 8 * Math.PI) * r, y: y + Math.sin(i / 8 * Math.PI) * r }));
  const furniture = [...(home.kitchens ?? []).flatMap(outlines).flatMap(around), ...Object.values(home.elements).flatMap(e => e.kind !== 'furniture' ? [] : planSymbol(e).flatMap((s): [Vec, Vec][] => {
    const lines = s.kind === 'line' ? [[{ x: s.x1, y: s.y1 }, { x: s.x2, y: s.y2 }] as [Vec, Vec]] : around(s.kind === 'rect' ? [{ x: s.x, y: s.y }, { x: s.x + s.w, y: s.y }, { x: s.x + s.w, y: s.y + s.h }, { x: s.x, y: s.y + s.h }] : s.kind === 'circle' ? circle(s.cx, s.cy, s.r) : s.points.map(([x, y]) => ({ x, y })));
    return lines.map(line => line.map(p => furnitureToPlan(e, p.x, p.y)) as [Vec, Vec]);
  }))].filter(([a, b]) => dist(a, b) > 1);
  const names = rooms.flatMap(room => {
    // The name fits between the walls beside the middle of the room.
    const reach = (side: number) => { let x = 0; while (x < 5000 && pointInPolygon({ x: room.label.x + side * (x + 50), y: room.label.y }, room.inner)) x += 50; return x; };
    return nameLines(room.name, room.label, 1.7 * Math.min(reach(1), reach(-1)));
  });
  return [{ name: 'Wall lines', lines: [...solid, ...columns] }, { name: 'Door and window lines', lines: openings }, { name: 'Beam lines', lines: beams }, { name: 'Balcony lines', lines: balconies }, { name: 'Furniture lines', lines: furniture }, { name: 'Room names', lines: names }].filter(p => p.lines.length);
}
