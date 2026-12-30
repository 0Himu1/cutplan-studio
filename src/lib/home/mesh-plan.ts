/**
 * Turns the home model into renderer-agnostic primitives (prisms, boxes, cylinders).
 * Plan (x, y) maps to three.js (x, z); `z` here is height above the finished floor.
 */
import { buildKitchen } from './kitchen-parts.ts';
import { add, angleOf, balconyOutline, cross, dist, dot, fromWallLocal, norm, perp, pointInPolygon, scale, signedArea, sub, columnOutline, toWallLocal, wallLength, wallOutline, walls } from './geometry.ts';
import { childrenOf, isOpening, type Balcony, type Column, type Door, type HomeData, type Opening, type Vec, type Wall, type Window } from './model.ts';
import type { Room } from './rooms.ts';
import { roomLamps, roomNear, sideRooms } from './finishes.ts';
import { furniturePrimitives } from './furniture-models.ts';

export type MeshMaterial = 'wall' | 'wall-cap' | 'floor-wood' | 'floor-wood-dark' | 'floor-tile' | 'floor-tile-dark' | 'floor-stone' | 'floor-marble' | 'ceiling' | 'lamp' | 'slab' | 'door' | 'frame' | 'glass' | 'metal' | 'column' | 'beam' | 'parapet'
  | 'fabric' | 'cushion' | 'wood' | 'wood-dark' | 'screen' | 'mattress' | 'linen' | 'leaf' | 'pot' | 'rug'
  | 'cab-body' | 'cab-front' | 'cab-back' | 'blush' | 'sage' | 'strip';
/** `room` (index in the room list) gives a part its lamp light. `sides` does the same for each side of a prism, and its wall colour. */
type InRoom = { room?: number };
export type Prism = InRoom & { sides?: number[]; type: 'prism'; elementId: string; polygon: Vec[]; z0: number; z1: number; material: MeshMaterial; cap?: MeshMaterial };
/**
 * How a moving part (door leaf, window sash, sliding panel) reaches its fully open pose from the closed pose it is built in.
 * swing: rotate by `angle` (plan radians, positive = towards increasing atan2 angle) about a vertical axis through `pivot`.
 * slide: translate by `offset` (plan mm).
 */
export type Motion = ({ kind: 'swing'; pivot: Vec; angle: number; fold?:Vec } | { kind: 'slide'; offset: Vec }) & {start?:number;end?:number; drawer?:number};
/** size.x runs along `angle` (radians, plan), size.y across it, size.z vertical. Boxes with `motion` are built closed. */
export type Box = InRoom & { type: 'box'; elementId: string; center: { x: number; y: number; z: number }; size: { x: number; y: number; z: number }; angle: number; material: MeshMaterial; motion?: Motion };
export type Cylinder = InRoom & { type: 'cylinder'; elementId: string; center: { x: number; y: number; z: number }; radius: number; height: number; material: MeshMaterial };
export type Primitive = Prism | Box | Cylinder;
export interface MeshOptions { drawer?:number; /** Cut-away height (dollhouse); walls, columns and openings above it are trimmed. */ cut?: number; /** Fully open angle for swing doors. */ doorAngleDeg?: number; /** Fully open angle for casement sashes. */ windowAngleDeg?: number; /** Close the rooms with a ceiling, for views from inside. */ ceiling?: boolean; /** Tell each part which room lights it. */ lit?: boolean }

/** Sutherland–Hodgman clip of a polygon to u ∈ [u0, u1] in a wall's local frame. */
export function clipToSpan(home: HomeData, wall: Wall, polygon: Vec[], u0: number, u1: number): Vec[] {
  const local = polygon.map(p => toWallLocal(home, wall, p));
  const clip = (points: { u: number; v: number }[], keep: (u: number) => boolean, edge: number) => {
    const out: { u: number; v: number }[] = [];
    for (let i = 0; i < points.length; i++) {
      const a = points[i], b = points[(i + 1) % points.length], ina = keep(a.u), inb = keep(b.u);
      if (ina) out.push(a);
      if (ina !== inb) { const t = (edge - a.u) / (b.u - a.u); out.push({ u: edge, v: a.v + (b.v - a.v) * t }); }
    }
    return out;
  };
  let points = local;
  if (Number.isFinite(u0)) points = clip(points, u => u >= u0, u0);
  if (Number.isFinite(u1)) points = clip(points, u => u <= u1, u1);
  return points.map(({ u, v }) => fromWallLocal(home, wall, u, v));
}

