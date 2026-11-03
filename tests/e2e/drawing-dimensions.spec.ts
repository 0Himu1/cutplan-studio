import {test,expect} from '@playwright/test';
import {mkdir} from 'node:fs/promises';

test('2D elevations follow global units and show construction-derived compartment and drawer section dimensions',async({page})=>{
 await page.goto('/projects/new?type=cabinet');
 await page.getByLabel('Project name',{exact:true}).fill('2D dimension review');
 await page.getByRole('button',{name:'Create draft',exact:true}).click();
 await page.getByRole('button',{name:'Dimensions',exact:true}).click();
 await page.getByRole('button',{name:'Enable compartments',exact:true}).click();
 const section=page.locator('details[aria-label="Compartment 1"] > section[aria-label="Section 1"]');
 await section.getByLabel('Section type',{exact:true}).selectOption('drawer');
 await section.getByRole('switch',{name:'Automatic height',exact:true}).click();
 await section.getByLabel('Section height (mm)',{exact:true}).fill('300');
 await page.locator('details[aria-label="Compartment 1"]').getByRole('button',{name:'Add section',exact:true}).click();
 await page.locator('details[aria-label="Compartment 1"] > section[aria-label="Section 2"]').getByLabel('Section height (mm)',{exact:true}).fill('600');
 await page.getByRole('button',{name:'Apply measurements',exact:true}).click();
 await page.getByRole('button',{name:'2D',exact:true}).click();
 const drawing=page.locator('.cad-drawing');
 await expect(drawing).toHaveAttribute('data-measurement-unit','mm');
 await expect(drawing.locator('g[aria-label^="Drawer section"]')).toHaveAttribute('aria-label',/height 300 mm/);
 await expect(drawing.locator('g[aria-label^="Compartment 1 clear width"]')).toBeVisible();
 await page.getByRole('button',{name:'Dimensions',exact:true}).click();
 await page.getByLabel('Display units',{exact:true}).selectOption('in');
 await page.getByRole('button',{name:'Cancel',exact:true}).click();
 await expect(drawing).toHaveAttribute('data-measurement-unit','in');
 await expect(drawing).toHaveAttribute('aria-label',/in .*suta by .* in .*suta/);
 await expect(drawing.locator('g[aria-label^="Drawer section"]')).toHaveAttribute('aria-label',/height 11 in 6.49 suta/);
 await expect(drawing.locator('g[aria-label^="Compartment 1 clear width"]')).toHaveAttribute('aria-label',/in .*suta/);
 await mkdir('artifacts/review/drawing-dimensions',{recursive:true});
 for(const theme of ['light','dark']){
  await page.evaluate(value=>document.documentElement.classList.toggle('dark',value==='dark'),theme);
  await page.screenshot({path:`artifacts/review/drawing-dimensions/front-${theme}.png`});
 }
 await page.getByRole('group',{name:'View navigator'}).getByRole('button',{name:'Top',exact:true}).click();
 await expect(drawing).toHaveAttribute('aria-label',/^Floor plan: .*suta/);
 await expect(drawing.locator('g[aria-label^="Drawer section"]')).toHaveCount(0);
 await page.getByRole('group',{name:'View navigator'}).getByRole('button',{name:'Right',exact:true}).click();
 await expect(drawing).toHaveAttribute('aria-label',/^Right elevation: .*suta/);
 await expect(drawing).toContainText('Clear D');
 await page.setViewportSize({width:390,height:844});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.documentElement.scrollHeight<=innerHeight)).toBe(true);
});
