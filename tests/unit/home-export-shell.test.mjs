import assert from 'node:assert/strict';
import test from 'node:test';
import { floorSlab, planLines, wallSolid } from '../../src/lib/home/export-shell.ts';
import { textLines } from '../../src/lib/home/line-text.ts';
import { meshPlan } from '../../src/lib/home/mesh-plan.ts';
import { homeData } from '../../src/lib/home/model.ts';
import { detectRooms } from '../../src/lib/home/rooms.ts';
import { arrange, border, fill, rings } from '../../src/lib/home/solid-union.ts';

const near = (a, b, limit = 0.01) => assert.ok(Math.abs(a - b) <= limit, `${a} is not ${b}`);
const rect = (x0, y0, x1, y1) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
const area = triangles => triangles.reduce((sum, [a, b, c]) => sum + ((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)) / 2, 0);
const joined = outlines => fill(rings(border(arrange(outlines), s => s.size > 0)));

/** Volume in m3. Fails when a side of a triangle has no partner with the same two points, as SketchUp wants. */
function solid(facets) {
  const sides = new Map(), key = p => p.map(v => Math.round(v * 20)).join(); let volume = 0;
  for (const { corners: [a, b, c], normal } of facets) {
    volume += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6;
    const u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]);
    assert.ok((u[1] * w[2] - u[2] * w[1]) * normal[0] + (u[2] * w[0] - u[0] * w[2]) * normal[1] + (u[0] * w[1] - u[1] * w[0]) * normal[2] > 0, 'a face looks inward');
    for (const [p, q] of [[a, b], [b, c], [c, a]]) { const there = `${key(p)}>${key(q)}`, back = `${key(q)}>${key(p)}`; if (sides.get(back)) sides.set(back, sides.get(back) - 1); else sides.set(there, (sides.get(there) ?? 0) + 1); }
  }
  assert.equal([...sides.values()].reduce((n, v) => n + v, 0), 0, 'the solid is open');
  return volume / 1e9;
}

/** Outer faces 6200 x 3200 with 200 thick walls, a wall in the middle, one door, one window. */
const flat = (more = {}, roomMeta = {}, height = {}) => homeData({
  level: { height: 3000, slabThickness: 150 }, roomMeta,
  nodes: { a: { x: 100, y: 100 }, m: { x: 3100, y: 100 }, b: { x: 6100, y: 100 }, c: { x: 6100, y: 3100 }, n: { x: 3100, y: 3100 }, d: { x: 100, y: 3100 } },
  elements: {
    ...Object.fromEntries([['top1', 'a', 'm'], ['top2', 'm', 'b'], ['right', 'b', 'c'], ['low1', 'c', 'n'], ['low2', 'n', 'd'], ['left', 'd', 'a'], ['mid', 'm', 'n']].map(([id, startNode, endNode]) => [id, { id, kind: 'wall', startNode, endNode, thickness: 200, height: height[id] ?? 3000, baseOffset: 0, role: 'exterior' }])),
    door: { id: 'door', kind: 'door', parentId: 'mid', offset: 1500, width: 900, height: 2100, depth: 40, subtype: 'swing', hinge: 'left', swing: 'left' },
    window: { id: 'window', kind: 'window', parentId: 'top1', offset: 1500, width: 1200, height: 1200, sill: 900, depth: 40, subtype: 'sliding' }, ...more,
  },
});
const drawn = home => meshPlan(home, detectRooms(home), { ceiling: true }), wallsOf = home => wallSolid(home, detectRooms(home), drawn(home).filter(p => p.type === 'prism' && home.elements[p.elementId]?.kind === 'wall'));
const FOOT = (6.2 * 3.2 - 2.8 * 2.8 * 2), HOLES = 0.2 * 0.9 * 2.1 + 0.2 * 1.2 * 1.2;

