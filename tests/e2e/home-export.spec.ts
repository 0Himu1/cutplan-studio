import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { boundsMm, readDae, readGlb, readStoredZip } from '../read-3d-files';

const save = async (page: Page, label: RegExp) => { const waiting = page.waitForEvent('download'); await page.getByRole('button', { name: label }).click(); const file = await waiting; return { name: file.suggestedFilename(), bytes: new Uint8Array(readFileSync(await file.path())) }; };

test('the whole home downloads for SketchUp and as glb, with the same parts at real size', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('/projects'); await page.waitForLoadState('networkidle');
  await page.getByLabel('Floor plan file').setInputFiles('tests/fixtures/sample-flat-import.json'); await page.getByRole('button', { name: 'Import', exact: true }).click({ timeout: 20_000 });
  await expect(page.locator('.cad-status')).toContainText('4 rooms', { timeout: 20_000 });
  await page.getByRole('button', { name: 'Export 3D model' }).click();
  const dialog = page.getByRole('dialog', { name: 'Export 3D model' });

  const zip = await save(page, /SketchUp/); expect(zip.name).toBe('Sample-Flat-invented-sketchup.zip'); await expect(dialog.getByRole('status')).toContainText('Downloaded');
  const files = readStoredZip(zip.bytes), text = new TextDecoder().decode(files.get('Sample-Flat-invented.dae')), dae = readDae(text);
  // Every picture named in the file is in the zip, and is a PNG.
  const pictures = [...text.matchAll(/<image [^>]*><init_from>([^<]+)</g)].map(m => m[1]); expect(pictures.length).toBeGreaterThan(1); expect(files.size).toBe(pictures.length + 1);
  for (const name of pictures) expect([...files.get(name)!.subarray(1, 4)]).toEqual([80, 78, 71]);
  const walls = boundsMm(dae.parts.filter(p => p.groups[0] === 'Walls'), dae.unit).map(([a, b]) => b - a); [9144, 2800, 6350].forEach((mm, i) => expect(Math.abs(walls[i] - mm)).toBeLessThan(0.01));

  const file = await save(page, /glTF/), glb = readGlb(file.bytes); expect(file.name).toBe('Sample-Flat-invented.glb');
  expect(glb.parts.length).toBe(dae.parts.length); expect(glb.pictures).toBe(pictures.length);
  const all = boundsMm(dae.parts, dae.unit); boundsMm(glb.parts, glb.unit).forEach((side, i) => side.forEach((mm, k) => expect(Math.abs(mm - all[i][k])).toBeLessThan(0.01)));

  await dialog.getByLabel('Include ceilings').check(); const high = readGlb((await save(page, /glTF/)).bytes);
  expect(high.parts.length).toBeGreaterThan(glb.parts.length); expect(high.parts.some(p => p.groups[0] === 'Ceilings')).toBe(true);
  expect(errors).toEqual([]);
});
