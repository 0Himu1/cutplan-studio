import {test,expect} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
import {advanced,model,plainCabinet,record} from './cabinet-form';
test('configuration docks at one third, pushes a live canvas and slides away after Apply or Cancel',async({page})=>{
 await page.setViewportSize({width:1440,height:900});await plainCabinet(page,'Docked editor');await expect(model(page).locator('canvas')).toBeVisible();await model(page).locator('canvas').evaluate(e=>e.setAttribute('data-preserved','yes'));
 await advanced(page);const dock=page.getByRole('dialog',{name:'Edit dimensions',exact:true});await expect(page.locator('dialog:modal')).toHaveCount(0);await expect.poll(async()=>Math.round((await page.locator('.cad-canvas').boundingBox())!.x)).toBe(480);expect(Math.round((await dock.boundingBox())!.width)).toBe(480);await expect(model(page).locator('canvas')).toHaveAttribute('data-preserved','yes');
 await page.mouse.move(1000,450);await page.mouse.down();await page.mouse.move(1050,480,{steps:8});await page.mouse.up();await expect(dock).toBeVisible();await mkdir('artifacts/review/docked-editor',{recursive:true});await page.screenshot({path:'artifacts/review/docked-editor/configuration-desktop.png'});
 await page.getByRole('dialog').getByLabel('Width (mm)',{exact:true}).fill('900');const closing=await record(dock,'data-closing');await page.getByRole('button',{name:'Apply measurements',exact:true}).click();await expect(dock).toHaveCount(0);expect(await closing()).toEqual(['true']);await expect.poll(async()=>Math.round((await page.locator('.cad-canvas').boundingBox())!.x)).toBe(0);
 await advanced(page);await expect(page.getByRole('dialog').getByLabel('Width (mm)',{exact:true})).toHaveValue('900');await page.getByRole('dialog').getByLabel('Width (mm)',{exact:true}).fill('1000');await page.keyboard.press('Escape');await expect(dock).toHaveCount(0);await advanced(page);await expect(page.getByRole('dialog').getByLabel('Width (mm)',{exact:true})).toHaveValue('900');await page.getByRole('button',{name:'Cancel',exact:true}).click();await expect(dock).toHaveCount(0);
});
test('reduced motion removes panel and viewport animations',async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});await plainCabinet(page,'Reduced-motion dock');await advanced(page);await expect(page.locator('.cad-dock')).toHaveCSS('animation-name','none');await expect(page.locator('.cad-stage')).toHaveCSS('transition-property','none');await page.keyboard.press('Escape');await expect(page.locator('.cad-dock')).toHaveCount(0);
});