const openingSpan = (opening: Opening) => opening.kind === 'door' ? { bottom: 0, top: opening.height } : { bottom: opening.sill, top: opening.sill + opening.height };

/** Smallest solid footprint worth drawing (mm2). */
const MIN_FOOTPRINT = 1;

/** Keep the part of a polygon on one side of the line a-b (`side` 1 = left of a to b). */
function clipHalf(polygon: Vec[], a: Vec, b: Vec, side: 1 | -1): Vec[] {
  const d = norm(sub(b, a)), at = (p: Vec) => side * cross(d, sub(p, a)), out: Vec[] = [];
  polygon.forEach((p, i) => {
    const q = polygon[(i + 1) % polygon.length], sp = at(p), sq = at(q);
    if (sp >= 0) out.push(p);
    if ((sp >= 0) !== (sq >= 0)) out.push(add(p, scale(sub(q, p), sp / (sp - sq))));
  });
  return out;
}

const footprint = (polygon: Vec[]) => polygon.length < 3 ? 0 : Math.abs(signedArea(polygon));

/** Column outline with its corners in increasing-angle order; a round one matches the 28 sides drawn in 3D. */
function columnFootprint(column: Column): Vec[] {
  if (column.shape !== 'round') return columnOutline(column);
  return Array.from({ length: 28 }, (_, i) => { const a = i / 28 * 2 * Math.PI; return { x: column.x + Math.cos(a) * column.width / 2, y: column.y + Math.sin(a) * column.width / 2 }; });
}

/** Take a convex hole out of a polygon. Returns null when they do not overlap. */
function cutOut(polygon: Vec[], hole: Vec[]): Vec[][] | null {
  const outside: Vec[][] = [];
  let rest = polygon;
  for (let i = 0; i < hole.length; i++) {
    const a = hole[i], b = hole[(i + 1) % hole.length], piece = clipHalf(rest, a, b, -1);
    if (footprint(piece) > MIN_FOOTPRINT) outside.push(piece);
    rest = clipHalf(rest, a, b, 1);
    if (footprint(rest) <= MIN_FOOTPRINT) return null;
  }
  return outside;
}

/** A wall and a column that fill the same space show stripes, so the column keeps it and the wall gives way. */
export function cutColumns(prisms: Prism[], columns: Column[]): Prism[] {
  return columns.reduce((list, column) => {
    const hole = columnFootprint(column);
    return list.flatMap(prism => {
      if (prism.z0 >= column.height) return [prism];
      const pieces = cutOut(prism.polygon, hole);
      if (!pieces) return [prism];
      const top = Math.min(prism.z1, column.height);
      return [...pieces.map(polygon => ({ ...prism, polygon, z1: top })), ...(prism.z1 - top > 1 ? [{ ...prism, z0: top }] : [])];
    });
  }, prisms);
}

function wallPrimitives(home: HomeData, wall: Wall, top: number): Prism[] {
  const outline = wallOutline(home, wall), z0 = wall.baseOffset, z1 = Math.min(z0 + wall.height, top);
  if (z1 <= z0) return [];
  const openings = childrenOf(home, wall.id).filter(isOpening).sort((a, b) => a.offset - b.offset);
  const prism = (polygon: Vec[], from: number, to: number): Prism[] => footprint(polygon) > MIN_FOOTPRINT && to - from > 1 ? [{ type: 'prism', elementId: wall.id, polygon, z0: from, z1: to, material: 'wall', cap: 'wall-cap' }] : [];
  if (!openings.length) return prism(outline, z0, z1);
  const out: Prism[] = [];
  let cursor = -Infinity;
  openings.forEach((opening, index) => {
    const u0 = opening.offset - opening.width / 2, u1 = opening.offset + opening.width / 2, span = openingSpan(opening);
    out.push(...prism(clipToSpan(home, wall, outline, cursor, u0), z0, z1));
    const piece = clipToSpan(home, wall, outline, u0, u1);
    if (span.bottom > z0) out.push(...prism(piece, z0, Math.min(z1, span.bottom)));
    if (span.top < z1) out.push(...prism(piece, Math.max(z0, span.top), z1));
    cursor = u1;
    if (index === openings.length - 1) out.push(...prism(clipToSpan(home, wall, outline, cursor, Infinity), z0, z1));
  });
  return out;
}

const box = (elementId: string, at: Vec, z0: number, z1: number, along: number, across: number, angle: number, material: MeshMaterial): Box =>
  ({ type: 'box', elementId, center: { x: at.x, y: at.y, z: (z0 + z1) / 2 }, size: { x: along, y: across, z: z1 - z0 }, angle, material });

