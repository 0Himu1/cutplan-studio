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
  const loft = form.getByRole('group', { name: 'Loft' }); await expect(loft.getByLabel('Lower body height')).toHaveValue(/^2133\.6$|^84|^7/); await expect(loft.getByLabel('Inside of the loft')).toHaveValue('custom-loft');
  await form.getByLabel('Inside of part 2').selectOption({ label: 'Shelves and drawers' });
  await form.getByLabel('Width of part 1').fill('60"'); await expect(form.getByRole('alert')).toContainText('Part 1 would be'); await expect(form.getByRole('button', { name: 'Place cabinet' })).toBeDisabled();
  await form.getByLabel('Width of part 1').fill('40"'); await expect(form.getByRole('alert')).toHaveCount(0);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-form.png' });
  await form.getByRole('button', { name: 'Place cabinet' }).click(); await expect(form).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => { const home = JSON.parse(localStorage.getItem('cutplan.homes.v1')!).homes[0], items = Object.values((home.home ?? home.data ?? home).elements) as { product?: string; width: number; elevation: number }[]; return items.filter(e => e.product?.startsWith('cabinet:custom-') && !e.elevation).map(e => Math.round(e.width)); })).toEqual([1016, 711, 711]);
  const lofts = await page.evaluate(() => { const home = JSON.parse(localStorage.getItem('cutplan.homes.v1')!).homes[0], items = Object.values((home.home ?? home.data ?? home).elements) as { product?: string; elevation: number; depth: number }[]; return items.filter(e => e.product === 'cabinet:custom-loft').map(e => [Math.round(e.elevation), Math.round(e.depth)]); }); expect(lofts).toEqual([[2134, 600], [2134, 600], [2134, 600]]);
  if (process.env.SHOT) { await page.screenshot({ path: process.env.SHOT + '-placed.png' }); await page.getByRole('button', { name: '3D', exact: true }).click(); await page.waitForTimeout(2500); await page.screenshot({ path: process.env.SHOT + '-3d.png' }); }
  expect(errors).toEqual([]);
});

