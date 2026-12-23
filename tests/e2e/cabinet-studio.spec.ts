import {test,expect,type Page} from '@playwright/test';
import {mkdir} from 'node:fs/promises';

/** Rehearsals from docs/reference-study/cabinet-reel.md, in CutPlan's own measurements. */
const OUT='artifacts/review/cabinet-studio';
async function open(page:Page,theme:'light'|'dark'='light'){
  await page.addInitScript(value=>{localStorage.setItem('cutplan.editor.layout','studio');if(!localStorage.getItem('theme'))localStorage.setItem('theme',value);},theme);
  await page.goto('/projects/new?type=cabinet');await page.getByLabel('Project name',{exact:true}).fill('Click build');await page.getByRole('button',{name:'Create draft',exact:true}).click();
  await expect(view(page)).toHaveAttribute('data-panels',/\d+/);
  const width=page.getByLabel('Width (mm)',{exact:true});await width.fill('1800');await width.press('Enter');
  await expect(page.locator('.cad-size')).toContainText('W 1800');
}
const view=(page:Page)=>page.getByTestId('studio-3d');
const tool=(page:Page,name:string)=>page.getByRole('toolbar',{name:'Add parts'}).getByRole('button',{name:`Add ${name}`,exact:true});
const gaps=(page:Page)=>page.getByRole('button',{name:/^Clear height/});
const panels=async(page:Page)=>Number(await view(page).getAttribute('data-panels'));
const design=(page:Page)=>page.evaluate(()=>{const key=Object.keys(localStorage).find(k=>k.startsWith('cutplan.editor.local.'))!;return JSON.parse(localStorage.getItem(key)!).input;});
/** Click the 3D model just beside a gap's red label, which always sits inside that space. */
async function clickSpace(page:Page,index:number){
  const box=(await gaps(page).nth(index).boundingBox())!;await page.mouse.move(box.x-28,box.y+box.height/2);await expect(view(page)).toHaveAttribute('data-ghost',/ready|blocked/);await page.mouse.click(box.x-28,box.y+box.height/2);
}
const strip=(page:Page)=>page.getByRole('group',{name:/^Edit /});
const undo=(page:Page)=>page.getByRole('button',{name:'Undo cabinet change'}).click();

test('racks and drawers are placed by clicking both bays, counted together and undone in one step',async({page})=>{
  await open(page);const camera=await view(page).getAttribute('data-camera'),empty=await panels(page);
  await tool(page,'shoe rack').click();await expect(view(page)).toHaveAttribute('data-visible-doors','0');
  await clickSpace(page,0);await expect.poll(()=>panels(page)).toBeGreaterThan(empty);await clickSpace(page,1);
  await expect(strip(page)).toContainText('1 each · 2 total');
  await page.keyboard.press('Escape');await expect(tool(page,'shoe rack')).toHaveAttribute('aria-pressed','false');
  const single=await panels(page);await strip(page).getByRole('button',{name:'More: Shoe racks'}).click();
  await expect(strip(page)).toContainText('2 each · 4 total');expect(await panels(page)).toBe(single+4);
  await undo(page);expect(await panels(page)).toBe(single);await page.getByRole('button',{name:'Redo cabinet change'}).click();
  await tool(page,'drawer').click();await clickSpace(page,0);await clickSpace(page,1);await strip(page).getByRole('button',{name:'More: Drawers'}).click();
  await expect(strip(page)).toContainText('2 each · 4 total');
  const saved=await design(page);expect(saved.compartments.map((c:{sections:{type:string}[]})=>c.sections.map(s=>s.type))).toEqual([['shelf','drawer','open'],['shelf','drawer','open']]);
  // Building never moves the camera, creates a second renderer, or takes longer than a tenth of a second to redraw.
  expect(await view(page).getAttribute('data-camera')).toBe(camera);expect(await page.locator('canvas').count()).toBe(1);expect(Number(await view(page).getAttribute('data-update-ms'))).toBeLessThan(100);
  await mkdir(OUT,{recursive:true});await page.screenshot({path:`${OUT}/build-light.png`});
});

