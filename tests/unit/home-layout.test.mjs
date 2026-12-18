import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyHome, homeData, parseHomes, DOOR_DEFAULTS } from '../../src/lib/home/model.ts';
import { addWall, deleteElements, fitHosted, moveNode, splitWall, wallLength, wallOutline, walls, updateElement, signedArea, columnOutline } from '../../src/lib/home/geometry.ts';
import { snapPoint } from '../../src/lib/home/snap.ts';
import { detectRooms } from '../../src/lib/home/rooms.ts';
import { meshPlan } from '../../src/lib/home/mesh-plan.ts';
import { obstacles, resolveMove } from '../../src/lib/home/walk.ts';
import { historyOf, pushHistory, undoHistory, redoHistory } from '../../src/lib/history.ts';

let factory = 0;
const ids = () => { const prefix = `f${++factory}-`; let n = 0; return () => `${prefix}${++n}`; };
const EXT = { thickness: 200, height: 2800, role: 'exterior' };
const INT = { thickness: 100, height: 2800, role: 'interior' };

/** Draw a closed polyline of walls; returns the home. */
function polyline(home, points, props, newId, close = true) {
  let previous = { point: points[0] };
  const list = close ? [...points.slice(1), points[0]] : points.slice(1);
  for (const point of list) {
    const result = addWall(home, previous, { point }, props, newId);
    home = result.home;
    previous = { point, nodeId: result.endNodeId };
  }
  return home;
}

const square = (size = 4000) => polyline(emptyHome(), [{ x: 0, y: 0 }, { x: size, y: 0 }, { x: size, y: size }, { x: 0, y: size }], EXT, ids());

test('parseHomes accepts empty storage, rejects corrupt and flags newer schema', () => {
  assert.deepEqual(parseHomes(null), { status: 'ready', homes: [] });
  for (const raw of ['{bad', 'null', '{}', JSON.stringify({ schemaVersion: 1, homes: 'x' })]) assert.equal(parseHomes(raw).status, 'corrupt');
  assert.equal(parseHomes(JSON.stringify({ schemaVersion: 2, homes: [] })).status, 'newer-version');
});

test('home records round-trip, drop unknown fields and reject broken references', () => {
  const data = square();
  const record = { id: 'a1111111-1111-4111-8111-111111111111', name: 'Flat', createdAt: '2026-11-01T00:00:00Z', updatedAt: '2026-11-02T00:00:00Z', version: 3, ...data, extra: 'dropped' };
  const state = parseHomes(JSON.stringify({ schemaVersion: 1, homes: [record] }));
  assert.equal(state.status, 'ready');
  assert.equal('extra' in state.homes[0], false);
  assert.equal(Object.keys(state.homes[0].elements).length, 4);
  const wall = walls(data)[0];
  const broken = { ...data, elements: { ...data.elements, [wall.id]: { ...wall, startNode: 'missing' } } };
  assert.equal(homeData(broken), null);
  const orphanDoor = { ...data, elements: { ...data.elements, d: { id: 'd', kind: 'door', parentId: 'nope', offset: 1000, width: 900, height: 2100, depth: 200, subtype: 'swing', hinge: 'left', swing: 'left' } } };
  assert.equal(homeData(orphanDoor), null);
});

test('closed square shares four nodes and mitres corners to the outer face', () => {
  const home = square();
  assert.equal(Object.keys(home.nodes).length, 4);
  assert.equal(walls(home).length, 4);
  const outline = wallOutline(home, walls(home)[0]);
  const xs = outline.map(p => p.x), ys = outline.map(p => p.y);
  assert.deepEqual([Math.min(...xs), Math.max(...xs)], [-100, 4100]);
  assert.deepEqual([Math.min(...ys), Math.max(...ys)], [-100, 100]);
});

test('a wall ending on another wall splits it into a T-junction and keeps hosted doors on the right half', () => {
  let home = square();
  const bottom = walls(home).find(wall => home.nodes[wall.startNode].y === 0 && home.nodes[wall.endNode].y === 0);
  home = { ...home, elements: { ...home.elements, door: { id: 'door', kind: 'door', parentId: bottom.id, offset: 3000, width: 900, height: 2100, depth: 200, subtype: 'swing', hinge: 'left', swing: 'left' } } };
  const result = addWall(home, { point: { x: 2000, y: 0 }, wallId: bottom.id }, { point: { x: 2000, y: 4000 } }, INT, ids());
  assert.ok(result.wallId);
  assert.equal(walls(result.home).length, 7, 'both horizontal walls split + the new partition');
  const door = result.home.elements.door;
  assert.notEqual(door.parentId, bottom.id);
  assert.equal(door.offset, 1000);
  assert.equal(detectRooms(result.home).length, 2);
});

test('splitWall at an end returns the existing node', () => {
  const home = square(), wall = walls(home)[0];
  assert.equal(splitWall(home, wall.id, 0, ids()).nodeId, wall.startNode);
});

