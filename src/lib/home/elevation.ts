/**
 * Wall elevations: a flat front view of one face of a wall, seen from inside the room.
 * x runs left → right as the viewer sees it, z is height above the floor. Pure; mm.
 */
import { catalogItem, reconcile, type CatalogItem } from './catalog.ts';
import { childrenOf, type Furniture, type HomeData, type Side } from './model.ts';
import { fromWallLocal, pointInPolygon, toWallLocal, wallLength, wallOutline } from './geometry.ts';
import { newFurniture, nextTag, withAnchor } from './placement.ts';
import type { Room } from './rooms.ts';

export type Face = { wallId: string; side: Side };
export const faceKey = (face: Face) => `${face.wallId}:${face.side}`;

/** Every wall face that bounds a room, labelled for a picker ("Primary bedroom · wall 2 · 3.6 m"). */
export function roomFaces(home: HomeData, rooms: Room[]): (Face & { room: string; label: string; length: number })[] {
  const out: (Face & { room: string; label: string; length: number })[] = [];
  for (const room of rooms) room.wallIds.forEach((wallId, i) => {
    const wall = home.elements[wallId];
    if (wall?.kind !== 'wall') return;
    const mid = wallLength(home, wall) / 2;
    const side: Side = pointInPolygon(fromWallLocal(home, wall, mid, wall.thickness / 2 + 60), room.inner) ? 'left' : 'right';
    const g = faceGeometry(home, { wallId, side });
    out.push({ wallId, side, room: room.name, length: g ? g.clear[1] - g.clear[0] : 0, label: `${room.name} · wall ${i + 1}` });
  });
  return out;
}

/** Which face of which wall an element sits on (walls: the face towards the nearest room). */
export function faceOf(home: HomeData, rooms: Room[], id: string): Face | null {
  const element = home.elements[id];
  if (!element) return null;
  if (element.kind === 'furniture' && element.anchor) return { wallId: element.anchor.wallId, side: element.anchor.side };
  const wallId = element.kind === 'wall' ? element.id : 'parentId' in element ? element.parentId : null;
  return wallId ? roomFaces(home, rooms).find(face => face.wallId === wallId) ?? { wallId, side: 'left' } : null;
}

export type ElevationOpening = { id: string; kind: 'door' | 'window'; subtype: string; x0: number; x1: number; z0: number; z1: number };
export type ElevationItem = { id: string; f: Furniture; x0: number; x1: number; z0: number; z1: number };
export type FaceGeometry = {
  face: Face; length: number; height: number;
  /** Clear face between the side walls, in view x. */
  clear: [number, number];
  /** View x for a position along the wall (u), and back. */
  toX: (u: number) => number; toU: (x: number) => number;
  openings: ElevationOpening[]; items: ElevationItem[];
};

export function faceGeometry(home: HomeData, face: Face): FaceGeometry | null {
  const wall = home.elements[face.wallId];
  if (wall?.kind !== 'wall') return null;
  const length = wallLength(home, wall), s = face.side === 'left' ? 1 : -1;
  // Seen from the room, the wall runs left→right along +u on its left face and mirrored on its right face.
  const toX = (u: number) => (s === 1 ? u : length - u), toU = (x: number) => (s === 1 ? x : length - x);
  // Outline corners on this face: [A.right, A, A.left, B.right, B, B.left].
  const outline = wallOutline(home, wall), corners = s === 1 ? [outline[2], outline[3]] : [outline[0], outline[5]];
  const xs = corners.map(c => toX(toWallLocal(home, wall, c).u)).sort((a, b) => a - b) as [number, number];
  const openings: ElevationOpening[] = childrenOf(home, wall.id).flatMap(child => {
    if (child.kind !== 'door' && child.kind !== 'window') return [];
    const a = toX(child.offset - child.width / 2), b = toX(child.offset + child.width / 2);
    return [{ id: child.id, kind: child.kind, subtype: child.subtype, x0: Math.min(a, b), x1: Math.max(a, b), z0: child.kind === 'door' ? 0 : child.sill, z1: child.kind === 'door' ? child.height : child.sill + child.height }];
  });
  const items: ElevationItem[] = Object.values(home.elements).flatMap(element => {
    if (element.kind !== 'furniture' || element.anchor?.wallId !== wall.id || element.anchor.side !== face.side) return [];
    const a = toX(element.anchor.offset - element.width / 2), b = toX(element.anchor.offset + element.width / 2);
    return [{ id: element.id, f: element, x0: Math.min(a, b), x1: Math.max(a, b), z0: element.elevation, z1: element.elevation + element.height }];
  });
  return { face, length, height: wall.height, clear: xs, toX, toU, openings, items };
}

