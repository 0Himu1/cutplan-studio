import { test, expect, type Page } from '@playwright/test';

type Element = { kind: string; subtype?: string; height?: number; width?: number; offset?: number };
type Stored = { level: { height: number; slabThickness: number }; elements: Record<string, Element> } | undefined;
const stored = (page: Page): Promise<Stored> => page.evaluate(() => JSON.parse(localStorage.getItem('cutplan.homes.v1') ?? '{"homes":[]}').homes[0]);
const kinds = async (page: Page, kind: string) => Object.values((await stored(page))?.elements ?? {}).filter(e => e.kind === kind);

async function clickAt(page: Page, x: number, y: number) {
  const point = await page.locator('svg.home-plan').evaluate((svg, [px, py]) => {
    const m = (svg as SVGSVGElement).getScreenCTM()!;
    return { x: m.a * px + m.e, y: m.d * py + m.f };
  }, [x, y]);
  await page.mouse.move(point.x - 3, point.y - 3);
  await page.mouse.move(point.x, point.y);
  await page.mouse.down();
  await page.mouse.up();
}

test('a corner column closes the room; storey height, plain and flush openings work on screen', async ({ page }) => {
  await page.goto('/projects/new');
  await page.getByLabel('Project name', { exact: true }).fill('Column corner');
  await page.getByRole('button', { name: 'Create home', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Column corner floor plan editor' })).toBeVisible();

  // Storey height and slab thickness, with nothing selected.
  await page.getByRole('button', { name: 'Storey height and slab', exact: true }).click();
  const storey = page.getByRole('dialog', { name: 'Storey' });
  await storey.getByLabel(/Storey height/).fill('3000');
  await storey.getByLabel(/Storey height/).press('Enter');
  await storey.getByLabel(/Slab thickness/).fill('200');
  await storey.getByLabel(/Slab thickness/).press('Enter');
  await expect.poll(async () => (await stored(page))?.level).toEqual({ height: 3000, slabThickness: 200 });
  await storey.getByRole('button', { name: 'Close Storey' }).click();
  await expect(storey).toHaveCount(0);

  // Walls stop at the corner: the room is open until a column stands there.
  await page.getByRole('button', { name: 'Exterior wall', exact: true }).click();
  for (const [x, y] of [[400, 100], [4100, 100], [4100, 3100], [100, 3100], [100, 400]]) await clickAt(page, x, y);
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await kinds(page, 'wall')).length).toBe(4);
  await expect(page.locator('.cad-status')).toContainText('0 rooms');
  expect((await kinds(page, 'wall')).every(wall => wall.height === 3000)).toBe(true);

  await page.keyboard.press('c');
  await page.getByLabel(/^Width/).fill('400');
  await page.getByLabel(/^Depth/).fill('400');
  await page.getByLabel(/^Depth/).press('Enter');
  await clickAt(page, 200, 200);
  await expect.poll(async () => (await kinds(page, 'column')).map(c => c.height)).toEqual([3000]);
  await page.getByRole('dialog').getByLabel(/X position/).fill('200');
  await page.getByRole('dialog').getByLabel(/X position/).press('Enter');
  await page.getByRole('dialog').getByLabel(/Y position/).fill('200');
  await page.getByRole('dialog').getByLabel(/Y position/).press('Enter');
  await page.keyboard.press('Escape');
  await expect(page.locator('.cad-status')).toContainText('1 room');
  await expect(page.locator('.cad-status')).toContainText('10.64 m²');

  // A plain opening, then made as wide as its wall.
  await page.getByRole('button', { name: 'Swing door', exact: true }).click({ button: 'right' });
  await page.getByRole('menuitemradio', { name: /Opening without a door/ }).click();
  await clickAt(page, 2100, 3100);
  await expect.poll(async () => (await kinds(page, 'door')).map(d => d.subtype)).toEqual(['open']);
  const panel = page.getByRole('dialog');
  await expect(panel.getByLabel('Hinge')).toHaveCount(0);
  await expect(panel.getByLabel('Opens towards')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Fit plan', exact: true }).click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'artifacts/phase1/plan.png' });

  await page.getByRole('button', { name: '3D', exact: true }).click();
  await expect(page.locator('.home-webgl canvas')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'artifacts/phase1/3d-cut.png' });
  await page.getByRole('button', { name: 'Cut-away walls', exact: true }).click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'artifacts/phase1/3d-full.png' });
  await page.getByRole('button', { name: 'Walk', exact: true }).click();
  await expect(page.locator('.home-webgl')).toHaveAttribute('data-mode', 'walk');
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'artifacts/phase1/walk.png' });

  await page.reload();
  await expect(page.locator('.cad-status')).toContainText('1 room');
  await page.getByRole('button', { name: 'Plan', exact: true }).click();
  await clickAt(page, 2100, 3100);
  await page.getByRole('dialog').getByLabel(/^Width/).fill('4000');
  await page.getByRole('dialog').getByLabel(/^Width/).press('Enter');
  await expect.poll(async () => (await kinds(page, 'door')).map(d => [d.width, d.offset])).toEqual([[4000, 2000]]);
});