test('hosted openings clamp to wall ends and never overlap', () => {
  let home = square();
  const wall = walls(home)[0];
  assert.equal(fitHosted(home, wall.id, 0, 900, { kind: 'door' }), 500);
  assert.equal(fitHosted(home, wall.id, 9999, 900, { kind: 'door' }), 3500);
  home = { ...home, elements: { ...home.elements, w1: { id: 'w1', kind: 'window', parentId: wall.id, offset: 2000, width: 1200, height: 1200, depth: 200, sill: 900, subtype: 'casement' } } };
  const placed = fitHosted(home, wall.id, 2100, 900, { kind: 'door' });
  assert.ok(placed + 450 <= 1400 || placed - 450 >= 2600, `door at ${placed} overlaps window`);
  assert.equal(fitHosted(home, wall.id, 2000, 5000, { kind: 'door' }), null);
  // Balconies do not compete with openings.
  assert.equal(fitHosted(home, wall.id, 2000, 2400, { kind: 'balcony', side: 'right' }), 2000);
});

test('moving a node stretches connected walls and re-clamps openings', () => {
  let home = square();
  const wall = walls(home)[0];
  home = { ...home, elements: { ...home.elements, d: { id: 'd', kind: 'door', parentId: wall.id, offset: 3500, width: DOOR_DEFAULTS.swing.width, height: 2100, depth: 200, subtype: 'swing', hinge: 'left', swing: 'left' } } };
  const moved = moveNode(home, wall.endNode, { x: 2000, y: 0 });
  assert.equal(wallLength(moved, moved.elements[wall.id]), 2000);
  assert.equal(moved.elements.d.offset, 1500);
  const tiny = moveNode(home, wall.endNode, { x: 600, y: 0 });
  assert.equal(tiny.elements.d, undefined, 'door that no longer fits is removed');
});

test('deleting a wall cascades to hosted children and unused nodes', () => {
  let home = polyline(emptyHome(), [{ x: 0, y: 0 }, { x: 3000, y: 0 }], EXT, ids(), false);
  const wall = walls(home)[0];
  home = { ...home, elements: { ...home.elements, d: { id: 'd', kind: 'door', parentId: wall.id, offset: 1500, width: 900, height: 2100, depth: 200, subtype: 'swing', hinge: 'left', swing: 'left' } } };
  const after = deleteElements(home, [wall.id]);
  assert.deepEqual(after.elements, {});
  assert.deepEqual(after.nodes, {});
});

test('beams anchored to columns follow them', () => {
  let home = emptyHome();
  home = { ...home, elements: { c: { id: 'c', kind: 'column', x: 0, y: 0, rotation: 0, width: 300, depth: 300, height: 2800, shape: 'rect' }, b: { id: 'b', kind: 'beam', start: { x: 0, y: 0, columnId: 'c' }, end: { x: 4000, y: 0 }, width: 230, depth: 450, bottomElevation: 2350 } } };
  const moved = updateElement(home, { ...home.elements.c, x: 500 });
  assert.equal(moved.elements.b.start.x, 500);
  const gone = deleteElements(home, ['c']);
  assert.equal(gone.elements.b.start.columnId, undefined);
  assert.equal(columnOutline(home.elements.c).length, 4);
});

test('snap priority: endpoint, midpoint, wall, polar, grid', () => {
  const home = square();
  const opts = { enabled: true, tolerance: 150, grid: 50 };
  assert.equal(snapPoint(home, { x: 60, y: 40 }, opts).kind, 'node');
  assert.equal(snapPoint(home, { x: 2050, y: 30 }, opts).kind, 'midpoint');
  const onWall = snapPoint(home, { x: 1234, y: 80 }, opts);
  assert.equal(onWall.kind, 'wall');
  assert.deepEqual(onWall.point, { x: 1230, y: 0 });
  const polar = snapPoint(emptyHome(), { x: 1000, y: 40 }, { ...opts, from: { x: 0, y: 0 } });
  assert.equal(polar.kind, 'angle');
  assert.equal(polar.point.y, 0);
  assert.deepEqual(snapPoint(emptyHome(), { x: 1012, y: 2337 }, opts), { point: { x: 1000, y: 2350 }, kind: 'grid' });
  assert.equal(snapPoint(home, { x: 61, y: 40 }, { ...opts, enabled: false }).kind, 'free');
});

test('two-bedroom fixture yields expected rooms and clear areas', () => {
  const newId = ids();
  // 10 m × 6 m shell, 200 mm exterior walls.
  let home = polyline(emptyHome(), [{ x: 0, y: 0 }, { x: 10000, y: 0 }, { x: 10000, y: 6000 }, { x: 0, y: 6000 }], EXT, newId);
  // Vertical partitions at x=4000 and x=7000 (100 mm interior walls).
  for (const x of [4000, 7000]) home = addWall(home, { point: { x, y: 0 }, wallId: 'x' }, { point: { x, y: 6000 }, wallId: 'x' }, INT, newId).home;
  const rooms = detectRooms(home);
  assert.equal(rooms.length, 3);
  const areas = rooms.map(room => room.areaM2).sort((a, b) => a - b);
  // Clear widths: 4000-100-50=3850, 3000-50-50=2900, 3000-50-100=2850; depth 6000-200=5800.
  assert.deepEqual(areas, [16.53, 16.82, 22.33]);
  for (const room of rooms) assert.ok(signedArea(room.face) > 0);
  // Names persist through roomMeta.
  const renamed = { ...home, roomMeta: { [rooms[0].key]: { name: 'Living room' } } };
  assert.equal(detectRooms(renamed).find(room => room.key === rooms[0].key).name, 'Living room');
  // A dangling wall doesn't create rooms.
  assert.equal(detectRooms(polyline(emptyHome(), [{ x: 0, y: 0 }, { x: 3000, y: 0 }, { x: 3000, y: 3000 }], EXT, ids(), false)).length, 0);
});

