import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { sampleDwg } from '../helpers/sample-dwg.mjs';
import { sampleDxf } from '../helpers/sample-dxf.mjs';

const KEY = 'cutplan.homes.v1', plan = JSON.parse(readFileSync('tests/fixtures/sample-flat-import.json', 'utf8'));
const raw = (page: Page) => page.evaluate(key => localStorage.getItem(key), KEY);
const dxf = (options?: object) => ({ name: 'Layered flat.dxf', mimeType: 'application/dxf', buffer: Buffer.from(sampleDxf(plan, options)) });
const start = async (page: Page, file: { name: string; mimeType: string; buffer: Buffer }) => {
  await page.goto('/projects');
  await page.getByLabel('Floor plan file').setInputFiles(file);
  const dialog = page.getByRole('dialog', { name: 'Import floor plan' });
  return { dialog, report: dialog.getByRole('region', { name: 'Import report' }) };
};
/** Clicks a point given in the units of the drawing. */
const clickAt = async (page: Page, name: string, x: number, y: number) => {
  const picture = page.getByRole('img', { name });
  await picture.scrollIntoViewIfNeeded();
  const at = await picture.evaluate((svg, [px, py]) => { const p = new DOMPoint(px, py).matrixTransform((svg as unknown as SVGSVGElement).getScreenCTM()!); return { x: p.x, y: p.y }; }, [x, y]);
  await page.mouse.click(at.x, at.y);
};

test('a layered DXF opens as a complete home', async ({ page }) => {
  const errors: string[] = [], outside: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => { if (request.method() !== 'GET' && !request.url().includes('__nextjs')) outside.push(request.url()); });
  const { dialog, report } = await start(page, dxf());
  await expect(report.getByRole('row', { name: 'Walls 17 17' })).toBeVisible({ timeout: 20_000 });
  for (const row of ['Columns 5 5', 'Windows 4 4', 'Doors and openings 5 5', 'Named spaces 4 4', 'Furniture 12 12']) await expect(report.getByRole('row', { name: row })).toBeVisible();
  await expect(report).toContainText('such as the legend');
  await expect(report).toContainText('Given in the file.');
  await page.screenshot({ path: 'artifacts/phase3/dxf-preview.png' });
  await dialog.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.locator('.cad-status')).toContainText('4 rooms', { timeout: 20_000 });
  await page.screenshot({ path: 'artifacts/phase3/dxf-plan.png' });
  await page.getByRole('button', { name: '3D', exact: true }).click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'artifacts/phase3/dxf-3d.png' });
  await page.getByRole('button', { name: 'Walk', exact: true }).click();
  await page.waitForTimeout(1000);
  await page.screenshot({ path: 'artifacts/phase3/dxf-walk.png' });
  expect(errors).toEqual([]);
  expect(outside).toEqual([]);
});

test('a layered PDF without exact data opens, and its guesses can be corrected', async ({ page }) => {
  // Our own PDF with the name of its attachment changed, so the app finds only the drawing.
  const bytes = Buffer.from(readFileSync('tests/fixtures/sample-flat-import.pdf').toString('latin1').replaceAll('360-plan.json', '360-none.json'), 'latin1');
  const { dialog, report } = await start(page, { name: 'Layered.pdf', mimeType: 'application/pdf', buffer: bytes });
  await expect(report.getByRole('row', { name: 'Walls 17 17' })).toBeVisible({ timeout: 20_000 });
  await expect(report).toContainText('2 of 2 written sizes agree.');
  await report.getByLabel(/^Kind of opening/).selectOption({ label: 'Opening without a door' });
  await expect(report).toContainText('This opening is set by you.');
  await report.getByText('Correct furniture (12)').click();
  await report.getByLabel(/^Name of/).first().fill('My closet');
  await report.getByLabel(/^Leave out/).last().check();
  await expect(report).toContainText('left out by you');
  await page.screenshot({ path: 'artifacts/phase3/pdf-preview.png' });
  await dialog.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.locator('.cad-status')).toContainText('4 rooms', { timeout: 20_000 });
  const elements = Object.values(JSON.parse((await raw(page))!).homes[0].elements) as { kind: string; name?: string; style?: string }[];
  expect(elements.filter(e => e.kind === 'door' && e.style === 'sliding')).toHaveLength(0);
  expect(JSON.stringify(elements)).toContain('My closet');
});

test('an unknown layer and a missing unit are asked for, and cancel leaves nothing', async ({ page }) => {
  const { dialog, report } = await start(page, dxf({ units: null, rename: { 'A-WALL': 'XYZ-1' } }));
  await expect(dialog).toContainText('does not say which unit', { timeout: 20_000 });
  await expect(dialog.getByRole('button', { name: 'Import', exact: true })).toHaveCount(0);
  await dialog.getByLabel('Drawing unit').selectOption({ label: 'Inches' });
  await expect(dialog.getByRole('alert')).toContainText('No walls');
  await page.screenshot({ path: 'artifacts/phase3/layers.png' });
  await dialog.getByLabel('XYZ-1').selectOption({ label: 'Walls' });
  await expect(report.getByRole('row', { name: 'Walls 17 17' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toHaveCount(0);
  expect(await raw(page)).toBeNull();
});

test('a measured distance sets the size, and a second one checks it', async ({ page }) => {
  const { dialog, report } = await start(page, dxf({ units: null, legend: false }));
  await expect(dialog).toContainText('does not say which unit', { timeout: 20_000 });
  await clickAt(page, 'The drawing', 0, -12); await clickAt(page, 'The drawing', 360, -12);
  await dialog.getByLabel('Real length of this distance').fill(`30' 0"`);
  await dialog.getByRole('button', { name: 'Set as real length' }).click();
  await expect(report.getByRole('row', { name: 'Walls 17 17' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Measure to check' }).click();
  // The outside of the flat is 250 inches deep; the picture starts at its top left corner.
  await clickAt(page, 'Preview of the imported plan', 155 * 25.4, 0); await clickAt(page, 'Preview of the imported plan', 155 * 25.4, 145 * 25.4);
  await expect(dialog.getByTestId('import-distance')).toContainText(`3,683 mm (12' 1")`);
});

test('a DWG opens as a complete home, read away from the page', async ({ page }) => {
  const errors: string[] = [], outside: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => { if (request.method() !== 'GET' && !request.url().includes('__nextjs')) outside.push(request.url()); });
  const { dialog, report } = await start(page, { name: 'Flat.dwg', mimeType: 'image/vnd.dwg', buffer: Buffer.from(sampleDwg(plan)) });
  await expect(report.getByRole('row', { name: 'Walls 17 17' })).toBeVisible({ timeout: 25_000 });
  for (const row of ['Columns 5 5', 'Windows 4 4', 'Doors and openings 5 5', 'Named spaces 4 4', 'Furniture 12 12']) await expect(report.getByRole('row', { name: row })).toBeVisible();
  await expect.poll(() => page.workers().length).toBe(0); // the reader stops when it is done
  await dialog.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.locator('.cad-status')).toContainText('4 rooms', { timeout: 20_000 });
  expect(errors).toEqual([]);
  expect(outside).toEqual([]);
});

test('a damaged DWG says what to do and leaves nothing', async ({ page }) => {
  const { dialog } = await start(page, { name: 'Broken.dwg', mimeType: 'image/vnd.dwg', buffer: Buffer.from(sampleDwg(plan)).subarray(0, 9000) });
  await expect(dialog.getByRole('alert')).toContainText('save the drawing as DXF', { timeout: 25_000 });
  await dialog.getByRole('button', { name: 'Close' }).click();
  expect(await raw(page)).toBeNull();
});
