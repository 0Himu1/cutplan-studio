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
  // Labels take their place on the first frame after they appear.
  await expect.poll(async()=>(await gaps(page).nth(index).boundingBox())?.x??0).toBeGreaterThan(100);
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
  await expect.poll(async()=>(await gaps(page).nth(1).boundingBox())?.x??0).toBeGreaterThan(100);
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

const opened=async(page:Page)=>(await view(page).getAttribute('data-open'))!.split(' ').filter(Boolean);
const button=(page:Page,name:string)=>page.getByRole('button',{name,exact:true});
/** A point on the closed front, as fractions of the model's width and height, found from its size labels. */
async function onFront(page:Page,x:number,y:number){
  const box=(await view(page).boundingBox())!;await button(page,'Front').click();await page.waitForTimeout(400);
  const wide=(await page.getByRole('button',{name:/^Cabinet width/}).boundingBox())!,high=(await page.getByRole('button',{name:/^Cabinet height/}).boundingBox())!;
  const scale=2*(wide.y+wide.height/2-high.y-high.height/2)/(2200+140),midX=wide.x+wide.width/2,midY=high.y+high.height/2;
  expect(midX).toBeGreaterThan(box.x);return {x:midX+(x-.5)*1800*scale,y:midY-(y-.5)*2200*scale};
}

test('right-click opens one door at a time and never changes the design or its parts',async({page})=>{
  await open(page);const before=JSON.stringify(await design(page)),count=await panels(page),left=await onFront(page,.1,.3),right=await onFront(page,.9,.3);
  await page.mouse.click(right.x,right.y,{button:'right'});await expect.poll(()=>opened(page)).toEqual([expect.stringMatching(/comp-2.*door-2=1\.00$/)]);
  await page.mouse.click(left.x,left.y,{button:'right'});await expect.poll(async()=>(await opened(page)).filter(unit=>unit.endsWith('=1.00')).length).toBe(2);
  await expect(page.getByRole('group',{name:'Cabinet context actions'})).toHaveCount(0);
  await button(page,'3D').first().click();await mkdir(OUT,{recursive:true});await page.screenshot({path:`${OUT}/open-doors-light.png`});
  // The slider moves every door; hiding them keeps them in the design.
  await button(page,'Door settings').click();const slider=page.getByRole('slider',{name:'Open'});await expect(slider).toHaveAttribute('aria-valuetext','Mixed');
  await slider.focus();await page.keyboard.press('End');await expect(slider).toHaveAttribute('aria-valuetext','90°');await expect.poll(async()=>(await opened(page)).length).toBe(4);
  await page.keyboard.press('Home');await expect.poll(async()=>(await opened(page)).length).toBe(0);
  await page.keyboard.press('Escape');
  await page.getByRole('group',{name:'Show',exact:true}).getByRole('button',{name:'Doors',exact:true}).click();await expect(view(page)).toHaveAttribute('data-visible-doors','0');
  expect(await panels(page)).toBe(count);expect(JSON.stringify(await design(page))).toBe(before);
});

test('a drawer opens from its strip without right-click, and waits for the doors in front of it',async({page})=>{
  await open(page);await tool(page,'drawer').click();await clickSpace(page,0);await page.keyboard.press('Escape');const before=JSON.stringify(await design(page));
  await strip(page).getByRole('button',{name:'Open Drawer'}).click();await expect.poll(()=>opened(page)).toEqual([expect.stringMatching(/drawer-1=1\.00$/)]);
  const doors=page.getByRole('group',{name:'Show',exact:true}).getByRole('button',{name:'Doors',exact:true});
  await doors.click();await expect.poll(async()=>(await opened(page)).length).toBe(0);
  await strip(page).getByRole('button',{name:'Open Drawer'}).click();await expect.poll(async()=>(await opened(page)).filter(unit=>unit.endsWith('=1.00')).length).toBe(3);
  await mkdir(OUT,{recursive:true});await page.screenshot({path:`${OUT}/open-drawer.png`});
  await strip(page).getByRole('button',{name:'Close Drawer'}).click();await expect.poll(async()=>(await opened(page)).length).toBe(2);
  expect(JSON.stringify(await design(page))).toBe(before);
  // The older panel menu is still one click away.
  await strip(page).getByRole('button',{name:'More actions for Drawer'}).click();await expect(page.getByRole('group',{name:'Cabinet context actions'})).toBeVisible();
});

