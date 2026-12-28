import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

const KEY = 'cutplan.homes.v1', INCH = 25.4, plan = JSON.parse(readFileSync('tests/fixtures/sample-flat-import.json', 'utf8')) as { walls: { box: number[] }[]; columns: { box: number[] }[] };
type Node = { x: number; y: number };
type Saved = { nodes: Record<string, Node>; elements: Record<string, { kind: string; startNode: string; endNode: string; thickness: number }> };
const saved = (page: Page) => page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? '{"homes":[]}').homes, KEY) as Promise<Saved[]>;
const stored = (page: Page) => page.evaluate(() => new Promise<number>((resolve, reject) => { const r = indexedDB.open('cutplan.trace.v1'); r.onerror = () => reject(r.error); r.onsuccess = () => { const db = r.result; if (!db.objectStoreNames.contains('pictures')) { db.close(); resolve(0); return; } const c = db.transaction('pictures').objectStore('pictures').count(); c.onsuccess = () => { db.close(); resolve(c.result); }; }; }));
/** Our own PDF without its data and its layers: a drawing from an unknown source. */
const linePdf = () => ({ name: 'Unknown plan.pdf', mimeType: 'application/pdf', buffer: Buffer.from(readFileSync('tests/fixtures/sample-flat-import.pdf').toString('latin1').replaceAll('360-plan.json', '360-none.json').replace('/OCProperties', '/XXProperties'), 'latin1') });
/** A "scan" of the invented flat, turned by 2 degrees. One inch is 6 pixels; the flat starts at 300, 300 before the turn. */
const SCAN = { k: 6, at: 300, turn: 2, width: 2800, height: 2200 };
const inScan = (x: number, y: number) => { const t = SCAN.turn * Math.PI / 180, px = SCAN.at + x * SCAN.k, py = SCAN.at + (250 - y) * SCAN.k; return { x: px * Math.cos(t) - py * Math.sin(t), y: px * Math.sin(t) + py * Math.cos(t) }; };
async function scan(page: Page) {
  await page.goto('/projects');
  const url = await page.evaluate(({ s, boxes }) => {
    const c = document.createElement('canvas'); c.width = s.width; c.height = s.height; const g = c.getContext('2d')!;
    g.fillStyle = '#f4f1e8'; g.fillRect(0, 0, c.width, c.height); g.rotate(s.turn * Math.PI / 180); g.strokeStyle = '#333'; g.lineWidth = 3;
    for (const [x0, y0, x1, y1] of boxes) g.strokeRect(s.at + x0 * s.k, s.at + (250 - y1) * s.k, (x1 - x0) * s.k, (y1 - y0) * s.k);
    return c.toDataURL('image/png');
  }, { s: SCAN, boxes: [...plan.walls, ...plan.columns].map(w => w.box) });
  return { name: 'Old scan.png', mimeType: 'image/png', buffer: Buffer.from(url.split(',')[1], 'base64') };
}
async function start(page: Page, file: { name: string; mimeType: string; buffer: Buffer }) {
  await page.goto('/projects');
  await page.getByLabel('Floor plan file').setInputFiles(file);
  const dialog = page.getByRole('dialog', { name: 'Import floor plan' });
  await expect(dialog.getByRole('img', { name: 'The drawing to trace' })).toBeVisible({ timeout: 20_000 });
  await dialog.getByRole('button', { name: 'Create and trace' }).click();
  await expect(page.getByTestId('trace-picture')).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(500); // the panel slides in
  return page.getByRole('dialog', { name: 'Trace a picture' });
}
/** Screen place of a picture point. */
const screen = (page: Page, p: Node) => page.getByTestId('trace-picture').evaluate((image, [x, y]) => { const q = new DOMPoint(x, y).matrixTransform((image as unknown as SVGImageElement).getScreenCTM()!); return { x: q.x, y: q.y }; }, [p.x, p.y]);
/** Clicks as a person does: zoom in on the place, click on a whole pixel, then show everything again. */
async function click(page: Page, p: Node) {
  let at = await screen(page, p);
  await page.mouse.move(at.x, at.y); await page.mouse.wheel(0, -1300); await page.waitForTimeout(60);
  at = await screen(page, p); await page.mouse.click(Math.round(at.x), Math.round(at.y));
  await page.mouse.wheel(0, 1300); await page.waitForTimeout(60);
}
const setDistance = async (page: Page, label: RegExp, text: string, button: string) => { const panel = page.getByRole('dialog', { name: 'Trace a picture' }); await panel.getByLabel(label).fill(text); await panel.getByRole('button', { name: button, exact: true }).click(); };
const lengths = (home: Saved) => Object.values(home.elements).filter(e => e.kind === 'wall').map(w => { const a = home.nodes[w.startNode], b = home.nodes[w.endNode]; return { length: Math.hypot(a.x - b.x, a.y - b.y), thickness: w.thickness }; });

