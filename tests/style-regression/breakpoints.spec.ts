import { test, expect } from '@playwright/test';

// The rules in DESIGN.md under "Shared controls", measured on both sides of every breakpoint.
// Until T-16 this test compared the pages with fixtures/pre-tailwind.css. That look was replaced on purpose, so the file is history only.
const selected = { light: 'rgb(79, 70, 229)', dark: 'rgb(165, 160, 255)' };

test('shared controls keep their size, corners and colours at every breakpoint edge', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  for (const theme of ['dark', 'light'] as const) for (const route of ['/projects', '/projects/new', '/login']) {
    await page.evaluate(theme => localStorage.setItem('theme', theme), theme);
    await page.goto(route);
    await expect(page.locator('html')).toHaveClass(new RegExp(theme));
    await expect(page.locator('main h1')).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    for (const width of [420, 421, 540, 541, 760, 761, 1100, 1101, 1599, 1600]) {
      await page.setViewportSize({ width, height: 1080 });
      const at = `${theme} ${width}px ${route}`, height = width <= 760 ? 44 : 40;
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${at}: no sideways scroll`).toBe(true);
      const controls = await page.locator('.btn:visible:not(.btn-small), .field:visible:not(.field-small)').evaluateAll(elements => elements.map(element => ({
        name: element.getAttribute('aria-label') || element.textContent?.trim() || element.id, height: element.getBoundingClientRect().height, radius: getComputedStyle(element).borderRadius
      })));
      expect(controls.length, `${at}: controls found`).toBeGreaterThan(0);
      expect(controls.filter(control => control.height < height - 0.5 || control.radius !== '7px'), `${at}: controls of another size`).toEqual([]);
      const main = page.locator('.btn-main:visible:enabled').first();
      if (await main.count()) await expect(main, at).toHaveCSS('background-color', 'rgb(79, 70, 229)');
      if (route === '/projects') await expect(page.locator('.nav-link.active'), at).toHaveCSS('color', selected[theme]);
    }
  }
});
