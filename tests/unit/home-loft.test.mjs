import assert from 'node:assert/strict';
import test from 'node:test';
import { CABINET_PRESETS } from '../../src/lib/furniture/presets.ts';
import { cabinetBoxes, calculateCached, syncCabinet } from '../../src/lib/home/cabinetry.ts';
import { groupOf } from '../../src/lib/home/cabinet-group.ts';
import { catalogItem } from '../../src/lib/home/catalog.ts';
import { layoutWarnings } from '../../src/lib/home/clearances.ts';
import { faceGeometry } from '../../src/lib/home/elevation.ts';
import { addLoft, loftRow } from '../../src/lib/home/loft.ts';
import { homeData } from '../../src/lib/home/model.ts';
import { newFurniture, withAnchor } from '../../src/lib/home/placement.ts';

const H = 2895.6, face = { wallId: 'ab', side: 'left' };
const wall = (id, startNode, endNode, height) => ({ id, kind: 'wall', startNode, endNode, thickness: 100, height, baseOffset: 0, role: 'interior' });
const room = (height = H, more = {}) => homeData({ level: { height, slabThickness: 150 }, roomMeta: {}, nodes: { a: { x: 0, y: 0 }, b: { x: 6000, y: 0 }, c: { x: 6000, y: 5000 }, d: { x: 0, y: 5000 } }, elements: { ab: wall('ab', 'a', 'b', height), bc: wall('bc', 'b', 'c', height), cd: wall('cd', 'c', 'd', height), da: wall('da', 'd', 'a', height), ...more } });
const ids = (name = 'n') => { let n = 0; return () => name + n++; };
/** Wardrobes side by side from 500 mm. */
function row(home, products, size = {}) {
  const g = faceGeometry(home, face); let x = 500, next = home;
  products.forEach((product, i) => {
    const item = catalogItem('cabinet:' + product), f = syncCabinet({ ...newFurniture(next, item, 'w' + i, { x: 0, y: 0 }), ...size }).item;
    const placed = withAnchor(next, f, { ...face, offset: g.toU(x + f.width / 2), gap: 0 }); x += f.width;
    next = { ...next, elements: { ...next.elements, [placed.id]: placed } };
  });
  return next;
}
const straight = CABINET_PRESETS.filter(p => p.id.startsWith('wardrobe-') && !p.id.includes('corner') && !p.id.includes('kids')).map(p => p.id);
const near = (a, b, by = 0.01) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);
/** Where doors meet or end, in view x. */
const lines = f => cabinetBoxes(f).filter(b => ['front', 'glass'].includes(b.role) && b.w > 200 && b.z1 - b.z0 > 300 && b.z1 > f.elevation + f.height - 200).flatMap(b => [b.lx + (f.width - b.w) / 2, b.lx + (f.width + b.w) / 2]);

test('three wardrobes become 84 in high and get one loft up to the ceiling', () => {
  const home = row(room(), ['wardrobe-2-door', 'wardrobe-2-door', 'wardrobe-2-door'], { width: 1117.6, height: 2387.6 }), wardrobes = loftRow(home, 'w1');
  assert.equal(wardrobes.length, 3); assert.equal(wardrobes[0].id, 'w1');
  const made = addLoft(home, wardrobes, ids()); assert.equal(made.error, undefined); assert.equal(made.ids.length, 3); near(made.height, 736.6);
  const parts = groupOf(made.home, 'w0'); assert.equal(parts.length, 6);
  for (const id of ['w0', 'w1', 'w2']) { near(made.home.elements[id].height, 2133.6); near(made.home.elements[id].anchor.offset, home.elements[id].anchor.offset); }
  for (const id of made.ids) { const f = made.home.elements[id]; near(f.elevation, 2133.6); near(f.elevation + f.height, H - 25.4); assert.equal(f.depth, 600); assert.deepEqual(calculateCached(f.cabinet).blockingErrors, []); assert.ok(!calculateCached(f.cabinet).panels.some(p => /shelf/i.test(p.label))); }
  assert.equal(new Set(parts.map(f => f.tag)).size, 6);
  assert.deepEqual(layoutWarnings(made.home).filter(w => /overlap/i.test(w.message)), []);
  assert.deepEqual(homeData(JSON.parse(JSON.stringify(made.home))), made.home, 'opens again as it was saved');
  assert.deepEqual(loftRow(made.home, 'w1'), [], 'only one loft');
});

