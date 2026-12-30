import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { likelyUnit } from '../../src/lib/home/import/likely-unit.ts';
import { cropDrawing, findPlans, mainPart, needsCrop } from '../../src/lib/home/import/plan-parts.ts';
import { draftFromDrawing } from '../../src/lib/home/import/read-drawing.ts';
import { readDxf } from '../../src/lib/home/import/read-dxf.ts';
import { readPlanFile } from '../../src/lib/home/import/read-file.ts';
import { frame, officeDxf, officePlan, stroke, twoFloors, words } from '../helpers/office-dxf.mjs';
import { sampleDxf } from '../helpers/sample-dxf.mjs';

const open = async bytes => (await readPlanFile('Office.dxf', bytes, async () => assert.fail('no PDF'))).file;
const plansOf = (file, scale = file.scale) => findPlans(file.drawing, file.guess.roles, scale);
const counts = draft => [draft.walls, draft.columns, draft.windows, draft.openings].map(list => list.length);
const alone = async () => { const file = await open(officeDxf(officePlan())); return draftFromDrawing(file, file.guess.roles, 25.4); };

test('each floor in a file is found, without the sheet frame, and is read as if it were alone', async () => {
  const file = await open(officeDxf(twoFloors())), { plans, frames } = plansOf(file), one = await alone();
  assert.equal(plans.length, 3); assert.equal(frames.size, 2, 'both lines of the frame');
  assert.deepEqual(plans.map(p => p.title).sort(), ['', 'FIRST FLOOR PLAN', 'GROUND FLOOR PLAN']);
  for (const plan of plans) {
    const { drawing, outside } = cropDrawing(file.drawing, plan.box, 25.4, frames), draft = draftFromDrawing({ ...file, drawing }, file.guess.roles, 25.4);
    assert.deepEqual(counts(draft), counts(one)); assert.equal(draft.height, one.height); assert.deepEqual(draft.walls.map(w => Object.values(w.box).map(Math.round)), one.walls.map(w => Object.values(w.box).map(Math.round)));
    assert.equal(outside + drawing.inks.length, file.drawing.inks.length);
  }
});

test('one plan stays one plan, with its legend, and a closed outer wall is not a sheet frame', async () => {
  const sample = await open(sampleDxf(JSON.parse(readFileSync(new URL('../fixtures/sample-flat-import.json', import.meta.url), 'utf8'))));
  assert.equal(plansOf(sample).plans.length, 1); assert.equal(plansOf(sample).frames.size, 0);
  const ring = await open(officeDxf([...officePlan(), frame([0, 0, 400, 300]), frame([5, 5, 395, 295])]));
  assert.equal(plansOf(ring).plans.length, 1); assert.equal(plansOf(ring).frames.size, 0);
});

test('a small detail, a bare outline and a title block are not offered as plans', async () => {
  const file = await open(officeDxf([...officePlan(), frame([800, 0, 860, 50]), stroke('A-DOOR', [800, 0], [820, 0]), frame([1500, 0, 1900, 300]), ...[0, 20, 40, 60, 80].map(y => stroke('A-WALL', [2500, y], [2700, y]))]));
  assert.equal(plansOf(file).plans.length, 1);
  const none = await open(officeDxf([stroke('XYZ', [0, 0], [100, 0])])); assert.equal(plansOf(none).plans.length, 0);
});

test('a plan whose doors and windows are on unknown layers is still offered', async () => {
  const items = [...officePlan(), ...officePlan(900, 0).filter(i => i.layer === 'A-WALL')];
  assert.equal(plansOf(await open(officeDxf(items))).plans.length, 2);
});

test('a single plan is cut out only when it stands in a frame or among many other objects', async () => {
  const crop = async items => { const file = await open(officeDxf(items)); return needsCrop(file.drawing, plansOf(file), 25.4); };
  assert.equal(await crop(officePlan()), false); assert.equal(await crop([...officePlan(), frame([-100, -100, 500, 400])]), true);
  assert.equal(await crop([...officePlan(), ...Array.from({ length: 40 }, (_, i) => stroke('TREE', [5000 + i, 0], [5000 + i, 90]))]), true); assert.equal(await crop(twoFloors()), true);
});

test('plans are found in every unit and place', async () => {
  for (const [unit, dx] of [[25.4, 900000], [1, 0], [10, -50000], [1000, 0], [304.8, 20]]) {
    const k = 25.4 / unit, items = [...officePlan(dx / k, 0, k), ...officePlan(dx / k + 800, 0, k)];
    assert.equal(plansOf(await open(officeDxf(items)), unit).plans.length, 2, `${unit}`);
  }
});

test('a missing unit is proposed with a reason and never applied', async () => {
  const at = async (unit, format) => { const k = 25.4 / unit, file = await open(officeDxf([...officePlan(0, 0, k), ...officePlan(900, 0, k)], { units: 0, format })); assert.equal(file.scale, null); return file.likely; };
  for (const unit of [25.4, 1, 10, 1000, 304.8]) { const likely = await at(unit, 2); assert.equal(likely.scale, unit); assert.match(likely.why, /door/); }
  assert.match((await at(25.4, 4)).why, /feet and inches/);
  // The format and the doors do not agree, so nothing is proposed.
  assert.equal(await at(1, 4), undefined);
  assert.equal((await open(officeDxf(officePlan()))).likely, undefined, 'the file has a unit');
  const bare = await open(officeDxf([frame([0, 0, 400, 300])], { units: 0 })); assert.equal(bare.likely, undefined);
  assert.equal(likelyUnit(bare.drawing, bare.guess.roles, true).scale, 25.4);
});

test('a stray object far away does not shrink the picture', async () => {
  const file = await open(officeDxf(twoFloors())), part = mainPart(file.drawing);
  assert.ok(part.box[2] < 5000); assert.equal(part.apart, 20, 'the stray line and the copy that stands far from the sheet');
});

test('a box cuts through nothing, and an empty box gives an empty drawing', async () => {
  const file = await open(officeDxf(officePlan())), half = cropDrawing(file.drawing, [-20, -20, 120, 320], 25.4, new Set(), 0);
  assert.ok(half.drawing.inks.length > 0 && half.drawing.inks.every(i => i.points.every(p => p.x <= 120))); assert.ok(half.cut > 0);
  assert.equal(cropDrawing(file.drawing, [5000, 5000, 5100, 5100], 25.4, new Set()).drawing.inks.length, 0);
});

test('underline codes are not part of a text', () => {
  const { drawing } = readDxf(officeDxf([words('\\LBED-1\\l 8\'-9"X10\'-2"', 0, 0), words('{\\LDINING}', 0, 50)]));
  assert.deepEqual(drawing.labels.map(l => l.text), ['BED-1 8\'-9"X10\'-2"', 'DINING']);
});

test('a hostile drawing with very many lines still answers quickly', () => {
  const inks = Array.from({ length: 150_000 }, (_, i) => ({ layer: 'W', closed: false, curve: false, points: [{ x: 0, y: i }, { x: 1e6, y: i }] })), began = performance.now();
  findPlans({ inks, labels: [], groups: [], layers: ['W'] }, { W: 'wall' }, 25.4);
  assert.ok(performance.now() - began < 5000);
});
