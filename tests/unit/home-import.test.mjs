import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { read360 } from '../../src/lib/home/import/read-360.ts';
import { readLayout } from '../../src/lib/home/import/read-layout.ts';
import { readPdfPlan } from '../../src/lib/home/import/read-pdf.ts';
import { readPlanFile } from '../../src/lib/home/import/read-file.ts';
import { buildHome } from '../../src/lib/home/import/build-home.ts';
import { checkHome, TOLERANCE_MM } from '../../src/lib/home/import/check-home.ts';
import { homeData } from '../../src/lib/home/model.ts';
import { detectRooms } from '../../src/lib/home/rooms.ts';
import { deleteElements, furnitureToPlan, sub, wallDir, perp, pointAlong } from '../../src/lib/home/geometry.ts';
import { meshPlan } from '../../src/lib/home/mesh-plan.ts';
import { buildKitchen } from '../../src/lib/home/kitchen-parts.ts';

const file = name => readFileSync(new URL(`../fixtures/${name}`, import.meta.url));
const sample = () => JSON.parse(file('sample-flat-import.json').toString());
const SFT = 0.09290304;
const ids = () => { let n = 0; return () => `e${++n}`; };
const run = (raw, options) => { const draft = read360(raw), built = buildHome(draft, ids(), options); return { draft, ...built, report: checkHome(draft, built) }; };
const of = (home, kind) => Object.values(home.elements).filter(e => e.kind === kind);
const near = (a, b, tolerance = 0.01) => assert.ok(Math.abs(a - b) <= tolerance, `${a} is not ${b}`);
/** A small plan; boxes in inches, y up, like the real files. */
const plan = (parts = {}) => ({ format: '360-plan', version: 1, units: 'in', yAxis: 'up', name: 'Test', walls: [], columns: [], windows: [], openings: [], rooms: [], furniture: [], ...parts });
const box = (id, ...b) => ({ id, box: b });
/** A 120 x 100 inch room, walls 5 thick, lying walls running through the corners. */
const room = (extra = {}) => plan({ walls: [box('B', 0, 0, 120, 5), box('T', 0, 95, 120, 100), box('L', 0, 5, 5, 95), box('R', 115, 5, 120, 95)], rooms: [{ name: 'A', open: false, boxes: [[5, 5, 115, 95]] }], ...extra });

test('inches become millimetres and y turns over, on a plan that is not symmetric', () => {
  const draft = read360(plan({ walls: [box('W', 10, 20, 100, 25)], columns: [box('C', 0, 60, 12, 80)] }));
  assert.deepEqual([draft.columns[0].box.x0, draft.columns[0].box.y0, draft.columns[0].box.x1, draft.columns[0].box.y1].map(v => +v.toFixed(4)), [0, 0, 304.8, 508]);
  near(draft.walls[0].box.y0, (80 - 25) * 25.4); near(draft.walls[0].box.y1, (80 - 20) * 25.4); near(draft.walls[0].box.x0, 254);
});

test('sample flat: everything is found and nothing is off by more than the tolerance', () => {
  const { home, report } = run(sample());
  assert.deepEqual(report.counts, {
    walls: { found: 17, built: 17 }, columns: { found: 5, built: 5 }, windows: { found: 4, built: 4 }, openings: { found: 5, built: 5 },
    parapets: { found: 0, built: 0 }, beams: { found: 1, built: 1 }, rooms: { found: 4, built: 4 }, furniture: { found: 12, built: 12 }, marks: { found: 0, built: 0 },
  });
  assert.ok(report.largestError <= 0.01, `largest error ${report.largestError}`);
  assert.equal(of(home, 'column').length, 5); assert.equal(of(home, 'window').length, 4);
  const kinds = of(home, 'door').map(d => d.subtype).sort();
  assert.deepEqual(kinds, ['open', 'sliding', 'swing', 'swing', 'swing']);
  // The Living area is not tested: the sample's own number and its walls disagree (docs/design/home-import.md).
  const areas = Object.fromEntries(detectRooms(home).map(r => [r.name, r.areaM2 / SFT]));
  for (const [name, sft] of [['KITCHEN', 121.5], ['BATH', 68.1], ['BED', 136.1]]) assert.ok(Math.abs(areas[name] - sft) / sft < 0.01, `${name} ${areas[name]}`);
  assert.equal(detectRooms(home).length, 4); assert.ok(areas.LIVING);
});

