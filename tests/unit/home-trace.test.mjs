import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MAX_PICTURE_PIXELS, newPlace, pictureSize, rotatePlace, scalePlace, straighten, toPicture, toPlan, traceSnap, traceThickness, turnOf, validPlace } from '../../src/lib/home/trace.ts';
import { drawWall } from '../../src/lib/home/draw-wall.ts';
import { emptyHome, homeData, parseHomes } from '../../src/lib/home/model.ts';
import { walls, wallLength } from '../../src/lib/home/geometry.ts';
import { detectRooms } from '../../src/lib/home/rooms.ts';
import { snapPoint } from '../../src/lib/home/snap.ts';

const near = (a, b, d = 1e-6) => assert.ok(Math.abs(a - b) <= d, `${a} is not ${b}`);
const nearPoint = (p, x, y, d = 1e-3) => { near(p.x, x, d); near(p.y, y, d); };
const ids = () => { let n = 0; return () => `n${++n}`; };
const PROPS = { thickness: 100, height: 2800, role: 'interior' };
const draw = (home, a, b, newId) => drawWall(home, { point: { x: a[0], y: a[1] } }, { point: { x: b[0], y: b[1] } }, PROPS, newId);

test('two points and a real length set the scale and keep the first point in place', () => {
  const place = { ...newPlace(1000, 800), rotation: 30 }, a = { x: 100, y: 200 }, b = { x: 500, y: 500 }, before = toPlan(place, a);
  const next = scalePlace(place, a, b, 5000), pa = toPlan(next, a), pb = toPlan(next, b);
  near(next.mm, 10); nearPoint(pa, before.x, before.y); near(Math.hypot(pb.x - pa.x, pb.y - pa.y), 5000, 1e-6);
  const back = toPicture(next, pb); nearPoint(back, 500, 500);
  assert.equal(place.scale, null, 'a new picture has no scale'); assert.equal(next.scale, 'points');
});

test('turning keeps the middle of the visible part, and straighten levels a line', () => {
  const place = { ...newPlace(1000, 800), mm: 5, crop: [200, 100, 600, 500] }, middle = { x: 400, y: 300 }, before = toPlan(place, middle);
  const turned = rotatePlace(place, 90); assert.equal(turned.rotation, 90); nearPoint(toPlan(turned, middle), before.x, before.y);
  const a = { x: 100, y: 100 }, b = { x: 900, y: 128 }, level = straighten(place, a, b), pa = toPlan(level, a), pb = toPlan(level, b);
  near(pa.y, pb.y); assert.ok(pb.x > pa.x);
  const c = { x: 100, y: 100 }, d = { x: 90, y: 700 }, upright = straighten(place, c, d); near(toPlan(upright, c).x, toPlan(upright, d).x);
  near(turnOf(350 + 20), 10); near(turnOf(-190), 170);
});

test('a saved place is checked before use', () => {
  const place = newPlace(1000, 800);
  assert.deepEqual(validPlace(JSON.parse(JSON.stringify(place)), 1000, 800), place);
  for (const bad of [null, {}, { ...place, mm: 0 }, { ...place, mm: Infinity }, { ...place, x: NaN }, { ...place, crop: [0, 0, 5000, 10] }, { ...place, crop: [10, 10, 10, 20] }, { ...place, fade: 3 }]) assert.equal(validPlace(bad, 1000, 800), null);
});

