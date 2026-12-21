import { test, expect, type Page } from '@playwright/test';

async function start(page: Page) {
  await page.goto('/projects/new');
  await page.getByLabel('Project name', { exact: true }).fill('Kitchen check');
  await page.getByRole('button', { name: 'Create home', exact: true }).click();
  await page.getByRole('button', { name: 'Kitchen', exact: true }).click();
  return page.getByRole('dialog', { name: 'Kitchen studio' });
}
test('a cabinet template draft can be loaded into a Home kitchen without changing the cabinet project', async ({
  page,
}) => {
  test.setTimeout(60000);
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  await page.goto('/projects/new?type=cabinet');
  await page.getByLabel('Project name', { exact: true }).fill('Kitchen library');
  await button('Create draft').click();
  await button('Dimensions').click();
  await button('Browse templates').click();
  await page
    .getByRole('dialog', { name: 'Cabinet templates' })
    .getByLabel('Room', { exact: true })
    .selectOption('kitchen');
  await button('Kitchen studio').click();
  const d = page.getByRole('dialog', { name: 'Kitchen studio' });
  await d.getByRole('button', { name: 'Templates', exact: true }).click();
  await d.getByRole('button', { name: /Bottle rack/ }).click();
  await d.getByRole('button', { name: 'Review', exact: true }).click();
  await button('Save kitchen draft').click();
  await expect(d).toHaveCount(0);
  const home = await start(page);
  await home.getByRole('button', { name: 'Templates', exact: true }).click();
  await button('Load cabinet editor drafts').click();
  await home.getByRole('button', { name: /Draft 1/ }).click();
  await expect(home.getByRole('button', { name: /A1 · Bottle rack/ })).toBeVisible();
});
test('a studio study opens with a matching footprint and supports independent depth overrides', async ({
  page,
}) => {
  const d = await start(page);
  const button = (name: string) => d.getByRole('button', { name, exact: true });
  await button('Templates').click();
  await d.getByLabel('Studio reference').selectOption('32');
  await expect(d.locator('svg[aria-label="Kitchen plan"] polygon')).toHaveCount(3);
  await button('Levels').click();
  const local = d.getByLabel('A1 middle', { exact: true });
  await local.fill('300');
  await local.press('Enter');
  const global = d.getByLabel('Middle depth', { exact: true });
  await global.fill('360');
  await global.press('Enter');
  await expect(local).toHaveValue('300');
  await button('Use kitchen default').click();
  await expect(local).toHaveValue('360');
  await button('Templates').click();
  await d.getByLabel('Studio reference').selectOption('103');
  await button('Elevation').click();
  await expect(
    d.locator('svg[aria-label="Kitchen elevation"] title').filter({ hasText: 'Microwave' }),
  ).toHaveCount(1);
  await button('Review').click();
  await expect(d.getByText('Hardware and appliances', { exact: false })).toBeVisible();
  await expect(button('Cut list CSV')).toBeDisabled();
  await button('Apply to Home').click();
  await expect(page.locator('svg.home-plan').getByText('Display', { exact: true })).toBeVisible();
});
test('slab preview stays private until confirmed and both widths undo together', async ({ page }) => {
  const d = await start(page);
  const button = (name: string) => d.getByRole('button', { name, exact: true });
  await button('Preview changes').click();
  await button('Apply to Home').click();
  await expect(page.getByText('Saved on this browser', { exact: true })).toBeVisible();
  const open = () => page.getByRole('button', { name: 'Kitchen', exact: true }).click();
  const change = async () => {
    await open();
    await button('Openings').click();
    const size = d.getByLabel('Support position', { exact: true });
    await size.fill('550');
    await size.press('Enter');
    await button('Preview changes').click();
    await expect(d.getByText(/A1 · 600 → 550/)).toBeVisible();
    await expect(d.getByText(/A2 · 750 → 800/)).toBeVisible();
  };
  await change();
  await button('Cancel').click();
  await change();
  await button('Apply to Home').click();
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await open();
  await button('Openings').click();
  await expect(d.getByLabel('Opening width', { exact: true })).toHaveValue('600');
  await button('Cancel').click();
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(page.getByText('Saved on this browser', { exact: true })).toBeVisible();
  await page.reload();
  await open();
  await button('Openings').click();
  await expect(d.getByLabel('Opening width', { exact: true })).toHaveValue('550');
  await button('Review').click();
  await expect(button('Cut list CSV')).toBeEnabled();
});
test('U template, corner, customised appliance, elevation and motion controls', async ({ page }) => {
  const d = await start(page);
  const button = (name: string) => d.getByRole('button', { name, exact: true });
  await button('Templates').click();
  await d.getByRole('button', { name: /Amena U/ }).click();
  await d.getByLabel('Corner type').selectOption('blind-left');
  await button('Openings').click();
  await d.getByLabel('Fitting or appliance').selectOption('oven');
  await d.getByLabel('Oven width', { exact: true }).fill('900');
  await button('Preview changes').click();
  await expect(d.getByText(/Oven needs/)).toBeVisible();
  await button('Elevation').click();
  await expect(d.locator('svg[aria-label="Kitchen elevation"] rect').first()).toBeVisible();
  await button('Templates').click();
  await d.getByRole('button', { name: /Inner drawers/ }).click();
  await button('Openings').click();
  await button('Preview opening').click();
  await expect(d.locator('canvas')).toBeVisible();
  await d.getByLabel('Inner drawer', { exact: true }).selectOption('2');
  await button('Open').click();
  await expect.poll(() => d.getByLabel('Opening progress').inputValue()).toBe('100');
  await button('Close').click();
  await expect.poll(() => d.getByLabel('Opening progress').inputValue()).toBe('0');
  await button('Cancel').click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('button', { name: 'Kitchen', exact: true }).click();
  await expect(button('Preview changes')).toBeVisible();
});
