import {test,expect} from '@playwright/test';
import {advanced,plainCabinet} from './cabinet-form';
for(const order of [['Width','Height'],['Height','Width']])test(`oversized cabinet applies, saves and reopens after ${order.join(' then ')}`,async({page})=>{
 await plainCabinet(page,'Large design');
 await advanced(page);
 for(const label of order)await page.getByRole('dialog').getByLabel(label+' (mm)',{exact:true}).fill(label==='Width'?'1800':'2600');
 await page.getByRole('dialog').getByLabel('Depth (mm)',{exact:true}).fill('600');
 await expect(page.getByRole('complementary',{name:'Stock fit warnings',exact:true})).toContainText('Back: 1764 × 2564 mm');
 await expect(page.getByRole('button',{name:'Apply measurements',exact:true})).toBeEnabled();
 await page.getByRole('button',{name:'Apply measurements',exact:true}).click();
 await page.getByRole('button',{name:'Save browser design',exact:true}).click();await expect(page.getByText('Design saved.',{exact:true})).toBeVisible();
 await page.reload();await advanced(page);
 await expect(page.getByRole('dialog').getByLabel('Width (mm)',{exact:true})).toHaveValue('1800');await expect(page.getByRole('dialog').getByLabel('Height (mm)',{exact:true})).toHaveValue('2600');await expect(page.getByRole('dialog').getByLabel('Depth (mm)',{exact:true})).toHaveValue('600');
 await page.getByRole('button',{name:'Cancel',exact:true}).click();
 await page.getByRole('button',{name:'SHEETS',exact:true}).click();await expect(page.getByRole('button',{name:/Unplaced/})).toContainText(/[1-9]/);
});
