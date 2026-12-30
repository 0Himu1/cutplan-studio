import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { buildHome } from '../../src/lib/home/import/build-home.ts';
import { TOLERANCE_MM, checkHome } from '../../src/lib/home/import/check-home.ts';
import { looseWalls } from '../../src/lib/home/import/loose-walls.ts';
import { draftFromDrawing } from '../../src/lib/home/import/read-drawing.ts';
import { readPlanFile } from '../../src/lib/home/import/read-file.ts';
import { detectRooms } from '../../src/lib/home/rooms.ts';
import { sampleDxf } from '../helpers/sample-dxf.mjs';

/** Loose faces as [x0, y0, x1, y1], in mm. */
const lines = list => list.map(([a, b, c, d]) => ({ layer: 'W', closed: false, curve: false, points: [{ x: a, y: b }, { x: c, y: d }] }));
const area = boxes => boxes.reduce((s, r) => s + (r[2] - r[0]) * (r[3] - r[1]), 0), near = (a, b, by = 1) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);
const covers = (boxes, x, y) => boxes.some(r => x > r[0] && x < r[2] && y > r[1] && y < r[3]);
/** Outside 6000 x 4000, walls 127 thick, one inner wall at x 3000 that opens the inner faces of both long walls. */
const twoRooms = [
  [0, 0, 6000, 0], [6000, 0, 6000, 4000], [6000, 4000, 0, 4000], [0, 4000, 0, 0],
  [127, 127, 3000, 127], [3000, 127, 3000, 3873], [3000, 3873, 127, 3873], [127, 3873, 127, 127],
  [3127, 127, 5873, 127], [5873, 127, 5873, 3873], [5873, 3873, 3127, 3873], [3127, 3873, 3127, 127],
];
const solid = 6000 * 4000 - (2873 + 2746) * 3746;
const home = (boxes, columns = []) => {
  const box = r => ({ x0: r[0], y0: r[1], x1: r[2], y1: r[3] }), part = letter => (r, i) => ({ id: `${letter}${i}`, box: box(r) });
  const draft = { name: 'T', height: 4000, walls: boxes.map(part('W')), columns: columns.map(part('C')), parapets: [], windows: [], openings: [], beams: [], voids: [], stairs: [], rooms: [], furniture: [], unmeasured: [] };
  let n = 0; const built = buildHome(draft, () => `e${++n}`); return { rooms: detectRooms(built.home), report: checkHome(draft, built) };
};

test('two loose faces become one wall, and corners and T-junctions are filled', () => {
  const { boxes, explained } = looseWalls(lines(twoRooms));
  near(area(boxes), solid, 10); near(explained, 1, 0.05);
  const { rooms, report } = home(boxes); assert.equal(rooms.length, 2); assert.ok(report.largestError <= TOLERANCE_MM, `${report.largestError}`);
  near(rooms.reduce((s, r) => s + r.areaM2, 0), (2873 + 2746) * 3746 / 1e6, 0.02);
});

test('faces that are broken at doors, crossings and columns still give whole walls', () => {
  // A crossing: every face stops at the other wall.
  const cross = looseWalls(lines([[0, 1000, 1000, 1000], [0, 1127, 1000, 1127], [1127, 1000, 2000, 1000], [1127, 1127, 2000, 1127], [1000, 0, 1000, 1000], [1127, 0, 1127, 1000], [1000, 1127, 1000, 2000], [1127, 1127, 1127, 2000]])).boxes;
  near(area(cross), 2 * 2000 * 127 - 127 * 127, 5); assert.ok(covers(cross, 1060, 1060));
  // One face is cut in pieces, the other is not.
  const pieces = looseWalls(lines([[0, 0, 5000, 0], [0, 254, 1500, 254], [1500, 254, 3200, 254], [3200, 254, 5000, 254]])).boxes; near(area(pieces), 5000 * 254, 1);
  // A door leaves a gap.
  const door = looseWalls(lines([[0, 0, 2000, 0], [0, 127, 2000, 127], [2900, 0, 5000, 0], [2900, 127, 5000, 127], [2000, 0, 2000, 127], [2900, 0, 2900, 127]])).boxes;
  assert.ok(!covers(door, 2450, 60)); near(area(door), 4100 * 127, 1);
});

test('a short break in one face does not break the wall', () => {
  const { boxes } = looseWalls(lines([[0, 0, 5000, 0], [0, 127, 2000, 127], [2250, 127, 5000, 127]])); near(area(boxes), 5000 * 127, 1);
  // The ends of stair treads beside a long line are not one wall.
  const treads = Array.from({ length: 8 }, (_, i) => [1000 + i * 390, 6000, 1130 + i * 390, 6000]);
  assert.ok(!looseWalls(lines([...twoRooms, [1000, 6254, 4200, 6254], ...treads])).boxes.some(r => r[1] > 5000));
});

test('three short steps are not walls, also when the walls are as thick as a step', () => {
  const steps = [0, 1, 2].map(i => [1000 + i * 254, 1000, 1000 + i * 254, 1600]);
  assert.ok(!covers(looseWalls(lines([...twoRooms, [0, 6000, 6000, 6000], [0, 6254, 6000, 6254], ...steps])).boxes, 1100, 1300));
});

