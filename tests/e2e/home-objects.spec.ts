import { expect, test } from '@playwright/test';

test('an imported counter opens in Kitchen studio, a placed bath and guessed stairs are saved, and all stay after a reload', async ({ page }) => {
  const { readFileSync } = await import('node:fs'), plan = JSON.parse(readFileSync('tests/fixtures/sample-flat-import.json', 'utf8'));
  plan.stairs = [{ id: 'S1', box: [250, 20, 290, 90], treads: 8, up: null }];
  await page.goto('/projects'); await page.waitForLoadState('networkidle');
  await page.getByLabel('Floor plan file').setInputFiles({ name: 'stairs.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(plan)) });
  const report = page.getByRole('dialog', { name: 'Import floor plan' }).getByRole('region', { name: 'Import report' });
  await expect(report).toContainText('does not say which way they climb', { timeout: 20_000 });
  await report.getByLabel('Stairs S1 climb towards').selectOption('down'); await expect(report).toContainText('you chose which way they climb');
  await page.getByRole('button', { name: 'Import', exact: true }).click(); await expect(page.locator('.cad-status')).toContainText('4 rooms', { timeout: 20_000 });
  await page.getByRole('button', { name: /^Furniture/ }).first().click(); await page.getByRole('button', { name: 'Bathroom', exact: true }).click();
  await page.locator('.home-catalog-grid button', { hasText: 'Bathtub' }).click(); await page.mouse.click(760, 420); await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('cutplan.homes.v1')!).homes[0] as { kitchens: { runs: { bays: { use: string }[] }[] }[]; elements: Record<string, { product?: string; rotation?: number }> });
  const products = async () => Object.values((await saved()).elements).flatMap(e => e.product ? [e.product] : []);
  await expect.poll(products).toContain('bathtub');
  await page.getByRole('button', { name: 'Kitchen', exact: true }).click(); await expect(page.getByRole('button', { name: 'A2 · Sink' })).toBeVisible({ timeout: 20_000 });
  await page.reload(); await expect(page.locator('.cad-status')).toContainText('4 rooms', { timeout: 20_000 });
  const home = await saved(); expect(home.kitchens).toHaveLength(1); expect(home.kitchens[0].runs[0].bays.map(b => b.use)).toContain('hob');
  expect(Object.values(home.elements).find(e => e.product === 'stairs')?.rotation).toBe(180); expect(await products()).toContain('wc');
});