function doorPrimitives(home: HomeData, wall: Wall, door: Door, top: number, openDeg: number): Primitive[] {
  const d = norm(sub(home.nodes[wall.endNode], home.nodes[wall.startNode])), angle = angleOf(d), out: Primitive[] = [];
  const height = Math.min(door.height, top), frame = 40;
  if (height <= 0 || door.subtype === 'open') return out;
  // Jambs and head.
  for (const u of [door.offset - door.width / 2 + frame / 2, door.offset + door.width / 2 - frame / 2]) out.push(box(door.id, fromWallLocal(home, wall, u, 0), 0, height, frame, wall.thickness + 10, angle, 'frame'));
  if (door.height <= top) out.push(box(door.id, fromWallLocal(home, wall, door.offset, 0), door.height - frame, door.height, door.width, wall.thickness + 10, angle, 'frame'));
  const clear = door.width - 2 * frame, leafHeight = Math.min(door.height - frame, top);
  if (door.subtype === 'sliding') {
    // Two glass panels in offset tracks; opening slides the front panel over the back one.
    const panel = clear / 2 + 40;
    out.push({ ...box(door.id, fromWallLocal(home, wall, door.offset - clear / 4, 25), 0, leafHeight, panel, 30, angle, 'glass'), motion: { kind: 'slide', offset: scale(d, clear / 2 - 80) } });
    out.push(box(door.id, fromWallLocal(home, wall, door.offset + clear / 4, -25), 0, leafHeight, panel, 30, angle, 'glass'));
    return out;
  }
  // Leaves are built closed in the opening; each swings about its hinge towards the door's swing side.
  const leaves = door.subtype === 'double-swing' ? [{ hinge: 'left' as const, w: clear / 2 }, { hinge: 'right' as const, w: clear / 2 }] : [{ hinge: door.hinge, w: clear }];
  const side = door.swing === 'left' ? 1 : -1, a = openDeg * Math.PI / 180;
  for (const leaf of leaves) {
    const hingeU = leaf.hinge === 'left' ? door.offset - clear / 2 : door.offset + clear / 2;
    const closed = leaf.hinge === 'left' ? d : scale(d, -1);
    const hinge = fromWallLocal(home, wall, hingeU, side * (wall.thickness / 2 - 20));
    const turn = cross(closed, scale(perp(d), side)) >= 0 ? a : -a;
    out.push({ ...box(door.id, add(hinge, scale(closed, leaf.w / 2)), 0, leafHeight, leaf.w, 40, angleOf(closed), 'door'), motion: { kind: 'swing', pivot: hinge, angle: turn } });
  }
  return out;
}

/** +1 or -1: the wall side that is outside every room (casements open outward). */
export function outwardSide(home: HomeData, wall: Wall, offset: number, rooms: Room[]): 1 | -1 {
  const probe = fromWallLocal(home, wall, offset, wall.thickness / 2 + 300);
  return rooms.some(room => pointInPolygon(probe, room.inner)) ? -1 : 1;
}

