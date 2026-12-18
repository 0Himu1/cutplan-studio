import { test, expect, type Page } from '@playwright/test';

/** Screen position of a plan point (mm), via the SVG's current transform. */
async function screen(page: Page, x: number, y: number) {
  return page.locator('svg.home-plan').evaluate((svg, [px, py]) => {
    const m = (svg as SVGSVGElement).getScreenCTM()!;
    return { x: m.a * px + m.e, y: m.d * py + m.f };
  }, [x, y]);
}
async function clickAt(page: Page, x: number, y: number) {
  const point = await screen(page, x, y);
  await page.mouse.move(point.x - 3, point.y - 3);
  await page.mouse.move(point.x, point.y);
  await page.mouse.down();
  await page.mouse.up();
}
type Stored = { elements: Record<string, { kind: string }> } | undefined;
const stored = (page: Page): Promise<Stored> => page.evaluate(() => JSON.parse(localStorage.getItem('cutplan.homes.v1') ?? '{"homes":[]}').homes[0]);

test('draw a room with a door and window, undo/redo, persist, then view in 3D and walk', async ({ page }) => {
  await page.goto('/projects/new');
  await expect(page.getByRole('radio', { name: /Home/ })).toBeChecked();
  await page.getByLabel('Project name', { exact: true }).fill('Two-room flat');
  await page.getByRole('button', { name: 'Create home', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Two-room flat floor plan editor' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Exterior wall', exact: true })).toHaveAttribute('aria-pressed', 'true');

  // A 4 m × 3 m room, drawn as a closed chain of exterior walls.
  for (const [x, y] of [[0, 0], [4000, 0], [4000, 3000], [0, 3000], [0, 0]]) await clickAt(page, x, y);
  await expect(page.locator('.cad-status')).toContainText('1 room');
  await expect(page.locator('.cad-status')).toContainText('10.64 m²'); // (4000-200) × (3000-200)

  await page.keyboard.press('d');
  await clickAt(page, 2000, 0);
  await page.keyboard.press('n');
  await clickAt(page, 2000, 3000);
  await expect.poll(async () => Object.values((await stored(page))?.elements ?? {}).map(e => e.kind).sort().join()).toBe('door,wall,wall,wall,wall,window');

  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect.poll(async () => Object.values((await stored(page))?.elements ?? {}).some(e => e.kind === 'window')).toBe(false);
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect(page.locator('.cad-save-state')).toHaveText('Saved on this browser');

  await page.reload();
  await expect(page.locator('.cad-status')).toContainText('1 room');
  expect(Object.keys((await stored(page))?.elements ?? {})).toHaveLength(6);

  // Photoshop-style flyout swaps the door variant.
  await page.getByRole('button', { name: 'Swing door', exact: true }).click({ button: 'right' });
  await page.getByRole('menuitemradio', { name: /Sliding/ }).click();
  await expect(page.getByRole('button', { name: 'Sliding (balcony)', exact: true })).toHaveAttribute('aria-pressed', 'true');

  await page.getByRole('button', { name: '3D', exact: true }).click();
  await expect(page.locator('.home-webgl canvas')).toBeVisible();
  await page.getByRole('button', { name: 'Walk', exact: true }).click();
  await expect(page.locator('.home-webgl')).toHaveAttribute('data-mode', 'walk');
  await expect(page.getByRole('group', { name: 'Walk controls' })).toBeVisible();
});
