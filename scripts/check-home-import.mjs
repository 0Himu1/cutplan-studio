/**
 * Measures how exactly a plan file becomes a home.
 * Usage: node scripts/check-home-import.mjs <plan.pdf | plan.dxf | plan.dwg | plan.json> [--names] [--exact=<exact plan.json>]
 * With --exact, a PDF is read by its layers only, and the plan is also compared with the exact one.
 */
import { readFileSync } from 'node:fs';
import { buildHome } from '../src/lib/home/import/build-home.ts';
import { TOLERANCE_MM, checkHome } from '../src/lib/home/import/check-home.ts';
import { readPlanFile } from '../src/lib/home/import/read-file.ts';
import { read360 } from '../src/lib/home/import/read-360.ts';
import { draftFromDrawing } from '../src/lib/home/import/read-drawing.ts';
import { readDwg } from '../src/lib/home/import/read-dwg.ts';
import { homeData } from '../src/lib/home/model.ts';
import { detectRooms } from '../src/lib/home/rooms.ts';
import { compareDrafts } from './compare-drafts.mjs';

const [path, ...flags] = process.argv.slice(2), exactPath = flags.find(f => f.startsWith('--exact='))?.slice(8);
if (!path) { console.error('Give the path of a plan file.'); process.exit(2); }
const result = await readPlanFile(path, new Uint8Array(readFileSync(path)), () => import('pdfjs-dist/legacy/build/pdf.mjs'), { useAttachment: !exactPath, openDwg: async bytes => readDwg(await import('@node-projects/acad-ts'), bytes) });
if (result.kind === 'drawing') {
  const { file } = result;
  if (!file.scale) { console.error('The file does not give its size.'); process.exit(2); }
  console.log(`scale ${file.scale.toFixed(4)} mm per unit${file.found ? ` (${file.found.name ?? 'measured'}, ${file.found.agree} of ${file.found.total} dimensions agree)` : ''}, unknown layers ${file.guess.unknown.length}`);
  Object.assign(result, { kind: 'plan', draft: draftFromDrawing(file, file.guess.roles, file.scale) });
}
if (result.kind !== 'plan') { console.error('This is a layout file, so there is no source to compare with.'); process.exit(2); }
let n = 0;
const built = buildHome(result.draft, () => `e${++n}`), clean = homeData(JSON.parse(JSON.stringify(built.home)));
const report = checkHome(result.draft, built);
for (const [kind, { found, built: ok }] of Object.entries(report.counts)) if (found) console.log(`${kind.padEnd(10)} ${ok} of ${found}${ok < found ? '  <--' : ''}`);
console.log(`largest error ${report.largestError.toFixed(4)} mm (limit ${TOLERANCE_MM})`);
for (const e of report.errors.slice(0, 5)) console.log(`  ${e.kind} ${e.id}: ${e.error.toFixed(4)} mm`);
console.log(`app walls ${Object.values(built.home.elements).filter(e => e.kind === 'wall').length}, joins ${built.home.joins?.length ?? 0}, rooms ${detectRooms(built.home).length}, saves ${clean ? 'yes' : 'NO'}, guessed ${report.guessed.length}, changed ${report.changed.length}, left out ${report.leftOut.length}`);
let near = true;
if (exactPath) {
  const { errors, largest, wrong } = compareDrafts(read360(JSON.parse(readFileSync(exactPath, 'utf8'))), result.draft), kinds = [...new Set(errors.map(e => e.kind))];
  console.log(`against the exact plan: largest error ${largest.toFixed(2)} mm; ${kinds.map(k => { const all = errors.filter(e => e.kind === k); return `${k} ${all.filter(e => e.error <= TOLERANCE_MM).length}/${all.length}`; }).join(', ')}`);
  for (const e of errors.slice(0, 5)) console.log(`  ${e.kind} ${e.id}: ${e.error.toFixed(2)} mm`);
  for (const text of wrong) console.log(`  differs: ${text}`);
  near = largest <= TOLERANCE_MM;
}
if (flags.includes('--names')) { for (const key of ['guessed', 'changed', 'leftOut']) for (const note of report[key]) console.log(`${key}: ${note.text}`); for (const r of detectRooms(built.home)) console.log(`room ${r.name} ${(r.areaM2 / 0.09290304).toFixed(1)} sft`); for (const f of Object.values(built.home.elements)) if (f.kind === 'furniture') console.log(`${f.product} | ${f.name} | ${Math.round(f.width)}x${Math.round(f.depth)}`); }
process.exit(clean && report.largestError <= TOLERANCE_MM && near ? 0 : 1);