/** Two walls that meet in a corner, drawn as faces: 254 mm at the top and 127 mm at the left. One picture unit is 10 mm. */
const place = { ...newPlace(1000, 1000), x: 0, y: 0, mm: 10, scale: 'points' };
const corner = new Float32Array([0, 0, 500, 0, 12.7, 25.4, 500, 25.4, 0, 0, 0, 400, 12.7, 25.4, 12.7, 400]);
test('the wall tool finds the middle of a wall, its corner and its thickness', () => {
  const mid = traceSnap(corner, place, { x: 2503, y: 90 }, 40, true); assert.equal(mid.kind, 'trace-centre'); nearPoint(mid.point, 2503, 127);
  const join = traceSnap(corner, place, { x: 80, y: 150 }, 40, true); assert.equal(join.kind, 'trace-corner'); nearPoint(join.point, 63.5, 127);
  const outside = traceSnap(corner, place, { x: 2500, y: -25 }, 40, true); nearPoint(outside.point, 2500, 127, 1e-3);
  near(traceThickness(corner, place, { x: 63.5, y: 127 }, { x: 5000, y: 127 }), 254, 0.01);
  near(traceThickness(corner, place, { x: 63.5, y: 127 }, { x: 63.5, y: 4000 }), 127, 0.01);
  assert.equal(traceThickness(corner, place, { x: 2000, y: 1500 }, { x: 4000, y: 1500 }), null);
  assert.equal(traceSnap(corner, place, { x: 2500, y: 2000 }, 40, true), null);
});
test('other tools find corners and lines, also when the picture is turned', () => {
  const end = traceSnap(corner, place, { x: 150, y: 270 }, 40, false); assert.equal(end.kind, 'trace-corner'); nearPoint(end.point, 127, 254);
  const line = traceSnap(corner, place, { x: 2500, y: 20 }, 40, false); assert.equal(line.kind, 'trace-line'); nearPoint(line.point, 2500, 0);
  const turned = rotatePlace(place, 37), at = toPlan(turned, { x: 250, y: 11 }), want = toPlan(turned, { x: 250, y: 12.7 }), got = traceSnap(corner, turned, at, 40, true);
  nearPoint(got.point, want.x, want.y, 1e-2);
});
test('while tracing, points are not moved to the grid, and wall corners still come first', () => {
  const home = draw(emptyHome(), [63.5, 127], [5000, 127], ids()).home, options = { enabled: true, tolerance: 40, grid: 50, trace: { lines: new Float32Array(), place, centre: true } };
  assert.equal(snapPoint(home, { x: 70, y: 130 }, options).kind, 'node');
  nearPoint(snapPoint(home, { x: 1234.4, y: 3021.3 }, options).point, 1234.4, 3021.3);
  nearPoint(snapPoint(home, { x: 1234.4, y: 3021.3 }, { ...options, trace: undefined }).point, 1250, 3000);
});

test('walls that cross are cut and joined', () => {
  const newId = ids();
  let home = draw(emptyHome(), [0, 1000], [4000, 1000], newId).home;
  const crossed = draw(home, [2000, 0], [2000, 3000], newId); home = crossed.home;
  assert.equal(walls(home).length, 4);
  const [id] = Object.entries(home.nodes).find(([, p]) => p.x === 2000 && p.y === 1000);
  assert.equal(walls(home).filter(w => w.startNode === id || w.endNode === id).length, 4);
  assert.ok(homeData(home));
});
test('two walls across a room give four rooms, with nothing left over', () => {
  const newId = ids(); let home = emptyHome();
  for (const [a, b] of [[[0, 0], [6000, 0]], [[6000, 0], [6000, 4000]], [[6000, 4000], [0, 4000]], [[0, 4000], [0, 0]], [[3000, 0], [3000, 4000]], [[0, 2000], [6000, 2000]]]) home = draw(home, a, b, newId).home;
  assert.equal(detectRooms(home).length, 4);
  const pairs = walls(home).map(w => [w.startNode, w.endNode].sort().join()); assert.equal(new Set(pairs).size, pairs.length);
});
test('a wall drawn over another does not double it, and a loose end is joined', () => {
  const newId = ids(); let home = draw(emptyHome(), [1000, 0], [2000, 0], newId).home;
  home = draw(home, [0, 0], [3000, 0], newId).home;
  assert.deepEqual(walls(home).map(w => Math.round(wallLength(home, w))).sort(), [1000, 1000, 1000]);
  // This wall stops 30 mm before the middle of the next one, inside its thickness.
  home = draw(emptyHome(), [0, 0], [970, 0], newId).home; home = draw(home, [1000, -1000], [1000, 1000], newId).home;
  assert.equal(walls(home).length, 3); assert.ok(Object.values(home.nodes).some(p => p.x === 1000 && p.y === 0)); assert.ok(!Object.values(home.nodes).some(p => p.x === 970));
});
test('a door at a crossing is reported when it cannot stay', () => {
  const newId = ids(), first = draw(emptyHome(), [0, 0], [2000, 0], newId), wall = walls(first.home)[0];
  const door = { id: 'door', kind: 'door', parentId: wall.id, offset: 1000, width: 900, height: 2100, depth: 100, subtype: 'swing', hinge: 'left', swing: 'left' };
  const home = { ...first.home, elements: { ...first.home.elements, door } };
  assert.equal(draw(home, [1000, -900], [1000, 900], newId).blocked, true);
  assert.equal(draw(home, [1000, -900], [1000, 900], newId).home, home, 'nothing changes');
  assert.equal(draw(home, [300, -900], [300, 900], newId).blocked, false);
});