test('mesh plan cuts openings out of walls and trims to the cut-away height', () => {
  let home = square();
  const wall = walls(home)[0];
  home = { ...home, elements: { ...home.elements,
    d: { id: 'd', kind: 'door', parentId: wall.id, offset: 1000, width: 900, height: 2100, depth: 200, subtype: 'swing', hinge: 'left', swing: 'left' },
    w: { id: 'w', kind: 'window', parentId: wall.id, offset: 3000, width: 1000, height: 1200, depth: 200, sill: 900, subtype: 'casement' } } };
  const rooms = detectRooms(home);
  const parts = meshPlan(home, rooms).filter(p => p.elementId === wall.id);
  // solid, above door, solid between, below window, above window, solid end = 6 prisms
  assert.equal(parts.length, 6);
  assert.ok(parts.every(p => p.type === 'prism' && p.material === 'wall'));
  const cut = meshPlan(home, rooms, { cut: 1200 }).filter(p => p.elementId === wall.id);
  assert.ok(cut.every(p => p.z1 <= 1200));
  assert.equal(meshPlan(home, rooms).filter(p => p.elementId.startsWith('room:')).length, 1);
  assert.ok(meshPlan(home, rooms).some(p => p.elementId === 'd' && p.material === 'door'));
});

test('walk collision stops at walls but passes through doorways', () => {
  let home = square();
  const wall = walls(home)[0];
  home = { ...home, elements: { ...home.elements, d: { id: 'd', kind: 'door', parentId: wall.id, offset: 2000, width: 900, height: 2100, depth: 200, subtype: 'swing', hinge: 'left', swing: 'left' } } };
  const solids = obstacles(home);
  const blocked = resolveMove({ x: 1000, y: 600 }, { x: 0, y: -800 }, solids);
  assert.ok(blocked.y >= 100 + 220 - 1, `walked into wall: ${blocked.y}`);
  const through = resolveMove({ x: 2000, y: 600 }, { x: 0, y: -800 }, solids);
  assert.equal(through.y, -200);
});

test('generic history skips duplicates and supports undo/redo', () => {
  const key = value => JSON.stringify(value);
  let history = historyOf({ n: 1 });
  history = pushHistory(history, { n: 1 }, key);
  assert.equal(history.past.length, 0);
  history = pushHistory(history, { n: 2 }, key);
  assert.deepEqual(undoHistory(history).present, { n: 1 });
  assert.deepEqual(redoHistory(undoHistory(history)).present, { n: 2 });
});

test('doors and casements are built closed and open towards the right side', () => {
  let home = square();
  const wall = walls(home)[0]; // (0,0) → (4000,0); the room lies on its +y (left) side
  home = { ...home, elements: { ...home.elements,
    d: { id: 'd', kind: 'door', parentId: wall.id, offset: 1000, width: 900, height: 2100, depth: 200, subtype: 'swing', hinge: 'left', swing: 'left' },
    w: { id: 'w', kind: 'window', parentId: wall.id, offset: 3000, width: 1200, height: 1200, depth: 200, sill: 900, subtype: 'casement' },
    s: { id: 's', kind: 'window', parentId: walls(home)[2].id, offset: 2000, width: 1500, height: 1200, depth: 200, sill: 900, subtype: 'sliding' } } };
  const parts = meshPlan(home, detectRooms(home));
  // Open pose: rotate the closed centre about the pivot by the motion angle.
  const opened = p => { const { pivot, angle } = p.motion, dx = p.center.x - pivot.x, dy = p.center.y - pivot.y; return { x: pivot.x + dx * Math.cos(angle) - dy * Math.sin(angle), y: pivot.y + dx * Math.sin(angle) + dy * Math.cos(angle) }; };
  const leaf = parts.find(p => p.elementId === 'd' && p.material === 'door');
  assert.equal(leaf.motion.kind, 'swing');
  assert.ok(Math.abs(leaf.center.y - leaf.motion.pivot.y) < 1, 'leaf is closed in the wall plane');
  assert.ok(opened(leaf).y > 300, 'door swings into the room (+y)');
  const sashes = parts.filter(p => p.elementId === 'w' && p.material === 'glass');
  assert.equal(sashes.length, 2);
  for (const sash of sashes) assert.ok(opened(sash).y < -200, 'casement opens outward (−y)');
  const sliding = parts.filter(p => p.elementId === 's' && p.material === 'glass');
  assert.deepEqual(sliding.map(p => p.motion?.kind ?? 'fixed').sort(), ['fixed', 'slide']);
});