function windowPrimitives(home: HomeData, wall: Wall, window: Window, top: number, rooms: Room[], openDeg: number): Primitive[] {
  const d = norm(sub(home.nodes[wall.endNode], home.nodes[wall.startNode])), angle = angleOf(d), out: Primitive[] = [];
  const bottom = window.sill, head = Math.min(window.sill + window.height, top), at = fromWallLocal(home, wall, window.offset, 0);
  if (head <= bottom) return out;
  const frame = window.subtype === 'vent' ? 30 : 50;
  out.push(box(window.id, at, bottom - 20, bottom + frame / 2, window.width + 40, wall.thickness + 40, angle, 'frame')); // sill
  if (window.sill + window.height <= top) out.push(box(window.id, at, head - frame / 2, head, window.width, wall.thickness, angle, 'frame'));
  for (const u of [window.offset - window.width / 2 + frame / 2, window.offset + window.width / 2 - frame / 2]) out.push(box(window.id, fromWallLocal(home, wall, u, 0), bottom, head, frame, wall.thickness, angle, 'frame'));
  if (window.subtype === 'vent') {
    for (let z = bottom + 70; z < head - 40; z += 70) out.push(box(window.id, at, z - 10, z + 10, window.width - 2 * frame, wall.thickness * 0.8, angle, 'metal'));
    return out;
  }
  const z0 = bottom + frame / 2, z1 = head - frame / 2, clear = window.width - 2 * frame;
  if (window.subtype === 'fixed') { out.push(box(window.id, at, z0, z1, clear, 16, angle, 'glass')); return out; }
  if (window.subtype === 'sliding') {
    // Two sashes in offset tracks; the front sash slides over the back one.
    const sash = clear / 2 + 20;
    out.push({ ...box(window.id, fromWallLocal(home, wall, window.offset - clear / 4, 15), z0, z1, sash, 16, angle, 'glass'), motion: { kind: 'slide', offset: scale(d, clear / 2 - 60) } });
    out.push(box(window.id, fromWallLocal(home, wall, window.offset + clear / 4, -15), z0, z1, sash, 16, angle, 'glass'));
    return out;
  }
  // Casement: one sash under 1 m, otherwise a pair hinged at the jambs, opening outward.
  const out_ = outwardSide(home, wall, window.offset, rooms), a = openDeg * Math.PI / 180;
  const sashes = clear >= 900 ? [{ hinge: 'left' as const, w: clear / 2 }, { hinge: 'right' as const, w: clear / 2 }] : [{ hinge: 'left' as const, w: clear }];
  for (const sash of sashes) {
    const hingeU = sash.hinge === 'left' ? window.offset - clear / 2 : window.offset + clear / 2;
    const closed = sash.hinge === 'left' ? d : scale(d, -1);
    const hinge = fromWallLocal(home, wall, hingeU, out_ * (wall.thickness / 2 - 30));
    const turn = cross(closed, scale(perp(d), out_)) >= 0 ? a : -a;
    const center = add(hinge, scale(closed, sash.w / 2));
    out.push({ ...box(window.id, center, z0, z1, sash.w, 16, angleOf(closed), 'glass'), motion: { kind: 'swing', pivot: hinge, angle: turn } });
    out.push({ ...box(window.id, add(hinge, scale(closed, sash.w - 15)), z0, z1, 30, 36, angleOf(closed), 'frame'), motion: { kind: 'swing', pivot: hinge, angle: turn } }); // sash stile
  }
  return out;
}

function balconyPrimitives(home: HomeData, balcony: Balcony): Primitive[] {
  const outline = balconyOutline(home, balcony);
  if (!outline) return [];
  const out: Primitive[] = [{ type: 'prism', elementId: balcony.id, polygon: outline, z0: -balcony.slabThickness, z1: 0, material: 'slab', cap: 'floor-tile' }];
  const [w0, w1, o1, o0] = outline;
  const edges: [Vec, Vec][] = [[w1, o1], [o1, o0], [o0, w0]];
  for (const [a, b] of edges) {
    const length = dist(a, b), angle = angleOf(sub(b, a)), mid = scale(add(a, b), 0.5);
    if (length < 1) continue;
    if (balcony.railing === 'parapet') out.push(box(balcony.id, mid, 0, balcony.railingHeight, length, 100, angle, 'parapet'));
    else if (balcony.railing === 'glass') {
      out.push(box(balcony.id, mid, 50, balcony.railingHeight - 50, length, 16, angle, 'glass'));
      out.push(box(balcony.id, mid, balcony.railingHeight - 50, balcony.railingHeight, length, 50, angle, 'metal'));
    } else {
      out.push(box(balcony.id, mid, balcony.railingHeight - 40, balcony.railingHeight, length, 40, angle, 'metal'));
      out.push(box(balcony.id, mid, 120, 150, length, 25, angle, 'metal'));
      const posts = Math.max(1, Math.round(length / 1000));
      for (let i = 0; i <= posts; i++) out.push(box(balcony.id, add(a, scale(sub(b, a), i / posts)), 0, balcony.railingHeight, 40, 40, angle, 'metal'));
    }
  }
  return out;
}

