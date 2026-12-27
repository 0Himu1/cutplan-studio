/**
 * Pure plan geometry and editing operations for the home model.
 * Every operation returns a new HomeData; inputs are never mutated.
 */
import { outlines } from './kitchen.ts';
import { childrenOf, isHosted, isOpening, type Balcony, type BeamEnd, type Furniture, type HomeData, type HomeElement, type Hosted, type Vec, type Wall, type WallAnchor } from './model.ts';

export const EPS = 1e-6;
/** Clear wall left at each end when a hosted element has to be pushed back onto its wall (mm). */
export const END_MARGIN = 50;

// ---------- vector helpers ----------
export const vec = (x: number, y: number): Vec => ({ x, y });
export const add = (a: Vec, b: Vec): Vec => ({ x: a.x + b.x, y: a.y + b.y });
export const sub = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, y: a.y - b.y });
export const scale = (a: Vec, k: number): Vec => ({ x: a.x * k, y: a.y * k });
export const dot = (a: Vec, b: Vec) => a.x * b.x + a.y * b.y;
export const cross = (a: Vec, b: Vec) => a.x * b.y - a.y * b.x;
export const length = (a: Vec) => Math.hypot(a.x, a.y);
export const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);
export const norm = (a: Vec): Vec => { const l = length(a); return l < EPS ? { x: 1, y: 0 } : { x: a.x / l, y: a.y / l }; };
/** 90° rotation towards increasing atan2 angle; the wall's "left" side. */
export const perp = (a: Vec): Vec => ({ x: -a.y, y: a.x });
export const angleOf = (a: Vec) => Math.atan2(a.y, a.x);
export const round = (value: number, step: number) => Math.round(value / step) * step;

/** Intersection of lines p + t·d and q + s·e; null when (nearly) parallel. */
export function lineIntersect(p: Vec, d: Vec, q: Vec, e: Vec): Vec | null {
  const den = cross(d, e);
  if (Math.abs(den) < 1e-9) return null;
  return add(p, scale(d, cross(sub(q, p), e) / den));
}

export function signedArea(polygon: Vec[]): number {
  let sum = 0;
  for (let i = 0; i < polygon.length; i++) { const a = polygon[i], b = polygon[(i + 1) % polygon.length]; sum += a.x * b.y - b.x * a.y; }
  return sum / 2;
}

export function centroid(polygon: Vec[]): Vec {
  const area = signedArea(polygon);
  if (Math.abs(area) < EPS) return scale(polygon.reduce(add, vec(0, 0)), 1 / Math.max(1, polygon.length));
  let cx = 0, cy = 0;
  for (let i = 0; i < polygon.length; i++) { const a = polygon[i], b = polygon[(i + 1) % polygon.length]; const f = a.x * b.y - b.x * a.y; cx += (a.x + b.x) * f; cy += (a.y + b.y) * f; }
  return { x: cx / (6 * area), y: cy / (6 * area) };
}

