import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { compareDrafts } from '../../scripts/compare-drafts.mjs';
import { buildHome } from '../../src/lib/home/import/build-home.ts';
import { TOLERANCE_MM, checkHome, wrongSize } from '../../src/lib/home/import/check-home.ts';
import { findScale, parseLength } from '../../src/lib/home/import/drawing-scale.ts';
import { guessRoles } from '../../src/lib/home/import/layer-roles.ts';
import { solidBoxes, straightLines } from '../../src/lib/home/import/outlines.ts';
import { read360 } from '../../src/lib/home/import/read-360.ts';
import { readDoors } from '../../src/lib/home/import/read-doors.ts';
import { NO_FIXES, applyFixes, draftFromDrawing } from '../../src/lib/home/import/read-drawing.ts';
import { readDxf } from '../../src/lib/home/import/read-dxf.ts';
import { readPlanFile } from '../../src/lib/home/import/read-file.ts';
import { sampleDxf } from '../helpers/sample-dxf.mjs';

const plan = JSON.parse(readFileSync(new URL('../fixtures/sample-flat-import.json', import.meta.url), 'utf8')), exact = read360(plan);
const pdf = () => import('pdfjs-dist/legacy/build/pdf.mjs');
const open = async (bytes, name = 'Sample.dxf') => { const read = await readPlanFile(name, bytes, pdf, { useAttachment: false }); assert.equal(read.kind, 'drawing'); return read.file; };
const draftOf = async (options, scale) => { const file = await open(sampleDxf(plan, options)); return draftFromDrawing(file, file.guess.roles, scale ?? file.scale); };
const near = (a, b, tolerance = 0.01) => assert.ok(Math.abs(a - b) <= tolerance, `${a} is not ${b}`);
const run = draft => { let n = 0; const built = buildHome(draft, () => `e${++n}`); return { ...built, report: checkHome(draft, built) }; };

test('a layered DXF gives the same plan as the exact data, without the legend', async () => {
  const draft = await draftOf(), { largest, wrong } = compareDrafts(exact, draft);
  assert.ok(largest <= TOLERANCE_MM, `${largest}`); assert.deepEqual(wrong, []);
  assert.deepEqual([draft.walls, draft.columns, draft.windows, draft.openings, draft.furniture, draft.rooms].map(l => l.length), [17, 5, 4, 5, 12, 4]);
  const { report } = run(draft);
  for (const [kind, count] of Object.entries(report.counts)) assert.equal(count.built, count.found, kind);
  near(report.largestError, 0);
  assert.ok(report.leftOut.some(note => /legend/.test(note.text)));
});

test('moving, turning or another unit does not change any size', async () => {
  for (const options of [{ dx: 125000, dy: -98000 }, { angle: 90 }, { angle: 180, dx: 50 }, { angle: 17, dx: 400 }, { units: 4, unit: 1 }, { units: 2, unit: 304.8, angle: 270 }, { units: 6, unit: 1000 }]) {
    const { largest, wrong } = compareDrafts(exact, await draftOf(options));
    assert.ok(largest <= TOLERANCE_MM, `${JSON.stringify(options)} ${largest}`); assert.deepEqual(wrong, [], JSON.stringify(options));
  }
});

test('our PDF read by its layers gives the same plan as its exact data', async () => {
  const file = await open(new Uint8Array(readFileSync(new URL('../fixtures/sample-flat-import.pdf', import.meta.url))), 'sample.pdf');
  near(file.scale, 25.4 / 1.5, 1e-6); assert.equal(file.found.agree, 2);
  const draft = draftFromDrawing(file, file.guess.roles, file.scale), { largest, wrong } = compareDrafts(exact, draft);
  assert.ok(draft.notes.guessed.some(n => /round a line/.test(n.text)));
  assert.ok(largest <= TOLERANCE_MM, `${largest}`);
  // The names of built-in furniture are only in the exact data.
  assert.deepEqual(wrong.filter(text => !/name: Built-in/.test(text)), []);
});

