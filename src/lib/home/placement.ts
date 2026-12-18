/** Furniture placement rules: creation, tags, wall snapping, corner snapping and exact-distance moves. Pure. */
import { catalogItem, reconcile, type CatalogItem } from './catalog.ts';
import { add, anchoredPose, dot, furnitureToPlan, nearestWallFace, planToFurniture, round, scale, sub, toWallLocal, wallClearances, wallDir, wallLength } from './geometry.ts';
import type { Furniture, HomeData, Vec, WallAnchor } from './model.ts';

/** Next free schedule tag for a prefix, e.g. BD-01, BD-02. */
export function nextTag(home: HomeData, prefix: string): string {
  const used = new Set(Object.values(home.elements).flatMap(e => e.kind === 'furniture' ? [e.tag] : []));
  for (let n = 1; ; n++) { const tag = `${prefix}-${String(n).padStart(2, '0')}`; if (!used.has(tag)) return tag; }
}

/** A new item at a point, using the catalog defaults (and a preset if given). */
export function newFurniture(home: HomeData, item: CatalogItem, id: string, at: Vec, presetId?: string): Furniture {
  const base: Furniture = { id, kind: 'furniture', product: item.id, tag: nextTag(home, item.tagPrefix), x: at.x, y: at.y, rotation: 0, ...item.defaults, params: { ...item.defaults.params } };
  if (presetId && item.presets.some(p => p.id === presetId)) return reconcile(item, { ...base, params: { ...base.params, preset: presetId } }, 'preset');
  return item.cabinet ? reconcile(item, base, 'size') : base;
}

export const SNAP_REACH = 600; // how close (mm) an item's back must come to a wall face to attach
const CORNER_SNAP = 150;

/**
 * Where an item goes when its centre is dragged to `center`. Wall-friendly items attach to a nearby wall face
 * (back against the wall, front to the room) and slide into a corner when within 150 mm of one.
 * `free` (Alt held) skips all snapping.
 */
export function snapFurniture(home: HomeData, f: Furniture, center: Vec, free: boolean, step = 10): Furniture {
  const item = catalogItem(f.product), { anchor: _old, ...unanchored } = f;
  void _old;
  const loose: Furniture = { ...unanchored, x: free ? center.x : round(center.x, step), y: free ? center.y : round(center.y, step) };
  if (free || !item?.wallFriendly) return loose;
  const face = nearestWallFace(home, center, f.depth / 2 + SNAP_REACH);
  if (!face) return loose;
  const anchor: WallAnchor = { wallId: face.wall.id, side: face.side, offset: round(face.offset, step), gap: 0 };
  let placed = withAnchor(home, f, anchor);
  if (!placed) return loose;
  // Corner snap: close a small gap to a side wall.
  const sides = wallClearances(home, placed), d = wallDir(home, face.wall), localX = sub(furnitureToPlan(placed, 1, 0), placed);
  for (const [side, sign] of [['left', -1], ['right', 1]] as const) {
    const gap = sides[side].distance;
    if (gap > 0.5 && gap < CORNER_SNAP) {
      const shift = sign * gap * dot(localX, d);
      const moved = withAnchor(home, f, { ...anchor, offset: anchor.offset + shift });
      if (moved) { placed = moved; break; }
    }
  }
  return placed;
}

/** Pose an item from an anchor; null if the wall is gone or the item would hang off the wall's ends. */
export function withAnchor(home: HomeData, f: Furniture, anchor: WallAnchor): Furniture | null {
  const wall = home.elements[anchor.wallId];
  if (wall?.kind !== 'wall') return null;
  const total = wallLength(home, wall), half = f.width / 2;
  const offset = Math.min(Math.max(anchor.offset, Math.min(half, total / 2)), Math.max(total - half, total / 2));
  const pose = anchoredPose(home, { ...anchor, offset }, f.depth);
  return pose && { ...f, ...pose, anchor: { ...anchor, offset } };
}

/** Move an item so its centre lands at `center`, keeping it attached to its wall if it has one. */
export function moveFurnitureTo(home: HomeData, f: Furniture, center: Vec): Furniture {
  if (!f.anchor) return { ...f, x: center.x, y: center.y };
  const wall = home.elements[f.anchor.wallId];
  if (wall?.kind !== 'wall') return { ...f, x: center.x, y: center.y };
  const { u, v } = toWallLocal(home, wall, center);
  const gap = Math.max(0, Math.abs(v) - wall.thickness / 2 - f.depth / 2);
  return withAnchor(home, f, { ...f.anchor, offset: u, gap }) ?? { ...f, x: center.x, y: center.y };
}

export type Side = 'front' | 'back' | 'left' | 'right';
/** Set the clear distance between one side of an item and the wall it faces to exactly `distance` mm. */
export function setWallDistance(home: HomeData, f: Furniture, side: Side, distance: number): Furniture {
  const current = wallClearances(home, f)[side];
  if (!Number.isFinite(current.distance)) return f;
  return moveFurnitureTo(home, f, add(f, scale(current.dir, current.distance - distance)));
}

/** Resize by dragging one edge handle to a plan point; the opposite edge stays put (and the back stays on its wall). */
export function resizeFromEdge(home: HomeData, f: Furniture, edge: Side, pointer: Vec, step = 10): Furniture {
  const item = catalogItem(f.product);
  if (!item) return f;
  const local = planToFurniture(f, pointer);
  let width = f.width, depth = f.depth;
  if (edge === 'right') width = round(local.x + f.width / 2, step);
  if (edge === 'left') width = round(f.width / 2 - local.x, step);
  if (edge === 'front') depth = round(local.y + f.depth / 2, step);
  if (edge === 'back') depth = round(f.depth / 2 - local.y, step);
  const sized = reconcile(item, { ...f, width, depth }, 'size');
  // Shift by half the (clamped) growth towards the dragged edge so the opposite edge stays fixed.
  const shiftX = edge === 'right' || edge === 'left' ? (sized.width - f.width) / 2 * (edge === 'left' ? -1 : 1) : 0;
  const shiftY = edge === 'front' || edge === 'back' ? (sized.depth - f.depth) / 2 * (edge === 'back' ? -1 : 1) : 0;
  const center = furnitureToPlan(f, shiftX, shiftY);
  if (sized.anchor) {
    // Depth changes grow away from the wall; width changes slide the anchor along it.
    const wall = home.elements[sized.anchor.wallId];
    if (wall?.kind === 'wall') return withAnchor(home, sized, { ...sized.anchor, offset: sized.anchor.offset + dot(sub(center, f), wallDir(home, wall)) }) ?? sized;
  }
  return { ...sized, x: center.x, y: center.y };
}