test('door type, handles, count and hinge side are single edits with undo',async({page})=>{
  await open(page,'dark');const start=JSON.stringify(await design(page));
  await button(page,'Sliding doors').click();await expect(button(page,'Sliding doors')).toHaveAttribute('aria-pressed','true');expect((await design(page)).compartments.map((c:{doorKind?:string})=>c.doorKind)).toEqual(['sliding','sliding']);
  await button(page,'Door settings').click();await page.getByRole('group',{name:'Doors per bay'}).getByRole('button',{name:/^Fewer/}).click();await expect(page.getByRole('alert').filter({hasText:'sliding doors run in pairs'})).toBeVisible();
  await undo(page);expect(JSON.stringify(await design(page))).toBe(start);
  await page.getByRole('group',{name:'Doors per bay'}).getByRole('button',{name:/^Fewer/}).click();await expect(view(page)).toHaveAttribute('data-visible-doors','2');
  const bare=Number(await view(page).getAttribute('data-fittings'));await button(page,'Bar handles').click();await expect(button(page,'Bar handles')).toHaveAttribute('aria-pressed','true');await expect(view(page)).toHaveAttribute('data-fittings',String(bare+2));
  await page.getByRole('button',{name:'With doors'}).click();await page.getByRole('button',{name:/^Select Door 1/}).click();
  await strip(page).getByRole('button',{name:'Move hinges to the right'}).click();expect((await design(page)).compartments[0].hingeSide).toBe('right');
  await mkdir(OUT,{recursive:true});await page.screenshot({path:`${OUT}/door-options-dark.png`});
  // All doors can go, and come back in one click.
  await page.getByRole('group',{name:'Doors per bay'}).getByRole('button',{name:/^Fewer/}).click();await expect(button(page,'Add doors')).toBeVisible();
  await button(page,'Add doors').click();await expect(view(page)).toHaveAttribute('data-visible-doors','4');
});

const drawing=(page:Page,id:string)=>page.locator(`svg[data-drawing="${id}"]`);
const cutLine=(page:Page,letter:string)=>page.getByRole('slider',{name:`Section ${letter} position`});

