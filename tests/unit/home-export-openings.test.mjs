import assert from 'node:assert/strict';
import test from 'node:test';
import { readDae } from '../read-3d-files.ts';
import { toCollada, toScene } from '../../src/lib/furniture/model-export.ts';
import { buildHomeModel } from '../../src/lib/home/export-model.ts';
import { openingModel } from '../../src/lib/home/export-openings.ts';
import { homeData } from '../../src/lib/home/model.ts';
import { detectRooms } from '../../src/lib/home/rooms.ts';

const IN = 25.4, near = (a, b, limit = 0.01) => assert.ok(Math.abs(a - b) <= limit, `${a} is not ${b}`);
const box = corners => [0, 1, 2].map(i => [Math.min(...corners.map(c => c[i])), Math.max(...corners.map(c => c[i]))]);
const same = (a, b, limit = 0.01) => a.forEach((side, i) => side.forEach((v, k) => near(v, b[i][k], limit)));

/** Volume in mm3; fails when the solid is open or a face looks inward. */
function solid(facets) {
  // Not a round number, because half a step would round up or down by chance.
  const sides = new Map(), key = p => p.map(v => Math.round(v * 19.37)).join(); let volume = 0;
  for (const { corners: [a, b, c], normal } of facets) {
    const u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    volume += (a[0] * n[0] + a[1] * n[1] + a[2] * n[2]) / 6; assert.ok(n.reduce((sum, v, i) => sum + v * normal[i], 0) > 0, 'a face looks inward');
    for (const [p, q] of [[a, b], [b, c], [c, a]]) { const there = `${key(p)}>${key(q)}`, back = `${key(q)}>${key(p)}`; if (sides.get(back)) sides.set(back, sides.get(back) - 1); else sides.set(there, (sides.get(there) ?? 0) + 1); }
  }
  assert.equal([...sides.values()].reduce((n, v) => n + v, 0), 0, 'the solid is open');
  return volume;
}

/** One room, 5 x 4 m, turned by `turn` degrees, with the opening in its first wall. The room lies on the left side of the wall. */
function room(opening, thickness = 127, turn = 0) {
  const a = turn * Math.PI / 180, at = (x, y) => ({ x: x * Math.cos(a) - y * Math.sin(a), y: x * Math.sin(a) + y * Math.cos(a) }), wall = (id, startNode, endNode) => ({ id, kind: 'wall', startNode, endNode, thickness, height: 2895.6, baseOffset: 0, role: 'exterior' });
  const home = homeData({ level: { height: 2895.6, slabThickness: 152.4 }, roomMeta: {}, nodes: { a: at(0, 0), b: at(5000, 0), c: at(5000, 4000), d: at(0, 4000) }, elements: { w1: wall('w1', 'a', 'b'), w2: wall('w2', 'b', 'c'), w3: wall('w3', 'c', 'd'), w4: wall('w4', 'd', 'a'), o: { id: 'o', parentId: 'w1', offset: 2500, depth: 40, ...opening } } });
  const rooms = detectRooms(home); assert.equal(rooms.length, 1);
  return { home, model: openingModel(home, home.elements.w1, home.elements.o, rooms) };
}
const door = { kind: 'door', width: 41 * IN, height: 84 * IN, subtype: 'swing', hinge: 'left', swing: 'left' }, window = { kind: 'window', width: 60 * IN, height: 60 * IN, sill: 24 * IN, subtype: 'sliding' };
const cornersOf = parts => parts.flatMap(p => p.facets.flatMap(f => f.corners)), named = (model, name, inside) => model.parts.filter(p => p.name === name && p.inside === inside);

test('every kind of door and window fills its opening exactly, and every part is a closed solid', () => {
  for (const thickness of [75, 127, 250]) for (const opening of [door, { ...door, hinge: 'right', swing: 'right' }, { ...door, subtype: 'double-swing', width: 1200 }, { ...door, subtype: 'sliding', width: 1800 }, { ...door, width: 300, height: 300 }, { ...door, width: 943.0766000000001 },
    window, { ...window, subtype: 'casement' }, { ...window, subtype: 'casement', width: 600 }, { ...window, subtype: 'fixed', height: 600 }, { ...window, subtype: 'vent', width: 600, height: 400 }, { ...window, width: 150, height: 100 }]) {
    const { home, model } = room(opening, thickness), { width, height } = home.elements.o, swings = opening.kind === 'door' && opening.subtype !== 'sliding';
    for (const part of model.parts) assert.ok(solid(part.facets) > 0);
    same(box(cornersOf(model.parts.filter(p => p.name !== 'Handle'))), [[0, width], [0, height], [0, Math.min(thickness, (swings ? 5 : 3) * IN)]]);
  }
  assert.equal(room({ ...door, subtype: 'open' }).model, null);
});

