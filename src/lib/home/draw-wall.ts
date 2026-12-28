/** Draws a wall and joins it to every wall it meets. Pure. */
import { EPS, dist, hostedCenter, lineIntersect, resolveAnchor, splitWall, sub, toWallLocal, wallDir, wallEnds, wallLength, walls, cross, type Anchor, type WallProps } from './geometry.ts';
import { isHosted, type HomeData, type Wall } from './model.ts';
import { detectRooms, roomAt } from './rooms.ts';

export type DrawnWall = { home: HomeData; drawn: boolean; endNodeId: string; /** A door, window or balcony is in the way, so nothing was changed. */ blocked: boolean };

/**
 * Walls that cross are cut and share a corner. A wall that ends inside the thickness of the new one is extended to
 * its middle line. Parts that lie on an existing wall are not doubled.
 */
export function drawWall(home: HomeData, from: Anchor, to: Anchor, props: WallProps, newId: () => string): DrawnWall {
  const none: DrawnWall = { home, drawn: false, endNodeId: from.nodeId ?? '', blocked: false };
  if (dist(from.point, to.point) < 10) return none;
  const first = resolveAnchor(home, from, newId), second = resolveAnchor(first.home, to, newId), a = first.nodeId, b = second.nodeId;
  if (a === b) return none;
  let next = second.home;
  const A = next.nodes[a], B = next.nodes[b], length = dist(A, B), dir = { x: (B.x - A.x) / length, y: (B.y - A.y) / length };
  const local = (id: string) => { const d = sub(next.nodes[id], A); return { u: d.x * dir.x + d.y * dir.y, v: cross(dir, d) }; };

  for (const { id } of walls(next)) {
    const wall = next.elements[id] as Wall;
    const parallel = Math.abs(cross(wallDir(next, wall), dir)) < 0.01;
    // A loose end inside the new wall moves along its own line to the middle.
    for (const nodeId of [wall.startNode, wall.endNode]) {
      const { u, v } = local(nodeId);
      if (parallel || nodeId === a || nodeId === b || Math.abs(v) <= 1 || Math.abs(v) > props.thickness / 2 + 1 || u <= 0 || u >= length || walls(next).filter(w => w.startNode === nodeId || w.endNode === nodeId).length > 1) continue;
      const point = lineIntersect(next.nodes[nodeId], wallDir(next, wall), A, dir), start = wall.startNode === nodeId;
      if (!point || dist(point, next.nodes[nodeId]) > props.thickness * 2) continue;
      // Openings are measured from the start of their wall, so they keep their place when the start moves.
      const other = next.nodes[start ? wall.endNode : wall.startNode], shift = start ? dist(point, other) - wallLength(next, wall) : 0;
      const elements = { ...next.elements };
      if (shift) for (const element of Object.values(elements)) {
        if (isHosted(element) && element.parentId === id) elements[element.id] = { ...element, offset: element.offset + shift };
        else if (element.kind === 'furniture' && element.anchor?.wallId === id) elements[element.id] = { ...element, anchor: { ...element.anchor, offset: element.anchor.offset + shift } };
      }
      next = { ...next, nodes: { ...next.nodes, [nodeId]: point }, elements };
    }
    const { a: p, b: q } = wallEnds(next, wall), point = parallel ? null : lineIntersect(p, wallDir(next, wall), A, dir);
    if (!point) continue;
    const here = toWallLocal(next, wall, point).u, u = (point.x - A.x) * dir.x + (point.y - A.y) * dir.y;
    if (u > 1 && u < length - 1 && here > 1 && here < dist(p, q) - 1) next = splitWall(next, id, here, newId).home;
  }

  // Every corner that now lies on the line cuts the new wall.
  const used = new Set(walls(next).flatMap(wall => [wall.startNode, wall.endNode]));
  const stops = [a, ...[...used].filter(id => id !== a && id !== b).map(id => ({ id, ...local(id) })).filter(n => Math.abs(n.v) <= 1 && n.u > EPS && n.u < length - EPS).sort((x, y) => x.u - y.u).map(n => n.id), b];
  const elements = { ...next.elements }, taken = new Set(walls(next).map(wall => [wall.startNode, wall.endNode].sort().join('|')));
  let drawn = false;
  for (let i = 1; i < stops.length; i++) {
    if (taken.has([stops[i - 1], stops[i]].sort().join('|'))) continue;
    const id = newId();
    elements[id] = { id, kind: 'wall', startNode: stops[i - 1], endNode: stops[i], thickness: props.thickness, height: props.height, baseOffset: props.baseOffset ?? 0, role: props.role };
    drawn = true;
  }
  if (!drawn) return none;
  next = { ...next, elements };
  for (const element of Object.values(home.elements)) if (isHosted(element)) {
    const now = next.elements[element.id], before = hostedCenter(home, element), after = now && isHosted(now) ? hostedCenter(next, now) : null;
    if (!before || !after || dist(before, after) > 1) return { ...none, blocked: true };
  }
  return { home: keepRoomNames(home, next), drawn, endNodeId: b, blocked: false };
}

/** Cut walls have new ids, and a room is known by its walls. The room that holds the middle of the old one keeps its name. */
function keepRoomNames(before: HomeData, after: HomeData): HomeData {
  if (!Object.keys(before.roomMeta).length) return after;
  const rooms = detectRooms(after), roomMeta = { ...after.roomMeta };
  for (const room of detectRooms(before)) {
    const meta = before.roomMeta[room.key], now = meta && roomAt(rooms, room.label);
    if (now && !roomMeta[now.key]) { delete roomMeta[room.key]; roomMeta[now.key] = meta; }
  }
  return { ...after, roomMeta };
}
