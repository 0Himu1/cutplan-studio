/** AutoCAD-style object snaps for the plan editor. Pure. */
import { add, angleOf, closestOnSegment, dist, dot, round, scale, sub, vec, wallEnds, wallLength, wallMidpoint, walls } from './geometry.ts';
import type { HomeData, Vec } from './model.ts';

export type SnapKind = 'node' | 'midpoint' | 'wall' | 'angle' | 'grid' | 'free';
export interface Snap { point: Vec; kind: SnapKind; nodeId?: string; wallId?: string }
export interface SnapOptions {
  enabled: boolean;
  /** Pick radius in mm (scale with zoom so it is constant on screen). */
  tolerance: number;
  grid: number;
  /** Previous point while drawing; enables polar/angle tracking. */
  from?: Vec;
  /** Angle step for polar tracking, in degrees. */
  angleStep?: number;
  /** Ignore these nodes (e.g. the node being dragged). */
  ignoreNodes?: string[];
  /** Rounding step (mm) for positions along walls and polar lengths; 25.4 for imperial units. */
  step?: number;
  /** Ignore these walls (e.g. walls attached to a dragged node). */
  ignoreWalls?: string[];
}

export const SNAP_LABELS: Record<SnapKind, string> = { node: 'Endpoint', midpoint: 'Midpoint', wall: 'On wall', angle: 'Polar', grid: 'Grid', free: 'Free' };

/** Priority: endpoint → midpoint → on wall → polar angle → grid. */
export function snapPoint(home: HomeData, p: Vec, options: SnapOptions): Snap {
  if (!options.enabled) return { point: p, kind: 'free' };
  const tol = options.tolerance, ignoreNodes = new Set(options.ignoreNodes), ignoreWalls = new Set(options.ignoreWalls);

  let best: Snap | null = null, bestDistance = tol;
  for (const [nodeId, node] of Object.entries(home.nodes)) {
    if (ignoreNodes.has(nodeId)) continue;
    const d = dist(node, p);
    if (d <= bestDistance) { best = { point: { ...node }, kind: 'node', nodeId }; bestDistance = d; }
  }
  if (best) return best;

  const candidates = walls(home).filter(wall => !ignoreWalls.has(wall.id) && !ignoreNodes.has(wall.startNode) && !ignoreNodes.has(wall.endNode));
  bestDistance = tol;
  for (const wall of candidates) {
    const mid = wallMidpoint(home, wall), d = dist(mid, p);
    if (d <= bestDistance) { best = { point: mid, kind: 'midpoint', wallId: wall.id }; bestDistance = d; }
  }
  if (best) return best;

  bestDistance = Infinity;
  for (const wall of candidates) {
    const { a, b } = wallEnds(home, wall), hit = closestOnSegment(p, a, b);
    if (hit.distance <= tol + wall.thickness / 2 && hit.distance < bestDistance && hit.t > 0 && hit.t < 1) {
      // Round the position along the wall to 10 mm so placements read cleanly.
      const along = round(hit.t * wallLength(home, wall), options.step ?? 10), point = add(a, scale(sub(b, a), along / wallLength(home, wall)));
      best = { point, kind: 'wall', wallId: wall.id }; bestDistance = hit.distance;
    }
  }
  if (best) return best;

  if (options.from) {
    const step = (options.angleStep ?? 15) * Math.PI / 180, delta = sub(p, options.from), raw = angleOf(delta), snapped = Math.round(raw / step) * step;
    const along = vec(Math.cos(snapped), Math.sin(snapped)), lengthAlong = dot(delta, along);
    const projected = add(options.from, scale(along, round(Math.max(0, lengthAlong), options.step ?? 10)));
    if (lengthAlong > 0 && dist(projected, p) <= tol) return { point: projected, kind: 'angle' };
  }

  const grid = Math.max(1, options.grid);
  return { point: { x: round(p.x, grid), y: round(p.y, grid) }, kind: 'grid' };
}
