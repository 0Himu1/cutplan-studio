import test from 'node:test';
import assert from 'node:assert/strict';
import { customPieces, partCount, partRows, partWidths, placeCustom, readCustom, PART_INSIDES } from '../../src/lib/home/custom-cabinet.ts';
import { calculateCached } from '../../src/lib/home/cabinetry.ts';
import { faceGeometry } from '../../src/lib/home/elevation.ts';
import { layoutWarnings } from '../../src/lib/home/clearances.ts';
import { homeData } from '../../src/lib/home/model.ts';

const wall = (id, startNode, endNode) => ({ id, kind: 'wall', startNode, endNode, thickness: 100, height: 2895.6, baseOffset: 0, role: 'interior' });
/** A room with a clear wall of 96 inches. */
const room = (more = {}) => homeData({ level: { height: 2895.6, slabThickness: 150 }, roomMeta: {}, nodes: { a: { x: 0, y: 0 }, b: { x: 2538.4, y: 0 }, c: { x: 2538.4, y: 3000 }, d: { x: 0, y: 3000 } }, elements: { ab: wall('ab', 'a', 'b'), bc: wall('bc', 'b', 'c'), cd: wall('cd', 'c', 'd'), da: wall('da', 'd', 'a'), ...more } });
const face = { wallId: 'ab', side: 'left' }, W = 2438.4;
const ids = (name = 'n') => { let n = 0; return () => name + n++; };
const cabinet = (more = {}) => ({ from: 50, width: W, height: 2100, depth: 600, elevation: 0, doors: 'preset', parts: Array.from({ length: partCount(W) }, () => ({ inside: 'custom-hanging' })), ...more });

test('a wall of 96 inches is filled from floor to ceiling, and every part can be built', () => {
  const placed = placeCustom(room(), face, cabinet({ height: 2895.6 }), ids());
  assert.equal(placed.error, undefined); assert.equal(placed.ids.length, 6);
  const items = faceGeometry(placed.home, face).items;
  assert.ok(Math.abs(Math.min(...items.map(i => i.x0)) - 50) < 0.01 && Math.abs(Math.max(...items.map(i => i.x1)) - 50 - W) < 0.01);
  assert.ok(Math.abs(Math.max(...items.map(i => i.z1)) - 2895.6) < 0.01);
  for (const id of placed.ids) assert.deepEqual(calculateCached(placed.home.elements[id].cabinet).blockingErrors, []);
  assert.deepEqual(homeData(JSON.parse(JSON.stringify(placed.home))), placed.home, 'opens again as it was saved');
  assert.deepEqual(layoutWarnings(placed.home).filter(w => /overlap/i.test(w.message)), []);
});

test('typed widths stay, and the other parts share the rest', () => {
  const part = width => ({ inside: 'custom-shelves', width });
  assert.deepEqual(partWidths(2400, [part(1000), part(), part()]), [1000, 700, 700]);
  assert.deepEqual(partWidths(2400, [part(1200), part(1200)]), [1200, 1200]);
  assert.match(partWidths(2400, [part(1000), part(1000)]).error, /2000 mm wide together/);
  assert.match(partWidths(2400, [part(1200), part(1100), part()]).error, /Part 3 would be 100 mm/);
  assert.match(partWidths(2400, [part()]).error, /300 mm to 1200 mm/);
  assert.deepEqual([600, 900, 901, 2438.4, 5000].map(partCount), [1, 1, 2, 3, 6]);
});

test('a tall cabinet gets a loft that is never too low', () => {
  assert.deepEqual(partRows(2400, false), [2400]); assert.deepEqual(partRows(2300, false), [2300]); assert.deepEqual(partRows(2420, false), [2120, 300]); assert.deepEqual(partRows(2870.2, false).map(Math.round), [2134, 737]); assert.deepEqual(partRows(3000, false, undefined, 2400), [2400, 600]);
  assert.match(partRows(3700, false).error, /up to 3600/); assert.match(partRows(3500, false).error, /lower body higher/); assert.match(partRows(3000, false, undefined, 2500).error, /up to 2400/); assert.match(partRows(1300, true).error, /wall-hung/i);
});

