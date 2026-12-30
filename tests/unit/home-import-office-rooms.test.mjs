import assert from 'node:assert/strict';
import test from 'node:test';
import { buildHome } from '../../src/lib/home/import/build-home.ts';
import { TOLERANCE_MM, checkHome } from '../../src/lib/home/import/check-home.ts';
import { guessRoles } from '../../src/lib/home/import/layer-roles.ts';
import { draftFromDrawing } from '../../src/lib/home/import/read-drawing.ts';
import { readPlanFile } from '../../src/lib/home/import/read-file.ts';
import { namesRoom, roomLabels } from '../../src/lib/home/import/room-names.ts';
import { gapsAndGlass } from '../../src/lib/home/import/wall-gaps.ts';
import { detectRooms } from '../../src/lib/home/rooms.ts';
import { looseFlat, officeDxf } from '../helpers/office-dxf.mjs';

const label = (text, x = 0, y = 0, layer = 'T') => ({ layer, text, x, y, height: 100, angle: 0 });
const open = async items => { const { file } = await readPlanFile('a.dxf', officeDxf(items), async () => assert.fail('no PDF')); const draft = draftFromDrawing(file, file.guess.roles, 25.4); let n = 0; const built = buildHome(draft, () => `e${++n}`); return { file, draft, home: built.home, report: checkHome(draft, built), rooms: detectRooms(built.home) }; };

test('short, misspelled and spaced layer names are proposed', () => {
  const { roles, unknown } = guessRoles(['COLUM', 'Glass', 'HACH BRICK', 'FUR1', 'T E X T', 'Colour', 'Misc'], [label('LIVING', 0, 0, 'T E X T'), label('13\'-0"X14\'-2"', 0, 0, 'T E X T'), label('KITCHEN', 0, 0, 'Misc')]);
  assert.deepEqual(roles, { COLUM: 'column', Glass: 'window', 'HACH BRICK': 'ignore', FUR1: 'furniture', 'T E X T': 'room', Colour: 'ignore', Misc: 'ignore' });
  assert.deepEqual(unknown, ['Colour', 'Misc']);
});

test('room names lose their size, short names are written out and notes are not rooms', () => {
  const names = roomLabels([label('BED-1   9\'-10"X15\'-6"'), label('VER', 5000), label('5\'-0" x 5\'-5"', 5000, -150), label('TV', 9000), label('UP'), label('N'), label('GROUND FLOOR PLAN'), label('R.FR'), label('STORE', 20000), label('3000x2500', 20000, 150)]);
  assert.deepEqual(names.map(n => [n.name, n.written?.map(Math.round)]), [['BED-1', [2997, 4724]], ['Verandah', [1524, 1651]], ['STORE', [3000, 2500]]]);
  assert.ok(namesRoom('LIVING') && !namesRoom('SCALE 1:100') && !namesRoom('W'));
  const began = performance.now(); roomLabels([label(`${"1'".repeat(100_000)}x`), label(`${' '.repeat(100_000)}x`)]); assert.ok(performance.now() - began < 500);
});

test('a flat drawn with loose lines gets its doors, windows, names and rooms', async () => {
  const { draft, report, rooms, home } = await open(looseFlat());
  assert.equal(rooms.length, 3); assert.ok(report.largestError <= TOLERANCE_MM, `${report.largestError} ${report.errors[0].id}`);
  assert.deepEqual(draft.openings.map(o => o.kind).sort(), ['double', 'open', 'swing']); assert.equal(draft.windows.length, 3); assert.equal(draft.columns.length, 4);
  assert.deepEqual(rooms.map(r => r.name).sort(), ['Guest bed', 'KITCHEN', 'LIVING']);
  const swing = draft.openings.find(o => o.kind === 'swing'); assert.equal(Math.round(swing.box.y1 - swing.box.y0), 914); assert.equal(swing.hinge, 'down'); assert.equal(swing.swing, 'right');
  assert.equal(report.written.length, 3); assert.equal(report.written.filter(w => w.agrees).length, 2);
  assert.match(report.written[0].text, /KITCHEN: written 8'-0" x 9'-0", built .* different/);
  assert.ok(report.guessed.some(n => /no door drawn/.test(n.text)) && report.guessed.some(n => /lines that cross a gap in a wall/.test(n.text)));
  assert.equal(Object.values(home.elements).filter(e => e.kind === 'door').length, 3);
});

test('a written size in a space that does not close is said, not hidden', async () => {
  const { report } = await open(looseFlat().filter(i => i.layer !== 'Glass')); assert.ok(report.written.some(w => !w.agrees && /no closed room/.test(w.text)));
});

test('a gap is a doorway only when somebody can walk through it', () => {
  const read = (walls, glass = []) => gapsAndGlass(walls, [], glass, [], [], []).doorways.length;
  assert.equal(read([[0, 0, 2000, 127], [2900, 0, 5000, 127]]), 1);
  assert.equal(read([[0, 0, 2000, 127], [4500, 0, 5000, 127]]), 0, 'too wide');
  assert.equal(read([[0, 0, 2000, 127], [2900, 0, 5000, 127], [1000, 300, 4000, 427]]), 0, 'a wall close beside it');
  // A corridor: the wall between two rooms ends at the corridor wall, and the other corridor wall is opposite.
  assert.equal(read([[0, 1000, 5000, 1127], [2000, 1127, 2127, 4000], [0, -127, 5000, 0]]), 0, 'across a corridor');
});
