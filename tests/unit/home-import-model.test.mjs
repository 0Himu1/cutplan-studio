import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { DOOR_DEFAULTS, DOOR_LABELS, elementLabel, emptyHome, homeData, parseHomes } from '../../src/lib/home/model.ts';
import { addWall, columnOutline, fitHosted, moveNode, signedArea, updateElement, walls } from '../../src/lib/home/geometry.ts';
import { detectRooms } from '../../src/lib/home/rooms.ts';
import { meshPlan } from '../../src/lib/home/mesh-plan.ts';
import { layoutWarnings } from '../../src/lib/home/clearances.ts';
import { catalogItem } from '../../src/lib/home/catalog.ts';
import { newFurniture } from '../../src/lib/home/placement.ts';
import { obstacles, resolveMove } from '../../src/lib/home/walk.ts';

const saved = JSON.parse(readFileSync(new URL('../fixtures/home-saved-2026-12.json', import.meta.url), 'utf8'));
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
let factory = 0;
const ids = () => { const prefix = `m${++factory}-`; let n = 0; return () => `${prefix}${++n}`; };
const wallProps = (thickness = 200) => ({ thickness, height: 2800, role: 'exterior' });
/** Separate walls that share no corner unless their ends are the same point: [x0, y0, x1, y1, thickness]. */
function build(segments, columns = []) {
  const id = ids();
  let home = emptyHome();
  for (const [x0, y0, x1, y1, t] of segments) home = addWall(home, { point: { x: x0, y: y0 } }, { point: { x: x1, y: y1 } }, wallProps(t), id).home;
  columns.forEach(([x, y, width, depth, extra], i) => { home.elements[`col${i}`] = { id: `col${i}`, kind: 'column', x, y, rotation: 0, width, depth, height: 2800, shape: 'rect', ...extra }; });
  return home;
}
const withDoor = (home, wall, extra) => ({ ...home, elements: { ...home.elements, d: { id: 'd', kind: 'door', parentId: wall.id, offset: 2000, width: 900, height: 2100, depth: 200, subtype: 'open', hinge: 'left', swing: 'left', ...extra } } });
const square = () => build([[0, 0, 4000, 0], [4000, 0, 4000, 4000], [4000, 4000, 0, 4000], [0, 4000, 0, 0]]);
const areas = home => detectRooms(home).map(room => room.areaM2);

// ---------- old homes ----------
test('a home saved before imports loads, finds rooms and builds 3D exactly as before', () => {
  const state = parseHomes(JSON.stringify(saved.envelope));
  assert.equal(state.status, 'ready');
  assert.deepEqual(state.homes, saved.envelope.homes);
  const home = state.homes[0], rooms = detectRooms(home);
  assert.deepEqual(rooms.map(r => [r.name, r.floor, r.areaM2]), saved.expected.rooms);
  assert.equal(hash(rooms), saved.expected.roomsHash);
  assert.equal(hash(meshPlan(home, rooms)), saved.expected.meshHash);
  assert.equal(hash(meshPlan(home, rooms, { cut: 1200 })), saved.expected.cutHash);
});

// ---------- opening without a door ----------
test('an opening without a door saves, has its own name and draws no door parts', () => {
  const base = square(), home = withDoor(base, walls(base)[0]);
  assert.ok(homeData(home), 'the strict parser accepts it');
  assert.equal(homeData(home).elements.d.subtype, 'open');
  assert.ok(DOOR_LABELS.open && DOOR_DEFAULTS.open);
  assert.match(elementLabel(home.elements.d), /opening/i);
  const parts = meshPlan(home, detectRooms(home));
  assert.equal(parts.filter(p => p.elementId === 'd').length, 0, 'no frame, leaf or glass');
  assert.equal(parts.filter(p => p.elementId === walls(base)[0].id).length, 3, 'two sides and the wall above');
});

