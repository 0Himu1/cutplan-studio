import {test,expect} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
import {inspect,model,plainCabinet} from './cabinet-form';

test('doors and back hide independently, with X-ray and explode, without changing the design',async({page})=>{
 await plainCabinet(page,'Visibility review');
 const viewport=model(page),doors=page.getByRole('group',{name:'Show',exact:true}).getByRole('button',{name:'Doors',exact:true}),back=page.getByRole('group',{name:'Inspect',exact:true}).getByRole('button',{name:'Back',exact:true});
 await expect(viewport).toHaveAttribute('data-visible-doors','2');await expect(viewport).toHaveAttribute('data-visible-backs','1');
 const stored=await page.evaluate(()=>localStorage.getItem('cutplan.guest-drafts.v1'));
 await doors.click();await expect(doors).toHaveAttribute('aria-pressed','false');await expect(viewport).toHaveAttribute('data-visible-doors','0');await expect(viewport).toHaveAttribute('data-visible-backs','1');
 await inspect(page,'Back');await expect(back).toHaveAttribute('aria-pressed','false');await expect(viewport).toHaveAttribute('data-visible-backs','0');
 await inspect(page,'X-ray');await expect(viewport).toHaveAttribute('data-xray','true');await inspect(page,'Explode');
 await expect(viewport).toHaveAttribute('data-explode','1.000');await expect(viewport).toHaveAttribute('data-visible-doors','0');await expect(viewport).toHaveAttribute('data-visible-backs','0');
 // Measurements describe the cabinet when it is together, so they go while it is apart.
 await expect(page.getByRole('button',{name:/^Cabinet width/})).toHaveCount(0);
 await mkdir('artifacts/review/panel-visibility',{recursive:true});await page.screenshot({path:'artifacts/review/panel-visibility/hidden.png'});
 await inspect(page,'Explode');await expect(viewport).toHaveAttribute('data-explode','0.000');await expect(page.getByRole('button',{name:/^Cabinet width/})).toBeVisible();
 await doors.click();await inspect(page,'Back');await expect(viewport).toHaveAttribute('data-visible-doors','2');await expect(viewport).toHaveAttribute('data-visible-backs','1');
 expect(await page.evaluate(()=>localStorage.getItem('cutplan.guest-drafts.v1'))).toBe(stored);
});