test('a shelf gap is typed in place, extended to the next bay, and each shelf stays separate',async({page})=>{
  await open(page);await tool(page,'shelf').click();
  const box=(await gaps(page).nth(1).boundingBox())!;await page.mouse.click(box.x-28,box.y-170);await page.keyboard.press('Escape');
  await expect(gaps(page)).toHaveCount(3);
  await gaps(page).nth(2).click();const input=page.getByLabel(/^Clear height.*\(mm\)$/);await input.fill('350');await input.press('Enter');
  await expect(gaps(page).nth(2)).toHaveText('350');
  await strip(page).getByRole('button',{name:'Extend shelf into the bay on the left'}).click();
  await expect(gaps(page)).toHaveCount(4);const text=await gaps(page).allTextContents();expect(text[0]).toBe(text[2]);expect(text[1]).toBe('350');expect(text[3]).toBe('350');
  await expect(strip(page).getByRole('strong')).toHaveCount(1);await page.keyboard.press('Delete');await expect(gaps(page)).toHaveCount(3);
  await undo(page);await expect(gaps(page)).toHaveCount(4);
});

test('rails move by a typed offset without changing any opening',async({page})=>{
  await open(page);await tool(page,'rail').click();await clickSpace(page,0);await clickSpace(page,1);await page.keyboard.press('Escape');
  const before=await gaps(page).allTextContents(),offset=strip(page).getByLabel(/^Rail distance from the top/);await expect(offset).toHaveValue('150');
  await offset.fill('100');await offset.press('Enter');await expect(offset).toHaveValue('100');expect(await gaps(page).allTextContents()).toEqual(before);
  expect((await design(page)).compartments.map((c:{sections:{rodOffsetMm:number}[]})=>c.sections[0].rodOffsetMm)).toEqual([100,100]);
});

test('a refused edit explains itself and changes nothing',async({page})=>{
  await open(page);await tool(page,'drawer').click();await clickSpace(page,0);await clickSpace(page,1);await page.keyboard.press('Escape');
  const before=JSON.stringify(await design(page)),height=strip(page).getByLabel(/^Drawer height/);await height.fill('5000');await height.press('Enter');
  await expect(page.getByRole('alert').filter({hasText:'Not enough room'})).toBeVisible();await expect(height).toHaveValue('180');expect(JSON.stringify(await design(page))).toBe(before);
});

test('turning the model never places a part, and typing inches or an upright width works',async({page})=>{
  await open(page);const start=await panels(page);await tool(page,'upright').click();
  const box=(await gaps(page).nth(0).boundingBox())!;await page.mouse.move(box.x-28,box.y);await page.mouse.down();await page.mouse.move(box.x-160,box.y+40,{steps:6});await page.mouse.up();
  expect(await panels(page)).toBe(start);
  await page.getByRole('group',{name:'View',exact:true}).getByRole('button',{name:'3D'}).click();
  await clickSpace(page,0);await page.keyboard.press('Escape');await expect.poll(async()=>(await design(page)).compartments.length).toBe(3);
  const bay=strip(page).getByLabel(/^Width of the bay on the left/);await bay.fill('10in');await bay.press('Enter');await expect(bay).toHaveValue('254');
});

test('the front view places and selects parts by keyboard alone',async({page})=>{
  await open(page);await tool(page,'drawer').focus();await page.keyboard.press('Enter');
  const space=page.getByRole('button',{name:/^Add drawer to .*space 1/});await space.focus();await page.keyboard.press('Enter');
  await expect(strip(page)).toContainText('Drawer');await page.keyboard.press('Escape');await page.keyboard.press('Escape');await expect(strip(page)).toHaveCount(0);
  const front=page.getByRole('group',{name:/^Front view,/}).getByRole('button',{name:/^Select .*[Dd]rawer/}).last();await front.focus();await page.keyboard.press('Enter');
  await expect(strip(page)).toContainText('Drawer');
});