test('the finished home passes the strict parser unchanged', () => {
  const { home } = run(sample());
  assert.deepEqual(homeData(JSON.parse(JSON.stringify(home))), home);
});

test('a room closes with walls that step, change thickness, or meet a corner in three ways', () => {
  const cases = {
    'lying walls own the corners': room().walls,
    'upright walls own the corners': [box('B', 5, 0, 115, 5), box('T', 5, 95, 115, 100), box('L', 0, 0, 5, 100), box('R', 115, 0, 120, 100)],
    'a step in the bottom wall': [box('B1', 0, 0, 60, 5), box('B2', 60, 2, 120, 7), box('T', 0, 95, 120, 100), box('L', 0, 5, 5, 95), box('R', 115, 7, 120, 95)],
    'a thickness change on one face': [box('B1', 0, 0, 60, 5), box('B2', 60, 0, 120, 10), box('T', 0, 95, 120, 100), box('L', 0, 5, 5, 95), box('R', 115, 10, 120, 95)],
    'a thickness change about the centre': [box('B1', 0, 2, 60, 7), box('B2', 60, 0, 120, 9), box('T', 0, 95, 120, 100), box('L', 0, 7, 5, 95), box('R', 115, 9, 120, 95)],
    'overlapping corner boxes': [box('B', 0, 0, 120, 5), box('T', 0, 95, 120, 100), box('L', 0, 0, 5, 100), box('R', 115, 0, 120, 100)],
    'a corner only half covered': [box('B', 3, 0, 120, 5), box('T', 0, 95, 120, 100), box('L', 0, 5, 5, 95), box('R', 115, 5, 120, 95)],
  };
  for (const [name, walls] of Object.entries(cases)) {
    const { home, report } = run(room({ walls }));
    assert.equal(detectRooms(home).length, 1, `${name}: rooms`);
    assert.ok(report.largestError <= 0.02, `${name}: ${report.largestError}`);
    assert.equal(report.counts.walls.built, walls.length, name);
  }
});

test('columns in a row and walls that touch side by side close a room, and its floor stops at their faces', () => {
  const sft = home => detectRooms(home).map(r => r.areaM2 / SFT * 144);
  const cases = [
    // The left side is only columns; one is long like a wall.
    ['columns in a row', { walls: [box('B', 10, 0, 120, 5), box('T', 10, 95, 120, 100), box('R', 115, 5, 120, 95)], columns: [box('C1', 0, 0, 10, 60), box('C2', 0, 60, 10, 100)] }, 105 * 90],
    ['a wide column across the wall', { walls: [box('B', 0, 0, 120, 5), box('T', 0, 95, 10, 100), box('T2', 110, 95, 120, 100), box('L', 0, 5, 5, 95), box('R', 115, 5, 120, 95)], columns: [box('C', 10, 95, 110, 107)] }, 110 * 90],
    ['pieces that meet only at a corner point', { walls: [box('B', 0, 0, 120, 5), box('T', 0, 95, 115, 100), box('L', 0, 5, 5, 95), box('R', 115, 5, 120, 95)] }, 110 * 90],
    ['corner column', { walls: [box('B', 12, 0, 120, 5), box('T', 0, 95, 120, 100), box('L', 0, 12, 5, 95), box('R', 115, 5, 120, 95)], columns: [box('C', 0, 0, 12, 12)] }, 110 * 90 - 49],
    ['walls side by side', { walls: [box('B', 0, 0, 120, 5), box('T', 0, 95, 120, 100), box('L', 0, 5, 5, 95), box('R1', 115, 5, 120, 60), box('R2', 120, 50, 125, 95), box('T2', 120, 95, 125, 100)] }, 110 * 45 + 115 * 35 + 110 * 10],
  ];
  for (const [name, parts, area] of cases) {
    const { home, report } = run(room({ rooms: [], ...parts }));
    assert.equal(detectRooms(home).length, 1, name); assert.ok(report.largestError <= 0.02, `${name} ${report.largestError}`);
    assert.ok(Math.abs(sft(home)[0] - area) < 40, `${name}: ${sft(home)[0]} square inches, not ${area}`);
    assert.deepEqual(homeData(JSON.parse(JSON.stringify(home))), home, name);
    assert.ok(homeData(deleteElements(home, [of(home, 'wall')[0].id])), `${name}: still saves after deleting a wall`);
  }
});

