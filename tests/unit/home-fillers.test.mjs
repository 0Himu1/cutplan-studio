import assert from 'node:assert/strict';
import test from 'node:test';
import { copyWhole, groupOf, moveWhole, separate } from '../../src/lib/home/cabinet-group.ts';
import { layoutWarnings } from '../../src/lib/home/clearances.ts';
import { placeCustom, readCustom } from '../../src/lib/home/custom-cabinet.ts';
import { faceGeometry } from '../../src/lib/home/elevation.ts';
import { addFillers, cutList, cutListCsv, fillersFit, fitOf, fittingNotes, isFiller, removeFillers } from '../../src/lib/home/fillers.ts';
import { furniturePrimitives } from '../../src/lib/home/furniture-models.ts';
import { homeData } from '../../src/lib/home/model.ts';
import { withAnchor } from '../../src/lib/home/placement.ts';

const H = 2895.6, face = { wallId: 'ab', side: 'left' };
const wall = (id, startNode, endNode) => ({ id, kind: 'wall', startNode, endNode, thickness: 100, height: H, baseOffset: 0, role: 'interior' });
/** The clear wall is 3352.8 mm (132 in), from 50 to 3402.8. */
const room = (more = {}) => homeData({ level: { height: H, slabThickness: 150 }, roomMeta: {}, nodes: { a: { x: 0, y: 0 }, b: { x: 3452.8, y: 0 }, c: { x: 3452.8, y: 4000 }, d: { x: 0, y: 4000 } }, elements: { ab: wall('ab', 'a', 'b'), bc: wall('bc', 'b', 'c'), cd: wall('cd', 'c', 'd'), da: wall('da', 'd', 'a'), ...more } });
const ids = (name = 'n') => { let n = 0; return () => name + n++; };
const spec = { from: 80, width: 3292.8, height: H - 25.4, depth: 600, elevation: 0, doors: 'preset', parts: Array(4).fill({ inside: 'custom-hanging' }) };
const placed = (more = {}, home = room()) => { const made = placeCustom(home, face, { ...spec, ...more }, ids()); assert.equal(made.error, undefined); return { home: made.home, whole: made.ids.map(id => made.home.elements[id]) }; };
const wholeOf = (home, id = 'n1') => groupOf(home, id), near = (a, b, by = 0.01) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);
const filled = (more, home) => { const start = placed(more, home), next = addFillers(start.home, start.whole, ids('f')); return { home: next, id: start.whole[0].id, whole: wholeOf(next, start.whole[0].id) }; };

test('strips close the space at both sides and the ceiling, and nothing overlaps', () => {
  const { home, whole } = filled(), strips = whole.filter(isFiller), g = faceGeometry(home, face), at = f => g.items.find(i => i.id === f.id);
  assert.equal(whole.length - strips.length, 8); assert.equal(strips.length, 6, 'two bodies high at each side, and two pieces along the ceiling');
  const top = strips.filter(f => f.elevation > 2800).map(at).sort((a, b) => a.x0 - b.x0); near(top[0].x0, 50); near(top.at(-1).x1, 3402.8); near(top[0].x1, top[1].x0); for (const t of top) { near(t.z1, H); assert.ok(t.x1 - t.x0 <= 2400); }
  const left = strips.filter(f => at(f).x1 < 81 && f.elevation < 2800).map(at).sort((a, b) => a.z0 - b.z0); assert.deepEqual(left.map(i => [Math.round(i.z0), Math.round(i.z1)]), [[0, 2134], [2134, 2870]]); near(left[0].x0, 50); near(left[0].x1, 80);
  for (const f of strips) { near(f.anchor.gap, 582); assert.equal(furniturePrimitives(f).length, 1); }
  assert.deepEqual(layoutWarnings(home).filter(w => strips.some(f => f.id === w.id)), []); assert.deepEqual(layoutWarnings(home).filter(w => /overlap/i.test(w.message)), []);
  assert.deepEqual(homeData(JSON.parse(JSON.stringify(home))), home, 'opens again as it was saved'); assert.ok(fillersFit(home, whole));
});

