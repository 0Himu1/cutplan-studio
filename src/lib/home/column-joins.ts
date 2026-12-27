/**
 * Columns join the walls that stop at them. Used for finding rooms only: nothing here is saved,
 * and a home without loose wall ends at a column gives null, so it is read exactly as drawn. Pure; mm.
 */
import { add, closestOnSegment, cross, dist, dot, lineIntersect, norm, perp, scale, sub, walls } from './geometry.ts';
import type { Column, HomeData, Vec, Wall } from './model.ts';

/** Part of a wall between two graph nodes, or (without a wall) a link; `thickness` when the link follows a column. */
export type RoomEdge = { a: string; b: string; wall?: Wall; thickness?: number };
export type RoomGraph = { nodes: Record<string, Vec>; edges: RoomEdge[] };

/** A wall end this close to a column's face counts as touching it. */
const TOUCH = 10;
const SAME = 1;
/** Sine of 10 degrees: flatter crossings are treated as parallel. */
const PARALLEL = 0.17;

export function insideColumn(column: Column, p: Vec, tolerance = 0): boolean {
  const rel = sub(p, column);
  if (column.shape === 'round') return Math.hypot(rel.x, rel.y) <= column.width / 2 + tolerance;
  const r = column.rotation * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
  return Math.abs(rel.x * c + rel.y * s) <= column.width / 2 + tolerance && Math.abs(-rel.x * s + rel.y * c) <= column.depth / 2 + tolerance;
}

/** Longest step a saved join may bridge: half of the widest column. A wall dragged further away no longer closes the room. */
const MAX_JOIN = 2500;

/** The graph plus the joins saved with the home. */
export function addJoins(home: HomeData, graph: RoomGraph): RoomGraph {
  if (!home.joins?.length) return graph;
  const nodes = { ...graph.nodes }, edges = [...graph.edges];
  for (const [a, b, thickness] of home.joins) if (nodes[a] && nodes[b] && (thickness || dist(nodes[a], nodes[b]) <= MAX_JOIN)) edges.push({ a, b, ...(thickness ? { thickness } : {}) });
  return { nodes, edges };
}

export function joinAtColumns(home: HomeData): RoomGraph | null {
  const all = walls(home), columns = Object.values(home.elements).filter((e): e is Column => e.kind === 'column');
  if (!columns.length) return null;
  const degree = new Map<string, number>();
  for (const id of (home.joins ?? []).flatMap(([a, b]) => [a, b])) degree.set(id, (degree.get(id) ?? 0) + 1);
  for (const wall of all) for (const id of [wall.startNode, wall.endNode]) degree.set(id, (degree.get(id) ?? 0) + 1);

  type End = { wall: Wall; node: string; from: Vec; dir: Vec; at: Vec };
  /** Where a loose end really stops, and the points where other walls meet a wall. */
  const moved = new Map<string, Vec>(), splits = new Map<string, Vec[]>(), links: [Vec, Vec][] = [];
  const split = (wall: Wall, p: Vec) => splits.set(wall.id, [...(splits.get(wall.id) ?? []), p]);

  for (const column of columns) {
    const ends: End[] = all.flatMap(wall => [[wall.startNode, wall.endNode], [wall.endNode, wall.startNode]].flatMap(([node, other]) => {
      const at = home.nodes[node], from = home.nodes[other];
      return degree.get(node) === 1 && !moved.has(node) && insideColumn(column, at, TOUCH) ? [{ wall, node, from, at, dir: norm(sub(at, from)) }] : [];
    }));
    if (!ends.length) continue;
    const crossing = (end: End, p: Vec, dir: Vec) => {
      if (Math.abs(cross(end.dir, dir)) < PARALLEL) return null;
      const hit = lineIntersect(end.at, end.dir, p, dir);
      return hit && insideColumn(column, hit, TOUCH) ? hit : null;
    };
    const joined: Vec[] = [], loose: End[] = [];
    for (const end of ends) {
      const hits: Vec[] = [];
      for (const other of ends) if (other.wall !== end.wall) { const hit = crossing(end, other.at, other.dir); if (hit) { hits.push(hit); split(other.wall, hit); } }
      for (const wall of all) if (wall !== end.wall && !ends.some(other => other.wall === wall)) {
        const a = home.nodes[wall.startNode], b = home.nodes[wall.endNode], hit = crossing(end, a, norm(sub(b, a)));
        if (hit && closestOnSegment(hit, a, b).distance <= SAME) { hits.push(hit); split(wall, hit); }
      }
      if (!hits.length) { loose.push(end); continue; }
      const stop = hits.reduce((best, hit) => dot(sub(hit, end.from), end.dir) > dot(sub(best, end.from), end.dir) ? hit : best);
      moved.set(end.node, stop);
      joined.push(stop);
    }
    if (loose.length + joined.length < 2) continue;
    // Walls that only run in one direction meet at the column's middle, with a step when they are not in line.
    const across = loose.length ? perp(loose[0].dir) : { x: 0, y: 0 };
    const feet = loose.map(end => { const foot = add(end.at, scale(end.dir, dot(sub(column, end.at), end.dir))); moved.set(end.node, foot); return foot; });
    const chain = [...feet, ...joined].sort((p, q) => dot(p, across) - dot(q, across));
    if (loose.length) for (let i = 0; i + 1 < chain.length; i++) if (dist(chain[i], chain[i + 1]) > SAME) links.push([chain[i], chain[i + 1]]);
  }
  if (!moved.size) return null;

  const nodes: Record<string, Vec> = Object.fromEntries(Object.entries(home.nodes).filter(([id]) => !moved.has(id)));
  let made = 0;
  const nodeAt = (p: Vec) => {
    const found = Object.keys(nodes).find(id => dist(nodes[id], p) <= SAME);
    if (found) return found;
    const id = `~${++made}`;
    nodes[id] = p;
    return id;
  };
  const edges: RoomEdge[] = [];
  for (const wall of all) {
    const start = moved.has(wall.startNode) ? nodeAt(moved.get(wall.startNode)!) : wall.startNode, end = moved.has(wall.endNode) ? nodeAt(moved.get(wall.endNode)!) : wall.endNode;
    const a = nodes[start], b = nodes[end], d = sub(b, a), l2 = dot(d, d);
    const along = (p: Vec) => l2 ? dot(sub(p, a), d) / l2 : 0;
    const between = (splits.get(wall.id) ?? []).filter(p => along(p) > 0 && along(p) < 1).sort((p, q) => along(p) - along(q)).map(nodeAt);
    const path = [start, ...between, end].filter((id, i, list) => id !== list[i - 1]);
    for (let i = 0; i + 1 < path.length; i++) edges.push({ a: path[i], b: path[i + 1], wall });
  }
  for (const [p, q] of links) { const a = nodeAt(p), b = nodeAt(q); if (a !== b) edges.push({ a, b }); }
  return { nodes, edges };
}