test('a placed custom cabinet is moved, changed, copied and deleted as one', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  type Part = { product?: string; width: number; elevation: number; group?: string; anchor?: { offset: number } };
  const parts = () => page.evaluate(() => { const home = JSON.parse(localStorage.getItem('cutplan.homes.v1')!).homes[0]; return (Object.values((home.home ?? home.data ?? home).elements) as Part[]).filter(e => e.product?.startsWith('cabinet:custom-')); });
  await page.goto('/projects'); await page.waitForLoadState('networkidle');
  await page.getByLabel('Floor plan file').setInputFiles('tests/fixtures/sample-flat-import.json'); await page.getByRole('button', { name: 'Import', exact: true }).click();
  await page.waitForURL(/\/projects\/home\//); await page.getByRole('button', { name: 'Elevation', exact: true }).click();
  const wall = page.locator('.home-elevation-bar select'), longest = await wall.evaluate((element: HTMLSelectElement) => { const size = (text: string) => parseFloat(text.split('·').at(-1)!.replace(/,/g, '')); return [...element.options].sort((a, b) => size(b.text) - size(a.text))[0].value; });
  await wall.selectOption(longest); await page.getByRole('button', { name: 'Custom cabinet' }).click();
  const form = page.getByRole('form'); await form.getByLabel('Width', { exact: true }).fill('1800'); await form.getByRole('button', { name: 'Up to the ceiling' }).click(); await form.getByRole('button', { name: 'Place cabinet' }).click();
  await expect.poll(async () => (await parts()).length).toBe(4);
  const whole = page.getByRole('region', { name: 'Whole cabinet' }); await expect(whole).toContainText('One cabinet of 4 parts');
  // Drag one part to the right: all parts go along.
  const before = await parts(), box = (await page.locator('.home-elevation-svg [data-hit="move"]').first().boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 3); await page.mouse.down(); await page.mouse.move(box.x + box.width / 2 + 20, box.y + box.height / 3, { steps: 4 }); await page.mouse.up();
  await expect.poll(async () => { const after = await parts(); return new Set(after.map((part, i) => Math.round(part.anchor!.offset - before[i].anchor!.offset))).size; }).toBe(1);
  await expect.poll(async () => Math.abs((await parts())[0].anchor!.offset - before[0].anchor!.offset)).toBeGreaterThan(50);
  // The same in the plan.
  await page.getByRole('button', { name: 'Plan', exact: true }).click();
  const there = await parts(), symbol = (await page.locator('[data-hit="element"]').filter({ hasText: 'LF-01' }).first().boundingBox())!, x = symbol.x + symbol.width / 2, y = symbol.y + symbol.height / 2;
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x - 30, y, { steps: 5 }); await page.mouse.up();
  await expect.poll(async () => { const after = await parts(), shifts = after.map((part, i) => Math.round(part.anchor!.offset - there[i].anchor!.offset)); return shifts.every(shift => shift === shifts[0]) && Math.abs(shifts[0]) > 50; }).toBe(true);
  await page.getByRole('button', { name: 'Elevation', exact: true }).click();
  // Change the whole cabinet.
  await whole.getByRole('button', { name: 'Change whole cabinet' }).click(); await expect(form.getByLabel('Width', { exact: true })).toHaveValue('1800');
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-edit.png' });
  await form.getByLabel('Number of parts').selectOption('3'); await form.getByLabel('Inside of part 3').selectOption({ label: 'Open shelves' }); await form.getByRole('button', { name: 'Apply changes' }).click();
  await expect.poll(async () => (await parts()).map(part => Math.round(part.width))).toEqual([600, 600, 600, 600, 600, 600]);
  await expect(whole).toContainText('One cabinet of 6 parts');
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-changed.png' });
  await whole.getByRole('button', { name: 'Separate parts' }).click(); await expect(whole).toContainText('6 separate parts side by side'); await expect(whole.getByRole('button', { name: 'Change whole cabinet' })).toBeEnabled(); await page.getByRole('button', { name: 'Join 6 parts into one cabinet' }).click(); await expect(whole).toContainText('One cabinet of 6 parts');
  await page.locator('.home-elevation-svg [data-hit="move"]').first().click(); await page.keyboard.press('Control+d'); await expect.poll(async () => (await parts()).length).toBe(12); expect(new Set((await parts()).map(part => part.group)).size).toBe(2);
  await page.keyboard.press('Delete'); await expect.poll(async () => (await parts()).length).toBe(6);
  expect(errors).toEqual([]);
});

test('a placed wardrobe gets a loft up to the ceiling, alone or with the ones beside it', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  type Part = { product?: string; elevation: number; height: number; group?: string };
  const parts = () => page.evaluate(() => { const home = JSON.parse(localStorage.getItem('cutplan.homes.v1')!).homes[0]; return (Object.values((home.home ?? home.data ?? home).elements) as Part[]).filter(e => e.product?.startsWith('cabinet:wardrobe-') || e.product === 'cabinet:custom-loft'); });
  await page.goto('/projects'); await page.waitForLoadState('networkidle');
  await page.getByLabel('Floor plan file').setInputFiles('tests/fixtures/sample-flat-import.json'); await page.getByRole('button', { name: 'Import', exact: true }).click();
  await page.waitForURL(/\/projects\/home\//); await page.getByRole('button', { name: 'Elevation', exact: true }).click();
  const wall = page.locator('.home-elevation-bar select'), longest = await wall.evaluate((element: HTMLSelectElement) => { const size = (text: string) => parseFloat(text.split('·').at(-1)!.replace(/,/g, '')); return [...element.options].sort((a, b) => size(b.text) - size(a.text))[0].value; });
  await wall.selectOption(longest); const before = (await parts()).length;
  await page.getByRole('button', { name: 'Fill this wall' }).click(); const form = page.locator('form.home-fill');
  await form.locator('select').first().selectOption({ label: 'Wardrobe – 2 doors' }); await form.getByLabel('Where').selectOption('1'); await form.getByLabel(/^Widest module/).fill('1100'); await form.getByRole('button', { name: /^(Place|Fill|Add)/ }).click();
  await expect.poll(async () => (await parts()).length).toBeGreaterThan(before + 1); const count = (await parts()).length - before;
  await page.locator('.home-elevation-svg [data-hit="move"]').first().click();
  const loft = page.getByRole('region', { name: 'Loft' }); await expect(loft).toContainText('a separate empty body');
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-offer.png' });
  await loft.getByRole('button', { name: `Add loft above all ${count}` }).click();
  await expect.poll(async () => (await parts()).filter(part => part.product === 'cabinet:custom-loft').length).toBe(count);
  const made = (await parts()).filter(part => part.group); expect(made.length).toBe(2 * count); expect(new Set(made.map(part => part.group)).size).toBe(1);
  expect(new Set(made.filter(part => part.elevation === 0).map(part => Math.round(part.height)))).toEqual(new Set([2134]));
  await expect(loft).toHaveCount(0); await expect(page.getByRole('region', { name: 'Whole cabinet' })).toContainText(`One cabinet of ${2 * count} parts`);
  if (process.env.SHOT) { await page.screenshot({ path: process.env.SHOT + '-loft.png' }); await page.getByRole('button', { name: '3D', exact: true }).click(); await page.waitForTimeout(2000); await page.screenshot({ path: process.env.SHOT + '-loft3d.png' }); }
  expect(errors).toEqual([]);
});

