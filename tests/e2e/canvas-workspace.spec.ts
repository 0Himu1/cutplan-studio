import {test,expect,type Page} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
import {advanced,model,more,plainCabinet} from './cabinet-form';

async function create(page:Page){
  await plainCabinet(page,'Precision cabinet');
  await expect(page.getByRole('region',{name:'Cabinet editor',exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Advanced',exact:true})).toBeEnabled();
  for(const name of ['Dimensions form','Cut list','Measure','Project'])await expect(page.getByRole('button',{name,exact:true})).toHaveCount(0);
  await expect(page.locator('button.cad-selection')).toHaveCount(0);
  await expect(page.getByRole('button',{name:'Top',exact:true})).toHaveCount(1);
  await expect(model(page).locator('canvas')).toBeVisible();
}
async function dimensions(page:Page,width:string){
  await advanced(page);
  await page.getByRole('dialog').getByLabel('Width (mm)',{exact:true}).fill(width);
  await page.getByRole('button',{name:'Apply measurements',exact:true}).click();
}
async function fits(page:Page){
  await expect(page.locator('.cad-dock[data-closing=true]')).toHaveCount(0);
  expect(await page.evaluate(()=>({x:document.documentElement.scrollWidth<=innerWidth,y:document.documentElement.scrollHeight<=innerHeight}))).toEqual({x:true,y:true});
  const dialog=page.getByRole('dialog');
  if(await dialog.count())await expect.poll(()=>dialog.evaluate(element=>{const b=element.getBoundingClientRect();return {fits:b.left>=0&&b.top>=0&&b.right<=innerWidth+1&&b.bottom<=innerHeight+1,scroll:element.scrollHeight>element.clientHeight+1};})).toEqual({fits:true,scroll:false});
}

test('fixed workspace edits transactionally, undo/redo, saves and reloads',async({page})=>{
  await create(page);
  await fits(page);
  await dimensions(page,'950');
  await page.getByRole('button',{name:'Undo cabinet change'}).click();
  await advanced(page);
  await expect(page.getByRole('dialog').getByLabel('Width (mm)',{exact:true})).toHaveValue('800');
  await page.getByRole('dialog').getByLabel('Width (mm)',{exact:true}).fill('1000');
  await page.getByRole('button',{name:'Cancel',exact:true}).click();
  await page.getByRole('button',{name:'Redo cabinet change'}).click();
  await page.getByRole('button',{name:'Save browser design',exact:true}).click();
  await expect(page.getByText('Design saved.',{exact:true})).toBeVisible();
  await page.reload();
  await advanced(page);
  await expect(page.getByRole('dialog').getByLabel('Width (mm)',{exact:true})).toHaveValue('950');
  await page.getByRole('dialog').getByLabel('Width (mm)',{exact:true}).fill('1');
  await expect(page.getByRole('button',{name:'Apply measurements',exact:true})).toBeDisabled();
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'2D',exact:true}).click();
  await expect(page.locator('.cad-drawing')).toHaveAttribute('aria-label','Front elevation: 950 mm by 1200 mm');
  await page.getByRole('group',{name:'View navigator'}).getByRole('button',{name:'Top',exact:true}).click();
  await expect(page.locator('.cad-drawing')).toHaveAttribute('aria-label','Floor plan: 950 mm by 400 mm');
});

test('canvas context action opens short form and Escape restores focus',async({page})=>{
  await create(page);
  const canvas=page.getByLabel('Cabinet canvas',{exact:true});
  await canvas.click({button:'right',position:{x:300,y:400}});
  await mkdir('.impeccable/review/precision-cad',{recursive:true});
  await page.screenshot({path:'.impeccable/review/precision-cad/context-menu.png'});
  await page.getByRole('button',{name:'Edit dimensions',exact:true}).click();
  await expect(page.getByRole('dialog',{name:'Edit dimensions'})).toBeVisible();
  await page.screenshot({path:'.impeccable/review/precision-cad/dimensions-overlay.png'});
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button',{name:'Advanced',exact:true}).focus();
  await page.keyboard.press('Enter');await expect(page.getByRole('dialog')).toBeVisible();await page.keyboard.press('Escape');
  await expect(page.getByRole('button',{name:'Advanced',exact:true})).toBeFocused();
});

test('workspace and task states fit desktop tablet phone and compact zoom equivalent',async({page})=>{
  await create(page);await mkdir('.impeccable/review/precision-cad',{recursive:true});
  for(const [width,height] of [[1440,900],[1366,768],[1024,768],[768,1024],[390,844],[720,450]]){
    await page.setViewportSize({width,height});await fits(page);
    await page.screenshot({path:`.impeccable/review/precision-cad/${width}-canvas.png`});
    for(const name of ['Advanced','Panel materials','Project and history']){
      if(name==='Advanced')await advanced(page);else await more(page,name);await fits(page);
      await page.keyboard.press('Escape');
    }
  }
});

test('applied recovery survives reload and stale-tab save preserves edits',async({page,context})=>{
  await create(page);await dimensions(page,'920');const url=page.url();await page.reload();
  const other=await context.newPage();await other.goto(url);await dimensions(other,'980');
  await other.getByRole('button',{name:'Save browser design',exact:true}).click();
  await expect(other.getByText('Design saved.',{exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Save browser design',exact:true}).click();
  await expect(page.locator('.cad-status')).toContainText('another tab');
  await advanced(page);await expect(page.getByRole('dialog').getByLabel('Width (mm)',{exact:true})).toHaveValue('920');
});

test('right-click selects the physical target before opening its panel actions',async({page})=>{
  await create(page);
  // Right-click opens doors and drawers; any other part shows its actions.
  await page.getByRole('button',{name:'Side',exact:true}).click();await page.waitForTimeout(400);
  const canvas=model(page).locator('canvas');const bounds=await canvas.boundingBox();
  await canvas.click({button:'right',position:{x:bounds!.width/2,y:bounds!.height/2}});
  await expect(page.locator('.cad-context-dialog h2')).not.toHaveText('Cabinet actions');
  await page.getByRole('button',{name:'Panel materials',exact:true}).click();
  await expect(page.getByLabel('Panel to edit',{exact:true})).not.toHaveValue('');
});