test('the type and size of a picture come from its content', () => {
  const png = (w, h) => { const b = new Uint8Array(33); b.set([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82]); new DataView(b.buffer).setUint32(16, w); new DataView(b.buffer).setUint32(20, h); return b; };
  assert.deepEqual(pictureSize(png(640, 480)), { type: 'image/png', width: 640, height: 480 });
  const jpeg = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc2, 0, 11, 8, 1, 0x2c, 2, 0x58, 1, 1, 17, 0]);
  assert.deepEqual(pictureSize(jpeg), { type: 'image/jpeg', width: 600, height: 300 });
  const webp = new Uint8Array(30); webp.set([...'RIFF'].map(c => c.charCodeAt(0))); webp.set([...'WEBPVP8X'].map(c => c.charCodeAt(0)), 8); webp.set([0x7f, 2, 0, 0xdf, 1, 0], 24);
  assert.deepEqual(pictureSize(webp), { type: 'image/webp', width: 640, height: 480 });
  assert.equal(pictureSize(new TextEncoder().encode('<svg onload="x"></svg> and more text here')), null);
  assert.equal(pictureSize(jpeg.subarray(0, 9)), null); assert.equal(pictureSize(png(0, 5)), null);
  assert.ok(MAX_PICTURE_PIXELS <= 120_000_000);
});
test('homes saved before tracing stay the same', () => {
  const raw = JSON.stringify(JSON.parse(readFileSync(new URL('../fixtures/home-saved-2026-12.json', import.meta.url), 'utf8')).envelope), state = parseHomes(raw);
  assert.equal(state.status, 'ready'); assert.deepEqual(state.homes, JSON.parse(raw).homes.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)));
});