test('every straight wardrobe can take a loft, and its door lines go on in the loft', () => {
  for (const id of straight) for (const at of ['min', 'usual', 'max']) for (const doors of ['preset', 'shaker']) {
    const { widthMm: [min, max] } = CABINET_PRESETS.find(p => p.id === id).limits, item = catalogItem('cabinet:' + id);
    const home = row(room(), [id], { width: at === 'min' ? min : at === 'max' ? max : item.defaults.width, params: { ...item.defaults.params, doors } }), made = addLoft(home, loftRow(home, 'w0'), ids()), name = `${id} ${at} ${doors}`;
    assert.equal(made.error, undefined, name);
    const { items } = faceGeometry(made.home, face), low = items.find(i => i.id === 'w0'), lofts = items.filter(i => i.id !== 'w0').sort((a, b) => a.x0 - b.x0);
    near(lofts[0].x0, low.x0); near(lofts.at(-1).x1, low.x1); lofts.slice(1).forEach((loft, i) => near(loft.x0, lofts[i].x1));
    const above = lofts.flatMap(i => lines(i.f).map(x => x + i.x0));
    for (const x of lines(low.f)) assert.ok(above.some(y => Math.abs(y - low.x0 - x) <= 20), `${name}: door line at ${x}`);
  }
});

test('a loft is refused where it cannot be, with the reason', () => {
  const low = row(room(2400), ['wardrobe-2-door']); assert.match(addLoft(low, loftRow(low, 'w0'), ids()).error, /too little space/);
  const high = row(room(3600), ['wardrobe-2-door']); assert.match(addLoft(high, loftRow(high, 'w0'), ids()).error, /up to 1200/);
  const home = row(room(), ['wardrobe-2-door']), shelf = withAnchor(home, { ...newFurniture(home, catalogItem('cabinet:custom-wall'), 's', { x: 0, y: 0 }), elevation: 2140, height: 400 }, { ...home.elements.w0.anchor });
  const blocked = { ...home, elements: { ...home.elements, s: shelf } }; assert.match(addLoft(blocked, loftRow(blocked, 'w0'), ids()).error, /in the way/);
  for (const id of ['wardrobe-corner-doors', 'wardrobe-kids-legs', 'bookshelf', 'custom-hanging']) assert.deepEqual(loftRow(row(room(), [id]), 'w0'), [], id);
  const loose = { ...home.elements.w0 }; delete loose.anchor; assert.deepEqual(loftRow({ ...home, elements: { ...home.elements, w0: loose } }, 'w0'), []);
  assert.equal(loftRow(row(room(), ['wardrobe-2-door', 'wardrobe-3-door']), 'w0').length, 2);
});

test('the loft takes the doors and handles of the wardrobe', () => {
  const doors = (id, params = {}) => { const item = catalogItem('cabinet:' + id), home = row(room(), [id], { params: { ...item.defaults.params, ...params } }), made = addLoft(home, loftRow(home, 'w0'), ids()); return made.home.elements[made.ids[0]].params; };
  assert.equal(doors('wardrobe-2-door').doors, 'preset'); assert.equal(doors('wardrobe-2-door-panelled').doors, 'shaker'); assert.equal(doors('wardrobe-2-door', { doors: 'mirror' }).doors, 'mirror'); assert.equal(doors('wardrobe-2-door', { handle: 'knob' }).handle, 'knob');
});