test('T-junctions and crossings, also with stems that do not line up', () => {
  for (const [name, stems, rooms] of [
    ['T', [box('S', 50, 5, 55, 95)], 2],
    ['cross', [box('S', 50, 5, 55, 95), box('X1', 5, 48, 50, 52), box('X2', 55, 48, 115, 52)], 4],
    ['cross with offset arms', [box('S', 50, 5, 55, 95), box('X1', 5, 48, 50, 52), box('X2', 55, 50, 115, 56)], 4],
    ['cross drawn as overlapping walls', [box('S', 50, 5, 55, 95), box('X', 5, 48, 115, 52)], 4],
  ]) {
    const { home, report } = run(room({ walls: [...room().walls, ...stems], rooms: [] }));
    assert.equal(detectRooms(home).length, rooms, name);
    assert.ok(report.largestError <= 0.02, `${name}: ${report.largestError}`);
  }
});

test('an opening keeps its place at the end of a wall, between columns and beside a crossing wall', () => {
  const { home, report } = run(plan({
    walls: [box('T', 0, 95, 120, 100), box('L', 0, 12, 5, 95), box('R', 115, 12, 120, 95), box('S', 60, 12, 65, 40), box('S2', 60, 70, 65, 95)],
    columns: [box('C1', 0, 0, 12, 12), box('C2', 108, 0, 120, 12), box('C3', 58, 0, 70, 12)],
    windows: [box('W1', 12, 0, 58, 5), box('W2', 70, 0, 108, 5)],
    openings: [{ id: 'D', box: [60, 40, 65, 70], kind: 'open', hinge: null, swing: null, use: 'Way' }],
  }));
  assert.ok(report.largestError <= 0.02, `${report.largestError}`);
  assert.equal(report.counts.windows.built, 2); assert.equal(report.counts.openings.built, 1);
  assert.equal(detectRooms(home).length, 2);
});

test('doors keep hinge side and swing side on lying and upright walls', () => {
  const lying = { walls: [box('A', 0, 0, 40, 5), box('B', 76, 0, 120, 5)], box: [40, 0, 76, 5], hinges: { left: [40, 2.5], right: [76, 2.5] }, swings: { up: [0, 1], down: [0, -1] } };
  const upright = { walls: [box('A', 0, 0, 5, 40), box('B', 0, 76, 5, 120)], box: [0, 40, 5, 76], hinges: { top: [2.5, 76], bottom: [2.5, 40] }, swings: { left: [-1, 0], right: [1, 0] } };
  for (const wall of [lying, upright]) for (const [hinge, at] of Object.entries(wall.hinges)) for (const [swing, dir] of Object.entries(wall.swings)) {
    const { home, draft } = run(plan({ walls: wall.walls, openings: [{ id: 'D', box: wall.box, kind: 'swing', hinge, swing }] }));
    const door = of(home, 'door')[0], host = home.elements[door.parentId], d = wallDir(home, host);
    const jamb = pointAlong(home, host, door.offset + (door.hinge === 'left' ? -1 : 1) * door.width / 2);
    near(jamb.x, at[0] * 25.4, 0.05); near(jamb.y, draft.height - at[1] * 25.4, 0.05);
    const side = perp(d), sign = door.swing === 'left' ? 1 : -1;
    near(side.x * sign, dir[0]); near(side.y * sign, -dir[1]);
    // The 3D leaf really opens to that side.
    const leaf = meshPlan(home, []).find(p => p.elementId === door.id && p.motion?.kind === 'swing'), a = leaf.motion.angle, rel = sub(leaf.center, leaf.motion.pivot);
    const open = { x: rel.x * Math.cos(a) - rel.y * Math.sin(a), y: rel.x * Math.sin(a) + rel.y * Math.cos(a) };
    assert.ok(open.x * dir[0] - open.y * dir[1] > 100, `${hinge}/${swing} opens the wrong way`);
  }
  for (const kind of ['double', 'sliding', 'open']) assert.equal(of(run(plan({ walls: lying.walls, openings: [{ id: 'D', box: lying.box, kind, hinge: null, swing: 'up' }] })).home, 'door')[0].subtype, { double: 'double-swing', sliding: 'sliding', open: 'open' }[kind]);
});