test('an opening without a door can be walked through and never counts as a door swing', () => {
  const base = square(), home = withDoor(base, walls(base)[0]);
  assert.equal(resolveMove({ x: 2000, y: 600 }, { x: 0, y: -800 }, obstacles(home)).y, -200);
  const blocked = subtype => {
    const plan = withDoor(base, walls(base)[0], { subtype });
    const f = { ...newFurniture(plan, catalogItem('plant'), 'p', { x: 2000, y: 500 }) };
    return layoutWarnings({ ...plan, elements: { ...plan.elements, p: f } }).some(w => /door opening/.test(w.message));
  };
  assert.equal(blocked('swing'), true, 'the test item does block a real door');
  assert.equal(blocked('open'), false);
});

// ---------- openings at wall ends ----------
test('an opening may fill the wall up to either end, and keeps that place', () => {
  const home = build([[0, 0, 3000, 0]]), wall = walls(home)[0];
  assert.equal(fitHosted(home, wall.id, 1500, 3000, { kind: 'window' }), 1500, 'full width');
  assert.equal(fitHosted(home, wall.id, 450, 900, { kind: 'door' }), 450, 'flush at the start');
  assert.equal(fitHosted(home, wall.id, 2550, 900, { kind: 'door' }), 2550, 'flush at the end');
  assert.equal(fitHosted(home, wall.id, 1500, 3001, { kind: 'window' }), null, 'wider than the wall');
  const flush = withDoor(home, wall, { offset: 450 });
  assert.equal(updateElement(flush, flush.elements.d).elements.d.offset, 450);
  assert.equal(moveNode(flush, wall.endNode, { x: 3500, y: 0 }).elements.d.offset, 450, 'other edits do not push it');
});

test('hand placement outside the wall still leaves 50 mm', () => {
  const home = build([[0, 0, 3000, 0]]), wall = walls(home)[0];
  assert.equal(fitHosted(home, wall.id, 0, 900, { kind: 'door' }), 500);
  assert.equal(fitHosted(home, wall.id, 9999, 900, { kind: 'door' }), 2500);
});

test('an opening at a wall end leaves no empty solids in 3D', () => {
  const base = build([[0, 0, 3000, 0]]), home = withDoor(base, walls(base)[0], { offset: 450 });
  const parts = meshPlan(home, []);
  assert.equal(parts.length, 2, 'the wall after it and the wall above it');
  for (const p of parts) assert.ok(Math.abs(signedArea(p.polygon)) > 100);
});

// ---------- columns close rooms ----------
// Outer faces: 0..4200 by 0..3200. Walls are 200 thick, so the clear size is 3800 x 2800 = 10.64 m2.
const closedArea = 10.64;
test('walls that stop at the faces of corner columns close the room', () => {
  const home = build([[400, 100, 3800, 100], [4100, 400, 4100, 2800], [3800, 3100, 400, 3100], [100, 2800, 100, 400]],
    [[200, 200, 400, 400], [4000, 200, 400, 400], [4000, 3000, 400, 400], [200, 3000, 400, 400]]);
  assert.deepEqual(areas(home), [closedArea]);
  assert.equal(detectRooms(home)[0].wallIds.length, 4);
});

test('one corner column, with the other corners drawn normally, closes the room', () => {
  const home = build([[400, 100, 4100, 100], [4100, 100, 4100, 3100], [4100, 3100, 100, 3100], [100, 3100, 100, 400]], [[200, 200, 400, 400]]);
  assert.deepEqual(areas(home), [closedArea]);
  assert.deepEqual(areas({ ...home, elements: Object.fromEntries(Object.entries(home.elements).filter(([id]) => id !== 'col0')) }), [], 'without the column it is open');
});

test('a column in the middle of a wall joins both halves', () => {
  const home = build([[100, 100, 1800, 100], [2200, 100, 4100, 100], [4100, 100, 4100, 3100], [4100, 3100, 100, 3100], [100, 3100, 100, 100]], [[2000, 200, 400, 400]]);
  assert.deepEqual(areas(home), [closedArea]);
});

test('halves on different faces of a column still close the room', () => {
  const home = build([[100, 100, 1800, 100], [2200, 300, 4100, 300], [4100, 300, 4100, 3100], [4100, 3100, 100, 3100], [100, 3100, 100, 100]], [[2000, 200, 400, 400]]);
  // The right half (from the column centre, 2000) is 200 mm less deep.
  assert.deepEqual(areas(home), [10.24]);
});

