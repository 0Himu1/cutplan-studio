import test from 'node:test';
import assert from 'node:assert/strict';
import { copyWhole, groupBox, groupOf, join, moveWhole, partsOf, separate, touching, wholeOf } from '../../src/lib/home/cabinet-group.ts';
import { placeCustom, readCustom } from '../../src/lib/home/custom-cabinet.ts';
import { faceGeometry } from '../../src/lib/home/elevation.ts';
import { deleteElements } from '../../src/lib/home/geometry.ts';
import { homeData } from '../../src/lib/home/model.ts';
import { moveFurnitureTo, snapFurniture } from '../../src/lib/home/placement.ts';

const wall = (id, startNode, endNode) => ({ id, kind: 'wall', startNode, endNode, thickness: 100, height: 2895.6, baseOffset: 0, role: 'interior' });
const room = () => homeData({ level: { height: 2895.6, slabThickness: 150 }, roomMeta: {}, nodes: { a: { x: 0, y: 0 }, b: { x: 6000, y: 0 }, c: { x: 6000, y: 5000 }, d: { x: 0, y: 5000 } }, elements: { ab: wall('ab', 'a', 'b'), bc: wall('bc', 'b', 'c'), cd: wall('cd', 'c', 'd'), da: wall('da', 'd', 'a') } });
const face = { wallId: 'ab', side: 'left' }, near = (a, b, text) => assert.ok(Math.abs(a - b) < 0.01, `${text ?? ''} ${a} ${b}`);
const ids = (name = 'n') => { let n = 0; return () => name + n++; };
const spec = { from: 1000, width: 2400, height: 2700, depth: 600, elevation: 0, doors: 'preset', parts: [{ inside: 'custom-hanging', width: 1000 }, { inside: 'custom-drawers' }, { inside: 'custom-open' }] };
const placed = (more = {}) => { const result = placeCustom(room(), face, { ...spec, ...more }, ids()); assert.equal(result.error, undefined); return result; };
/** Where every part is, from the lower left corner of the cabinet. */
const shape = (home, parts, on = face) => { const items = faceGeometry(home, on).items.filter(i => parts.includes(i.id)), x = Math.min(...items.map(i => i.x0)); return Object.fromEntries(items.map(i => [i.id, [i.x0 - x, i.x1 - x, i.z0, i.z1].map(Math.round)])); };

test('the parts are one cabinet, also after saving', () => {
  const { home, ids: parts } = placed();
  assert.equal(parts.length, 6); assert.deepEqual(wholeOf(home, parts[4]).sort(), [...parts].sort());
  assert.deepEqual(homeData(JSON.parse(JSON.stringify(home))), home);
  const single = separate(home, parts[0]); assert.deepEqual(groupOf(single, parts[0]), []); assert.equal(touching(single, parts[0]).length, 6);
  assert.equal(partsOf(single, parts[0]).length, 6); const alone = placed({ width: 800, height: 2100, parts: [{ inside: 'custom-hanging' }] }); assert.equal(partsOf(alone.home, alone.ids[0]).length, 1); assert.equal(readCustom(alone.home, partsOf(alone.home, alone.ids[0])).cabinet.width, 800); assert.deepEqual(partsOf(home, 'ab'), []);
  assert.equal(groupOf(join(single, parts[2], 'again'), parts[0]).length, 6);
  assert.equal(homeData({ ...home, elements: { ...home.elements, [parts[0]]: { ...home.elements[parts[0]], group: 'not allowed!' } } }), null);
});