test('slanted lines do not turn a level plan', () => {
  const inks = lines([...twoRooms, [500, 500, 2500, 1800], [500, 1500, 2500, 2800]]);
  const file = { source: 'dxf', name: 'T', drawing: { inks, labels: [], groups: [], layers: ['W'] }, scale: 1, guess: { roles: { W: 'wall' } }, lost: [] };
  const { walls } = draftFromDrawing(file, { W: 'wall' }, 1), all = walls.map(w => w.box);
  near(Math.max(...all.map(b => b.x1)), 6000, 0.01); near(Math.max(...all.map(b => b.y1)), 4000, 0.01); near(area(all.map(b => [b.x0, b.y0, b.x1, b.y1])), solid, 10);
  // A wall with one face only is not hidden behind a small error.
  const half = draftFromDrawing({ ...file, drawing: { ...file.drawing, inks: [...inks, ...lines([[6000, 0, 12000, 0]])] } }, { W: 'wall' }, 1);
  assert.match(half.notes.leftOut[0].text, /% of the straight lines on the wall layer are not part of a wall/);
});

test('stairs, steps and slats are not walls', () => {
  const ladder = Array.from({ length: 9 }, (_, i) => [1000, 1000 + i * 254, 2000, 1000 + i * 254]), slats = Array.from({ length: 8 }, (_, i) => [[1000 + i * 500, 5000, 1000 + i * 500, 6200], [1127 + i * 500, 5000, 1127 + i * 500, 6200]]).flat();
  const { boxes } = looseWalls(lines([...twoRooms.map(l => l.map(v => v * 2)), ...ladder, ...slats]));
  assert.ok(!covers(boxes, 1500, 1100)); assert.ok(!covers(boxes, 1060, 5500));
});

test('the space between two close walls is not a wall, and an unusual distance is left out', () => {
  const two = looseWalls(lines([[0, 0, 5000, 0], [0, 127, 5000, 127], [0, 381, 5000, 381], [0, 508, 5000, 508]])).boxes;
  assert.ok(covers(two, 2500, 60) && covers(two, 2500, 440)); assert.ok(!covers(two, 2500, 250));
  const odd = looseWalls(lines([...twoRooms, [1000, 1000, 1600, 1000], [1000, 1210, 1600, 1210]])); assert.ok(!covers(odd.boxes, 1200, 1100)); assert.ok(odd.left.length > 0);
});

test('closed rooms drawn as one outline each are not filled', () => {
  const ring = (a, b, c, d) => ({ layer: 'W', closed: true, curve: false, points: [{ x: a, y: b }, { x: c, y: b }, { x: c, y: d }, { x: a, y: d }] });
  const { boxes } = looseWalls([ring(127, 127, 3000, 3873), ring(3127, 127, 5873, 3873), ...lines(twoRooms.slice(0, 4))]);
  assert.ok(!covers(boxes, 1500, 2000)); near(area(boxes), solid, 10);
});

test('rooms close when columns are drawn over wall ends, corners and junctions', () => {
  const { boxes } = looseWalls(lines(twoRooms)), at = (x, y, w = 380, d = 380) => [x - w / 2, y - d / 2, x + w / 2, y + d / 2];
  const corners = [at(63, 63), at(5937, 63), at(63, 3937), at(5937, 3937)], tees = [at(3063, 63), at(3063, 3937)];
  for (const [name, columns] of [['none', []], ['corners', corners], ['T', tees], ['all', [...corners, ...tees]], ['middle', [at(1500, 63), at(3063, 2000)]]]) {
    const { rooms, report } = home(boxes, columns); assert.equal(rooms.length, 2, name); assert.ok(report.largestError <= TOLERANCE_MM, `${name} ${report.largestError}`);
  }
});

test('the sample flat with its wall outlines broken into loose lines gives the same walls', async () => {
  const plan = JSON.parse(readFileSync(new URL('../fixtures/sample-flat-import.json', import.meta.url), 'utf8')), { file } = await readPlanFile('a.dxf', sampleDxf(plan), async () => assert.fail('no PDF'));
  const loose = { ...file, drawing: { ...file.drawing, inks: file.drawing.inks.flatMap(ink => {
    if (ink.layer !== 'A-WALL' || ink.points.length < 4) return [ink];
    // Without the short caps, no outline closes.
    return ink.points.flatMap((p, i) => { const q = ink.points[(i + 1) % ink.points.length]; return Math.hypot(q.x - p.x, q.y - p.y) > 11 ? [{ ...ink, closed: false, points: [p, q] }] : []; });
  }) } };
  const right = draftFromDrawing(file, file.guess.roles, 25.4), draft = draftFromDrawing(loose, file.guess.roles, 25.4);
  const boxes = d => d.walls.map(w => [w.box.x0, w.box.y0, w.box.x1, w.box.y1]);
  near(area(boxes(draft)) / area(boxes(right)), 1, 0.03);
  assert.ok(draft.notes.guessed.some(n => /loose lines/.test(n.text)));
  let n = 0; const built = buildHome(draft, () => `e${++n}`); assert.equal(detectRooms(built.home).length, 4); assert.equal(draft.openings.length, right.openings.length);
});

test('very many lines are refused quickly instead of freezing the page', () => {
  const began = performance.now(), { boxes } = looseWalls(lines(Array.from({ length: 30_000 }, (_, i) => [0, i * 130, 5000, i * 130])));
  assert.equal(boxes.length, 0); assert.ok(performance.now() - began < 4000);
});