test('section cuts are placed, dragged, moved by keyboard, removed and saved without changing a part',async({page})=>{
  await open(page);await tool(page,'drawer').click();await clickSpace(page,0);await page.keyboard.press('Escape');await page.keyboard.press('Escape');
  const count=await panels(page),parts=JSON.stringify((await design(page)).compartments);
  await expect(drawing(page,'section-a').locator('[class*=cut]').first()).toBeVisible();await expect(cutLine(page,'A')).toHaveAttribute('aria-valuetext',/from the left/);
  await page.getByRole('button',{name:'Add a section'}).click();await expect(page.getByRole('status').filter({hasText:'Click to place section B'})).toBeVisible();
  const plan=(await drawing(page,'plan').boundingBox())!;await page.mouse.move(plan.x+plan.width*.55,plan.y+plan.height*.5);await page.mouse.move(plan.x+plan.width*.6,plan.y+plan.height*.5);
  await page.mouse.click(plan.x+plan.width*.6,plan.y+plan.height*.5);
  await expect(page.getByRole('button',{name:'Section B',exact:true})).toHaveAttribute('aria-pressed','true');await expect(drawing(page,'section-b')).toBeVisible();await expect(cutLine(page,'A')).toBeVisible();
  const at=async()=>Number(await cutLine(page,'B').getAttribute('aria-valuenow')),placed=await at();expect((await design(page)).drawings.cutsMm).toHaveLength(2);
  const line=(await cutLine(page,'B').locator('circle').boundingBox())!,y=line.y+line.height/2;await page.mouse.move(line.x+line.width/2,y);await page.mouse.down();await page.mouse.move(line.x-30,y,{steps:5});await page.mouse.up();
  const dragged=await at();expect(dragged).toBeLessThan(placed-50);expect(Math.round((await design(page)).drawings.cutsMm[1])).toBe(dragged);
  await undo(page);await expect.poll(at).toBe(placed);
  await cutLine(page,'B').focus();await page.keyboard.press('ArrowLeft');await expect.poll(at).toBe(placed-10);
  await page.getByRole('button',{name:'Remove section B'}).click();await expect(cutLine(page,'B')).toHaveCount(0);await expect(page.getByRole('button',{name:/^Remove section/})).toHaveCount(0);
  await page.getByRole('button',{name:'Add a section'}).click();await page.keyboard.press('Escape');await expect(cutLine(page,'B')).toHaveCount(0);
  await page.getByRole('button',{name:'Add a section'}).click();await page.keyboard.press('Enter');await expect(cutLine(page,'B')).toBeVisible();const kept=await at();
  expect(await panels(page)).toBe(count);expect(JSON.stringify((await design(page)).compartments)).toBe(parts);
  await page.getByRole('button',{name:'Save browser design'}).click();await expect(page.locator('.cad-save-state')).toContainText('Saved');await page.reload();await expect.poll(at).toBe(kept);
});

test('drawings follow every edit, and parts can be picked in the section',async({page})=>{
  await open(page);await expect(drawing(page,'plan').locator('polyline')).toHaveCount(4);const before=await drawing(page,'section-a').locator('polygon').count();
  await tool(page,'drawer').click();await clickSpace(page,0);await page.keyboard.press('Escape');await page.keyboard.press('Escape');
  await expect.poll(()=>drawing(page,'section-a').locator('polygon').count()).toBeGreaterThan(before);
  await drawing(page,'section-a').locator('polygon[class*=beyond][data-pick]').last().click();await expect(strip(page)).toContainText('Drawer');await page.keyboard.press('Escape');
  const depth=page.getByLabel('Depth (mm)',{exact:true});await depth.fill('500');await depth.press('Enter');await expect(drawing(page,'section-a').getByText('500',{exact:true})).toBeVisible();await expect(drawing(page,'plan').getByText('500',{exact:true})).toBeVisible();
  const height=page.getByLabel(/^Plan height/);await height.fill('100');await height.press('Enter');expect((await design(page)).drawings.planMm).toBe(100);await expect(page.getByRole('group',{name:/^Plan, cut 100 mm/})).toBeVisible();
  await page.getByRole('button',{name:'With doors',exact:true}).click();await expect(drawing(page,'front-doors').locator('polyline[class*=dash]')).toHaveCount(4);
});

test('warnings name the bay, show the part and offer a fix as one undo step',async({page})=>{
  await open(page);const list=page.getByRole('region',{name:'Warnings'});await expect(list).toContainText('No problems found');
  const doors=await panels(page),left=await onFront(page,.1,.3);await expect(view(page)).toHaveAttribute('data-visible-doors','4');await page.mouse.click(left.x,left.y);await strip(page).getByRole('button',{name:'Fewer: Doors in this bay'}).click();
  await expect(view(page)).toHaveAttribute('data-visible-doors','3');const single=await panels(page),item=list.getByRole('listitem').filter({hasText:'Hinged leaves over'});
  await expect(item).toHaveCount(1);await expect(item).toContainText('Compartment 1');await expect(list).not.toContainText('No problems found');
  await page.keyboard.press('Escape');await expect(strip(page)).toHaveCount(0);await item.getByRole('button',{name:'Show'}).click();await expect(strip(page)).toContainText('Door');
  await mkdir(OUT,{recursive:true});await page.screenshot({path:`${OUT}/warnings-light.png`});
  await item.getByRole('button',{name:'Use two doors'}).click();await expect(item).toHaveCount(0);expect(await panels(page)).toBe(doors);
  await undo(page);await expect(item).toHaveCount(1);expect(await panels(page)).toBe(single);
});