test('any part takes the whole cabinet along, also to another wall and into a corner', () => {
  const { home, ids: parts } = placed(), before = shape(home, parts);
  for (const id of parts) {
    const f = home.elements[id], along = moveWhole(home, f, item => moveFurnitureTo(home, item, { x: item.x + 500, y: item.y }));
    assert.deepEqual(shape(along, parts), before); near(along.elements[id].x, f.x + 500); assert.ok(homeData(along));
    // The far end of the wall stops the cabinet as a whole.
    const end = moveWhole(home, f, item => moveFurnitureTo(home, item, { x: item.x + 9000, y: item.y })); assert.deepEqual(shape(end, parts), before);
    const box = groupBox(home, f, groupOf(home, id)), other = moveWhole(home, f, item => snapFurniture(home, item, { x: 5600, y: 2500 }, false)), at = other.elements[id].anchor;
    assert.equal(at.wallId, 'bc'); assert.deepEqual(shape(other, parts, at), before);
    const corner = moveWhole(home, f, item => snapFurniture(home, item, { x: 50 + box.width / 2 + 80, y: 350 }, false)); assert.deepEqual(shape(corner, parts), before);
    near(Math.min(...faceGeometry(corner, face).items.map(i => i.x0)), 50, 'corner');
    const turned = moveWhole(home, f, item => ({ ...item, anchor: undefined, rotation: 90 })), after = turned.elements;
    for (const a of parts) for (const b of parts) near(Math.hypot(after[a].x - after[b].x, after[a].y - after[b].y), Math.hypot(home.elements[a].x - home.elements[b].x, home.elements[a].y - home.elements[b].y));
    assert.ok(parts.every(part => after[part].rotation === 90 && !after[part].anchor));
  }
});

test('a copy is a cabinet of its own, and deleting takes the whole', () => {
  const { home, ids: parts } = placed({ width: 1900 }), copy = copyWhole(home, home.elements[parts[1]], ids('copy')), whole = wholeOf(copy.home, copy.id);
  assert.equal(whole.length, 6); assert.ok(whole.every(id => !parts.includes(id))); assert.ok(homeData(copy.home));
  assert.deepEqual(Object.values(shape(copy.home, whole)).sort(), Object.values(shape(home, parts)).sort());
  assert.equal(new Set(Object.values(copy.home.elements).flatMap(e => e.kind === 'furniture' ? [e.tag] : [])).size, 12);
  assert.deepEqual(deleteElements(copy.home, whole), home);
  const wide = placed({ width: 3300 }), free = copyWhole(wide.home, wide.home.elements[wide.ids[0]], ids('copy')); assert.equal(free.home.elements[free.id].anchor, undefined, 'no space on the wall');
});

test('a placed cabinet is read back and changed, and its parts keep what was changed in them', () => {
  const { home, ids: parts } = placed(), read = readCustom(home, groupOf(home, parts[3]));
  assert.deepEqual(read.face, face); assert.deepEqual(read.cabinet.parts, spec.parts); near(read.cabinet.width, 2400); near(read.cabinet.height, 2700); assert.equal(read.cabinet.doors, 'preset');
  const mirror = { ...home, elements: { ...home.elements, [parts[0]]: { ...home.elements[parts[0]], params: { ...home.elements[parts[0]].params, doors: 'mirror' } } } };
  const mixed = readCustom(mirror, groupOf(mirror, parts[0])).cabinet; assert.equal(mixed.doors, 'keep');
  const wider = placeCustom(mirror, face, { ...mixed, width: 3000, height: 2300 }, ids('new'), undefined, groupOf(mirror, parts[0]));
  assert.equal(wider.error, undefined); assert.deepEqual(wider.ids, parts.slice(0, 3), 'the loft is gone, the others are the same items');
  assert.deepEqual(wider.ids.map(id => Math.round(wider.home.elements[id].width)), [1000, 1000, 1000]); assert.equal(wider.home.elements[parts[0]].params.doors, 'mirror'); assert.equal(wider.home.elements[parts[0]].tag, home.elements[parts[0]].tag);
  const more = placeCustom(home, face, { ...read.cabinet, parts: [...spec.parts, { inside: 'custom-shelves' }] }, ids('new'), undefined, groupOf(home, parts[0]));
  assert.equal(more.ids.length, 8); assert.equal(groupOf(more.home, more.ids[7]).length, 8); assert.ok(homeData(more.home));
  assert.equal(new Set(more.ids.map(id => more.home.elements[id].tag)).size, 8);
  assert.match(readCustom(home, groupOf(home, parts[0]).map(part => ({ ...part, anchor: undefined }))).error, /Attach/);
});
