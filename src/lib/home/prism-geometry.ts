import * as THREE from 'three';
import { signedArea } from './geometry.ts';
import type { Prism } from './mesh-plan.ts';

/** A solid whose sides can differ. Sizes in the texture coordinates are mm, so tiles and boards show at real size. */
export function sidedPrism({ polygon, z0, z1, sides = [] }: Prism) {
  const points = signedArea(polygon) >= 0 ? polygon : [...polygon].reverse(), n = points.length;
  // Side i of a reversed outline is side n-2-i of the given one.
  const rooms = points.map((_, i) => points === polygon ? sides[i] : sides[(2 * n - 2 - i) % n]);
  const position: number[] = [], normal: number[] = [], uv: number[] = [], top = z1 - z0, ranges: { start: number; count: number; room: number | null }[] = [];
  const contour = points.map(p => new THREE.Vector2(p.x, p.y));
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(contour, [])) for (const [h, order] of [[top, [a, c, b]], [0, [a, b, c]]] as const) for (const i of order) {
    position.push(points[i].x, h, points[i].y); normal.push(0, h ? 1 : -1, 0); uv.push(points[i].x, points[i].y);
  }
  ranges.push({ start: 0, count: position.length / 3, room: null });
  points.forEach((a, i) => {
    const b = points[(i + 1) % n], length = Math.hypot(b.x - a.x, b.y - a.y) || 1, dx = (b.x - a.x) / length, dy = (b.y - a.y) / length;
    ranges.push({ start: position.length / 3, count: 6, room: rooms[i] ?? -1 });
    for (const [p, h] of [[a, 0], [a, top], [b, top], [a, 0], [b, top], [b, 0]] as const) { position.push(p.x, h, p.y); normal.push(dy, 0, -dx); uv.push(p.x * dx + p.y * dy, h + z0); }
  });
  const geometry = new THREE.BufferGeometry();
  for (const [name, values, size] of [['position', position, 3], ['normal', normal, 3], ['uv', uv, 2]] as const) geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
  return { geometry, ranges };
}