export function meshPlan(home: HomeData, rooms: Room[], options: MeshOptions = {}): Primitive[] {
  const top = options.cut ?? Infinity, openDeg = options.doorAngleDeg ?? 90, windowDeg = options.windowAngleDeg ?? 70, out: Primitive[] = [];
  for (const kitchen of home.kitchens??[]) out.push(...buildKitchen(kitchen,options.drawer).parts);
  for (const room of rooms) out.push({ type: 'prism', elementId: `room:${room.key}`, polygon: room.inner, z0: -20, z1: 0, material: `floor-${room.floor}` as MeshMaterial });
  const columns = Object.values(home.elements).filter((element): element is Column => element.kind === 'column');
  for (const wall of walls(home)) {
    if (wallLength(home, wall) < 1) continue;
    out.push(...cutColumns(wallPrimitives(home, wall, top), columns));
    for (const child of childrenOf(home, wall.id)) {
      if (child.kind === 'door') out.push(...doorPrimitives(home, wall, child, top, openDeg));
      else if (child.kind === 'window') out.push(...windowPrimitives(home, wall, child, top, rooms, windowDeg));
      else out.push(...balconyPrimitives(home, child));
    }
  }
  for (const element of Object.values(home.elements)) {
    if (element.kind === 'column') {
      const height = Math.min(element.height, top);
      if (height <= 0) continue;
      if (element.shape === 'round') out.push({ type: 'cylinder', elementId: element.id, center: { x: element.x, y: element.y, z: height / 2 }, radius: element.width / 2, height, material: 'column' });
      else out.push(box(element.id, element, 0, height, element.width, element.depth, element.rotation * Math.PI / 180, 'column'));
    }
    if (element.kind === 'furniture') out.push(...furniturePrimitives(element));
    if (element.kind === 'beam' && element.bottomElevation + element.depth <= top) {
      const length = dist(element.start, element.end);
      if (length >= 1) out.push(box(element.id, scale(add(element.start, element.end), 0.5), element.bottomElevation, element.bottomElevation + element.depth, length, element.width, angleOf(sub(element.end, element.start)), 'beam'));
    }
  }
  return inRooms(out, home, rooms, options);
}

const LAMP = { radius: 170, height: 45 };

/** The inside edges of an opening run across the wall and face no room; they follow the room on the longest side of the piece. */
function withReveals({ polygon, sides }: { polygon: Vec[]; sides: number[] }, home: HomeData, wall: Wall) {
  const along = norm(sub(home.nodes[wall.endNode], home.nodes[wall.startNode])), edge = (i: number) => sub(polygon[(i + 1) % polygon.length], polygon[i]);
  const beside = sides.reduce((best, room, i) => room >= 0 && (best < 0 || Math.hypot(edge(i).x, edge(i).y) > Math.hypot(edge(best).x, edge(best).y)) ? i : best, -1);
  return { polygon, sides: beside < 0 ? sides : sides.map((room, i) => room < 0 && Math.abs(dot(norm(edge(i)), along)) < 0.02 ? sides[beside] : room) };
}

/** Ceiling, lamps, and which room each face belongs to. A home without room colours, seen from outside, stays as it is. */
function inRooms(parts: Primitive[], home: HomeData, rooms: Room[], { ceiling, lit }: MeshOptions): Primitive[] {
  const painted = rooms.some(room => room.wall || room.wallFinish), faces = rooms.map(room => room.inner);
  let out = parts;
  // From inside, a cut top would show as a dark edge over each opening.
  if (ceiling) out = out.map(p => { if (p.type !== 'prism' || p.cap !== 'wall-cap') return p; const { cap: _dark, ...rest } = p; void _dark; return rest; });
  if (painted || lit) out = out.map((part): Primitive => {
    if (part.type === 'prism' && part.material === 'wall') return { ...part, ...withReveals(sideRooms(part.polygon, faces), home, home.elements[part.elementId] as Wall) };
    if (part.type === 'prism') { const room = rooms.findIndex(r => part.elementId === `room:${r.key}`); return room >= 0 ? { ...part, room } : part; }
    const column = home.elements[part.elementId];
    if (part.type === 'box' && column?.kind === 'column') {
      return { type: 'prism', elementId: part.elementId, z0: 0, z1: part.size.z, material: 'column', ...sideRooms(columnOutline(column), faces) };
    }
    const room = roomNear(part.center, (part.type === 'box' ? Math.min(part.size.x, part.size.y) / 2 : part.radius) + 160, faces);
    return room >= 0 ? { ...part, room } : part;
  });
  if (!ceiling) return out;
  const height = home.level.height;
  return [...out, ...rooms.flatMap((room, index): Primitive[] => [
    { type: 'prism', elementId: `room:${room.key}`, polygon: room.inner, z0: height, z1: height + 20, material: 'ceiling', ...(lit ? { room: index } : {}) },
    ...(room.light === 'off' ? [] : roomLamps(room.inner).map((at): Primitive => ({ type: 'cylinder', elementId: `room:${room.key}`, center: { ...at, z: height - LAMP.height / 2 }, radius: LAMP.radius, height: LAMP.height, material: 'lamp' }))),
  ])];
}