test('furniture faces the right way on all four sides, and a mirrored corner sofa changes side', () => {
  for (const [front, dir] of [['up', [0, -1]], ['down', [0, 1]], ['left', [-1, 0]], ['right', [1, 0]]]) {
    const flat = front === 'up' || front === 'down', bounds = flat ? [10, 10, 70, 94] : [10, 10, 94, 70];
    const { home, report } = run(room({ furniture: [{ id: 'F', item: 'bed_queen', name: 'Bed', front, mirror: false, bounds, center: [(bounds[0] + bounds[2]) / 2, (bounds[1] + bounds[3]) / 2], width: 60, depth: 84 }] }));
    const f = of(home, 'furniture')[0], tip = furnitureToPlan(f, 0, 100);
    near((tip.x - f.x) / 100, dir[0], 0.001); near((tip.y - f.y) / 100, dir[1], 0.001);
    assert.equal(f.product, 'bed'); near(f.width, 1524); near(f.depth, 2133.6); assert.ok(report.largestError <= 0.02);
  }
  const sofa = mirror => of(run(room({ furniture: [{ id: 'F', item: 'sofa_corner', name: 'Corner sofa', front: 'down', mirror, bounds: [0, 0, 113.3, 86.8], center: [56.65, 43.4], width: 113.3, depth: 86.8 }] })).home, 'furniture')[0];
  assert.equal(sofa(false).params.shape, 'l-right'); assert.equal(sofa(true).params.shape, 'l-left'); near(sofa(false).width, 113.3 * 25.4);
});

test('a wide closet becomes equal units; one too shallow for the workshop is a model of the same size', () => {
  const item = (name, width, depth, more = {}) => ({ id: 'F', item: null, builtIn: true, name, front: 'down', mirror: false, bounds: [10, 10, 10 + width, 10 + depth], center: [10 + width / 2, 10 + depth / 2], width, depth, ...more });
  const closet = run(room({ furniture: [item('Closet', 77, 22)] })), units = of(closet.home, 'furniture');
  assert.equal(units.length, 2); units.forEach(u => { assert.match(u.product, /^cabinet:wardrobe/); near(u.width, 77 * 25.4 / 2); near(u.depth, 22 * 25.4); });
  near(Math.abs(units[0].x - units[1].x), 77 * 25.4 / 2);
  assert.equal(closet.report.counts.furniture.built, 1); assert.ok(closet.report.changed.some(line => line.text.includes('2')));
  const shallow = of(run(room({ furniture: [item('Closet', 77, 15)] })).home, 'furniture');
  assert.equal(shallow.length, 1); assert.equal(shallow[0].product, 'built-in'); assert.equal(shallow[0].name, 'Closet'); near(shallow[0].depth, 381);
  const plain = of(run(room({ furniture: [item('Closet', 77, 22)] }), { plain: ['F'] }).home, 'furniture');
  assert.equal(plain.length, 1); assert.equal(plain[0].product, 'shape');
  const L = item('Counter', 40, 40, { front: 'up', shape: [[10, 10], [50, 10], [50, 50], [30, 50], [30, 30], [10, 30]] });
  const { home, draft } = run(room({ furniture: [L] })), f = of(home, 'furniture')[0];
  const corners = f.outline.map(([x, y]) => furnitureToPlan(f, x * f.width, y * f.depth)).map(p => [p.x / 25.4, (draft.height - p.y) / 25.4].map(Math.round));
  assert.deepEqual(corners, L.shape);
});

test('a dining table without its own size is listed as a guess and can be corrected', () => {
  const furniture = [{ id: 'F', item: 'dining_6', name: 'Dining table, 6 seats', front: 'down', mirror: false, bounds: [10, 10, 102, 66], center: [56, 38], width: 92, depth: 56 }];
  const first = run(room({ furniture }));
  assert.equal(of(first.home, 'furniture')[0].product, 'dining-table');
  assert.ok(first.report.guessed.some(line => line.id === 'F'));
  const fixed = of(run(room({ furniture }), { sizes: { F: { width: 1700, depth: 850 } } }).home, 'furniture')[0];
  assert.equal(fixed.width, 1700); assert.equal(fixed.depth, 850);
});

test('dining sets from the furniture library get the table size that is drawn in them', () => {
  for (const [seats, width, depth, w, d] of [[6, 91, 55, 72, 36], [8, 118, 76, 84, 42]]) {
    const { home, report } = run(room({ furniture: [{ id: 'F', item: `dining_${seats}`, name: 'Dining table', front: 'left', mirror: false, bounds: [10, 10, 10 + depth, 10 + width], center: [10 + depth / 2, 10 + width / 2], width, depth }] }));
    const table = of(home, 'furniture')[0]; near(table.width, w * 25.4); near(table.depth, d * 25.4); assert.equal(table.rotation, 90); assert.equal(table.params.seats, seats);
    assert.equal(report.guessed.length, 0); assert.ok(report.assumed.some(line => line.id === 'F'));
  }
});