test('a DXF without a unit is not given one', async () => {
  const file = await open(sampleDxf(plan, { units: null })); assert.equal(file.scale, null);
  assert.equal((await open(sampleDxf(plan, { units: 0 }))).scale, null);
  assert.ok(compareDrafts(exact, draftFromDrawing(file, file.guess.roles, 25.4)).largest <= TOLERANCE_MM);
});

test('unknown layer names are listed, and work once they are chosen', async () => {
  const file = await open(sampleDxf(plan, { rename: { 'A-WALL': 'XYZ-1', 'S-COLS': 'My columns' } }));
  assert.deepEqual(file.guess.unknown, ['XYZ-1']); assert.deepEqual(file.guess.guessed, ['My columns']);
  assert.throws(() => draftFromDrawing(file, file.guess.roles, 25.4), /No walls/);
  assert.deepEqual(compareDrafts(exact, draftFromDrawing(file, { ...file.guess.roles, 'XYZ-1': 'wall' }, 25.4)).wrong, []);
  assert.deepEqual(guessRoles(['flat|A-WALL', 'flat$0$A-DOOR', 'A-WALL-PATT', '0']).roles, { 'flat|A-WALL': 'wall', 'flat$0$A-DOOR': 'door', 'A-WALL-PATT': 'ignore', '0': 'ignore' });
});

test('outlines become straight walls at corners, crossings, steps, rooms and slants', () => {
  const box = (a, b, c, d) => [{ x: a, y: b }, { x: c, y: b }, { x: c, y: d }, { x: a, y: d }], area = list => list.reduce((s, r) => s + (r[2] - r[0]) * (r[3] - r[1]), 0), sorted = list => list.map(r => r.join()).sort();
  // A closed room: the inner outline is a hole, and a pier in it is solid again.
  const ring = solidBoxes([box(0, 0, 4000, 3000), box(100, 100, 3900, 2900), box(2000, 1500, 2300, 1700)]);
  assert.equal(ring.boxes.length, 5); near(area(ring.boxes), 12e6 - 3800 * 2800 + 60000);
  // The same outline twice is still one wall.
  assert.equal(solidBoxes([box(0, 0, 1000, 100), box(0, 0, 1000, 100)]).boxes.length, 1);
  // T: the straight wall runs through, even when the other one is longer.
  const tee = [[0, 0], [1000, 0], [1000, 100], [600, 100], [600, 5000], [500, 5000], [500, 100], [0, 100]].map(([x, y]) => ({ x, y }));
  assert.deepEqual(sorted(solidBoxes([tee]).boxes), ['0,0,1000,100', '500,100,600,5000']);
  // A step in thickness keeps both faces.
  const step = [[0, 0], [3000, 0], [3000, 250], [1000, 250], [1000, 125], [0, 125]].map(([x, y]) => ({ x, y }));
  near(area(solidBoxes([step]).boxes), 3000 * 125 + 2000 * 125);
  const slant = solidBoxes([[{ x: 0, y: 0 }, { x: 1000, y: 800 }, { x: 940, y: 880 }, { x: -60, y: 80 }]]);
  assert.equal(slant.boxes.length, 0); assert.equal(slant.odd.length, 1);
  // Fill triangles inside a wall are not slanted walls.
  assert.equal(solidBoxes([box(0, 0, 300, 300), [{ x: 0, y: 0 }, { x: 300, y: 0 }, { x: 300, y: 300 }]]).odd.length, 0);
});