const filled=async(page:Page)=>Number(await view(page).getAttribute('data-contents'));
const contents=(page:Page,name:string)=>strip(page).getByRole('group',{name:'Contents'}).getByRole('button',{name,exact:true});

test('contents dress both bays in one undoable click, hide on request and never become parts',async({page})=>{
  await open(page);await tool(page,'rail').click();await clickSpace(page,0);await clickSpace(page,1);await page.keyboard.press('Escape');
  const parts=await panels(page),notes=await page.getByRole('region',{name:'Warnings'}).textContent(),camera=await view(page).getAttribute('data-camera');expect(await filled(page)).toBe(0);
  await contents(page,'Clothes').click();await expect(contents(page,'Clothes')).toHaveAttribute('aria-pressed','true');await expect.poll(()=>filled(page)).toBeGreaterThan(10);
  expect((await design(page)).compartments.map((c:{sections:{contents?:string}[]})=>c.sections[0].contents)).toEqual(['clothes','clothes']);
  expect(await panels(page)).toBe(parts);expect(await page.getByRole('region',{name:'Warnings'}).textContent()).toBe(notes);expect(await view(page).getAttribute('data-camera')).toBe(camera);
  await expect(drawing(page,'front').locator('[class*=content]').first()).toBeAttached();await expect(drawing(page,'section-a').locator('[class*=content]').first()).toBeAttached();
  await mkdir(OUT,{recursive:true});await page.screenshot({path:`${OUT}/contents-light.png`});
  const show=page.getByRole('group',{name:'Show',exact:true}).getByRole('button',{name:'Contents'});await show.click();await expect(show).toHaveAttribute('aria-pressed','false');await expect(drawing(page,'front').locator('[class*=content]')).toHaveCount(0);await show.click();
  await undo(page);await expect.poll(()=>filled(page)).toBe(0);await page.getByRole('button',{name:'Redo cabinet change'}).click();const count=await filled(page);expect(count).toBeGreaterThan(10);
  await page.getByRole('button',{name:'Save browser design'}).click();await expect(page.locator('.cad-save-state')).toContainText('Saved');await page.reload();await expect.poll(()=>filled(page)).toBe(count);
});

test('each part offers only the contents it can hold, and choosing one again removes it',async({page})=>{
  await open(page);await tool(page,'drawer').click();await clickSpace(page,0);await page.keyboard.press('Escape');
  await contents(page,'Drawer organiser').click();await expect.poll(()=>filled(page)).toBeGreaterThan(4);await strip(page).getByRole('button',{name:/^Open /}).click();await expect.poll(()=>opened(page)).toHaveLength(1);
  await contents(page,'Drawer organiser').click();await expect.poll(()=>filled(page)).toBe(0);await expect(page.getByRole('group',{name:'Show',exact:true}).getByRole('button',{name:'Contents'})).toHaveCount(0);await page.keyboard.press('Escape');
  await tool(page,'shelf').click();await clickSpace(page,1);await page.keyboard.press('Escape');
  await expect(strip(page).getByRole('group',{name:'Contents'}).getByRole('button')).toHaveCount(4);await expect(contents(page,'Clothes')).toHaveCount(0);
  await contents(page,'Pillows').click();await contents(page,'Boxes').click();await expect(contents(page,'Pillows')).toHaveAttribute('aria-pressed','false');await expect(contents(page,'Boxes')).toHaveAttribute('aria-pressed','true');
});

const paper=(page:Page)=>page.getByRole('dialog',{name:'Drawing sheet'});
const placed=(page:Page,id:string)=>paper(page).locator(`[data-view="${id}"]`);
async function openSheet(page:Page){await page.getByRole('button',{name:'Drawing sheet',exact:true}).click();await expect(paper(page).getByRole('group',{name:/^A3 drawing sheet/})).toBeVisible();}