test('stairs, voids, beams and parapets are built; unmeasured areas are only reported', () => {
  const { home, report } = run(room({ stairs: [{ id: 'S', box: [10, 10, 40, 60], treads: 7, up: null }], voids: [box('V', 60, 10, 90, 30)], beams: [box('BM', 5, 45, 115, 55)], parapets: [box('P', 120, 0, 160, 3)], unmeasured: [{ box: [120, 40, 160, 60], label: 'Neighbour' }] }));
  assert.deepEqual(of(home, 'furniture').map(f => f.product).sort(), ['stairs', 'void']);
  assert.equal(of(home, 'beam').length, 1); near(of(home, 'beam')[0].width, 254);
  const low = of(home, 'wall').filter(w => w.height < 1500); assert.equal(low.length, 1); near(low[0].thickness, 76.2);
  assert.ok(report.leftOut.some(line => line.text.includes('Neighbour'))); assert.ok(report.largestError <= 0.02);
});

test('heights are assumed, reported, and can be changed', () => {
  const first = run(sample());
  assert.ok(first.report.assumed.length >= 3); assert.equal(first.home.level.height, 2895.6);
  const { home } = run(sample(), { heights: { ceiling: 3048, door: 2134, windowSill: 762, window: 1372 } });
  assert.equal(home.level.height, 3048); of(home, 'column').forEach(c => assert.equal(c.height, 3048));
  of(home, 'door').forEach(d => assert.equal(d.height, 2134)); of(home, 'window').forEach(w => { assert.equal(w.sill, 762); assert.equal(w.height, 1372); });
});

test('one space with two names keeps both', () => {
  const { home } = run(room({ rooms: [{ name: 'LIVING', open: false, boxes: [[5, 5, 60, 95]] }, { name: 'DINING', open: true, boxes: [[60, 5, 115, 95]] }] }));
  assert.deepEqual(detectRooms(home).map(r => r.name), ['LIVING / DINING']);
  const mixed = run(room({ rooms: [{ name: 'LIVING', open: false, boxes: [[5, 5, 60, 95]] }, { name: 'KITCHEN', open: true, boxes: [[60, 5, 115, 95]] }] })).home;
  assert.equal(detectRooms(mixed)[0].floor, 'wood');
});

test('the check measures the finished home, so damage to it is found', () => {
  const draft = read360(sample()), built = buildHome(draft, ids());
  const change = (edit) => { const home = structuredClone(built.home); edit(home); return checkHome(draft, { ...built, home }); };
  const wall = of(built.home, 'wall')[0], win = of(built.home, 'window')[0], sofa = of(built.home, 'furniture').find(f => f.product === 'sofa');
  assert.ok(change(h => { h.elements[wall.id].thickness += 20; }).largestError >= 9.9);
  assert.ok(change(h => { h.elements[win.id].offset += 12; }).largestError >= 11.9);
  assert.ok(change(h => { h.elements[sofa.id].x += 30; }).largestError >= 29.9);
  assert.equal(change(h => { delete h.elements[win.id]; }).counts.windows.built, 3);
  const gone = change(h => { Object.assign(h, deleteElements(h, [wall.id])); });
  assert.ok(gone.largestError > TOLERANCE_MM && gone.counts.walls.built < 17);
});

test('turning the plan or moving it does not change a size', () => {
  const raw = sample(), turn = b => [b[1], -b[2], b[3], -b[0]], move = b => [b[0] + 1000, b[1] - 700, b[2] + 1000, b[3] - 700];
  const sides = { left: 'top', right: 'bottom', top: 'right', bottom: 'left' }, dirs = { up: 'right', right: 'down', down: 'left', left: 'up' };
  const base = detectRooms(run(raw).home).map(r => r.areaM2).sort();
  for (const [name, f, hinge, dir] of [['moved', move, h => h, d => d], ['turned', turn, h => h && sides[h], d => d && dirs[d]]]) {
    const next = structuredClone(raw);
    for (const key of ['walls', 'columns', 'windows', 'openings', 'beams']) next[key].forEach(item => { item.box = f(item.box); });
    next.openings.forEach(o => { o.hinge = hinge(o.hinge); o.swing = dir(o.swing); });
    next.rooms.forEach(r => { r.boxes = r.boxes.map(f); });
    next.furniture.forEach(p => { p.bounds = f(p.bounds); p.center = [(p.bounds[0] + p.bounds[2]) / 2, (p.bounds[1] + p.bounds[3]) / 2]; p.front = dir(p.front); });
    const { home, report } = run(next);
    assert.ok(report.largestError <= 0.02, `${name} ${report.largestError}`);
    assert.deepEqual(detectRooms(home).map(r => r.areaM2).sort(), base, name);
  }
});

