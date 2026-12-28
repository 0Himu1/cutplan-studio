/** Writes src/lib/home/import/furniture-library.ts. Usage: node scripts/make-furniture-library.mjs <furniture-library.dxf> <furniture-library.json> */
import { readFileSync, writeFileSync } from 'node:fs';
import { rectOf } from '../src/lib/home/import/drawing.ts';
import { readDxf } from '../src/lib/home/import/read-dxf.ts';

const target = new URL('../src/lib/home/import/furniture-library.ts', import.meta.url);
try { readFileSync(target); } catch { writeFileSync(target, 'export const LIBRARY: [string, string, string, number, number, string][] = [];\n'); }
const { marksOf } = await import('../src/lib/home/import/library-match.ts');
const [dxf, json] = process.argv.slice(2), { drawing } = readDxf(new Uint8Array(readFileSync(dxf))), rows = [];
for (const [item, info] of Object.entries(JSON.parse(readFileSync(json, 'utf8')))) {
  const index = drawing.groups.findIndex(g => g.name === info.block), lines = drawing.inks.filter(ink => ink.group === index);
  if (index < 0 || !lines.length) { console.error(`${item}: no block in the drawing`); continue; }
  const r = rectOf(lines.flatMap(l => l.points)), off = Math.max(Math.abs(r[2] - r[0] - info.w), Math.abs(r[3] - r[1] - info.d));
  if (off > 0.1) console.error(`${item}: the list says ${info.w} x ${info.d}, the drawing is ${(r[2] - r[0]).toFixed(2)} x ${(r[3] - r[1]).toFixed(2)}`);
  rows.push(`  ${JSON.stringify([item, info.what, info.group, info.w, info.d, marksOf(lines, r)])},`);
}
writeFileSync(target, `/** Blocks of the 360 furniture library: item, name, group, width and depth in inches, line pattern. Made by scripts/make-furniture-library.mjs. */\nexport const LIBRARY: [item: string, name: string, group: string, width: number, depth: number, marks: string][] = [\n${rows.join('\n')}\n];\n`);
console.log(`${rows.length} items`);
