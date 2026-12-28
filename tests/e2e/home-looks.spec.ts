import { expect, test, type Page } from '@playwright/test';

type Saved = { roomMeta: Record<string, { name: string; floor?: string; wall?: string; wallFinish?: string; light?: string }>; views?: { name: string; mode: string; at: number[]; to: number[] }[] };
const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('cutplan.homes.v1')!).homes[0] as Saved);
const room = async (page: Page, name: string) => Object.values((await saved(page)).roomMeta).find(meta => meta.name === name);

async function open(page: Page) {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.setViewportSize({ width: 1200, height: 900 });
  await page.goto('/projects'); await page.waitForLoadState('networkidle');
  await page.getByLabel('Floor plan file').setInputFiles('tests/fixtures/sample-flat-import.json'); await page.getByRole('button', { name: 'Import', exact: true }).click({ timeout: 20_000 });
  await expect(page.locator('.cad-status')).toContainText('4 rooms', { timeout: 20_000 });
  return errors;
}

test('room looks are saved, and Save picture gives a large picture', async ({ page }) => {
  const errors = await open(page);
  // The room's own settings, from the plan.
  await page.locator('.home-plan text', { hasText: 'LIVING' }).first().click({ force: true });
  const panel = page.getByRole('dialog', { name: 'LIVING' });
  await panel.getByLabel('Floor finish').selectOption('marble'); await panel.getByLabel('Wall finish').selectOption('tile'); await panel.getByLabel('Ceiling light').selectOption('warm');
  await panel.getByLabel('Wall colour').fill('#88aa99');
  await expect.poll(() => room(page, 'LIVING')).toEqual({ name: 'LIVING', floor: 'marble', wall: '#88aa99', wallFinish: 'tile', light: 'warm' });

  await page.getByRole('button', { name: 'Walk', exact: true }).click(); await expect(page.locator('.home-webgl canvas')).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('button', { name: 'Ceiling' })).toHaveAttribute('aria-pressed', 'true'); await page.getByRole('button', { name: 'Room lights' }).click();
  const download = page.waitForEvent('download'); await page.getByRole('button', { name: 'Save picture' }).click(); const file = await download;
  expect(file.suggestedFilename()).toBe('sample-flat-invented--walk.png');
  const { readFileSync } = await import('node:fs'), bytes = readFileSync(await file.path()); expect(bytes.subarray(1, 4).toString()).toBe('PNG'); expect(bytes.readUInt32BE(16)).toBeGreaterThanOrEqual(2559); expect(bytes.length).toBeGreaterThan(100_000);
  await page.reload(); await expect(page.locator('.cad-status')).toContainText('4 rooms', { timeout: 20_000 });
  expect((await room(page, 'LIVING'))?.wall).toBe('#88aa99'); expect(errors).toEqual([]);
});

test('saved views bring the camera back, also after a reload', async ({ page }) => {
  const errors = await open(page);
  // Save a turned 3D view. A change of colour must not move the camera.
  await page.getByRole('button', { name: '3D', exact: true }).click(); await expect(page.locator('.home-webgl canvas')).toBeVisible({ timeout: 20_000 });
  await page.mouse.move(600, 500); await page.mouse.down(); await page.mouse.move(760, 460, { steps: 6 }); await page.mouse.up();
  await page.waitForTimeout(4000); // The camera glides to a stop, slowly on a slow screen.
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Saved views' }).click();
  const views = page.getByRole('dialog', { name: 'Saved views' }); await views.getByRole('button', { name: 'Save this view' }).click();
  await expect(views.getByRole('button', { name: 'Show View 1' })).toBeVisible(); await page.waitForTimeout(600); await views.getByRole('button', { name: 'Save this view' }).click();
  await expect.poll(async () => (await saved(page)).views?.length).toBe(2);
  const [one, two] = (await saved(page)).views!; one.at.forEach((n, i) => expect(Math.abs(n - two.at[i])).toBeLessThan(2));
  await views.getByRole('button', { name: 'Delete View 2' }).click(); await views.getByLabel('Name of View 1').fill('From the corner'); await views.getByLabel('Name of View 1').press('Enter');

  // A view inside the home, then back to the first one.
  await page.getByRole('button', { name: 'Walk', exact: true }).click(); await expect(page.locator('.home-webgl[data-mode=walk]')).toBeVisible();
  await views.getByRole('button', { name: 'Save this view' }).click(); await expect.poll(async () => (await saved(page)).views?.map(v => v.mode)).toEqual(['orbit', 'walk']);
  await page.reload(); await expect(page.locator('.cad-status')).toContainText('4 rooms', { timeout: 20_000 });
  await page.getByRole('button', { name: 'Walk', exact: true }).click(); await expect(page.locator('.home-webgl canvas')).toBeVisible({ timeout: 20_000 });
  await page.getByRole('button', { name: 'Saved views' }).click(); await views.getByRole('button', { name: 'Show From the corner' }).click(); await expect(page.locator('.home-webgl[data-mode=orbit]')).toBeVisible();
  await page.waitForTimeout(800); await views.getByRole('button', { name: 'Save this view' }).click(); await expect.poll(async () => (await saved(page)).views?.length).toBe(3);
  const after = (await saved(page)).views!; after[0].at.forEach((n, i) => expect(Math.abs(n - after[2].at[i])).toBeLessThan(2));
  expect(errors).toEqual([]);
});