test('a strip is only made where it can close the space', () => {
  const tight = placed({ from: 50, width: 3352.8 }); assert.deepEqual(fitOf(tight.home, tight.whole).strips.map(s => s.side), ['top', 'top']);
  const low = placed({ height: 2100 }); assert.deepEqual(fitOf(low.home, low.whole).strips.map(s => s.side), ['left', 'right']); assert.ok(fitOf(low.home, low.whole).gaps.top > 700);
  const far = placed({ from: 500, width: 2000, parts: Array(2).fill({ inside: 'custom-hanging' }) }); assert.deepEqual(fitOf(far.home, far.whole).strips.map(s => s.side), ['top']); near(fitOf(far.home, far.whole).gaps.left, 450);
  const door = { id: 'dr', kind: 'door', parentId: 'ab', offset: 500, width: 900, height: 2100, depth: 40, subtype: 'swing', hinge: 'left', swing: 'left' };
  const beside = placed({ from: 980, width: 2000, parts: Array(2).fill({ inside: 'custom-hanging' }) }, room({ dr: door })); assert.equal(fitOf(beside.home, beside.whole).gaps.left, null);
  const two = placeCustom(far.home, face, { ...spec, from: 2540, width: 800, parts: [{ inside: 'custom-hanging' }] }, ids('m')); assert.equal(two.error, undefined); near(fitOf(two.home, two.ids.map(id => two.home.elements[id])).gaps.left, 40);
});

test('one part alone gets strips and becomes one cabinet with them', () => {
  const { whole } = filled({ from: 80, width: 900, height: 2100, parts: [{ inside: 'custom-hanging' }] }); assert.equal(whole.length, 2); assert.equal(whole.filter(isFiller).length, 1);
});

test('strips move, copy and go with the cabinet, and say when they no longer fit', () => {
  const { home, whole } = filled({ from: 80, width: 900, height: 2100, parts: [{ inside: 'custom-hanging' }] }), f = home.elements.n1;
  const moved = moveWhole(home, f, item => withAnchor(home, item, { ...item.anchor, offset: item.anchor.offset + 300 })), after = wholeOf(moved); near(after.find(isFiller).anchor.offset - whole.find(isFiller).anchor.offset, 300); near(after.find(isFiller).anchor.gap, 582);
  assert.equal(fillersFit(moved, after), false); assert.equal(wholeOf(copyWhole(home, f, ids('c')).home, 'n1').length, 2);
  assert.equal(Object.values(separate(home, 'n1').elements).filter(e => e.product === 'filler').length, 0); assert.equal(separate(home, 'n1').elements.n1.group, undefined);
  assert.equal(Object.values(removeFillers(home, whole).elements).some(e => e.product === 'filler'), false);
  assert.equal(addFillers(home, whole, ids('g')) && wholeOf(addFillers(home, whole, ids('g'))).filter(isFiller).length, 1, 'not twice');
});

test('changing the whole cabinet makes new strips', () => {
  const { home, whole } = filled(), read = readCustom(home, whole); assert.equal(read.error, undefined); near(read.cabinet.width, 3292.8); assert.equal(read.cabinet.parts.length, 4);
  const next = placeCustom(home, face, { ...read.cabinet, from: 70, width: 3312.8 }, ids('x'), undefined, whole); assert.equal(next.error, undefined);
  const again = wholeOf(next.home); assert.equal(again.filter(isFiller).length, 6); assert.equal(again.length, 14); assert.ok(fillersFit(next.home, again)); assert.equal(next.ids.length, 8);
});

test('the cut list has every board and strip, and the notes follow the cabinet', () => {
  const { whole } = filled(), rows = cutList(whole), strips = rows.filter(r => r.part === 'Filler strip');
  assert.equal(strips.reduce((sum, r) => sum + r.quantity, 0), 6); assert.ok(strips.some(r => r.length === 2133.6 && r.width === 40)); assert.ok(strips.every(r => r.length <= 2400));
  for (const f of whole) assert.ok(rows.some(r => r.cabinet === f.tag), f.tag);
  const csv = cutListCsv([{ ...whole[0], tag: '=1+"1' }, ...whole.slice(1)]); assert.ok(csv.startsWith('\uFEFF"Cabinet"')); assert.ok(csv.includes(`"'=1+""1"`)); assert.ok(csv.includes('Fitting'));
  assert.ok(fittingNotes(whole).some(n => /loft/.test(n)) && fittingNotes(whole).some(n => /filler/.test(n)));
  const single = placed({ width: 900, height: 2100, parts: [{ inside: 'custom-hanging' }] }).whole; assert.ok(!fittingNotes(single).some(n => /loft|filler|neighbouring/.test(n)));
});
