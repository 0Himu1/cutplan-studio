import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

const KEY = 'cutplan.homes.v1', PDF = 'tests/fixtures/sample-flat-import.pdf', JSON_FILE = 'tests/fixtures/sample-flat-import.json';
const raw = (page: Page) => page.evaluate(key => localStorage.getItem(key), KEY);
const choose = (page: Page, file: string | { name: string; mimeType: string; buffer: Buffer }) => page.getByLabel('Floor plan file').setInputFiles(file);
const old = JSON.stringify({ schemaVersion: 1, homes: [{ id: '11111111-1111-4111-8111-111111111111', name: 'Old home', createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z', version: 1, level: { height: 2800, slabThickness: 150 }, nodes: {}, elements: {}, roomMeta: {} }] });

test('the import PDF opens as a complete home, and existing homes are not touched', async ({ page }) => {
  const errors: string[] = [], outside: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => { if (request.method() !== 'GET' && !request.url().includes('__nextjs')) outside.push(`${request.method()} ${request.url()}`); });
  await page.addInitScript(([key, value]) => { if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, [KEY, old]);
  await page.goto('/projects');
  await choose(page, PDF);
  const dialog = page.getByRole('dialog', { name: 'Import floor plan' }), report = dialog.getByRole('region', { name: 'Import report' });
  await expect(report.getByRole('row', { name: 'Walls 17 17' })).toBeVisible({ timeout: 20_000 });
  for (const row of ['Columns 5 5', 'Windows 4 4', 'Doors and openings 5 5', 'Named spaces 4 4', 'Furniture 12 12']) await expect(report.getByRole('row', { name: row })).toBeVisible();
  await expect(report).toContainText('Largest error: 0.0 mm');
  await expect(dialog.locator('svg image')).toHaveCount(1);
  await report.getByRole('button', { name: /Closet is built as 2 equal units/ }).click();
  await expect(dialog.getByTestId('import-focus')).toBeVisible();
  await page.screenshot({ path: 'artifacts/phase2/preview.png' });
  await report.getByLabel('Ceiling').fill('3000');
  await expect(report).toContainText('Ceiling height 3000 mm');
  expect(await raw(page)).toBe(old); // nothing is saved before Import

  await dialog.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Sample Flat (invented) floor plan editor' })).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('.cad-status')).toContainText('4 rooms');
  const homes = JSON.parse((await raw(page))!).homes;
  expect(homes).toHaveLength(2);
  expect(JSON.stringify(homes.find((home: { name: string }) => home.name === 'Old home'))).toBe(JSON.stringify(JSON.parse(old).homes[0]));
  await page.screenshot({ path: 'artifacts/phase2/plan.png' });
  await page.getByRole('button', { name: '3D', exact: true }).click();
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'artifacts/phase2/3d.png' });
  await page.getByRole('button', { name: 'Cut-away walls', exact: true }).click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'artifacts/phase2/3d-full.png' });
  await page.getByRole('button', { name: 'Walk', exact: true }).click();
  await page.waitForTimeout(1000);
  await page.screenshot({ path: 'artifacts/phase2/walk.png' });
  await page.reload();
  await expect(page.locator('.cad-status')).toContainText('4 rooms');
  expect(errors).toEqual([]);
  expect(outside).toEqual([]);
});

test('an edited import keeps its rooms after saving', async ({ page }) => {
  await page.goto('/projects');
  await choose(page, JSON_FILE);
  await page.getByRole('dialog').getByRole('button', { name: 'Import', exact: true }).click({ timeout: 20_000 });
  await expect(page.locator('.cad-status')).toContainText('4 rooms', { timeout: 20_000 });
  const before = JSON.parse((await raw(page))!).homes[0].joins;
  expect(before.length).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Storey height and slab', exact: true }).click();
  const storey = page.getByRole('dialog', { name: 'Storey' });
  await storey.getByLabel(/Storey height/).fill('3100');
  await storey.getByLabel(/Storey height/).press('Enter');
  await expect.poll(async () => JSON.parse((await raw(page))!).homes[0].level.height).toBe(3100);
  expect(JSON.parse((await raw(page))!).homes[0].joins).toEqual(before);
  await page.reload();
  await expect(page.locator('.cad-status')).toContainText('4 rooms');
});

test('cancel and bad files leave nothing behind', async ({ page }) => {
  await page.goto('/projects');
  const dialog = page.getByRole('dialog', { name: 'Import floor plan' });
  await choose(page, JSON_FILE);
  await expect(dialog.getByRole('button', { name: 'Import', exact: true })).toBeVisible({ timeout: 20_000 });
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toHaveCount(0);
  for (const [name, text, message] of [['broken.pdf', '%PDF-1.7 nothing here', 'could not be read'], ['plan.dwg', 'AC1032', 'DWG'], ['list.json', '[1,2]', 'not a plan']]) {
    await choose(page, { name, mimeType: 'application/octet-stream', buffer: Buffer.from(text) });
    await expect(dialog.getByRole('alert')).toContainText(message, { timeout: 20_000 });
    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(dialog).toHaveCount(0);
  }
  expect(await raw(page)).toBeNull();
});

test('a dropped file opens the same preview', async ({ page }) => {
  await page.goto('/projects');
  await expect(page.getByRole('button', { name: 'Import floor plan' })).toBeEnabled();
  await page.waitForLoadState('networkidle');
  const data = await page.evaluateHandle(text => { const transfer = new DataTransfer(); transfer.items.add(new File([text], 'flat.json')); return transfer; }, readFileSync(JSON_FILE, 'utf8'));
  await page.dispatchEvent('body', 'drop', { dataTransfer: data });
  await expect(page.getByRole('row', { name: 'Walls 17 17' })).toBeVisible({ timeout: 20_000 });
});

test('a guessed table size and a split closet can be corrected before the import', async ({ page }) => {
  const plan = JSON.parse(readFileSync(JSON_FILE, 'utf8'));
  // A dining set that is not a library block, so its table size has to be guessed.
  plan.furniture.push({ id: 'DT', item: 'dining_4', name: 'Dining table, 4 seats', front: 'down', mirror: false, bounds: [240, 30, 300, 80], center: [270, 55], width: 60, depth: 50 });
  await page.goto('/projects');
  await choose(page, { name: 'dining.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  const dialog = page.getByRole('dialog', { name: 'Import floor plan' }), report = dialog.getByRole('region', { name: 'Import report' });
  await expect(report).toContainText('Guessed (1)', { timeout: 20_000 });
  await report.getByLabel(/table width/).fill('1000');
  await report.getByLabel(/table depth/).fill('800');
  await report.getByRole('button', { name: 'Set size' }).click();
  await expect(report).not.toContainText('Guessed (1)');
  await report.getByText('Moved or resized').locator('xpath=..').getByLabel('Use one plain shape instead').check();
  await expect(report.getByRole('row', { name: 'Furniture 13 13' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Import', exact: true }).click();
  await expect(page.locator('.cad-status')).toContainText('4 rooms', { timeout: 20_000 });
  const furniture = (Object.values(JSON.parse((await raw(page))!).homes[0].elements) as { kind: string; product?: string; name?: string; width: number; depth: number }[]).filter(item => item.kind === 'furniture');
  expect(furniture.filter(item => item.width === 1000 && item.depth === 800)).toHaveLength(1);
  expect(furniture).toHaveLength(10); // 12 in the sample and the table; the counter, sink and hob are a kitchen, and the closet is one shape
});
