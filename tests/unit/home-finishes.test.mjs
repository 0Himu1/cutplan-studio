import assert from 'node:assert/strict';
import test from 'node:test';
import { meshPlan } from '../../src/lib/home/mesh-plan.ts';
import { homeData } from '../../src/lib/home/model.ts';
import { detectRooms } from '../../src/lib/home/rooms.ts';
import { roomLamps, sideRooms } from '../../src/lib/home/finishes.ts';

// Two rooms side by side, 4000 and 3000 wide, 3000 deep. The long walls pass both rooms.
const wall = (id, startNode, endNode, more = {}) => ({ id, kind: 'wall', startNode, endNode, thickness: 200, height: 2800, baseOffset: 0, role: 'exterior', ...more });
const flat = (roomMeta = {}, elements = {}, more = {}) => ({
  level: { height: 2800, slabThickness: 150 }, roomMeta,
  nodes: { a: { x: 0, y: 0 }, b: { x: 7000, y: 0 }, c: { x: 7000, y: 3000 }, d: { x: 0, y: 3000 }, m: { x: 4000, y: 0 }, n: { x: 4000, y: 3000 } },
  elements: { t1: wall('t1', 'a', 'm'), t2: wall('t2', 'm', 'b'), r: wall('r', 'b', 'c'), b1: wall('b1', 'c', 'n'), b2: wall('b2', 'n', 'd'), l: wall('l', 'd', 'a'), mid: wall('mid', 'm', 'n', { thickness: 100, role: 'interior' }), ...elements },
  ...more
});
const WEST = 'b2|l|mid|t1', EAST = 'b1|mid|r|t2';
const named = { [WEST]: { name: 'Bed', wall: '#aa3322', light: 'warm' }, [EAST]: { name: 'Bath', floor: 'marble', wallFinish: 'tile', light: 'off' } };

test('room colours, wall finishes, lights and new floors are kept, and a bad value is refused', () => {
  const home = homeData(flat(named));
  assert.deepEqual(home.roomMeta, named);
  const rooms = detectRooms(home), west = rooms.find(r => r.key === WEST), east = rooms.find(r => r.key === EAST);
  assert.equal(west.wall, '#aa3322'); assert.equal(west.light, 'warm'); assert.equal(east.floor, 'marble'); assert.equal(east.wallFinish, 'tile'); assert.equal(east.light, 'off');
  for (const bad of [{ wall: 'red' }, { wall: '#12345' }, { wall: 'url(x)' }, { wallFinish: 'gold' }, { light: 3 }, { floor: 'lava' }]) assert.equal(homeData(flat({ [WEST]: { name: 'Bed', ...bad } })), null, JSON.stringify(bad));
  // A home saved before this change has none of these fields and gets none.
  const old = homeData(flat({ [WEST]: { name: 'Bed', floor: 'wood' } }));
  assert.deepEqual(old.roomMeta, { [WEST]: { name: 'Bed', floor: 'wood' } }); assert.ok(!('views' in old));
});

test('saved camera views are kept, limited in number and checked', () => {
  const view = { id: 'v1', name: 'From the door', mode: 'walk', at: [100, 1600, 200], to: [1100, 1500, 200] };
  assert.deepEqual(homeData(flat({}, {}, { views: [view] })).views, [view]);
  for (const bad of [[{ ...view, mode: 'fly' }], [{ ...view, at: [0, 0] }], [{ ...view, to: [0, 0, NaN] }], [{ ...view, name: '' }], [view, view], 'x', Array.from({ length: 25 }, (_, i) => ({ ...view, id: `v${i}` }))]) assert.equal(homeData(flat({}, {}, { views: bad })), null);
});

test('each wall face knows its own room, also where one wall passes two rooms', () => {
  // One long wall along the top instead of two.
  const data = flat({}); delete data.elements.t1; delete data.elements.t2; data.elements.top = wall('top', 'a', 'b');
  const inner = [[{ x: 100, y: 100 }, { x: 3950, y: 100 }, { x: 3950, y: 2900 }, { x: 100, y: 2900 }], [{ x: 4050, y: 100 }, { x: 6900, y: 100 }, { x: 6900, y: 2900 }, { x: 4050, y: 2900 }]];
  const { polygon, sides } = sideRooms([{ x: -100, y: -100 }, { x: 7100, y: -100 }, { x: 6900, y: 100 }, { x: 100, y: 100 }], inner);
  assert.equal(polygon.length, sides.length);
  const lengths = { '-1': 0, 0: 0, 1: 0 };
  polygon.forEach((p, i) => { const q = polygon[(i + 1) % polygon.length]; if (Math.abs(p.y - 100) < 1 && Math.abs(q.y - 100) < 1) lengths[sides[i]] += Math.abs(p.x - q.x); });
  assert.deepEqual(lengths, { '-1': 100, 0: 3850, 1: 2850 });
});

