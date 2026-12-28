import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as acad from '@node-projects/acad-ts';
import { compareDrafts } from '../../scripts/compare-drafts.mjs';
import { TOLERANCE_MM } from '../../src/lib/home/import/check-home.ts';
import { read360 } from '../../src/lib/home/import/read-360.ts';
import { draftFromDrawing } from '../../src/lib/home/import/read-drawing.ts';
import { readDwg } from '../../src/lib/home/import/read-dwg.ts';
import { readDxf } from '../../src/lib/home/import/read-dxf.ts';
import { readPlanFile } from '../../src/lib/home/import/read-file.ts';
import { sampleDwg } from '../helpers/sample-dwg.mjs';
import { sampleDxf } from '../helpers/sample-dxf.mjs';

const plan = JSON.parse(readFileSync(new URL('../fixtures/sample-flat-import.json', import.meta.url), 'utf8')), exact = read360(plan);
const openDwg = async bytes => readDwg(acad, bytes);
const open = async (name, bytes) => { const read = await readPlanFile(name, bytes, async () => assert.fail('no PDF'), { openDwg }); assert.equal(read.kind, 'drawing'); return read.file; };
const draftOf = (file, scale = file.scale) => draftFromDrawing(file, file.guess.roles, scale);

test('a DWG gives the same plan as the DXF, in every format from 2000 on', async () => {
  const dxf = draftOf(await open('a.dxf', sampleDxf(plan)));
  for (const version of ['AC1015', 'AC1018', 'AC1021', 'AC1024', 'AC1027', 'AC1032']) {
    const bytes = sampleDwg(plan, {}, version);
    assert.equal(new TextDecoder().decode(bytes.subarray(0, 6)), version);
    const file = await open('a.dwg', bytes), draft = draftOf(file), same = compareDrafts(dxf, draft), right = compareDrafts(exact, draft);
    assert.equal(file.source, 'dwg'); assert.equal(file.scale, 25.4); assert.deepEqual(file.lost, [], version);
    assert.ok(same.largest < 0.001, `${version} ${same.largest}`); assert.deepEqual(same.wrong, [], version);
    assert.ok(right.largest <= TOLERANCE_MM); assert.deepEqual(right.wrong, [], version);
    assert.deepEqual([draft.walls, draft.columns, draft.windows, draft.openings, draft.furniture, draft.rooms].map(l => l.length), [17, 5, 4, 5, 12, 4]);
  }
});

test('a DWG without a unit is not given one, and other units keep the sizes', async () => {
  assert.equal((await open('a.dwg', sampleDwg(plan, { units: 0 }))).scale, null);
  const file = await open('a.dwg', sampleDwg(plan, { units: 4, unit: 1, angle: 90 }));
  assert.equal(file.scale, 1); assert.ok(compareDrafts(exact, draftOf(file)).largest <= TOLERANCE_MM);
});

test('damaged and wrong DWG files give a clear message', async () => {
  const good = sampleDwg(plan), text = value => new TextEncoder().encode(value);
  for (const [name, bytes, message] of [
    ['text', text('hello world'), /not a DWG/], ['header only', good.slice(0, 200), /damaged.*save the drawing as DXF/], ['half', good.slice(0, good.length / 2), /damaged/],
    ['noise', good.map((v, i) => i > 5000 && i % 97 === 0 ? v ^ 255 : v), /damaged/], ['empty', new Uint8Array(0), /empty/],
  ]) await assert.rejects(open('a.dwg', bytes), error => { assert.match(error.message, message, name); return true; });
  await assert.rejects(readPlanFile('a.dwg', good, async () => assert.fail()), /save the drawing as DXF/);
});

test('objects that the DWG library drops are listed', () => {
  const says = message => ({ DwgReader: { readFromStream: (_, hear) => { for (const m of [message, message, 'XRecord reference not found 1|2']) hear({}, { message: m }); return {}; } }, DxfWriter: { writeToStream: out => out.write(new TextDecoder().decode(sampleDxf(plan))) } });
  for (const [message, note] of [['Could not read AEC_WALL number 512 with handle: 9', /^2 × AEC_WALL/], ['Unlisted object with DXF name AEC_DOOR has been read as an UnknownEntity', /^2 × AEC_DOOR/], ['Entity not implemented: Mesh', /^2 × Mesh/]]) {
    const { lost } = readDwg(says(message), new TextEncoder().encode('AC1032')); assert.equal(lost.length, 1); assert.match(lost[0], note);
  }
});

test('linked drawings and unknown objects in a CAD file are listed, not lost', async () => {
  const more = '0\nMLINE\n8\nA-WALL\n0\nMLINE\n8\nA-WALL\n0\nHATCH\n8\nA-WALL\n0\nINSERT\n8\n0\n2\nSite plan\n10\n0\n20\n0\n', block = '0\nBLOCK\n8\n0\n2\nSite plan\n70\n4\n1\nsite.dwg\n10\n0\n20\n0\n0\nENDBLK\n';
  const text = new TextDecoder().decode(sampleDxf(plan)).replace('2\nBLOCKS\n', `2\nBLOCKS\n${block}`).replace('2\nENTITIES\n', `2\nENTITIES\n${more}`);
  const { lost } = readDxf(new TextEncoder().encode(text));
  assert.equal(lost.length, 2); assert.match(lost[0], /^Site plan: .*another drawing file/); assert.match(lost[1], /^2 × MLINE/);
  const draft = draftOf(await open('a.dxf', new TextEncoder().encode(text)));
  assert.ok(draft.notes.leftOut.some(n => /MLINE/.test(n.text))); assert.equal(draft.walls.length, 17);
  assert.deepEqual(readDxf(sampleDxf(plan)).lost, []);
});