// ---------- files ----------
import { readPlanFile } from '../../src/lib/home/import/read-file.ts';
import { straightLines, traceDrawing } from '../../src/lib/home/import/trace-file.ts';
const pdfjs = () => import('pdfjs-dist/legacy/build/pdf.mjs');
/** Our own PDF without its data and its layers: only lines and text are left. */
const plainPdf = () => new Uint8Array(Buffer.from(readFileSync(new URL('../fixtures/sample-flat-import.pdf', import.meta.url)).toString('latin1').replaceAll('360-plan.json', '360-none.json').replace('/OCProperties', '/XXProperties'), 'latin1'));
test('a PDF without layers opens for tracing, with its lines and its written scale', async () => {
  const read = await readPlanFile('Unknown.pdf', plainPdf(), pdfjs); assert.equal(read.kind, 'trace');
  const sheet = await read.file.read(0); assert.equal(read.file.pages, 1); assert.ok(sheet.lines.length > 400);
  assert.match(sheet.known.text, /written sizes agree/);
  // Wall WL2 of the invented flat: from x 120 to 200 inches, 5 inches thick, on an even longer outside face.
  const at = (x, y) => ({ x: x * 25.4 / sheet.known.mm, y: y * 25.4 / sheet.known.mm }), p = { ...newPlace(sheet.width, sheet.height, sheet.known) };
  const middle = traceSnap(sheet.lines, p, toPlan(p, { x: at(160 + 40, 0).x, y: sheet.height - at(0, 40 + 2.3).y }), 60, true);
  assert.equal(middle.kind, 'trace-centre'); near(sheet.height - toPicture(p, middle.point).y, at(0, 42.5).y, 1);
  near(traceThickness(sheet.lines, p, middle.point, { x: middle.point.x + 800, y: middle.point.y }), 127, 0.5); read.file.close();
});
test('pictures are checked, and a layered PDF can also be traced', async () => {
  await assert.rejects(readPlanFile('photo.jpg', new Uint8Array(200), pdfjs), /could not be read/);
  await assert.rejects(readPlanFile('photo.heic', new Uint8Array(200), pdfjs), /HEIC/);
  const layered = new Uint8Array(readFileSync(new URL('../fixtures/sample-flat-import.pdf', import.meta.url)));
  assert.equal((await readPlanFile('a.pdf', layered, pdfjs)).kind, 'plan'); const forced = await readPlanFile('a.pdf', layered, pdfjs, { trace: true }); assert.equal(forced.kind, 'trace'); forced.file.close();
});
test('a CAD drawing becomes a picture of known size, and only the longest lines are kept', async () => {
  const drawing = { inks: [{ layer: 'X', points: [{ x: 0, y: 0 }, { x: 100, y: 0 }], closed: false, curve: false }, { layer: 'X', points: [{ x: 0, y: 0 }, { x: 0, y: 50 }], closed: false, curve: false }], labels: [], groups: [], layers: ['X'] };
  const sheet = await traceDrawing(drawing, { mm: 25.4, scale: 'file', text: '' }, 'dxf').read(0), [x1, , x2] = sheet.lines;
  near((x2 - x1) * sheet.known.mm, 2540, 0.01);
  const few = straightLines(drawing, [1, 0, 0, 1, 0, 0], 1); assert.equal(few.dropped, 1); assert.deepEqual([...few.lines], [0, 0, 100, 0]);
});
test('a wall runs on through a corner column that is thicker than the wall', () => {
  // A 305 mm column at 0, 0 with a 127 mm wall to the right and one downwards. Faces are flush on the outside.
  const c = 30.5, w = 12.7, lines = new Float32Array([0, 0, c, 0, c, 0, c, c, c, c, 0, c, 0, c, 0, 0, c, 0, 400, 0, c, w, 400, w, 0, c, 0, 400, w, c, w, 400]);
  for (const p of [{ x: 40, y: 80 }, { x: 63, y: 63 }, { x: 110, y: 30 }]) { const got = traceSnap(lines, place, p, 30, true); assert.equal(got.kind, 'trace-corner'); nearPoint(got.point, 63.5, 63.5); }
});
test('in a door gap the point stays on the line of the wall and does not jump to its end', () => {
  const lines = new Float32Array([0, 0, 200, 0, 0, 12.7, 200, 12.7]), got = traceSnap(lines, place, { x: 2450, y: 80 }, 30, true);
  assert.equal(got.kind, 'trace-centre'); nearPoint(got.point, 2450, 63.5);
});
test('parts of a CAD drawing that stand far apart become pages, the fullest first', async () => {
  const box = (x, y, n) => Array.from({ length: n }, (_, i) => ({ layer: 'X', points: [{ x: x + i, y }, { x: x + i, y: y + 100 }], closed: false, curve: false }));
  const drawing = { inks: [...box(0, 0, 30), ...box(5000, 0, 60), ...box(9e6, 9e6, 2)], labels: [{ layer: 'X', text: 'far', x: 9e6, y: 9e6, height: 5, angle: 0 }], groups: [], layers: ['X'] };
  const file = traceDrawing(drawing, { mm: 25.4, scale: 'file', text: '' }, 'dwg'); assert.equal(file.pages, 2);
  const [a, b] = [await file.read(0), await file.read(1)]; assert.equal(a.lines.length / 4, 60); assert.equal(b.lines.length / 4, 30); assert.equal(a.apart, 32); assert.ok(a.height * a.known.mm < 5000);
});
