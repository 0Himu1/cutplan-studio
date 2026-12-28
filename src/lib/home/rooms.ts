/** Room detection: enclosed faces of the wall-centreline graph. Pure. */
import { add, angleOf, centroid, cross, dist, lineIntersect, norm, perp, pointInPolygon, scale, signedArea, sub, walls } from './geometry.ts';
import { addJoins, joinAtColumns, type RoomEdge } from './column-joins.ts';
import type { FloorFinish, HomeData, RoomLight, RoomMeta, Vec } from './model.ts';

export interface Room {
  key: string;
  name: string;
  floor: FloorFinish;
  wall?: RoomMeta['wall'];
  wallFinish?: RoomMeta['wallFinish'];
  light?: RoomLight;
  /** Centreline face (counter-clockwise in plan coordinates). */
  face: Vec[];
  /** Clear floor polygon inside the wall faces. */
  inner: Vec[];
  wallIds: string[];
  areaM2: number;
  label: Vec;
}

const MIN_AREA_MM2 = 250_000; // 0.25 m²; smaller loops are wall junction artefacts

export const roomKey = (wallIds: string[]) => [...new Set(wallIds)].sort().join('|');

/** Guess a sensible default finish for a room by name. */
export const defaultFloor = (name: string): FloorFinish => /bath|wash|toilet|wc|kitchen|utility|laundry/i.test(name) ? 'tile' : 'wood';

export function detectRooms(home: HomeData): Room[] {
  // Undirected adjacency, deduplicating parallel walls between the same nodes.
  const joined = addJoins(home, joinAtColumns(home) ?? { nodes: home.nodes, edges: walls(home).map(wall => ({ a: wall.startNode, b: wall.endNode, wall })) }), nodes = joined.nodes;
  const edges = new Map<string, RoomEdge>();
  for (const edge of joined.edges) {
    const key = [edge.a, edge.b].sort().join('>');
    if (!edges.has(key)) edges.set(key, edge);
  }
  const adjacency = new Map<string, Set<string>>();
  const link = (a: string, b: string) => { if (!adjacency.has(a)) adjacency.set(a, new Set()); adjacency.get(a)!.add(b); };
  for (const { a, b } of edges.values()) { link(a, b); link(b, a); }

  // Prune dangling walls; they cannot bound a room.
  let pruned = true;
  while (pruned) {
    pruned = false;
    for (const [node, neighbours] of adjacency) if (neighbours.size < 2) {
      for (const other of neighbours) adjacency.get(other)?.delete(node);
      adjacency.delete(node);
      pruned = true;
    }
  }

  const edgeBetween = (a: string, b: string) => edges.get([a, b].sort().join('>'))!;
  const sorted = new Map<string, string[]>();
  for (const [node, neighbours] of adjacency) {
    const origin = nodes[node];
    sorted.set(node, [...neighbours].sort((p, q) => angleOf(sub(nodes[p], origin)) - angleOf(sub(nodes[q], origin))));
  }

  const visited = new Set<string>(), faces: string[][] = [];
  for (const [start, neighbours] of sorted) for (const first of neighbours) {
    if (visited.has(`${start}>${first}`)) continue;
    const face: string[] = [];
    let u = start, v = first, guard = 0;
    while (!visited.has(`${u}>${v}`) && guard++ < 10_000) {
      visited.add(`${u}>${v}`);
      face.push(u);
      // Turn to the next edge clockwise from the reverse edge, keeping the face on the left.
      const around = sorted.get(v)!, back = around.indexOf(u), next = around[(back - 1 + around.length) % around.length];
      u = v; v = next;
    }
    faces.push(face);
  }

  const rooms: Omit<Room, 'name' | 'floor'>[] = [];
  for (const face of faces) {
    const polygon = face.map(id => nodes[id]);
    if (signedArea(polygon) <= 0) continue; // outer boundary of a component
    const around = face.map((id, i) => edgeBetween(id, face[(i + 1) % face.length]));
    const faceWalls = around.map(edge => edge.wall).filter(wall => wall !== undefined);
    const inset = around.map(edge => (edge.wall?.thickness ?? edge.thickness ?? 0) / 2);
    // Joins can lie in line with a wall, which needs both corners of the step between their faces.
    const inner = home.joins ? tidy(insetPolygon(polygon, inset, true)) : insetPolygon(polygon, inset);
    const area = Math.abs(signedArea(inner));
    if (area < MIN_AREA_MM2) continue;
    rooms.push({ key: roomKey(faceWalls.map(wall => wall.id)), face: polygon, inner, wallIds: [...new Set(faceWalls.map(wall => wall.id))], areaM2: Math.round(area / 10_000) / 100, label: centroid(inner) });
  }
  rooms.sort((a, b) => a.label.y - b.label.y || a.label.x - b.label.x);
  return rooms.map((room, index) => {
    const meta = home.roomMeta[room.key];
    const name = meta?.name ?? `Room ${index + 1}`;
    return { ...room, name, floor: meta?.floor ?? defaultFloor(name), ...(meta?.wall ? { wall: meta.wall } : {}), ...(meta?.wallFinish ? { wallFinish: meta.wallFinish } : {}), ...(meta?.light ? { light: meta.light } : {}) };
  });
}

/** Offset each edge of a CCW polygon inward (to its left) by its own distance, intersecting neighbours. */
export function insetPolygon(polygon: Vec[], distances: number[], steps = false): Vec[] {
  const n = polygon.length;
  const lines = polygon.map((p, i) => { const d = norm(sub(polygon[(i + 1) % n], p)); return { p: add(p, scale(perp(d), distances[i])), d }; });
  return polygon.flatMap((vertex, i) => {
    const before = (i - 1 + n) % n, previous = lines[before], current = lines[i];
    if (steps && Math.abs(cross(previous.d, current.d)) < 1e-6) return [add(vertex, scale(perp(previous.d), distances[before])), current.p];
    return [lineIntersect(previous.p, previous.d, current.p, current.d) ?? add(vertex, scale(perp(current.d), distances[i]))];
  });
}

/** Drop repeated points and points in the middle of a straight side, including a side that doubles back on itself. */
function tidy(polygon: Vec[]): Vec[] {
  const out = [...polygon];
  for (let i = 0; i < out.length && out.length > 3;) {
    const a = out[(i - 1 + out.length) % out.length], b = out[i], c = out[(i + 1) % out.length];
    if (dist(a, b) < 0.01 || Math.abs(cross(sub(b, a), sub(c, b))) < 0.01 * Math.max(1, dist(a, c))) { out.splice(i, 1); i = Math.max(0, i - 2); } else i++;
  }
  return out;
}

export const totalArea = (rooms: Room[]) => Math.round(rooms.reduce((sum, room) => sum + room.areaM2, 0) * 100) / 100;

/** Room containing a plan point, if any. */
export function roomAt(rooms: Room[], point: Vec): Room | undefined {
  return rooms.find(room => pointInPolygon(point, room.inner));
}