export function pointInPolygon(point: Vec, polygon: Vec[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i], b = polygon[j];
    if ((a.y > point.y) !== (b.y > point.y) && point.x < (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Closest point on segment ab to p, with its parameter t ∈ [0,1]. */
export function closestOnSegment(p: Vec, a: Vec, b: Vec): { point: Vec; t: number; distance: number } {
  const ab = sub(b, a), l2 = dot(ab, ab);
  const t = l2 < EPS ? 0 : Math.max(0, Math.min(1, dot(sub(p, a), ab) / l2));
  const point = add(a, scale(ab, t));
  return { point, t, distance: dist(p, point) };
}

// ---------- walls ----------
export const walls = (home: HomeData): Wall[] => Object.values(home.elements).filter((element): element is Wall => element.kind === 'wall');
export const wallEnds = (home: HomeData, wall: Wall) => ({ a: home.nodes[wall.startNode], b: home.nodes[wall.endNode] });
export const wallLength = (home: HomeData, wall: Wall) => { const { a, b } = wallEnds(home, wall); return dist(a, b); };
export const wallDir = (home: HomeData, wall: Wall) => { const { a, b } = wallEnds(home, wall); return norm(sub(b, a)); };
export const pointAlong = (home: HomeData, wall: Wall, offset: number) => add(home.nodes[wall.startNode], scale(wallDir(home, wall), offset));
export const wallMidpoint = (home: HomeData, wall: Wall) => pointAlong(home, wall, wallLength(home, wall) / 2);

/** Wall-local frame: u along the wall from its start node, v towards its left side. */
export function toWallLocal(home: HomeData, wall: Wall, p: Vec) {
  const a = home.nodes[wall.startNode], d = wallDir(home, wall), rel = sub(p, a);
  return { u: dot(rel, d), v: dot(rel, perp(d)) };
}
export function fromWallLocal(home: HomeData, wall: Wall, u: number, v: number): Vec {
  const a = home.nodes[wall.startNode], d = wallDir(home, wall);
  return add(add(a, scale(d, u)), scale(perp(d), v));
}

export function incidentWalls(home: HomeData, nodeId: string) {
  return walls(home)
    .filter(wall => wall.startNode === nodeId || wall.endNode === nodeId)
    .map(wall => {
      const other = wall.startNode === nodeId ? wall.endNode : wall.startNode;
      const dir = norm(sub(home.nodes[other], home.nodes[nodeId]));
      return { wall, other, dir, angle: angleOf(dir) };
    })
    .sort((a, b) => a.angle - b.angle);
}

type Corners = { left: Vec; right: Vec };
/** Mitred corner points for every wall meeting at a node (relative to the wall's direction away from the node). */
export function nodeCorners(home: HomeData, nodeId: string): Map<string, Corners> {
  const n = home.nodes[nodeId], edges = incidentWalls(home, nodeId), result = new Map<string, Corners>();
  const k = edges.length;
  const plain = (dir: Vec, t: number, side: 1 | -1) => add(n, scale(perp(dir), side * t));
  for (let i = 0; i < k; i++) {
    const e = edges[i], t = e.wall.thickness / 2;
    if (k === 1) { result.set(e.wall.id, { left: plain(e.dir, t, 1), right: plain(e.dir, t, -1) }); continue; }
    const next = edges[(i + 1) % k], prev = edges[(i - 1 + k) % k];
    const miter = (dir: Vec, side: 1 | -1, other: typeof e, otherSide: 1 | -1) => {
      const to = other.wall.thickness / 2;
      const hit = lineIntersect(plain(dir, t, side), dir, add(n, scale(perp(other.dir), otherSide * to)), other.dir);
      return hit && dist(hit, n) <= 4 * Math.max(t, to) ? hit : plain(dir, t, side);
    };
    result.set(e.wall.id, { left: miter(e.dir, 1, next, -1), right: miter(e.dir, -1, prev, 1) });
  }
  return result;
}

/** Closed outline (hexagon) of a wall with mitred joins at both nodes. */
export function wallOutline(home: HomeData, wall: Wall): Vec[] {
  const { a, b } = wallEnds(home, wall);
  const atA = nodeCorners(home, wall.startNode).get(wall.id)!, atB = nodeCorners(home, wall.endNode).get(wall.id)!;
  return [atA.right, a, atA.left, atB.right, b, atB.left];
}

// ---------- hosted elements (doors, windows, balconies) ----------
const hostedWidth = (element: Hosted) => element.width;
/** Hosted elements that compete for the same stretch of wall. */
function competes(a: Hosted, b: Hosted) {
  if (isOpening(a) && isOpening(b)) return true;
  return a.kind === 'balcony' && b.kind === 'balcony' && a.side === b.side;
}

/**
 * Nearest valid centre offset for a hosted element of `width` on `wallId`, or null if it cannot fit.
 * A position that already fits is kept, up to the very end of the wall. Otherwise the nearest place with
 * END_MARGIN at both ends is used, or any place that fits. Never overlaps competing siblings.
 */
export function fitHosted(home: HomeData, wallId: string, desired: number, width: number, probe: Pick<Hosted, 'kind'> & Partial<Pick<Balcony, 'side'>>, excludeId?: string, gap = 0): number | null {
  const wall = home.elements[wallId];
  if (!wall || wall.kind !== 'wall') return null;
  const total = wallLength(home, wall);
  if (width > total + EPS) return null;
  const sample = { ...probe, side: probe.side ?? 'left' } as Hosted;
  const others = childrenOf(home, wallId).filter(other => other.id !== excludeId && competes(sample, other))
    .map(other => [other.offset - hostedWidth(other) / 2, other.offset + hostedWidth(other) / 2] as const);
  const fits = (c: number, margin: number) => c - width / 2 >= margin - EPS && c + width / 2 <= total - margin + EPS && others.every(([s, e]) => c + width / 2 <= s - gap + EPS || c - width / 2 >= e + gap - EPS);
  if (fits(desired, 0)) return desired;
  for (const margin of [END_MARGIN, 0]) {
    const clamped = Math.max(width / 2 + margin, Math.min(total - width / 2 - margin, desired));
    let best: number | null = null;
    for (const c of [clamped, ...others.flatMap(([s, e]) => [s - gap - width / 2, e + gap + width / 2])]) if (fits(c, margin) && (best === null || Math.abs(c - desired) < Math.abs(best - desired))) best = c;
    if (best !== null) return best;
  }
  return null;
}

/** Re-clamp every hosted element after walls change length; elements that no longer fit are removed. */
export function normalizeHosted(home: HomeData): HomeData {
  const elements = { ...home.elements };
  let changed = false;
  for (const wall of walls(home)) {
    const placed: HomeData = { ...home, elements: Object.fromEntries(Object.entries(elements).filter(([, element]) => !(isHosted(element) && element.parentId === wall.id))) };
    for (const child of childrenOf(home, wall.id).sort((a, b) => a.offset - b.offset)) {
      const offset = fitHosted(placed, wall.id, child.offset, child.width, child, child.id);
      if (offset === null) { delete elements[child.id]; changed = true; continue; }
      const next = offset === child.offset ? child : { ...child, offset };
      if (next !== child) changed = true;
      elements[child.id] = next;
      placed.elements[child.id] = next;
    }
  }
  return normalizeFurniture(changed ? { ...home, elements } : home);
}

// ---------- editing operations ----------
export type IdFactory = () => string;
export type Anchor = { point: Vec; nodeId?: string; wallId?: string };

const withElements = (home: HomeData, elements: Record<string, HomeElement>): HomeData => ({ ...home, elements });

/** Split a wall at `offset`, returning the new shared node. Hosted elements move to the half that contains their centre. */
export function splitWall(home: HomeData, wallId: string, offset: number, newId: IdFactory): { home: HomeData; nodeId: string } {
  const wall = home.elements[wallId] as Wall;
  const total = wallLength(home, wall);
  if (offset <= EPS) return { home, nodeId: wall.startNode };
  if (offset >= total - EPS) return { home, nodeId: wall.endNode };
  const nodeId = newId(), secondId = newId();
  const nodes = { ...home.nodes, [nodeId]: pointAlong(home, wall, offset) };
  const second: Wall = { id: secondId, kind: 'wall', startNode: nodeId, endNode: wall.endNode, thickness: wall.thickness, height: wall.height, baseOffset: wall.baseOffset, role: wall.role };
  const elements: Record<string, HomeElement> = { ...home.elements, [wallId]: { ...wall, endNode: nodeId }, [secondId]: second };
  for (const child of childrenOf(home, wallId)) if (child.offset > offset) elements[child.id] = { ...child, parentId: secondId, offset: child.offset - offset };
  for (const item of Object.values(home.elements)) if (item.kind === 'furniture' && item.anchor?.wallId === wallId && item.anchor.offset > offset) elements[item.id] = { ...item, anchor: { ...item.anchor, wallId: secondId, offset: item.anchor.offset - offset } };
  return { home: normalizeHosted({ ...home, nodes, elements }), nodeId };
}

/** Resolve an anchor to a node id, reusing an existing node, splitting a wall, or creating a node. */
export function resolveAnchor(home: HomeData, anchor: Anchor, newId: IdFactory): { home: HomeData; nodeId: string } {
  if (anchor.nodeId && home.nodes[anchor.nodeId]) return { home, nodeId: anchor.nodeId };
  const existing = Object.entries(home.nodes).find(([, p]) => dist(p, anchor.point) < 1);
  if (existing) return { home, nodeId: existing[0] };
  // The named wall may have been split by an earlier anchor, so test it first, then any wall whose
  // body contains the point (named anchors) or whose centreline passes through it (free points).
  const named = anchor.wallId ? home.elements[anchor.wallId] : undefined;
  const candidates = [...(named?.kind === 'wall' ? [named] : []), ...walls(home).filter(wall => wall.id !== anchor.wallId)];
  for (const host of candidates) {
    const { u, v } = toWallLocal(home, host, anchor.point), reach = anchor.wallId ? host.thickness / 2 + 1 : 1;
    if (Math.abs(v) <= reach && u > EPS && u < wallLength(home, host) - EPS) return splitWall(home, host.id, u, newId);
  }
  const nodeId = newId();
  return { home: { ...home, nodes: { ...home.nodes, [nodeId]: { ...anchor.point } } }, nodeId };
}

export type WallProps = Pick<Wall, 'thickness' | 'height' | 'role'> & { baseOffset?: number };

/** Add a wall between two anchors. Returns null wallId when the wall would be degenerate or duplicate. */
export function addWall(home: HomeData, from: Anchor, to: Anchor, props: WallProps, newId: IdFactory): { home: HomeData; wallId: string | null; endNodeId: string } {
  if (dist(from.point, to.point) < 10) return { home, wallId: null, endNodeId: from.nodeId ?? '' };
  const first = resolveAnchor(home, from, newId);
  const second = resolveAnchor(first.home, to, newId);
  const next = second.home, a = first.nodeId, b = second.nodeId;
  if (a === b || walls(next).some(wall => (wall.startNode === a && wall.endNode === b) || (wall.startNode === b && wall.endNode === a))) return { home: next, wallId: null, endNodeId: b };
  const wallId = newId();
  const wall: Wall = { id: wallId, kind: 'wall', startNode: a, endNode: b, thickness: props.thickness, height: props.height, baseOffset: props.baseOffset ?? 0, role: props.role };
  return { home: normalizeHosted(withElements(next, { ...next.elements, [wallId]: wall })), wallId, endNodeId: b };
}

export function moveNode(home: HomeData, nodeId: string, point: Vec): HomeData {
  if (!home.nodes[nodeId]) return home;
  return normalizeHosted({ ...home, nodes: { ...home.nodes, [nodeId]: { ...point } } });
}

/** Translate a wall; connected walls stretch because nodes are shared. */
export function moveWall(home: HomeData, wallId: string, delta: Vec): HomeData {
  const wall = home.elements[wallId];
  if (wall?.kind !== 'wall') return home;
  const nodes = { ...home.nodes, [wall.startNode]: add(home.nodes[wall.startNode], delta), [wall.endNode]: add(home.nodes[wall.endNode], delta) };
  return normalizeHosted({ ...home, nodes });
}

/** Keep column-anchored beam ends attached to their columns. */
export function syncBeams(home: HomeData): HomeData {
  let changed = false;
  const elements = { ...home.elements };
  const follow = (end: BeamEnd): BeamEnd => {
    if (!end.columnId) return end;
    const column = home.elements[end.columnId];
    if (column?.kind !== 'column') { changed = true; return { x: end.x, y: end.y }; }
    if (column.x === end.x && column.y === end.y) return end;
    changed = true;
    return { x: column.x, y: column.y, columnId: end.columnId };
  };
  for (const element of Object.values(home.elements)) if (element.kind === 'beam') {
    const start = follow(element.start), end = follow(element.end);
    if (start !== element.start || end !== element.end) elements[element.id] = { ...element, start, end };
  }
  return changed ? withElements(home, elements) : home;
}

/** Replace one element (already validated by the caller), re-clamping hosted siblings. */
export function updateElement(home: HomeData, element: HomeElement): HomeData {
  if (!home.elements[element.id]) return home;
  let next = withElements(home, { ...home.elements, [element.id]: element });
  if (isHosted(element)) {
    const offset = fitHosted(next, element.parentId, element.offset, element.width, element, element.id);
    if (offset === null) return home;
    if (offset !== element.offset) next = withElements(next, { ...next.elements, [element.id]: { ...element, offset } });
  }
  return syncBeams(normalizeHosted(next));
}

/** Delete elements; walls cascade to their hosted children, and unused nodes are dropped. */
export function deleteElements(home: HomeData, ids: string[]): HomeData {
  const doomed = new Set(ids.filter(id => home.elements[id]));
  if (!doomed.size) return home;
  for (const element of Object.values(home.elements)) if (isHosted(element) && doomed.has(element.parentId)) doomed.add(element.id);
  const elements = Object.fromEntries(Object.entries(home.elements).filter(([id]) => !doomed.has(id)));
  const used = new Set(Object.values(elements).flatMap(element => element.kind === 'wall' ? [element.startNode, element.endNode] : []));
  // Joins at a wall end that has gone are dropped; the others keep their nodes.
  const before = new Set(walls(home).flatMap(wall => [wall.startNode, wall.endNode]));
  const joins = home.joins?.filter(([a, b]) => [a, b].every(id => used.has(id) || !before.has(id)));
  for (const [a, b] of joins ?? []) { used.add(a); used.add(b); }
  const nodes = Object.fromEntries(Object.entries(home.nodes).filter(([id]) => used.has(id)));
  // Furniture attached to a removed wall stays where it is, unattached.
  for (const [id, item] of Object.entries(elements)) if (item.kind === 'furniture' && item.anchor && doomed.has(item.anchor.wallId)) { const { anchor: _gone, ...rest } = item; void _gone; elements[id] = rest; }
  return syncBeams({ ...home, nodes, elements, ...(joins ? { joins } : {}) });
}

/** Plan-space position of a hosted element's centre, on the wall centreline. */
export function hostedCenter(home: HomeData, element: Hosted): Vec | null {
  const wall = home.elements[element.parentId];
  return wall?.kind === 'wall' ? pointAlong(home, wall, element.offset) : null;
}

/** Axis-aligned bounds of everything drawn on the plan. */
export function homeBounds(home: HomeData): { min: Vec; max: Vec } | null {
  const points: Vec[] = [...Object.values(home.nodes),...(home.kitchens??[]).flatMap(outlines).flat()];
  for (const element of Object.values(home.elements)) {
    if (element.kind === 'column') points.push({ x: element.x - element.width, y: element.y - element.depth }, { x: element.x + element.width, y: element.y + element.depth });
    if (element.kind === 'beam') points.push(element.start, element.end);
    if (element.kind === 'furniture') points.push(...furnitureOutline(element));
    if (element.kind === 'balcony') for (const corner of balconyOutline(home, element) ?? []) points.push(corner);
  }
  if (!points.length) return null;
  return { min: { x: Math.min(...points.map(p => p.x)), y: Math.min(...points.map(p => p.y)) }, max: { x: Math.max(...points.map(p => p.x)), y: Math.max(...points.map(p => p.y)) } };
}

/** Slab outline of a balcony: [wall-left, wall-right, outer-right, outer-left]. */
export function balconyOutline(home: HomeData, balcony: Balcony): Vec[] | null {
  const wall = home.elements[balcony.parentId];
  if (wall?.kind !== 'wall') return null;
  const s = balcony.side === 'left' ? 1 : -1, face = s * wall.thickness / 2, outer = s * (wall.thickness / 2 + balcony.projection);
  const u0 = balcony.offset - balcony.width / 2, u1 = balcony.offset + balcony.width / 2;
  return [fromWallLocal(home, wall, u0, face), fromWallLocal(home, wall, u1, face), fromWallLocal(home, wall, u1, outer), fromWallLocal(home, wall, u0, outer)];
}

/** Rectangle corners of a column in plan. */
export function columnOutline(column: { x: number; y: number; width: number; depth: number; rotation: number }): Vec[] {
  const r = column.rotation * Math.PI / 180, c = Math.cos(r), s = Math.sin(r), w = column.width / 2, d = column.depth / 2;
  return [[-w, -d], [w, -d], [w, d], [-w, d]].map(([x, y]) => ({ x: column.x + x * c - y * s, y: column.y + x * s + y * c }));
}

/** Beam footprint rectangle in plan. */
export function beamOutline(beam: { start: Vec; end: Vec; width: number }): Vec[] {
  const d = norm(sub(beam.end, beam.start)), p = scale(perp(d), beam.width / 2);
  return [add(beam.start, p), add(beam.end, p), sub(beam.end, p), sub(beam.start, p)];
}

// ---------- furniture ----------
const DEG = Math.PI / 180;
/** Map a point in the item's local frame (x across, +y towards its front) to plan coordinates. */
export function furnitureToPlan(f: Pick<Furniture, 'x' | 'y' | 'rotation'>, lx: number, ly: number): Vec {
  const r = f.rotation * DEG, c = Math.cos(r), s = Math.sin(r);
  return { x: f.x + lx * c - ly * s, y: f.y + lx * s + ly * c };
}
/** Plan point → the item's local frame. */
export function planToFurniture(f: Pick<Furniture, 'x' | 'y' | 'rotation'>, p: Vec): Vec {
  const r = f.rotation * DEG, c = Math.cos(r), s = Math.sin(r), dx = p.x - f.x, dy = p.y - f.y;
  return { x: dx * c + dy * s, y: -dx * s + dy * c };
}
/** Footprint corners: back-left, back-right, front-right, front-left. */
export function furnitureOutline(f: Pick<Furniture, 'x' | 'y' | 'rotation' | 'width' | 'depth'>): Vec[] {
  const w = f.width / 2, d = f.depth / 2;
  return [[-w, -d], [w, -d], [w, d], [-w, d]].map(([lx, ly]) => furnitureToPlan(f, lx, ly));
}
/** Rotation (degrees) that turns an item's front towards `dir`. */
export const rotationFacing = (dir: Vec) => { const deg = Math.round(Math.atan2(-dir.x, dir.y) / DEG * 1000) / 1000; return deg < 0 ? deg + 360 : deg; };

/** Pose of an item whose back sits `gap` from the given face of a wall; null if the wall is gone. */
export function anchoredPose(home: HomeData, anchor: WallAnchor, depth: number): Pick<Furniture, 'x' | 'y' | 'rotation'> | null {
  const wall = home.elements[anchor.wallId];
  if (wall?.kind !== 'wall') return null;
  const s = anchor.side === 'left' ? 1 : -1, center = fromWallLocal(home, wall, anchor.offset, s * (wall.thickness / 2 + anchor.gap + depth / 2));
  return { ...center, rotation: rotationFacing(scale(perp(wallDir(home, wall)), s)) };
}

/** Re-pose wall-attached furniture after walls move; detach it if its wall disappeared. */
export function normalizeFurniture(home: HomeData): HomeData {
  let elements: Record<string, HomeElement> | null = null;
  for (const item of Object.values(home.elements)) {
    if (item.kind !== 'furniture' || !item.anchor) continue;
    const pose = anchoredPose(home, item.anchor, item.depth);
    const next: Furniture = pose ? { ...item, ...pose } : (() => { const { anchor: _gone, ...rest } = item; void _gone; return rest; })();
    if (next.x !== item.x || next.y !== item.y || next.rotation !== item.rotation || next.anchor !== item.anchor) (elements ??= { ...home.elements })[item.id] = next;
  }
  return elements ? { ...home, elements } : home;
}

/** Nearest wall face within `reach` of a point, with the side the point is on and the offset along the wall. */
export function nearestWallFace(home: HomeData, p: Vec, reach: number): { wall: Wall; side: 'left' | 'right'; offset: number; distance: number } | null {
  let best: { wall: Wall; side: 'left' | 'right'; offset: number; distance: number } | null = null;
  for (const wall of walls(home)) {
    const { a, b } = wallEnds(home, wall), hit = closestOnSegment(p, a, b);
    if (hit.t <= 0 || hit.t >= 1) continue;
    const face = hit.distance - wall.thickness / 2;
    if (face < -wall.thickness / 2 || face > reach || (best && face >= best.distance)) continue;
    const { v } = toWallLocal(home, wall, p);
    best = { wall, side: v >= 0 ? 'left' : 'right', offset: hit.t * wallLength(home, wall), distance: Math.max(0, face) };
  }
  return best;
}

/** Distance from a point along a direction to the first wall face it hits (∞ if none). */
export function rayToWall(home: HomeData, from: Vec, dir: Vec): number {
  let best = Infinity;
  for (const wall of walls(home)) {
    const outline = wallOutline(home, wall);
    for (let i = 0; i < outline.length; i++) {
      const a = outline[i], b = outline[(i + 1) % outline.length], e = sub(b, a), den = cross(dir, e);
      if (Math.abs(den) < 1e-9) continue;
      const t = cross(sub(a, from), e) / den, u = cross(sub(a, from), dir) / den;
      // A side touching a wall face (t ≈ 0) counts as 0, not as the wall's far side.
      if (t > -0.5 && u >= 0 && u <= 1 && t < best) best = Math.max(0, t);
    }
  }
  return best;
}

/** Clear distances from each side of an item to the nearest wall (front/back/left/right, mm). */
export function wallClearances(home: HomeData, f: Pick<Furniture, 'x' | 'y' | 'rotation' | 'width' | 'depth'>) {
  const side = (lx: number, ly: number, dx: number, dy: number) => {
    const from = furnitureToPlan(f, lx, ly), tip = furnitureToPlan(f, lx + dx, ly + dy), dir = norm(sub(tip, from));
    return { from, dir, distance: rayToWall(home, from, dir) };
  };
  const w = f.width / 2, d = f.depth / 2;
  return { front: side(0, d, 0, 1), back: side(0, -d, 0, -1), left: side(-w, 0, -1, 0), right: side(w, 0, 1, 0) };
}
