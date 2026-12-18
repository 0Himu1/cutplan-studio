/** Room detection: enclosed faces of the wall-centreline graph. Pure. */
import { add, angleOf, centroid, lineIntersect, norm, perp, pointInPolygon, scale, signedArea, sub, walls } from './geometry.ts';
import type { FloorFinish, HomeData, Vec, Wall } from './model.ts';

export interface Room {
  key: string;
  name: string;
  floor: FloorFinish;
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
const defaultFloor = (name: string): FloorFinish => /bath|wash|toilet|wc|kitchen|utility|laundry/i.test(name) ? 'tile' : 'wood';

export function detectRooms(home: HomeData): Room[] {
  // Undirected adjacency, deduplicating parallel walls between the same nodes.
  const edges = new Map<string, Wall>();
  for (const wall of walls(home)) {
    const key = [wall.startNode, wall.endNode].sort().join('>');
    if (!edges.has(key)) edges.set(key, wall);
  }
  const adjacency = new Map<string, Set<string>>();
  const link = (a: string, b: string) => { if (!adjacency.has(a)) adjacency.set(a, new Set()); adjacency.get(a)!.add(b); };
  for (const wall of edges.values()) { link(wall.startNode, wall.endNode); link(wall.endNode, wall.startNode); }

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

  const wallBetween = (a: string, b: string) => edges.get([a, b].sort().join('>'))!;
  const sorted = new Map<string, string[]>();
  for (const [node, neighbours] of adjacency) {
    const origin = home.nodes[node];
    sorted.set(node, [...neighbours].sort((p, q) => angleOf(sub(home.nodes[p], origin)) - angleOf(sub(home.nodes[q], origin))));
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
    const polygon = face.map(id => home.nodes[id]);
    if (signedArea(polygon) <= 0) continue; // outer boundary of a component
    const faceWalls = face.map((id, i) => wallBetween(id, face[(i + 1) % face.length]));
    const inner = insetPolygon(polygon, faceWalls.map(wall => wall.thickness / 2));
    const area = Math.abs(signedArea(inner));
    if (area < MIN_AREA_MM2) continue;
    rooms.push({ key: roomKey(faceWalls.map(wall => wall.id)), face: polygon, inner, wallIds: [...new Set(faceWalls.map(wall => wall.id))], areaM2: Math.round(area / 10_000) / 100, label: centroid(inner) });
  }
  rooms.sort((a, b) => a.label.y - b.label.y || a.label.x - b.label.x);
  return rooms.map((room, index) => {
    const meta = home.roomMeta[room.key];
    const name = meta?.name ?? `Room ${index + 1}`;
    return { ...room, name, floor: meta?.floor ?? defaultFloor(name) };
  });
}

/** Offset each edge of a CCW polygon inward (to its left) by its own distance, intersecting neighbours. */
export function insetPolygon(polygon: Vec[], distances: number[]): Vec[] {
  const n = polygon.length;
  const lines = polygon.map((p, i) => { const d = norm(sub(polygon[(i + 1) % n], p)); return { p: add(p, scale(perp(d), distances[i])), d }; });
  return polygon.map((vertex, i) => {
    const previous = lines[(i - 1 + n) % n], current = lines[i];
    return lineIntersect(previous.p, previous.d, current.p, current.d) ?? add(vertex, scale(perp(current.d), distances[i]));
  });
}

export const totalArea = (rooms: Room[]) => Math.round(rooms.reduce((sum, room) => sum + room.areaM2, 0) * 100) / 100;

/** Room containing a plan point, if any. */
export function roomAt(rooms: Room[], point: Vec): Room | undefined {
  return rooms.find(room => pointInPolygon(point, room.inner));
}