test('a partition that stops at a column on a through wall divides the room', () => {
  const home = build([[100, 100, 4100, 100], [4100, 100, 4100, 3100], [4100, 3100, 100, 3100], [100, 3100, 100, 100], [2100, 400, 2100, 3100, 100]], [[2100, 200, 400, 400]]);
  assert.deepEqual(areas(home), [5.18, 5.18]); // (3800 - 100) / 2 x 2800
});

test('a turned column and a round column join walls too', () => {
  for (const extra of [{ rotation: 90 }, { rotation: 45 }, { shape: 'round' }]) {
    const home = build([[300, 100, 4100, 100], [4100, 100, 4100, 3100], [4100, 3100, 100, 3100], [100, 3100, 100, 300]], [[200, 200, 400, 400, extra]]);
    assert.deepEqual(areas(home), [closedArea], JSON.stringify(extra));
  }
});

test('a column that touches nothing, or one loose wall, makes no room', () => {
  assert.deepEqual(areas(build([[400, 100, 3000, 100]], [[200, 200, 400, 400], [6000, 6000, 400, 400]])), []);
  // 60 mm away from the column is a gap, not a join.
  assert.deepEqual(areas(build([[460, 100, 4100, 100], [4100, 100, 4100, 3100], [4100, 3100, 100, 3100], [100, 3100, 100, 460]], [[200, 200, 400, 400]])), []);
});

// ---------- no stripes ----------
/** Area shared by a prism footprint and a convex column outline. */
function shared(polygon, column) {
  let points = polygon;
  const clip = signedArea(column) > 0 ? column : [...column].reverse();
  for (let i = 0; i < clip.length && points.length; i++) {
    const a = clip[i], b = clip[(i + 1) % clip.length], side = p => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
    points = points.flatMap((p, j) => { const q = points[(j + 1) % points.length], sp = side(p), sq = side(q); const t = sp / (sp - sq); return [...(sp >= 0 ? [p] : []), ...((sp >= 0) !== (sq >= 0) ? [{ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t }] : [])]; });
  }
  return points.length < 3 ? 0 : Math.abs(signedArea(points));
}
const footprint = parts => parts.reduce((sum, p) => sum + Math.abs(signedArea(p.polygon)), 0);

test('walls never fill the same space as a column, with or without the cut-away', () => {
  const home = build([[100, 100, 4100, 100], [4100, 100, 4100, 3100], [4100, 3100, 100, 3100], [100, 3100, 100, 100]],
    [[200, 200, 400, 400], [2000, 200, 400, 400], [4100, 1500, 200, 600], [2000, 3100, 300, 500, { rotation: 30 }]]);
  for (const options of [{}, { cut: 1200 }]) {
    const solids = meshPlan(home, detectRooms(home), options).filter(p => p.material === 'wall');
    for (const column of Object.values(home.elements).filter(e => e.kind === 'column')) for (const solid of solids)
      assert.ok(shared(solid.polygon, columnOutline(column)) < 1, `${solid.elementId} overlaps ${column.id}`);
  }
});

test('cutting a column out of a wall removes only the shared area', () => {
  const plain = build([[0, 0, 4000, 0]]), home = build([[0, 0, 4000, 0]], [[2000, 0, 400, 100]]);
  assert.ok(Math.abs(footprint(meshPlan(plain, [])) - 800_000) < 1);
  assert.ok(Math.abs(footprint(meshPlan(home, []).filter(p => p.material === 'wall')) - 760_000) < 1);
});

test('a wall higher than its column stays solid above the column', () => {
  const home = build([[0, 0, 4000, 0]], [[2000, 0, 400, 400, { height: 2000 }]]);
  const above = meshPlan(home, []).filter(p => p.material === 'wall' && p.z1 === 2800 && p.z0 === 2000);
  assert.ok(Math.abs(footprint(above) - 800_000) < 1);
});