test('fillers close the free space of a cabinet, and its cut list can be downloaded', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  const strips = () => page.evaluate(() => { const home = JSON.parse(localStorage.getItem('cutplan.homes.v1')!).homes[0]; return (Object.values((home.home ?? home.data ?? home).elements) as { product?: string; width: number }[]).filter(e => e.product === 'filler').map(e => Math.round(e.width)).sort((a, b) => a - b); });
  await page.goto('/projects'); await page.waitForLoadState('networkidle');
  await page.getByLabel('Floor plan file').setInputFiles('tests/fixtures/sample-flat-import.json'); await page.getByRole('button', { name: 'Import', exact: true }).click();
  await page.waitForURL(/\/projects\/home\//); await page.getByRole('button', { name: 'Elevation', exact: true }).click();
  const wall = page.locator('.home-elevation-bar select'), longest = await wall.evaluate((element: HTMLSelectElement) => { const size = (text: string) => parseFloat(text.split('·').at(-1)!.replace(/,/g, '')); return [...element.options].sort((a, b) => size(b.text) - size(a.text))[0].value; });
  await wall.selectOption(longest); await page.getByRole('button', { name: 'Custom cabinet' }).click();
  const form = page.getByRole('form'), width = form.getByLabel('Width', { exact: true }), full = Number(await width.inputValue());
  await form.getByLabel('Free at each side').fill('30'); await expect.poll(async () => Number(await width.inputValue())).toBeCloseTo(full - 60, 0);
  await form.getByRole('button', { name: 'Up to the ceiling' }).click(); if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-sides.png' }); await form.getByRole('button', { name: 'Place cabinet' }).click();
  const fitting = page.getByRole('region', { name: 'Fitting' }); await expect(fitting).toContainText('Space on the left: 30 mm. Right: door or window. Ceiling: 25.4 mm.');
  await fitting.getByRole('button', { name: 'Add fillers' }).click(); await expect(fitting).toContainText('filler strips close the space'); await expect.poll(async () => (await strips()).slice(0, 2)).toEqual([30, 30]);
  const [file] = await Promise.all([page.waitForEvent('download'), fitting.getByRole('button', { name: 'Cut list (CSV)' }).click()]); expect(file.suggestedFilename()).toMatch(/^cut-list-.+\.csv$/);
  await fitting.getByText('Fitting notes').click(); await expect(fitting).toContainText('Fit the filler strips last'); if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + '-fillers.png' });
  // Another width: the strips are made again.
  await page.getByRole('button', { name: 'Change whole cabinet' }).click(); await expect(width).toHaveValue(String(full - 60)); await form.getByLabel('Free at each side').fill('40'); await form.getByRole('button', { name: 'Apply changes' }).click();
  await expect.poll(async () => (await strips()).slice(0, 2)).toEqual([40, 40]);
  if (process.env.SHOT) { await page.getByRole('button', { name: '3D', exact: true }).click(); await page.waitForTimeout(2000); await page.screenshot({ path: process.env.SHOT + '-fillers3d.png' }); }
  await fitting.getByRole('button', { name: 'Remove fillers' }).click(); await expect.poll(async () => (await strips()).length).toBe(0);
  expect(errors).toEqual([]);
});