test('every hinge and swing is read, with and without a drawn frame', () => {
  const T = 125, W = 900;
  for (const axis of ['x', 'y']) for (const first of [true, false]) for (const out of [1, -1]) for (const frame of [true, false]) {
    const turn = (u, v) => axis === 'x' ? { x: u, y: v } : { x: v, y: u }, rect = (a, b, c, d) => axis === 'x' ? [a, b, c, d] : [b, a, d, c];
    const level = out > 0 ? T : 0, hinge = first ? 2000 : 2000 + W, tip = first ? 2000 + W : 2000, dir = Math.sign(tip - hinge);
    const arc = Array.from({ length: 13 }, (_, i) => { const t = Math.PI / 2 * i / 12; return turn(hinge + dir * W * Math.cos(t), level + out * W * Math.sin(t)); });
    const leaf = [turn(hinge, level), turn(hinge + dir * 40, level), turn(hinge + dir * 40, level + out * W), turn(hinge, level + out * W)];
    const inks = [{ layer: 'D', points: arc, closed: false, curve: true }, { layer: 'D', points: leaf, closed: true, curve: false }];
    if (frame) inks.push({ layer: 'D', points: [turn(2000, 0), turn(2000 + W, 0), turn(2000 + W, T), turn(2000, T)], closed: true, curve: false });
    const { openings, problems } = readDoors(inks, [], [rect(0, 0, 2000, T), rect(2000 + W, 0, 5000, T)]), name = `${axis} ${first} ${out} ${frame}`;
    assert.equal(problems.length, 0, name); assert.equal(openings.length, 1, name);
    const [door] = openings; assert.equal(door.kind, 'swing', name);
    door.rect.forEach((v, i) => near(v, rect(2000, 0, 2000 + W, T)[i], 0.5));
    assert.equal(door.hinge, axis === 'x' ? first ? 'left' : 'right' : first ? 'down' : 'up', name);
    assert.equal(door.swing, axis === 'x' ? out > 0 ? 'up' : 'down' : out > 0 ? 'right' : 'left', name);
  }
});

test('double and sliding doors, and a swing that is not beside a wall', () => {
  const quarter = (cx, from, r) => ({ layer: 'D', closed: false, curve: true, points: Array.from({ length: 13 }, (_, i) => { const t = (from + 90 * i / 12) * Math.PI / 180; return { x: cx + r * Math.cos(t), y: 125 + r * Math.sin(t) }; }) }), solids = [[0, 0, 1000, 125], [2600, 0, 4000, 125]];
  const { openings: [double, ...more] } = readDoors([quarter(1000, 0, 800), quarter(2600, 90, 800)], [], solids);
  assert.equal(more.length, 0); assert.deepEqual([double.kind, double.hinge, double.swing], ['double', null, 'up']); assert.deepEqual(double.rect, [1000, 0, 2600, 125]);
  const panel = (a, b, c, d) => ({ layer: 'D', closed: true, curve: false, points: [{ x: a, y: b }, { x: c, y: b }, { x: c, y: d }, { x: a, y: d }] });
  const slides = readDoors([panel(1000, 0, 1850, 62), panel(1750, 62, 2600, 125)], [], solids).openings;
  assert.deepEqual(slides.map(s => [s.kind, s.guessed, s.rect]), [['sliding', undefined, [1000, 0, 2600, 125]]]);
  assert.match(readDoors([panel(1000, 0, 2600, 125)], [], solids).openings[0].guessed, /sliding/);
  const lost = readDoors([quarter(9000, 0, 800)], [], solids); assert.equal(lost.openings.length, 0); assert.equal(lost.problems.length, 1);
});

test('written lengths are read, and dashes join into one line', () => {
  for (const [text, mm] of [[`11' 1"`, 3378.2], [`5'-0 1/2"`, 1536.7], ['133in', 3378.2], ['3378mm', 3378], ['3.4 m', 3400], ['3378', null], ['KITCHEN', null], [`0"`, null], ['1/0"', null]]) { const v = parseLength(text); if (mm === null) assert.equal(v, null, text); else near(v, mm, 0.01); }
  const dash = (a, b) => ({ layer: 'x', closed: false, curve: false, points: [{ x: a, y: 0 }, { x: b, y: 0 }] });
  assert.deepEqual(straightLines([dash(0, 200), dash(250, 450), dash(500, 700), dash(2000, 2200)]).map(l => [l.from, l.to]), [[0, 700], [2000, 2200]]);
});

test('a scale needs dimensions that agree', () => {
  const drawing = pairs => ({ groups: [], layers: ['D'], labels: pairs.map(([text, , y]) => ({ layer: 'D', text, x: 50, y: y + 4, height: 5, angle: 0 })), inks: pairs.map(([, length, y]) => ({ layer: 'D', closed: false, curve: false, points: [{ x: 50 - length / 2, y }, { x: 50 + length / 2, y }] })) });
  const point = 25.4 / 72, at50 = mm => mm / 50 / point;
  assert.equal(findScale(drawing([['3000 mm', at50(3000), 0], ['4500 mm', at50(4500), 100], ['1200 mm', at50(1200), 200]])).name, '1:50');
  assert.equal(findScale(drawing([['3000 mm', 100, 0], ['4500 mm', 40, 100]])), null);
  assert.equal(findScale(drawing([['3000 mm', at50(3000), 0]])), null);
  assert.equal(findScale(drawing([['3000', at50(3000), 0], ['4500', at50(4500), 100]])), null);
});