test('the mesh carries room sides, a ceiling and lamps only when asked', () => {
  const home = homeData(flat(named)), rooms = detectRooms(home), plain = meshPlan(home, rooms);
  assert.ok(plain.every(p => p.material !== 'ceiling' && p.material !== 'lamp'));
  assert.ok(plain.filter(p => p.material === 'wall').every(p => p.sides?.length === p.polygon.length), 'painted homes have sides');
  assert.ok(meshPlan(homeData(flat()), detectRooms(homeData(flat()))).every(p => !('sides' in p) && !('room' in p)), 'unpainted homes are as before');
  const full = meshPlan(home, rooms, { ceiling: true, lit: true }), ceilings = full.filter(p => p.material === 'ceiling');
  assert.equal(ceilings.length, 2); assert.ok(ceilings.every(p => p.z0 === 2800));
  assert.equal(full.filter(p => p.material === 'lamp').length, 1, 'the bath light is off');
  assert.ok(full.filter(p => p.type === 'prism' && p.material === 'wall').every(p => p.cap === undefined), 'no dark undersides under a ceiling');
  const floors = full.filter(p => p.material.startsWith('floor-')); assert.deepEqual(floors.map(p => rooms[p.room].key).sort(), [EAST, WEST].sort());
});

test('a painted column takes the colour of the room on each face', () => {
  const home = homeData(flat(named, { k: { id: 'k', kind: 'column', x: 4000, y: 1500, rotation: 0, width: 400, depth: 400, height: 2800, shape: 'rect' } })), rooms = detectRooms(home);
  const column = meshPlan(home, rooms).find(p => p.elementId === 'k'), found = new Set(column.sides.filter(s => s >= 0).map(s => rooms[s].key));
  assert.equal(column.material, 'column'); assert.deepEqual([...found].sort(), [EAST, WEST].sort());
});

test('the inside edges of an opening take the colour of a room beside it, the outside of the home does not', () => {
  const home = homeData(flat(named, { o: { id: 'o', kind: 'door', parentId: 'mid', offset: 1500, width: 900, height: 2100, depth: 40, subtype: 'open', hinge: 'left', swing: 'left' } })), rooms = detectRooms(home), parts = meshPlan(home, rooms);
  const edges = id => parts.filter(p => p.elementId === id && p.material === 'wall').flatMap(p => p.polygon.map((a, i) => ({ a, b: p.polygon[(i + 1) % p.polygon.length], room: p.sides[i] })));
  const reveals = edges('mid').filter(({ a, b }) => Math.abs(a.y - b.y) < 1 && [1050, 1950].some(y => Math.abs(a.y - y) < 1));
  assert.ok(reveals.length >= 2 && reveals.every(e => e.room >= 0));
  assert.ok(edges('l').filter(({ a, b }) => Math.abs(a.x + 100) < 1 && Math.abs(b.x + 100) < 1).every(e => e.room === -1));
});

test('furniture is never painted with the wall colour', () => {
  const home = homeData(flat(named, { f: { id: 'f', kind: 'furniture', product: 'fridge', tag: 'F-1', x: 1500, y: 1500, rotation: 0, width: 750, depth: 700, height: 1800, elevation: 0, params: {} } })), rooms = detectRooms(home);
  const of = parts => parts.filter(p => p.elementId === 'f').map(p => ({ ...p, room: undefined }));
  assert.ok(of(meshPlan(home, rooms)).length > 1); assert.deepEqual(of(meshPlan(home, rooms)), of(meshPlan(homeData(flat({}, home.elements)), rooms.map(r => ({ ...r, wall: undefined, wallFinish: undefined })))));
});

test('a lamp hangs inside its room, also in an L-shaped one, and a long room has more', () => {
  const inside = (p, poly) => { let hit = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) if ((poly[i].y > p.y) !== (poly[j].y > p.y) && p.x < (poly[j].x - poly[i].x) * (p.y - poly[i].y) / (poly[j].y - poly[i].y) + poly[i].x) hit = !hit; return hit; };
  const box = (w, d) => [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: d }, { x: 0, y: d }];
  const [one] = roomLamps(box(3000, 3000)); assert.ok(Math.hypot(one.x - 1500, one.y - 1500) < 1);
  assert.equal(roomLamps(box(3000, 3000)).length, 1);
  const L = [{ x: 0, y: 0 }, { x: 8000, y: 0 }, { x: 8000, y: 1500 }, { x: 1500, y: 1500 }, { x: 1500, y: 8000 }, { x: 0, y: 8000 }], lamps = roomLamps(L);
  assert.ok(lamps.length > 1 && lamps.every(p => inside(p, L)));
  assert.ok(roomLamps(box(9000, 3000)).length >= 2);
});
