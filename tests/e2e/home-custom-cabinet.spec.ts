import { expect, test } from '@playwright/test';

test('a custom cabinet of any size goes on a wall, from floor to ceiling', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto('/projects'); await page.waitForLoadState('networkidle');
  await page.getByLabel('Floor plan file').setInputFiles('tests/fixtures/sample-flat-import.json'); await page.getByRole('button', { name: 'Import', exact: true }).click();
  await page.waitForURL(/\/projects\/home\//);
  await page.keyboard.press('f');
  if (!await page.getByRole('button', { name: 'Custom cabinet, any size' }).isVisible()) await page.getByRole('button', { name: /^Furniture/ }).first().click();
  await page.getByRole('button', { name: 'Custom cabinet, any size' }).click();
  const form = page.getByRole('form', { name: 'Custom cabinet' }); await expect(form).toBeVisible();
  // The longest wall of the home.
  const wall = page.locator('.home-elevation-bar select'), longest = await wall.evaluate((element: HTMLSelectElement) => { const size = (text: string) => parseFloat(text.split('·').at(-1)!.replace(/,/g, '')); return [...element.options].sort((a, b) => size(b.text) - size(a.text))[0].value; });
  await wall.selectOption(longest);
  await form.getByLabel('Width', { exact: true }).fill('96"'); await form.getByLabel('Width', { exact: true }).blur();
  await expect(form.getByLabel('Number of parts')).toHaveValue('3'); await expect(page.getByTestId('custom-outline').locator('rect')).toHaveCount(3);
  await form.getByRole('button', { name: 'Up to the ceiling' }).click(); await expect(page.getByTestId('custom-outline').locator('rect')).toHaveCount(6);
  await form.getByLabel('Inside of part 2').selectOption({ label: 'Shelves and drawers' });
  await form.getByLabel('Width of part 1').fill('60"'); await expect(form.getByRole('alert')).toContainText('Part 1 would be'); await expect(form.getByRole('button', { name: 'Place cabinet' })).toBeDisabled();
  await form.getByLabel('Width of part 1').fill('40"'); await expect(form.getByRole('alert')).toHaveCount(0);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-form.png' });
  await form.getByRole('button', { name: 'Place cabinet' }).click(); await expect(form).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => { const home = JSON.parse(localStorage.getItem('cutplan.homes.v1')!).homes[0], items = Object.values((home.home ?? home.data ?? home).elements) as { product?: string; width: number; elevation: number }[]; return items.filter(e => e.product?.startsWith('cabinet:custom-') && !e.elevation).map(e => Math.round(e.width)); })).toEqual([1016, 711, 711]);
  if (process.env.SHOT) { await page.screenshot({ path: process.env.SHOT + '-placed.png' }); await page.getByRole('button', { name: '3D', exact: true }).click(); await page.waitForTimeout(2500); await page.screenshot({ path: process.env.SHOT + '-3d.png' }); }
  expect(errors).toEqual([]);
});