test('areas join without lines between them, and holes in a row are filled exactly once', () => {
  assert.equal(rings(border(arrange([rect(0, 0, 100, 100), rect(100, 0, 200, 100), rect(50, 50, 150, 100)]), s => s.size > 0)).length, 1);
  near(area(joined([rect(0, 0, 100, 100), rect(100, 0, 200, 100)])), 20000);
  // Rooms in rows, as in a flat. Common ear cutting laid triangles over each other here.
  const holes = [0, 1, 2, 3].flatMap(i => [0, 1, 2].map(j => rect(100 + i * 1000, 100 + j * 1000, 1000 + i * 1000, 1000 + j * 1000))), pieces = arrange([rect(0, 0, 4100, 3100), ...holes]);
  const triangles = fill(rings(border(pieces, s => s.has(0) && s.size === 1)));
  assert.ok(triangles.every(t => area([t]) > 0)); near(area(triangles), 4100 * 3100 - 12 * 900 * 900);
  // Slanted sides and corners that only touch.
  near(area(joined([[{ x: 0, y: 0 }, { x: 100, y: 50 }, { x: 0, y: 100 }], rect(100, 50, 200, 150)])), 15000);
});

test('all walls are one closed solid with the right volume and open doors and windows', () => {
  const home = flat(), facets = wallsOf(home); near(solid(facets), FOOT * 3 - HOLES, 1e-4);
  const lintel = facets.filter(f => f.normal[1] === -1 && Math.abs(f.corners[0][1] - 2100) < 0.01); near(lintel.reduce((sum, f) => sum + Math.abs(area([f.corners.map(([x, , y]) => ({ x, y }))])), 0), 200 * (900 + 1200), 1);
  // A column takes its place out of the walls.
  near(solid(wallsOf(flat({ k: { id: 'k', kind: 'column', x: 100, y: 100, rotation: 0, width: 200, depth: 200, height: 3000, shape: 'rect' } }))), (FOOT - 0.04) * 3 - HOLES, 1e-4);
});

test('a wall keeps a square end above a parapet', () => {
  // Without the end piece the two walls beside the parapet end in a slant.
  const home = flat({}, {}, { right: 1000 }), facets = wallsOf(home);
  near(solid(facets), FOOT * 3 - HOLES - 0.2 * 2.8 * 2, 1e-4);
  const high = facets.flatMap(f => f.corners).filter(p => p[1] > 2999); near(Math.max(...high.map(p => p[0])), 6200); assert.ok(high.some(p => p[0] > 6199 && p[2] > 199 && p[2] < 201));
});

test('walls that are drawn a little uneven, and turned walls, still give closed solids', () => {
  // Drawings of other offices are a few tenths of a mm off. Slanted corners fell away on one side only, and the solid opened.
  const shake = [0.15, -0.12, 0.08, -0.2, 0.11, -0.07];
  for (const turn of [0, 17, 31, 90]) for (const size of [0, 1, 4]) {
    const home = flat({ k: { id: 'k', kind: 'column', x: 3100, y: 3100, rotation: turn, width: 250, depth: 300, height: 3000, shape: 'rect' } }, {}, { right: 1000 }), a = turn * Math.PI / 180;
    const place = p => { const { x, y } = p; p.x = x * Math.cos(a) - y * Math.sin(a); p.y = x * Math.sin(a) + y * Math.cos(a); };
    Object.values(home.nodes).forEach((n, i) => { n.x += shake[i] * size; n.y += shake[(i + 2) % 6] * size; place(n); }); place(home.elements.k);
    near(solid(floorSlab(home, detectRooms(home))), 6.2 * 3.2 * 0.15, 0.01); assert.ok(solid(wallsOf(home)) > 10);
  }
});

test('painted rooms colour only their own side of the walls', () => {
  const plain = detectRooms(flat()), left = plain.find(r => r.label.x < 3000), home = flat({}, { [left.key]: { name: 'Left', wall: '#88aa99' } }), rooms = detectRooms(home), own = rooms.findIndex(r => r.name === 'Left'), facets = wallsOf(home);
  near(solid(facets), FOOT * 3 - HOLES, 1e-4);
  const seen = facets.filter(f => f.room === own && f.normal[1] === 0).flatMap(f => f.corners); assert.ok(seen.length && seen.every(p => p[0] > 199 && p[0] < 3201 && p[2] < 3001));
  // The outer face has no room.
  assert.ok(facets.filter(f => f.corners.every(p => p[0] < 1)).every(f => f.room === -1));
});