test('a built wardrobe saves, reloads, opens in Advanced and keeps its cut list with doors shown or hidden',async({page})=>{
  await open(page,'dark');await tool(page,'drawer').click();await clickSpace(page,0);await page.keyboard.press('Escape');
  const built=JSON.stringify(await design(page)),count=await panels(page);
  await page.getByRole('group',{name:'Show',exact:true}).getByRole('button',{name:'Doors'}).click();expect(await panels(page)).toBe(count);expect(JSON.stringify(await design(page))).toBe(built);
  await mkdir(OUT,{recursive:true});await page.screenshot({path:`${OUT}/doors-dark.png`});
  await page.getByRole('button',{name:'Save browser design'}).click();await expect(page.locator('.cad-save-state')).toContainText('Saved');
  await page.reload();await expect(view(page)).toHaveAttribute('data-panels',String(count));expect(JSON.stringify(await design(page))).toBe(built);
  await page.getByRole('button',{name:'Advanced',exact:true}).click();await expect(page.getByRole('dialog')).toBeVisible();await expect(tool(page,'drawer')).toBeDisabled();
  await page.getByRole('dialog').getByRole('button',{name:'Cancel'}).click();await expect(tool(page,'drawer')).toBeEnabled();
});

test('templates open in the click editor and undo back to the design before',async({page})=>{
  await open(page);const count=await panels(page);await page.getByRole('button',{name:'Templates',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'Cabinet templates'});await dialog.getByLabel('Find a template').fill('wardrobe');await dialog.locator('.cad-template').first().click();
  await expect(dialog).toHaveCount(0);await expect.poll(()=>panels(page)).not.toBe(count);await mkdir(OUT,{recursive:true});await page.screenshot({path:`${OUT}/template.png`});
  await undo(page);await expect.poll(()=>panels(page)).toBe(count);
});

test('losing and regaining the graphics context keeps the editor and its model',async({page})=>{
  await open(page);await tool(page,'drawer').click();await clickSpace(page,0);const count=await panels(page),updates=Number(await view(page).getAttribute('data-updates'));
  await page.evaluate(async()=>{const gl=document.querySelector<HTMLCanvasElement>('[data-testid=studio-3d] canvas')!.getContext('webgl2')!.getExtension('WEBGL_lose_context')!;gl.loseContext();await new Promise(done=>setTimeout(done,600));gl.restoreContext();});
  await expect.poll(async()=>Number(await view(page).getAttribute('data-updates'))).toBeGreaterThan(updates);expect(await panels(page)).toBe(count);
  await clickSpace(page,1);await expect(strip(page)).toContainText('2 total');
});

test('a new project saved before any edit keeps the size shown on screen',async({page})=>{
  await page.addInitScript(()=>localStorage.setItem('cutplan.editor.layout','studio'));
  await page.goto('/projects/new?type=cabinet');await page.getByLabel('Project name',{exact:true}).fill('Untouched');await page.getByRole('button',{name:'Create draft',exact:true}).click();
  await expect(view(page)).toHaveAttribute('data-panels',/\d+/);await expect(page.locator('.cad-size')).toHaveText('W 1200 · H 2200 · D 600');
  await page.getByRole('button',{name:'Save browser design'}).click();await expect(page.locator('.cad-save-state')).toHaveText('Saved');
  await page.reload();await expect(page.locator('.cad-size')).toHaveText('W 1200 · H 2200 · D 600');
  // Switching editors must not alter the design either.
  await page.getByRole('button',{name:'Classic editor'}).click();await expect(page.locator('.cad-size')).toHaveText('W 1200 · H 2200 · D 600');await expect(page.locator('.cad-save-state')).toHaveText('Saved');
  await page.getByRole('button',{name:'Try click editor'}).click();await expect(page.locator('.cad-save-state')).toHaveText('Saved');
});