test('the drawing sheet lays out six true-scale views that can be dragged, nudged, undone and auto-arranged',async({page})=>{
  await open(page);await tool(page,'rail').click();await clickSpace(page,0);await clickSpace(page,1);await contents(page,'Clothes').click();await page.keyboard.press('Escape');
  const parts=await panels(page);await openSheet(page);
  for(const id of ['front-doors','front','section-a','plan','isometric'])await expect(placed(page,id)).toBeVisible();
  await expect(paper(page).locator('[data-title]')).toContainText('Click build');await expect(paper(page).locator('[data-title]')).toContainText('2 rails');
  await mkdir(OUT,{recursive:true});await page.screenshot({path:`${OUT}/drawing-sheet.png`});
  const iso=placed(page,'isometric'),before=(await iso.boundingBox())!,auto=await iso.getAttribute('transform');
  await page.mouse.move(before.x+before.width/2,before.y+before.height/2);await page.mouse.down();await page.mouse.move(before.x+before.width/2-90,before.y+before.height/2+20,{steps:6});await expect(iso).toHaveAttribute('data-moving','true');await page.mouse.up();
  const after=(await iso.boundingBox())!;expect(Math.abs(after.x-before.x+90)).toBeLessThan(6);expect((await design(page)).drawings.sheet.isometric).toHaveLength(2);
  const dragged=await iso.getAttribute('transform');await iso.focus();await page.keyboard.press('ArrowRight');await expect(iso).not.toHaveAttribute('transform',dragged!);
  await page.keyboard.press('Control+z');await expect(iso).toHaveAttribute('transform',dragged!);
  await paper(page).getByRole('button',{name:'Turn isometric'}).click();expect((await design(page)).drawings.isoSide).toBe('right');
  await paper(page).getByRole('button',{name:'Auto-arrange'}).click();await expect(iso).toHaveAttribute('transform',auto!);await expect(paper(page).getByRole('button',{name:'Auto-arrange'})).toBeDisabled();
  await page.keyboard.press('Escape');await expect(paper(page)).toHaveCount(0);await expect(page.getByRole('button',{name:'Drawing sheet',exact:true})).toBeFocused();expect(await panels(page)).toBe(parts);
});

test('the drawing sheet prints on one A3 page and downloads as a vector PDF',async({page})=>{
  await open(page);await openSheet(page);
  const {PDFDocument}=await import('pdf-lib'),a3=async(bytes:Uint8Array)=>{const pdf=await PDFDocument.load(bytes);expect(pdf.getPageCount()).toBe(1);const {width,height}=pdf.getPage(0).getSize();expect(Math.abs(width/72*25.4-420)).toBeLessThan(1);expect(Math.abs(height/72*25.4-297)).toBeLessThan(1);};
  await mkdir(OUT,{recursive:true});const printed=await page.pdf({preferCSSPageSize:true,printBackground:true,path:`${OUT}/drawing-sheet-print.pdf`});await a3(printed);
  await page.evaluate(()=>{(window as unknown as {printed:number}).printed=0;window.print=()=>{(window as unknown as {printed:number}).printed++;};});
  await paper(page).getByRole('button',{name:'Print'}).click();expect(await page.evaluate(()=>(window as unknown as {printed:number}).printed)).toBe(1);
  const [file]=await Promise.all([page.waitForEvent('download'),paper(page).getByRole('button',{name:'Save PDF'}).click()]);expect(file.suggestedFilename()).toBe('click-build-drawing-sheet.pdf');
  await file.saveAs(`${OUT}/drawing-sheet.pdf`);const {readFile}=await import('node:fs/promises'),bytes=await readFile(`${OUT}/drawing-sheet.pdf`);await a3(bytes);expect(bytes.includes('/Subtype /Image')).toBe(false);
  await expect(paper(page).getByRole('status')).toContainText('Downloaded');
});