test('a PDF of lines is traced with exact walls, and the picture stays until the home is deleted', async ({ page }) => {
  const errors: string[] = [], outside: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => { if (request.method() !== 'GET' && !request.url().includes('__nextjs')) outside.push(request.url()); });
  const panel = await start(page, linePdf());
  await expect(panel).toContainText('Taken from the sizes written in the drawing.');
  const paper = await page.getByTestId('trace-picture').evaluate(image => ({ w: Number(image.getAttribute('width')), h: Number(image.getAttribute('height')) }));
  // The page is 1.5 points for one inch and the flat starts at 60, 60 from the bottom left corner.
  const text = (await page.evaluate(() => new Promise<{ paper: number }>(resolve => { const r = indexedDB.open('cutplan.trace.v1'); r.onsuccess = () => { const g = r.result.transaction('pictures').objectStore('pictures').getAll(); g.onsuccess = () => { r.result.close(); resolve({ paper: g.result[0].paper }); }; }; }))).paper;
  const at = (x: number, y: number) => ({ x: (60 + x * 1.5) * text, y: paper.h - (60 + y * 1.5) * text });
  await expect(panel.getByRole('button', { name: 'Check a distance' })).toHaveAttribute('aria-pressed', 'true');
  await click(page, at(0, 0)); await click(page, at(0, 250));
  await setDistance(page, /Real distance/, `20' 10"`, 'Compare');
  await expect(panel.getByTestId('trace-check')).toContainText('Good: within 1/2 inch.');
  const first = Number(/Difference ([\d.]+) mm/.exec(await panel.getByTestId('trace-check').innerText())![1]); expect(first).toBeLessThan(1);
  await page.screenshot({ path: 'artifacts/phase5/pdf-check.png' });
  // Outer walls, clicked roughly near the corners, then the wall across the flat.
  await page.getByRole('button', { name: 'Exterior wall', exact: true }).click(); await page.waitForTimeout(500); // the panel slides out
  const ring = [[3, 3], [357, 3], [357, 247], [3, 247], [3, 3]];
  for (const [x, y] of ring) await click(page, at(x, y));
  await click(page, at(3, 102)); await click(page, at(357, 103));
  await page.keyboard.press('Escape');
  await expect.poll(async () => lengths((await saved(page))[0]).length).toBe(7);
  const walls = lengths((await saved(page))[0]);
  // Middle to middle: 355 and 245 inches; the cross wall cuts the sides at 100 inches.
  for (const want of [355, 355, 355]) expect(walls.some(w => Math.abs(w.length - want * INCH) < 1), `${want} in`).toBe(true);
  expect(walls.filter(w => Math.abs(w.length - 355 * INCH) < 1)).toHaveLength(3);
  expect(walls.filter(w => Math.abs(w.length - 100 * INCH) < 1)).toHaveLength(2);
  expect(walls.filter(w => Math.abs(w.length - 145 * INCH) < 1)).toHaveLength(2);
  for (const wall of walls) expect(Math.abs(wall.thickness - 5 * INCH)).toBeLessThan(0.5);
  await expect(page.locator('.cad-status')).toContainText('2 rooms');
  await page.screenshot({ path: 'artifacts/phase5/pdf-traced.png' });
  await expect(page.locator('.cad-save-state')).toContainText('Saved on this browser');

  await page.reload();
  await expect(page.getByTestId('trace-picture')).toBeVisible({ timeout: 20_000 });
  expect(await stored(page)).toBe(1);
  expect(errors).toEqual([]); expect(outside).toEqual([]);
  await page.getByRole('button', { name: 'Project', exact: true }).click();
  await page.getByRole('button', { name: 'Delete home…' }).click(); await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page).toHaveURL(/\/projects$/); expect(await saved(page)).toHaveLength(0);
  await expect.poll(() => stored(page)).toBe(0);
});