test('damaged and hostile DXF files give a clear message', async () => {
  const text = value => new TextEncoder().encode(value), dxf = (blocks, entities) => text(`0\nSECTION\n2\nBLOCKS\n${blocks}0\nENDSEC\n0\nSECTION\n2\nENTITIES\n${entities}0\nENDSEC\n0\nEOF\n`);
  const whole = new TextDecoder().decode(sampleDxf(plan));
  assert.throws(() => readDxf(text(whole.slice(0, whole.length / 2))), /cut short|damaged/);
  assert.throws(() => readDxf(text('hello\nworld\n')), /not a DXF/);
  assert.throws(() => readDxf(text('AutoCAD Binary DXF\r\n\x1a\0')), /binary DXF/);
  assert.throws(() => readDxf(text('0\nSECTION\n2\nHEADER\n0\nENDSEC\n0\nEOF\n')), /no drawing/);
  await assert.rejects(readPlanFile('a.dxf', dxf('', ''), pdf), /no lines/);
  // A block that holds itself, and blocks that multiply, must stop.
  assert.equal(readDxf(dxf('0\nBLOCK\n2\nA\n0\nINSERT\n2\nA\n0\nLINE\n10\n0\n20\n0\n11\n5\n21\n0\n0\nENDBLK\n', '0\nINSERT\n2\nA\n')).drawing.inks.length, 8);
  const many = '0\nBLOCK\n2\nA\n0\nLINE\n10\n0\n20\n0\n11\n5\n21\n0\n0\nENDBLK\n0\nBLOCK\n2\nB\n0\nINSERT\n2\nA\n70\n200\n71\n200\n44\n1\n45\n1\n0\nENDBLK\n';
  assert.throws(() => readDxf(dxf(many, '0\nINSERT\n2\nB\n70\n200\n71\n200\n')), /too many lines/);
  assert.equal(readDxf(dxf('', '0\nLINE\n10\nNaN\n20\n1e999\n11\n5\n21\n0\n0\nTEXT\n1\n<img src=x onerror=1>\n')).drawing.labels.length, 1);
  await assert.rejects(readPlanFile('a.dwg', text('AC1032'), pdf), /save the drawing as DXF/);
});

test('corrections change the plan and nothing else', async () => {
  const draft = await draftOf(), slide = draft.openings.find(o => o.kind === 'sliding'), sofa = draft.furniture.find(f => f.item === 'sofa_3'), tv = draft.furniture.find(f => f.item === 'tv');
  assert.deepEqual(applyFixes(draft, NO_FIXES).furniture, draft.furniture);
  const fixed = applyFixes(draft, { openings: { [slide.id]: { kind: 'open', hinge: null, swing: null } }, furniture: { [sofa.id]: { front: 'left', name: 'Settee' }, [tv.id]: { leaveOut: true } } });
  assert.equal(fixed.openings.find(o => o.id === slide.id).kind, 'open'); assert.equal(fixed.furniture.length, 11);
  const after = fixed.furniture.find(f => f.id === sofa.id); assert.deepEqual([after.name, after.front, after.width, after.depth], ['Settee', 'left', sofa.depth, sofa.width]);
  assert.ok(fixed.notes.leftOut.some(n => /left out by you/.test(n.text)));
});

test('a wrong face is measured by its own depth, also where two meet', () => {
  const xs = [0, 1, 500, 501], ys = [0, 1, 800], ell = (i, j) => (j === 0 && i >= 0 && i < 3) || (i === 0 && j === 1);
  near(wrongSize(ell, xs, ys, 0, 0), 1); near(wrongSize((i, j) => i >= 0 && j >= 0 && i < 3 && j < 2, xs, ys, 0, 0), 501);
});
