import {test,expect} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
import {inspect,model,plainCabinet,swingDoors} from './cabinet-form';

test('X-ray checks visible assembled solids and pauses markers during inspection animations',async({page})=>{
 await plainCabinet(page,'Collision inspection');
 const viewport=model(page);await expect(viewport).toHaveAttribute('data-clash-regions','0');const marks=page.getByRole('status',{name:'Panel overlap check'});
 const stored=await page.evaluate(()=>localStorage.getItem('cutplan.guest-drafts.v1'));
 await inspect(page,'X-ray');await expect(viewport).toHaveAttribute('data-clash-marks','shown');await expect(marks).toContainText('No panels overlap by more than 1 mm.');await expect(marks).not.toContainText('could not be checked');
 const doors=page.getByRole('group',{name:'Show',exact:true}).getByRole('button',{name:'Doors',exact:true});await doors.click();await inspect(page,'Back');await expect(viewport).toHaveAttribute('data-clash-regions','0');
 await inspect(page,'Explode');await expect(viewport).toHaveAttribute('data-clash-marks','paused');await expect(marks).toContainText('put the cabinet together');
 await inspect(page,'Explode');await expect(viewport).toHaveAttribute('data-clash-marks','shown');
 await doors.click();await swingDoors(page,true);await expect(viewport).toHaveAttribute('data-clash-marks','paused');await swingDoors(page,false);await expect(viewport).toHaveAttribute('data-clash-marks','shown');
 await mkdir('artifacts/review/collisions',{recursive:true});await page.screenshot({path:'artifacts/review/collisions/xray-assembly.png'});
 await inspect(page,'X-ray');await expect(marks).toHaveCount(0);await expect(viewport).toHaveAttribute('data-clash-marks','paused');
 expect(await page.evaluate(()=>localStorage.getItem('cutplan.guest-drafts.v1'))).toBe(stored);
});
