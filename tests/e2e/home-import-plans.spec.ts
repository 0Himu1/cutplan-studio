import { test, expect, type Page } from '@playwright/test';
import { looseFlat, officeDxf, twoFloors } from '../helpers/office-dxf.mjs';

const start = async (page: Page, options?: object) => {
  await page.goto('/projects');
  await page.getByLabel('Floor plan file').setInputFiles({ name: 'Office.dxf', mimeType: 'application/dxf', buffer: Buffer.from(officeDxf(twoFloors(), options)) });
  const dialog = page.getByRole('dialog', { name: 'Import floor plan' });
  return { dialog, report: dialog.getByRole('region', { name: 'Import report' }) };
};
const clickAt = async (page: Page, x: number, y: number) => {
  const picture = page.getByRole('img', { name: 'The whole drawing' });
  await picture.scrollIntoViewIfNeeded();
  const at = await picture.evaluate((svg, [px, py]) => { const p = new DOMPoint(px, -py).matrixTransform((svg as unknown as SVGSVGElement).getScreenCTM()!); return { x: p.x, y: p.y }; }, [x, y]);
  await page.mouse.click(at.x, at.y);
};

test('one floor is chosen from a file with several, and only that floor is imported', async ({ page }) => {
  const errors: string[] = [], outside: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => { if (request.method() !== 'GET' && !request.url().includes('__nextjs')) outside.push(request.url()); });
  const { dialog, report } = await start(page);
  await expect(dialog).toContainText('holds 3 floor plans', { timeout: 20_000 });
  await expect(dialog.getByRole('button', { name: 'Import', exact: true })).toHaveCount(0);
  await page.screenshot({ path: 'artifacts/phase9/plans.png' });
  await dialog.getByRole('button', { name: /FIRST FLOOR PLAN/ }).click();
  for (const row of ['Walls 10 10', 'Columns 4 4', 'Windows 4 4']) await expect(report.getByRole('row', { name: row })).toBeVisible();
  await expect(report).toContainText('outside the chosen plan');
  await page.screenshot({ path: 'artifacts/phase9/chosen.png' });
  await dialog.getByRole('button', { name: 'Choose another plan' }).click();
  await expect(dialog.getByRole('button', { name: /FIRST FLOOR PLAN/ })).toHaveAttribute('aria-pressed', 'true');
  await dialog.getByRole('button', { name: /GROUND FLOOR PLAN/ }).click();
  await expect(dialog.getByLabel('Project name')).toHaveValue('Office, GROUND FLOOR PLAN');
  await dialog.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.locator('.cad-status')).toContainText('2 rooms', { timeout: 20_000 });
  expect(errors).toEqual([]); expect(outside).toEqual([]);
});

test('a box is drawn round one plan', async ({ page }) => {
  const { dialog, report } = await start(page);
  await dialog.getByRole('button', { name: 'Draw a box instead' }).click({ timeout: 20_000 });
  await expect(dialog.getByRole('button', { name: 'Use this box' })).toBeDisabled();
  await clickAt(page, 660, 340); await clickAt(page, 1140, -50);
  await expect(dialog.getByRole('status')).toContainText('19 objects');
  await page.screenshot({ path: 'artifacts/phase9/box.png' });
  await dialog.getByRole('button', { name: 'Use this box' }).click();
  await expect(report.getByRole('row', { name: 'Walls 10 10' })).toBeVisible();
  await expect(dialog).toContainText('Plan: your box');
  // Only the chosen plan goes behind an empty plan, at its real size.
  await dialog.getByRole('button', { name: 'Trace it instead' }).click();
  await expect(dialog).toContainText('Size known: given in the file.');
  await expect(dialog.getByAltText('The drawing to trace')).toBeVisible();
});

test('the plans are readable in the light theme', async ({ page }) => {
  await page.goto('/projects');
  await page.getByRole('button', { name: 'Toggle light and dark theme' }).click();
  const { dialog } = await start(page);
  await expect(dialog).toContainText('holds 3 floor plans', { timeout: 20_000 });
  await page.screenshot({ path: 'artifacts/phase9/light.png' });
});

test('a likely unit is proposed, and nothing is read until it is confirmed', async ({ page }) => {
  const { dialog } = await start(page, { units: 0, format: 4 });
  await expect(dialog).toContainText('Probably inches', { timeout: 20_000 });
  await expect(dialog).not.toContainText('floor plans');
  await page.screenshot({ path: 'artifacts/phase9/unit.png' });
  await dialog.getByRole('button', { name: 'Use inches' }).click();
  await expect(dialog).toContainText('holds 3 floor plans');
});

for (const [name, width, height] of [['phone', 390, 844], ['low window', 1280, 600]] as const) test(`the plans can be chosen on a ${name}`, async ({ page }) => {
  await page.setViewportSize({ width, height });
  const { dialog, report } = await start(page);
  await dialog.getByRole('button', { name: 'Draw a box instead' }).click({ timeout: 20_000 });
  expect(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth)).toBe(true);
  await page.screenshot({ path: `artifacts/phase9/${name.replace(' ', '-')}-box.png` });
  await dialog.getByRole('button', { name: /GROUND FLOOR PLAN/ }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: `artifacts/phase9/${name.replace(' ', '-')}.png` });
  await dialog.getByRole('button', { name: /GROUND FLOOR PLAN/ }).click();
  await expect(report.getByRole('row', { name: 'Walls 10 10' })).toBeVisible();
});

test('a flat drawn with loose lines becomes rooms, and written sizes are compared', async ({ page }) => {
  await page.goto('/projects');
  await page.getByLabel('Floor plan file').setInputFiles({ name: 'Loose.dxf', mimeType: 'application/dxf', buffer: Buffer.from(officeDxf(looseFlat())) });
  const dialog = page.getByRole('dialog', { name: 'Import floor plan' }), report = dialog.getByRole('region', { name: 'Import report' });
  for (const row of ['Windows 3 3', 'Doors and openings 3 3', 'Named spaces 3 3']) await expect(report.getByRole('row', { name: row })).toBeVisible({ timeout: 20_000 });
  await expect(report).toContainText('Written room sizes, 2 agree (3)'); await expect(report).toContainText('KITCHEN: written');
  await page.screenshot({ path: 'artifacts/phase9/loose.png' });
  await dialog.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.locator('.cad-status')).toContainText('3 rooms', { timeout: 20_000 });
});