test('a turned scan is straightened, sized and traced within half an inch', async ({ page }) => {
  const panel = await start(page, await scan(page));
  await expect(panel).toContainText('The size is not set.');
  await page.getByRole('button', { name: 'Exterior wall', exact: true }).click(); await expect(page.getByText('has no size yet')).toBeVisible();
  await page.getByRole('button', { name: 'Trace a picture' }).click(); await panel.getByRole('button', { name: 'Set size' }).click(); await page.waitForTimeout(500);
  await click(page, inScan(0, 0)); await click(page, inScan(360, 0));
  await setDistance(page, /Real distance/, `30'`, 'Set');
  await click(page, inScan(360, 0)); await click(page, inScan(360, 250));
  await setDistance(page, /Real distance/, '6350mm', 'Compare');
  await expect(panel.getByTestId('trace-check')).toContainText('Good: within 1/2 inch.');
  await panel.getByRole('button', { name: 'Straighten', exact: true }).click();
  await click(page, inScan(0, 0)); await click(page, inScan(360, 0));
  await panel.getByRole('button', { name: 'Straighten now' }).click();
  expect(Math.abs(Number(await panel.getByLabel('Angle (degrees)').inputValue()) + SCAN.turn)).toBeLessThan(0.05);
  await panel.getByLabel('Lock the picture').check();
  await page.screenshot({ path: 'artifacts/phase5/scan-ready.png' });
  await page.getByRole('button', { name: 'Exterior wall', exact: true }).click(); await page.waitForTimeout(500); // the panel slides out
  await click(page, inScan(2.5, 2.5)); await click(page, inScan(357.5, 2.5));
  // The next wall gets its exact length from the keyboard, in the direction of the pointer.
  const up = await screen(page, inScan(357.5, 200)); await page.mouse.move(up.x, up.y); await page.keyboard.type('6'); await page.keyboard.type('223mm'); await page.keyboard.press('Enter');
  await click(page, inScan(2.5, 247.5)); await click(page, inScan(2.5, 2.5));
  await expect(page.locator('.cad-status')).toContainText('1 room');
  await expect.poll(async () => lengths((await saved(page))[0]).length).toBe(4);
  const all = lengths((await saved(page))[0]).map(w => w.length).sort((a, b) => a - b);
  expect(Math.abs(all[0] - 245 * INCH)).toBeLessThan(12.7); expect(Math.abs(all[1] - 245 * INCH)).toBeLessThan(12.7);
  expect(Math.abs(all[2] - 355 * INCH)).toBeLessThan(12.7); expect(Math.abs(all[3] - 355 * INCH)).toBeLessThan(12.7);
  expect(all.some(length => Math.abs(length - 6223) < 0.01)).toBe(true);
  console.log('scan errors in mm', all.map((l, i) => (l - (i < 2 ? 245 : 355) * INCH).toFixed(1)).join(', '));
  await page.screenshot({ path: 'artifacts/phase5/scan-traced.png' });
  await page.reload(); await expect(page.getByTestId('trace-picture')).toBeVisible({ timeout: 20_000 });
  await page.getByRole('button', { name: '3D', exact: true }).click(); await page.waitForTimeout(1200); await page.screenshot({ path: 'artifacts/phase5/scan-3d.png' });
});

test('the picture can be moved, cropped, faded, locked, hidden and removed', async ({ page }) => {
  const panel = await start(page, await scan(page)), picture = page.getByTestId('trace-picture');
  await panel.getByRole('button', { name: 'Set size' }).click(); // leaves the size tool
  const before = await screen(page, { x: 1400, y: 1100 });
  await page.mouse.move(before.x, before.y); await page.mouse.down(); await page.mouse.move(before.x + 60, before.y + 40, { steps: 4 }); await page.mouse.up();
  const after = await screen(page, { x: 1400, y: 1100 }); expect(Math.round(after.x - before.x)).toBe(60); expect(Math.round(after.y - before.y)).toBe(40);
  await panel.getByRole('button', { name: 'Crop', exact: true }).click();
  const grip = (await page.getByTestId('trace-crop-0').boundingBox())!; await page.mouse.move(grip.x + 7, grip.y + 7); await page.mouse.down(); await page.mouse.move(grip.x + 87, grip.y + 7, { steps: 4 }); await page.mouse.up();
  await expect(panel.getByRole('button', { name: 'Show the whole picture' })).toBeVisible();
  await panel.getByRole('button', { name: 'Finish crop' }).click();
  await panel.getByLabel('Strength').fill('30'); await expect(picture).toHaveAttribute('opacity', '0.3');
  await panel.getByRole('button', { name: 'Turn 90°' }).click(); await expect(panel.getByLabel('Angle (degrees)')).toHaveValue('90');
  await panel.getByLabel('Lock the picture').check(); await expect(panel.getByRole('button', { name: 'Turn 90°' })).toBeDisabled();
  const locked = await screen(page, { x: 1400, y: 1100 });
  await page.mouse.move(locked.x, locked.y); await page.mouse.down(); await page.mouse.move(locked.x + 50, locked.y, { steps: 3 }); await page.mouse.up();
  expect(await screen(page, { x: 1400, y: 1100 })).toEqual(locked);
  await page.screenshot({ path: 'artifacts/phase5/panel.png' });
  await page.reload(); await expect(picture).toHaveAttribute('opacity', '0.3', { timeout: 20_000 });
  await page.getByRole('button', { name: 'Trace a picture' }).click();
  await panel.getByLabel('Hide the picture').check(); await expect(picture).toHaveCount(0);
  await panel.getByRole('button', { name: 'Remove…' }).click(); await panel.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(panel.getByRole('button', { name: 'Choose a file…' })).toBeVisible(); await expect.poll(() => stored(page)).toBe(0);
  await panel.getByRole('button', { name: 'Choose a file…' }).click();
  const chooser = page.getByRole('dialog').filter({ hasText: 'Scan, photo or PDF' }); await chooser.getByLabel('Scan, photo or PDF').setInputFiles(linePdf());
  await chooser.getByRole('button', { name: 'Place it behind the plan' }).click(); await expect(picture).toBeVisible({ timeout: 20_000 });
});