test('the loft is a separate empty body of the same depth, and keeps its own choices', () => {
  const spec = cabinet({ height: 2870.2 }), placed = placeCustom(room(), face, spec, ids()), items = placed.ids.map(id => placed.home.elements[id]), lofts = items.slice(3);
  assert.equal(placed.error, undefined); assert.deepEqual(lofts.map(f => f.product), Array(3).fill('cabinet:custom-loft'));
  for (const f of lofts) {
    assert.ok(Math.abs(f.elevation - 2133.6) < 0.01 && Math.abs(f.height - 736.6) < 0.01); assert.equal(f.depth, 600);
    const { panels, blockingErrors } = calculateCached(f.cabinet), names = panels.map(p => p.label);
    assert.deepEqual(blockingErrors, []); for (const own of ['Left side', 'Right side', 'Top', 'Bottom', 'Back']) assert.ok(names.includes(own), own);
    assert.ok(!names.some(name => /shelf|partition/i.test(name)), names.join());
  }
  const read = readCustom(placed.home, items).cabinet; assert.ok(Math.abs(read.main - 2133.6) < 0.01); assert.equal(read.loftInside, 'custom-loft'); assert.equal(read.loftDepth, undefined); assert.equal(read.loftDoors, undefined);
  const own = placeCustom(placed.home, face, { ...read, main: 2000, loftDepth: 381, loftDoors: 'shaker', loftInside: 'custom-wall' }, ids('new'), undefined, items); assert.equal(own.error, undefined);
  const again = readCustom(own.home, own.ids.map(id => own.home.elements[id])).cabinet; assert.deepEqual([again.main, again.loftDepth, again.loftDoors, again.loftInside, again.doors, again.depth], [2000, 381, 'shaker', 'custom-wall', 'preset', 600]);
  assert.match(placeCustom(room(), face, { ...spec, loftDepth: 640 }, ids()).error, /up to 600 mm deep/);
});

test('every kind of part can be built over its whole range of sizes', () => {
  const limits = { 'custom-hanging': [2000, 550], 'custom-shelves': [400, 250], 'custom-drawers': [900, 350], 'custom-open': [400, 250] };
  for (const { value } of PART_INSIDES) for (const width of [300, 450, 599, 600, 755, 757, 900, 1200]) for (const height of [limits[value][0], 2200, 2400]) for (const depth of [limits[value][1], 650]) for (const doors of ['preset', 'shaker', 'mirror', 'none'])
    assert.equal(customPieces(cabinet({ width, height, depth, doors, parts: [{ inside: value }] })).error, undefined, `${value} ${width} ${height} ${depth} ${doors}`);
  for (const width of [300, 600, 900, 1200]) for (const height of [250, 700, 1200]) for (const depth of [200, 650])
    assert.equal(customPieces(cabinet({ width, height, depth, elevation: 1400, parts: [{ inside: 'custom-shelves' }] })).error, undefined, `wall ${width} ${height} ${depth}`);
  for (const width of [300, 600, 900, 1200]) for (const rest of [300, 736, 1200]) for (const loftDepth of [200, 600]) for (const loftDoors of ['preset', 'shaker', 'mirror', 'none'])
    assert.equal(customPieces(cabinet({ width, height: 2133.6 + rest, loftDepth, loftDoors, parts: [{ inside: 'custom-hanging' }] })).error, undefined, `loft ${width} ${rest} ${loftDepth} ${loftDoors}`);
});

test('a cabinet does not go over a window, past the wall or above it', () => {
  const window = { id: 'w', kind: 'window', parentId: 'ab', offset: 1269.2, width: 800, height: 1200, sill: 900, depth: 40, subtype: 'sliding' }, home = room({ w: window });
  assert.match(placeCustom(home, face, cabinet(), ids()).error, /not enough free space/);
  assert.equal(placeCustom(home, face, cabinet({ height: 800, parts: cabinet().parts.map(() => ({ inside: 'custom-shelves' })) }), ids()).error, undefined, 'under the window');
  assert.equal(placeCustom(home, face, cabinet({ height: 700, depth: 350, elevation: 2150 }), ids()).error, undefined, 'above the window');
  assert.match(placeCustom(room(), face, cabinet({ from: 100 }), ids()).error, /not enough free space/);
  assert.match(placeCustom(room(), face, cabinet({ height: 3000 }), ids()).error, /2896 mm high/);
  assert.match(placeCustom(room(), face, cabinet({ depth: 400 }), ids()).error, /Hanging” can be 550 mm to 650 mm deep/);
});