test('bad plan files are refused in plain words', () => {
  const bad = [
    [{}, /not a 360-plan/i], [null, /not a 360-plan/i], [[], /not a 360-plan/i], [{ ...plan(), version: 2 }, /newer/i], [{ ...plan(), version: '1' }, /version/i], [{ ...plan(), units: 'mm' }, /units/i],
    [plan(), /no walls/i], [room({ walls: 'x' }), /walls/i], [room({ walls: [box('A', 0, 0, NaN, 5)] }), /A/], [room({ walls: [box('A', 0, 0, 1e9, 5)] }), /A/],
    [room({ walls: [box('A', 10, 0, 5, 5)] }), /A/], [room({ walls: Array.from({ length: 3000 }, (_, i) => box(`w${i}`, i, 0, i + 1, 5)) }), /too many/i],
    [room({ openings: [{ id: 'D', box: [40, 0, 70, 5], kind: 'portal' }] }), /D/], [room({ furniture: [{ id: 'F', name: 'x', front: 'north', bounds: [0, 0, 1, 1], center: [0, 0], width: 1, depth: 1 }] }), /F/],
    [room({ columns: [box('L', 0, 0, 5, 5)] }), /L.*twice/i],
  ];
  for (const [raw, message] of bad) assert.throws(() => read360(raw), error => { assert.match(error.message, message); assert.equal(error.name, 'ImportError'); return true; });
});

test('names from the file cannot carry control characters or run on', () => {
  const draft = read360(room({ name: `A\u0000B${'x'.repeat(500)}`, rooms: [{ name: '<img src=x>\n', open: false, boxes: [[5, 5, 115, 95]] }] }));
  assert.ok(draft.name.length <= 120 && !/[\u0000-\u001f]/.test(draft.name));
  assert.equal(draft.rooms[0].name, '<img src=x>'); // shown as text, never as HTML
});

test('the app\u2019s own layout file comes back the same', () => {
  const { home } = run(sample()), back = readLayout(JSON.parse(JSON.stringify({ name: 'Mine', ...home })));
  assert.equal(back.name, 'Mine'); assert.deepEqual(back.home, home);
  assert.throws(() => readLayout({ name: 'x', level: { height: 1 } }), /layout/i);
});

const pdfjs = () => import('pdfjs-dist/legacy/build/pdf.mjs');
test('the import PDF and its JSON give the same plan', async () => {
  const { draft, page } = await readPdfPlan(await pdfjs(), new Uint8Array(file('sample-flat-import.pdf')));
  assert.deepEqual(draft, read360(sample())); assert.ok(page.width > 0);
});

test('files are recognised by content, and wrong ones are refused', async () => {
  const read = (name, bytes) => readPlanFile(name, new Uint8Array(bytes), pdfjs), text = value => Buffer.from(typeof value === 'string' ? value : JSON.stringify(value));
  assert.equal((await read('a.json', file('sample-flat-import.json'))).kind, 'plan');
  assert.equal((await read('a.pdf', file('sample-flat-import.pdf'))).kind, 'plan');
  assert.equal((await read('a.json', text({ name: 'L', ...run(sample()).home }))).kind, 'layout');
  for (const [name, bytes, message] of [
    ['a.json', '', /empty/i], ['a.json', '{"a":', /read/i], ['a.json', '[1]', /not a plan/i], ['a.pdf', '%PDF-1.7 broken', /read/i], ['a.pdf', 'hello', /not a PDF/i],
    ['a.dwg', 'AC1032', /DWG/], ['a.dxf', '0\nSECTION', /DXF/], ['a.png', 'x', /picture could not be read/i], ['a.txt', 'x', /PDF, DWG, DXF or JSON/i], ['a.exe', 'MZ', /PDF, DWG, DXF or JSON/i],
  ]) await assert.rejects(read(name, text(bytes)), error => { assert.match(error.message, message, name); return true; });
  await assert.rejects(readPlanFile('a.pdf', { length: 60_000_000 }, pdfjs), /large/i);
});

