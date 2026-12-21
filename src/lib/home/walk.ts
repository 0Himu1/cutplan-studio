/** First-person walk collision in plan space. Pure. */
import { outlines } from './kitchen.ts';
import { add, balconyOutline, closestOnSegment, dist, fromWallLocal, furnitureOutline, scale, sub, wallLength, walls } from './geometry.ts';
import { childrenOf, type HomeData, type Vec } from './model.ts';
import { catalogItem } from './catalog.ts';

export const EYE_HEIGHT = 1600;
export const BODY_RADIUS = 220;

/** A capsule obstacle: segment a→b with half-width r. */
export type Obstacle = { a: Vec; b: Vec; r: number };

/** Solid wall spans (door openings are passable), columns and balcony railings. */
export function obstacles(home: HomeData): Obstacle[] {
  const out: Obstacle[] = [];
  for (const poly of (home.kitchens??[]).flatMap(outlines)) poly.forEach((a,i)=>out.push({a,b:poly[(i+1)%4],r:0}));
  for (const wall of walls(home)) {
    const total = wallLength(home, wall), gaps = childrenOf(home, wall.id).filter(child => child.kind === 'door').map(door => [door.offset - door.width / 2, door.offset + door.width / 2] as const).sort((a, b) => a[0] - b[0]);
    let cursor = 0;
    for (const [s, e] of [...gaps, [total, total] as const]) {
      if (s - cursor > 1) out.push({ a: fromWallLocal(home, wall, cursor, 0), b: fromWallLocal(home, wall, s, 0), r: wall.thickness / 2 });
      cursor = Math.max(cursor, e);
    }
  }
  for (const element of Object.values(home.elements)) {
    if (element.kind === 'column') out.push({ a: element, b: element, r: Math.max(element.width, element.depth) / 2 });
    // Furniture you would bump into at body height (rugs and high wall items are skipped).
    if (element.kind === 'furniture' && catalogItem(element.product)?.solid && element.elevation < 1200) { const o = furnitureOutline(element); for (let i = 0; i < 4; i++) out.push({ a: o[i], b: o[(i + 1) % 4], r: 0 }); }
    if (element.kind === 'balcony') {
      const outline = balconyOutline(home, element);
      if (outline) { const [w0, w1, o1, o0] = outline; out.push({ a: w1, b: o1, r: 50 }, { a: o1, b: o0, r: 50 }, { a: o0, b: w0, r: 50 }); }
    }
  }
  return out;
}

/** Move a body by `delta`, sliding along obstacles instead of passing through them. */
export function resolveMove(position: Vec, delta: Vec, solids: Obstacle[], radius = BODY_RADIUS): Vec {
  // Sub-step long moves so a fast step cannot tunnel through a thin wall.
  const steps = Math.max(1, Math.ceil(Math.hypot(delta.x, delta.y) / 50));
  let current = position;
  for (let i = 0; i < steps; i++) current = step(current, scale(delta, 1 / steps), solids, radius);
  return current;
}

function step(position: Vec, delta: Vec, solids: Obstacle[], radius: number): Vec {
  let next = add(position, delta);
  for (let pass = 0; pass < 3; pass++) {
    let moved = false;
    for (const solid of solids) {
      const hit = closestOnSegment(next, solid.a, solid.b), min = radius + solid.r;
      if (hit.distance < min) {
        const away = hit.distance < 1e-6 ? sub(next, position) : sub(next, hit.point);
        const l = Math.hypot(away.x, away.y) || 1;
        next = add(hit.point, scale(away, min / l));
        moved = true;
      }
    }
    if (!moved) break;
  }
  return dist(next, position) > Math.hypot(delta.x, delta.y) * 2 + 1 ? position : next;
}