test('one slab lies under the rooms and the walls, with the floor of each room on top', () => {
  const home = flat(), rooms = detectRooms(home), slab = floorSlab(home, rooms); near(solid(slab), 6.2 * 3.2 * 0.15, 1e-4);
  assert.deepEqual([Math.min(...slab.flatMap(f => f.corners.map(p => p[1]))), Math.max(...slab.flatMap(f => f.corners.map(p => p[1])))], [-150, 0]);
  for (const i of rooms.keys()) near(slab.filter(f => f.room === i).reduce((sum, f) => sum + Math.abs(area([f.corners.map(([x, , y]) => ({ x, y }))])), 0) / 1e6, 2.8 * 2.8, 1e-3);
  assert.deepEqual(floorSlab(homeData({ ...home, nodes: {}, elements: {} }), []), []);
});

test('a space with open walls has a floor too, but not the ground outside', () => {
  // The right wall is left out for 400 mm, as beside a column in many imported drawings. The right room does not close.
  const home = flat(); home.nodes.g = { x: 6100, y: 2700 }; home.elements.right.endNode = 'g';
  for (const id of ['door']) delete home.elements[id];
  const rooms = detectRooms(home); assert.equal(rooms.length, 1);
  const slab = floorSlab(home, rooms), area2 = solid(slab) / 0.15; assert.ok(area2 > 6.2 * 3.2 - 0.2 && area2 < 6.2 * 3.2 + 0.01, `${area2}`);
  // An L: the corner outside stays without a floor.
  const L = homeData({ ...flat(), nodes: { a: { x: 0, y: 0 }, b: { x: 6000, y: 0 }, c: { x: 6000, y: 3000 }, d: { x: 3000, y: 3000 }, e: { x: 3000, y: 6000 }, f: { x: 0, y: 6000 } }, elements: Object.fromEntries(['ab', 'bc', 'cd', 'de', 'ef', 'fa'].map(id => [id, { id, kind: 'wall', startNode: id[0], endNode: id[1], thickness: 200, height: 3000, baseOffset: 0, role: 'exterior' }])) });
  near(solid(floorSlab(L, detectRooms(L))), (6.2 * 6.2 - 3 * 3) * 0.15, 1e-3);
});

test('the plan on the floor shows walls, openings, furniture and room names', () => {
  const sofa = { id: 's', kind: 'furniture', product: 'sofa', tag: 'S1', x: 1500, y: 2500, rotation: 180, width: 2000, depth: 900, height: 800, elevation: 0, params: {} }, home = flat({ s: sofa }), plan = planLines(home, detectRooms(home), drawn(home)), of = name => plan.find(p => p.name === name).lines;
  assert.deepEqual(plan.map(p => p.name), ['Wall lines', 'Door and window lines', 'Furniture lines', 'Room names']);
  const crosses = ([a, b]) => Math.abs(a.x - b.x) < 1 && Math.abs(a.x - 3000) < 1 && Math.min(a.y, b.y) < 1500 && Math.max(a.y, b.y) > 1700; assert.ok(!of('Wall lines').some(crosses), 'the wall lines stop at the door');
  const xs = of('Furniture lines').flat().map(p => p.x), ys = of('Furniture lines').flat().map(p => p.y); near(Math.max(...xs) - Math.min(...xs), 2000, 1); assert.ok(Math.min(...ys) >= 2049 && Math.max(...ys) <= 2951);
});

test('names are written in lines inside their width, and unknown letters stay empty', () => {
  const lines = textLines("M. Bath-1's", { x: 500, y: 500 }, 170, 600), xs = lines.flat().map(p => p.x);
  assert.ok(lines.length > 15 && Math.min(...xs) >= 200 && Math.max(...xs) <= 800);
  assert.deepEqual(textLines('রান্নাঘর', { x: 0, y: 0 }, 170, 600), []); assert.deepEqual(textLines('', { x: 0, y: 0 }, 170, 600), []);
});