const builtIn = (id, name, front, bounds, more = {}) => { const flat = front === 'up' || front === 'down', w = bounds[2] - bounds[0], h = bounds[3] - bounds[1]; return { id, item: null, builtIn: true, name, front, mirror: false, bounds, center: [(bounds[0] + bounds[2]) / 2, (bounds[1] + bounds[3]) / 2], width: flat ? w : h, depth: flat ? h : w, ...more }; };
const block = (id, item, name, front, bounds) => builtIn(id, name, front, bounds, { item, builtIn: false });

test('kitchen counters become kitchens of exactly their size, with the sink and hob in their place', () => {
  // A U of three counters with different depths; the lower one goes round a column at the back.
  const furniture = [
    builtIn('CT', 'Counter', 'down', [5, 71, 95, 95]), builtIn('CL', 'Counter', 'right', [5, 29, 35, 71]),
    builtIn('CB', 'Counter', 'up', [5, 5, 105, 29], { shape: [[5, 13], [30, 13], [30, 5], [105, 5], [105, 29], [5, 29]] }),
    block('S', 'sink_1_bowl', 'Sink', 'down', [40, 72.8, 74.6, 93]), block('H', 'hob_2', 'Hob', 'right', [12, 35, 25.5, 65]),
  ];
  const { home, made, report } = run(room({ furniture }));
  assert.equal(home.kitchens.length, 4); assert.equal(of(home, 'furniture').length, 0); assert.deepEqual(report.counts.furniture, { found: 5, built: 5 }); assert.ok(report.largestError <= 0.02, `${report.largestError}`);
  for (const kitchen of home.kitchens) { assert.deepEqual(buildKitchen(kitchen).errors, []); assert.ok(kitchen.runs[0].bays.every(b => b.hideMiddle && b.hideLoft && !b.hood), 'no invented wall cabinets'); }
  const uses = id => home.kitchens.filter(k => made[id].includes(`kitchen:${k.id}`)).flatMap(k => k.runs[0].bays.map(b => b.use));
  assert.equal(uses('CT').filter(u => u === 'sink').length, 1); assert.equal(uses('CL').filter(u => u === 'hob').length, 1);
  assert.equal(uses('CT')[0] === 'empty' || uses('CT').at(-1) === 'empty', true, 'no doors behind the side counter'); assert.ok(uses('CB').includes('empty'));
  assert.ok(homeData(JSON.parse(JSON.stringify(home))), 'it can be saved'); assert.ok(report.assumed.some(line => /kitchen/i.test(line.text)));
  const moved = structuredClone(home); moved.kitchens.find(k => k.runs[0].bays.some(b => b.use === 'sink')).x += 30;
  assert.ok(checkHome(read360(room({ furniture })), { home: moved, made, notes: { assumed: [], guessed: [], changed: [], leftOut: [] } }).largestError > 29);
});

test('a sink at the edge of its counter keeps its size; a slanted counter keeps its outline and says why', () => {
  const edge = run(room({ furniture: [builtIn('C', 'Counter', 'left', [95, 5, 115, 95]), block('S', 'sink_square', 'Sink', 'left', [97, 40, 115, 64])] }));
  assert.equal(edge.home.kitchens.length, 1); assert.ok(edge.report.largestError <= 0.02); assert.deepEqual(buildKitchen(edge.home.kitchens[0]).errors, []);
  const slant = run(room({ furniture: [builtIn('C', 'Counter', 'right', [5, 5, 25, 60], { shape: [[5, 5], [25, 5], [25, 44], [5, 60]] })] }));
  assert.equal(slant.home.kitchens, undefined); assert.equal(of(slant.home, 'furniture')[0].product, 'counter'); assert.equal(of(slant.home, 'furniture')[0].outline.length, 4);
  assert.ok(slant.report.assumed.some(line => line.id === 'C' && /not straight/.test(line.text))); assert.ok(slant.report.largestError <= 0.02);
  const plain = run(room({ furniture: [builtIn('C', 'Counter', 'left', [95, 5, 115, 95])] }), { plain: ['C'] });
  assert.equal(plain.home.kitchens, undefined); assert.equal(of(plain.home, 'furniture')[0].product, 'shape');
});

