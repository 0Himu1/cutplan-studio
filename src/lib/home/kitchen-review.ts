import { movingBox } from '../furniture/presentation.ts';
import { polygonsOverlap } from './clearances.ts';
import { furnitureOutline, wallOutline } from './geometry.ts';
import { buildKitchen, type KitchenPart } from './kitchen-parts.ts';
import { outlines, type Kitchen } from './kitchen.ts';
import type { Box } from './mesh-plan.ts';
import type { HomeData, Vec } from './model.ts';

export function boxCorners(b: Box, progress = 0) {
  const { x, y, angle } = movingBox(b, progress),
    c = Math.cos(angle),
    s = Math.sin(angle);
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([i, j]) => ({
    x: x + (i * b.size.x * c - j * b.size.y * s) / 2,
    y: y + (i * b.size.x * s + j * b.size.y * c) / 2,
  }));
}
type Obstruction = { id: string; z0: number; z1: number; points: Vec[] };
const bounds = (p: Vec[]) => ({
  x0: Math.min(...p.map((v) => v.x)),
  y0: Math.min(...p.map((v) => v.y)),
  x1: Math.max(...p.map((v) => v.x)),
  y1: Math.max(...p.map((v) => v.y)),
});
export function inspectKitchen(k: Kitchen, parts: KitchenPart[], home: HomeData) {
  const outside: Obstruction[] = [];
  for (const e of Object.values(home.elements)) {
    if (e.kind === 'wall')
      outside.push({
        id: e.name ?? 'Wall ' + e.id,
        z0: e.baseOffset,
        z1: e.height + e.baseOffset,
        points: wallOutline(home, e),
      });
    if (e.kind === 'furniture')
      outside.push({
        id: e.name ?? e.tag,
        z0: e.elevation,
        z1: e.elevation + e.height,
        points: furnitureOutline(e),
      });
    if (e.kind === 'column')
      outside.push({
        id: 'Column ' + e.id,
        z0: 0,
        z1: e.height,
        points: boxCorners({
          type: 'box',
          elementId: e.id,
          material: 'column',
          center: { ...e, z: 0 },
          angle: (e.rotation * Math.PI) / 180,
          size: { x: e.width, y: e.depth, z: e.height },
        }),
      });
  }
  const obstacles = [...outside];
  for (const p of [
    ...parts,
    ...(home.kitchens ?? []).filter((v) => v.id !== k.id).flatMap((v) => buildKitchen(v).parts),
  ]) {
    obstacles.push({
      id: p.elementId,
      z0: p.center.z - p.size.z / 2,
      z1: p.center.z + p.size.z / 2,
      points: boxCorners(p),
    });
  }
  const checks = obstacles.map((o) => ({ ...o, ...bounds(o.points) }));
  const warnings = new Map<string, string>(),
    firstHit = new Map<string, number>();
  for (const p of parts) {
    const z0 = p.center.z - p.size.z / 2,
      z1 = z0 + p.size.z;
    if (z1 > home.level.height) warnings.set('height', 'Above the ceiling · ' + p.bay);
    const tests = checks.filter((o) => o.id !== p.elementId && o.z0 < z1 - 1 && o.z1 > z0 + 1);
    for (let n = 0; n <= (p.motion ? 50 : 0); n++) {
      if (n >= (firstHit.get(p.bay) ?? 51)) break;
      const poly = boxCorners(p, n / 50),
        b = bounds(poly);
      const hit = tests.find(
        (o) =>
          o.x0 < b.x1 - 1 &&
          o.x1 > b.x0 + 1 &&
          o.y0 < b.y1 - 1 &&
          o.y1 > b.y0 + 1 &&
          polygonsOverlap(poly, o.points),
      );
      if (hit) {
        firstHit.set(p.bay, n);
        warnings.set(
          p.bay,
          p.bay +
            ' · ' +
            p.label +
            ' meets ' +
            hit.id.split(':').at(-1) +
            (n ? ' at ' + n * 2 + '% travel' : ' when closed'),
        );
        break;
      }
    }
  }
  return [...warnings.values()];
}
export function kitchenPlanPoints(k: Kitchen, home: HomeData) {
  const points = [...outlines(k).flat(), ...Object.values(home.nodes)];
  const b = bounds(points),
    margin = Math.max(350, (b.x1 - b.x0) * 0.09);
  return [b.x0 - margin, b.y0 - margin, b.x1 - b.x0 + margin * 2, b.y1 - b.y0 + margin * 2];
}