/** Move/resize an attached item in elevation terms (view x of its left edge, width, height, height above floor). */
export function placeOnFace(home: HomeData, g: FaceGeometry, f: Furniture, patch: { x0?: number; width?: number; height?: number; elevation?: number }): Furniture | null {
  const item = catalogItem(f.product);
  if (!item || !f.anchor) return null;
  const current = g.items.find(i => i.id === f.id);
  const width = patch.width ?? f.width, x0 = patch.x0 ?? current?.x0 ?? 0;
  const sized = reconcile(item, { ...f, width, height: patch.height ?? f.height, elevation: item.liftable ? patch.elevation ?? f.elevation : f.elevation }, 'size');
  const centreX = x0 + sized.width / 2;
  return withAnchor(home, sized, { ...f.anchor, offset: g.toU(centreX) });
}

/** Free stretches of the face (view x) where a product of the given height and height above floor fits. */
export function freeSpans(g: FaceGeometry, z0: number, z1: number, ignore: string[] = []): [number, number][] {
  const blocked: [number, number][] = [
    ...g.openings.filter(o => o.kind === 'door' || (o.z0 < z1 && o.z1 > z0)).map(o => [o.x0, o.x1] as [number, number]),
    ...g.items.filter(i => !ignore.includes(i.id) && i.z0 < z1 && i.z1 > z0).map(i => [i.x0, i.x1] as [number, number]),
  ].sort((a, b) => a[0] - b[0]);
  const spans: [number, number][] = [];
  let cursor = g.clear[0];
  for (const [a, b] of blocked) { if (a > cursor + 1) spans.push([cursor, Math.min(a, g.clear[1])]); cursor = Math.max(cursor, b); }
  if (g.clear[1] > cursor + 1) spans.push([cursor, g.clear[1]]);
  return spans.filter(([a, b]) => b - a > 1);
}

/**
 * Split a span into equal modules no wider than `maxWidth` and within the product's limits.
 * Returns module widths (they add up to the span, to the nearest mm), or an explanation if it cannot fit.
 */
export function moduleWidths(span: number, maxWidth: number, item: CatalogItem): number[] | string {
  const { min, max } = item.limits.width, cap = Math.min(maxWidth, max);
  if (span < min) return `This space is ${Math.round(span)} mm; a ${item.label.toLowerCase()} needs at least ${min} mm.`;
  let n = Math.max(1, Math.ceil(span / cap));
  while (n > 1 && span / n < min) n--;
  const each = Math.floor(span / n);
  if (each > max) return `Modules would be ${each} mm, above the ${max} mm this product allows. Lower the module width.`;
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? span - each * (n - 1) : each));
}

/** Fill a span of a face with equal modules of one product, attached side by side. */
export function fillSpan(home: HomeData, face: Face, span: [number, number], item: CatalogItem, maxWidth: number, newId: () => string, height?: number): { home: HomeData; ids: string[] } | string {
  const g = faceGeometry(home, face);
  if (!g) return 'That wall no longer exists.';
  const widths = moduleWidths(span[1] - span[0], maxWidth, item);
  if (typeof widths === 'string') return widths;
  let next = home, x = span[0];
  const ids: string[] = [];
  for (const width of widths) {
    const id = newId(), base = newFurniture(next, item, id, { x: 0, y: 0 });
    const sized = reconcile(item, { ...base, width, height: height ?? base.height, tag: nextTag(next, item.tagPrefix) }, 'size');
    const placed = withAnchor(next, sized, { wallId: face.wallId, side: face.side, offset: g.toU(x + sized.width / 2), gap: 0 });
    if (!placed) return 'Could not attach the modules to this wall.';
    next = { ...next, elements: { ...next.elements, [id]: placed } };
    ids.push(id);
    x += sized.width;
  }
  return { home: next, ids };
}