test('bathroom items, stools, tables and appliances get their own models at the drawn size', () => {
  const items = [['wc', 17.8, 28, 'wc'], ['basin', 20.6, 16.2, 'basin'], ['basin_counter', 24, 16, 'basin'], ['shower_36', 36, 36, 'shower'], ['shower_head', 6.4, 9, 'shower-head'], ['bathtub', 60, 30, 'bathtub'], ['pan_squat', 19.8, 26, 'squat-pan'], ['stool_bar', 16.2, 17.7, 'bar-stool'],
    ['table_round', 18, 18, 'side-table'], ['table_triangle', 40, 22, 'coffee-table'], ['chair_office', 22, 19.1, 'office-chair'], ['washing_machine', 24, 24, 'washing-machine'], ['fridge', 30, 29.5, 'fridge'], ['fridge_wide', 36, 24.5, 'fridge'], ['sink_2_bowl', 45.9, 18, 'sink'], ['hob_2', 30, 13.5, 'hob']];
  for (const [item, w, d, product] of items) for (const front of ['down', 'left']) {
    const { home, report } = run(room({ furniture: [block('F', item, item, front, front === 'down' ? [20, 20, 20 + w, 20 + d] : [20, 20, 20 + d, 20 + w])] })), f = of(home, 'furniture')[0];
    assert.equal(f.product, product, item); assert.ok(report.largestError <= 0.02, item); assert.ok(homeData(JSON.parse(JSON.stringify(home))), item);
  }
  // The library block has its square corner at the top left when it faces up; a mirrored one at the top right.
  for (const [mirror, corner] of [[false, [20, 42]], [true, [60, 42]]]) {
    const { home, draft } = run(room({ furniture: [{ ...block('F', 'table_triangle', 'Table', 'up', [20, 20, 60, 42]), mirror }] })), top = meshPlan(home, []).find(p => p.type === 'prism' && p.elementId === of(home, 'furniture')[0].id), points = top.polygon.map(p => [Math.round(p.x / 25.4), Math.round((draft.height - p.y) / 25.4)]);
    const square = points.find((p, i) => { const [a, b] = [points[(i + 1) % 3], points[(i + 2) % 3]]; return Math.abs((a[0] - p[0]) * (b[0] - p[0]) + (a[1] - p[1]) * (b[1] - p[1])) < 1; });
    assert.deepEqual(square, corner);
  }
  for (const [name, w, d, product] of [['Shower', 66, 30, 'shower'], ['Vanity', 38, 17, 'counter'], ['Basin counter', 31, 23, 'counter'], ['Study table', 41, 15, 'table'], ['Laundry table', 51, 24, 'table'], ['Shelf', 49, 16, 'built-in'], ['Buffet', 123, 24, 'built-in'], ['Closet', 94, 14.5, 'built-in']])
    assert.equal(of(run(room({ furniture: [builtIn('F', name, 'down', [10, 10, 10 + w, 10 + d])] })).home, 'furniture')[0].product, product, name);
});

test('stairs rise the way the drawing says; an unknown way is listed as a guess', () => {
  for (const [up, dir] of [['up', [0, -1]], ['down', [0, 1]], ['left', [-1, 0]], ['right', [1, 0]]]) {
    const { home, report } = run(room({ stairs: [{ id: 'S', box: up === 'up' || up === 'down' ? [10, 10, 50, 80] : [10, 10, 80, 50], treads: 7, up }] })), f = of(home, 'furniture')[0];
    assert.equal(f.product, 'stairs'); assert.equal(f.params.treads, 7); assert.equal(report.guessed.length, 0); assert.ok(report.largestError <= 0.02);
    const steps = meshPlan(home, []).filter(p => p.elementId === f.id && p.type === 'box').sort((a, b) => a.size.z - b.size.z), low = steps[0].center, high = steps.at(-1).center;
    assert.equal(steps.length, 7); assert.ok((high.x - low.x) * dir[0] + (high.y - low.y) * dir[1] > 500, up);
  }
  assert.ok(run(room({ stairs: [{ id: 'S', box: [10, 10, 50, 80], treads: 7, up: null }] })).report.guessed.some(line => line.id === 'S'));
  const fixed = run(room({ stairs: [{ id: 'S', box: [10, 10, 50, 80], treads: 7, up: null }] }), { climbs: { S: 'down' } }); assert.equal(of(fixed.home, 'furniture')[0].rotation, 180); assert.equal(fixed.report.guessed.length, 0);
  const lift = run(room({ rooms: [{ name: 'LIFT', open: false, boxes: [[5, 5, 115, 95]] }] })).home; assert.equal(of(lift, 'furniture')[0].product, 'lift'); near(of(lift, 'furniture')[0].width, 110 * 25.4);
});