test('a door has the sizes of the designer\'s own door', () => {
  const { model } = room(door), [frame] = named(model, 'Frame'), [leaf] = named(model, 'Leaf', 'Leaf'), handles = named(model, 'Handle', 'Leaf');
  // Hers: 41 x 84 in, frame 5 in deep and 2.93 in wide, leaf 35.14 x 81 x 2 in with raised panels.
  const [u, h, v] = box(cornersOf([leaf])).map(side => side.map(n => n / IN)); near(u[0], 2.93, 0.01); near(u[1] - u[0], 35.14, 0.01); near(h[1], 81); near(v[1] - v[0], 2); near(solid(frame.facets) / IN ** 3, (41 * 84 - 35.142857 * 81) * 5, 0.1);
  assert.equal(new Set(leaf.facets.filter(f => f.normal[2] === 1).map(f => f.corners[0][2].toFixed(2))).size, 2, 'the panels stand out of the leaf');
  // It opens to the left side of the wall, so it stands at that face. The lock is on the other side than the hinge.
  near(v[1], 5); assert.equal(handles.length, 2); assert.ok(handles.every(p => box(cornersOf([p]))[0][0] > 600));
  const other = room({ ...door, hinge: 'right', swing: 'right' }).model; near(box(cornersOf(named(other, 'Leaf', 'Leaf')))[2][0], 0); assert.ok(named(other, 'Handle', 'Leaf').every(p => box(cornersOf([p]))[0][1] < 400));
});

test('each sash has its own frame and glass, and sliding sashes stand behind each other', () => {
  const { model } = room(window), sash = n => box(cornersOf(model.parts.filter(p => p.inside === `Sash ${n}`))), glass = box(cornersOf(named(model, 'Glass', 'Sash 1')));
  assert.deepEqual(model.parts.map(p => [p.inside, p.name]), [[undefined, 'Frame'], ['Sash 1', 'Frame'], ['Sash 1', 'Glass'], ['Sash 2', 'Frame'], ['Sash 2', 'Glass']]);
  // Hers: 60 x 60 in, frame 2 in wide and 3 in deep, sashes 28 in wide and 1.5 in deep, glass 24 in wide and 0.25 in thick.
  near((sash(1)[0][1] - sash(1)[0][0]) / IN, 28); near((sash(1)[2][1] - sash(1)[2][0]) / IN, 1.5); near((glass[0][1] - glass[0][0]) / IN, 24); near((glass[2][1] - glass[2][0]) / IN, 0.25);
  near(sash(1)[0][1], sash(2)[0][0]); assert.ok(sash(1)[2][0] >= sash(2)[2][1] - 0.01 || sash(2)[2][0] >= sash(1)[2][1] - 0.01);
  const pair = room({ ...window, subtype: 'casement' }).model.parts.filter(p => p.inside && p.name === 'Frame').map(p => box(cornersOf([p]))[2]); assert.deepEqual(pair[0], pair[1]);
});

test('a window stands at the outer face, and the parts reach the file at the right place in a turned wall', () => {
  for (const turn of [0, 30, 90, 200]) {
    const { home } = room(window, 250, turn), model = buildHomeModel(home, { items: [], compatibility: [] }, { name: 'x' }), dae = toCollada(model), own = readDae(dae).parts.filter(p => p.groups[0] === 'Doors and windows'), a = -turn * Math.PI / 180, [ox, , oz] = model.origin;
    // Turn the corners back: along the wall, height, across. The outer face is at -125.
    const back = own.flatMap(p => p.corners).map(([x, y, z]) => [(x + ox) * Math.cos(a) - (z + oz) * Math.sin(a), y, (x + ox) * Math.sin(a) + (z + oz) * Math.cos(a)]);
    same(box(back), [[2500 - 30 * IN, 2500 + 30 * IN], [24 * IN, 84 * IN], [-125, -125 + 3 * IN]], 0.05);
    // The window is one group with its own axes, so its box in SketchUp follows the wall.
    assert.equal(new Set(own.map(p => p.groups[1])).size, 1); assert.equal(model.places.size, 1);
    const group = dae.match(/<node id="group-\d+" name="Sliding window"[^>]*><matrix sid="transform">([^<]*)</); assert.ok(group, 'the group has a place'); near(group[1].split(' ').map(Number)[11], 24 * IN);
    const { root, dispose } = toScene(model); root.updateMatrixWorld(true); dispose(); let panes = 0; root.traverse(o => { if (o.name === 'Glass') panes++; }); assert.equal(panes, 2);
  }
});

test('openings can be left empty for the designer\'s own doors and windows', () => {
  const { home } = room(window), parts = options => buildHomeModel(home, { items: [], compatibility: [] }, { name: 'x', ...options }).parts, empty = parts({ emptyOpenings: true }), full = parts({});
  assert.ok(full.some(p => p.groups[0] === 'Doors and windows')); assert.ok(!empty.some(p => p.groups[0] === 'Doors and windows'));
  // The hole and the lines on the floor stay.
  const wall = list => list.find(p => p.groups[0] === 'Walls').positions; assert.deepEqual(wall(empty), wall(full)); assert.ok(empty.some(p => p.name === 'Door and window lines'));
});
