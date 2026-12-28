import {test,expect,type Browser,type Page} from '@playwright/test';
import {mkdir,readFile} from 'node:fs/promises';
import {inspect,model,more} from './cabinet-form';

/** The click editor on every screen and input, and the full build from docs/reference-study/cabinet-reel.md. */
const OUT='artifacts/review/cabinet-everywhere';
const button=(page:Page,name:string|RegExp)=>page.getByRole('button',{name,exact:true});
const tool=(page:Page,name:string)=>page.getByRole('toolbar',{name:'Add parts'}).getByRole('button',{name:`Add ${name}`,exact:true});
const strip=(page:Page)=>page.getByRole('group',{name:/^Edit /});
const gaps=(page:Page)=>page.getByRole('button',{name:/^Clear height/});
const panels=async(page:Page)=>Number(await model(page).getAttribute('data-panels'));
const design=(page:Page)=>page.evaluate(()=>{const key=Object.keys(localStorage).find(k=>k.startsWith('cutplan.editor.local.'));return key?JSON.parse(localStorage.getItem(key)!).input:JSON.parse(localStorage.getItem('cutplan.guest-drafts.v1')!).projects[0].cabinet;});
const types=async(page:Page)=>(await design(page)).compartments.map((c:{sections:{type:string}[]})=>c.sections.map(s=>s.type));
const noOverflow=async(page:Page)=>expect(await page.evaluate(()=>({x:document.documentElement.scrollWidth<=innerWidth,y:document.documentElement.scrollHeight<=innerHeight}))).toEqual({x:true,y:true});
async function start(page:Page,name:string,tips=false){
  await page.addInitScript(seen=>{if(!localStorage.getItem('theme'))localStorage.setItem('theme','light');if(seen)localStorage.setItem('cutplan.editor.tips','seen');},!tips);
  await page.goto('/projects/new?type=cabinet');await page.getByLabel('Project name',{exact:true}).fill(name);await page.getByRole('button',{name:'Create draft',exact:true}).click();
  await expect(model(page)).toHaveAttribute('data-panels',/\d+/);await expect(tool(page,'drawer')).toBeEnabled();
}
async function handheld(browser:Browser,baseURL:string|undefined,width:number,height:number){
  const context=await browser.newContext({baseURL,viewport:{width,height},hasTouch:true,isMobile:true,deviceScaleFactor:2});return {context,page:await context.newPage()};
}
/** A point inside a space: just beside its size number, or on it by touch, where taps pass through while placing. */
async function inside(page:Page,index:number,touch=false){
  await expect.poll(async()=>(await gaps(page).nth(index).boundingBox())?.width??0).toBeGreaterThan(0);await page.waitForTimeout(150);
  const box=(await gaps(page).nth(index).boundingBox())!;return {x:touch?box.x+box.width/2:box.x-22,y:box.y+box.height/2};
}

test('a wardrobe is built by touch on a phone, and a pinch or a drag never places a part',async({browser,baseURL})=>{
  test.setTimeout(60000);
  const {context,page}=await handheld(browser,baseURL,390,844);await start(page,'Phone build');await noOverflow(page);
  await expect(page.getByRole('group',{name:/^Front view/})).toHaveCount(0);
  const empty=await panels(page);await tool(page,'drawer').tap();
  const first=await inside(page,0),touch=await context.newCDPSession(page),send=(type:string,points:number[][])=>touch.send('Input.dispatchTouchEvent',{type:type as 'touchStart',touchPoints:points.map(([x,y],id)=>({x,y,id}))});
  // Two fingers zoom.
  const camera=await model(page).getAttribute('data-camera');
  await send('touchStart',[[first.x,first.y]]);await send('touchStart',[[first.x,first.y],[first.x+40,first.y+40]]);
  for(let i=1;i<=6;i++)await send('touchMove',[[first.x-i*4,first.y-i*4],[first.x+40+i*4,first.y+40+i*4]]);await send('touchEnd',[]);
  await page.waitForTimeout(500);expect(await panels(page)).toBe(empty);expect(await model(page).getAttribute('data-camera')).not.toBe(camera);
  // One finger turns.
  await send('touchStart',[[first.x,first.y]]);for(let i=1;i<=6;i++)await send('touchMove',[[first.x+i*8,first.y]]);await send('touchEnd',[]);
  await page.waitForTimeout(300);expect(await panels(page)).toBe(empty);
  await button(page,'View').tap();await button(page,'Front').tap();await button(page,'View').tap();await page.waitForTimeout(500);
  const left=await inside(page,0);await page.touchscreen.tap(left.x,left.y);await expect.poll(()=>panels(page)).toBeGreaterThan(empty);
  const right=await inside(page,1);await page.touchscreen.tap(right.x,right.y);await expect(strip(page)).toContainText('2 total');
  await tool(page,'drawer').tap();await strip(page).getByRole('button',{name:'More: Drawers'}).tap();await expect(strip(page)).toContainText('4 total');
  await mkdir(OUT,{recursive:true});await page.screenshot({path:`${OUT}/phone.png`});
  const width=page.getByLabel('Width (mm)',{exact:true});await width.tap();await width.fill('1500');await width.press('Enter');await expect.poll(async()=>(await design(page)).widthMm).toBe(1500);
  await button(page,'Open drawings').tap();await expect(page.getByRole('group',{name:/^Front view/}).first()).toBeVisible();await noOverflow(page);await page.screenshot({path:`${OUT}/phone-drawings.png`});
  await page.getByRole('button',{name:'Back to 3D'}).tap();await expect(page.getByRole('group',{name:/^Front view/})).toHaveCount(0);
  await more(page,'Drawing sheet');await expect(page.getByRole('dialog',{name:'Drawing sheet'})).toBeVisible();await noOverflow(page);
  await context.close();
});

test('touch controls are at least 44 pixels on phones and tablets, upright and on their side',async({browser,baseURL})=>{
  test.setTimeout(90000);
  for(const [width,height] of [[390,844],[844,390],[820,1180]]){
    const {context,page}=await handheld(browser,baseURL,width,height);await start(page,'Targets');await noOverflow(page);
    await tool(page,'drawer').tap();const at=await inside(page,0,true);await page.touchscreen.tap(at.x,at.y);await expect(strip(page)).toBeVisible();await tool(page,'drawer').tap();
    const small=async()=>page.evaluate(()=>[...document.querySelectorAll<HTMLElement>('.cad-commandbar button,.cad-commandbar a,[aria-label="Click editor"] button,[aria-label="Click editor"] input,[aria-label="Click editor"] select')].flatMap(node=>{
      const box=node.getBoundingClientRect(),style=getComputedStyle(node);if(!box.width||style.visibility==='hidden'||node.closest('[data-drawings] svg')||node.matches('[class*=stop]'))return [];
      const after=getComputedStyle(node,'::after'),reach=after.content!=='none'?[parseFloat(after.width)||0,parseFloat(after.height)||0]:[0,0],label=node.closest('label')?.getBoundingClientRect();
      const w=Math.max(box.width,reach[0],label?.width??0),h=Math.max(box.height,reach[1],label?.height??0);
      return w<43.5||h<43.5?[`${node.getAttribute('aria-label')??node.textContent} ${Math.round(w)}×${Math.round(h)}`]:[];
    }));
    expect(await small(),`${width}×${height}`).toEqual([]);
    for(const name of ['Setup','View'])if(await button(page,name).isVisible()){await button(page,name).tap();expect(await small(),`${width}×${height} ${name}`).toEqual([]);await noOverflow(page);await button(page,name).tap();}
    await mkdir(OUT,{recursive:true});await page.screenshot({path:`${OUT}/touch-${width}.png`});await context.close();
  }
});

test('a keyboard alone places, sizes, extends and deletes parts with the drawings closed',async({page})=>{
  await start(page,'Keyboard build');await button(page,'Drawings').click();await expect(page.getByRole('group',{name:/^Front view/})).toHaveCount(0);
  const empty=await panels(page);await tool(page,'drawer').focus();await page.keyboard.press('ArrowRight');await expect(tool(page,'shelf')).toBeFocused();await page.keyboard.press('ArrowLeft');await page.keyboard.press('Enter');
  const space=page.getByRole('button',{name:/^Add drawer to .*space 1$/});await space.focus();await page.keyboard.press('Enter');await expect.poll(()=>panels(page)).toBeGreaterThan(empty);await page.keyboard.press('Escape');await page.keyboard.press('Escape');await expect(strip(page)).toHaveCount(0);
  const part=page.getByRole('button',{name:/^Select Drawer/}).first();await part.focus();await page.keyboard.press('Enter');
  await expect(strip(page)).toBeFocused();const one=await panels(page);await strip(page).getByRole('button',{name:'More: Drawers'}).focus();await page.keyboard.press('Enter');await expect.poll(()=>panels(page)).toBeGreaterThan(one);
  await page.keyboard.press('Escape');await expect(strip(page)).toHaveCount(0);await expect.poll(()=>page.evaluate(()=>document.activeElement?.tagName)).not.toBe('BODY');
  await page.getByRole('button',{name:/^Select Drawer/}).first().focus();await page.keyboard.press('Enter');await expect(strip(page)).toBeFocused();await page.keyboard.press('Delete');await expect(strip(page)).toHaveCount(0);expect(await types(page)).not.toContainEqual(expect.arrayContaining(['drawer']));
  await page.keyboard.press('Control+z');await expect.poll(async()=>JSON.stringify(await types(page))).toContain('drawer');
  // The model itself turns and zooms from the keyboard.
  const canvas=model(page).locator('canvas'),camera=()=>model(page).getAttribute('data-camera');await canvas.focus();const before=await camera();await page.keyboard.press('ArrowLeft');await expect.poll(camera).not.toBe(before);const turned=await camera();await page.keyboard.press('+');await expect.poll(camera).not.toBe(turned);
});

test('first-use tips appear once, and the units picker follows every project',async({page})=>{
  await page.goto('/');await start(page,'First visit',true);
  await expect(page.getByText(/^Start here: choose Drawer/)).toBeVisible();await tool(page,'drawer').click();const at=await inside(page,0);await page.mouse.click(at.x,at.y);await page.keyboard.press('Escape');await page.keyboard.press('Escape');
  await expect(page.getByText(/^Click any size number/)).toBeVisible();await button(page,'Got it').click();await expect(page.getByText(/^Click any size number/)).toHaveCount(0);
  await page.reload();await expect(tool(page,'drawer')).toBeEnabled();await expect(page.getByText(/^Start here/)).toHaveCount(0);
  await button(page,'Help').click();await expect(page.getByRole('dialog',{name:'How this editor works'})).toContainText('Click any size number');await page.keyboard.press('Escape');
  const before=JSON.stringify(await design(page));await page.getByLabel('Units',{exact:true}).selectOption('cm');await expect(button(page,/^Cabinet width/)).toHaveText('120 cm');await expect(page.locator('.cad-status')).toContainText('Proposed construction · cm');
  await mkdir(OUT,{recursive:true});await page.screenshot({path:`${OUT}/units.png`});
  await page.reload();await expect(page.getByLabel('Units',{exact:true})).toHaveValue('cm');expect(JSON.stringify(await design(page))).toBe(before);
});

test('every tool in More opens for cabinets, and X-ray and Explode never change the design',async({page})=>{
  test.setTimeout(60000);await start(page,'More menu');const before=JSON.stringify(await design(page)),count=await panels(page);
  for(const name of ['Panels and cut list','Panel materials','Door finishes','Photo suggestions','Export 3D model','Quote and order','Assembly documents','Editor commands','Project and history']){
    await more(page,name);await expect(page.getByRole('dialog').first(),name).toBeVisible();await page.keyboard.press('Escape');await expect(page.getByRole('dialog'),name).toHaveCount(0);
  }
  await more(page,'Cutting sheets');await expect(page.locator('.cut-sheet-card').first()).toBeVisible();await button(page,'3D').click();await expect(model(page)).toHaveAttribute('data-panels',String(count));
  await inspect(page,'X-ray');await expect(page.getByRole('status',{name:'Panel overlap check'})).toContainText('No panels overlap');await inspect(page,'Explode');await expect(model(page)).toHaveAttribute('data-explode','1.000');
  await mkdir(OUT,{recursive:true});await page.screenshot({path:`${OUT}/explode.png`});expect(JSON.stringify(await design(page))).toBe(before);
});

test('final acceptance: the reel wardrobe is built from an empty cabinet by clicks and typed sizes only',async({page})=>{
  test.setTimeout(90000);await page.setViewportSize({width:1440,height:900});await start(page,'Reel wardrobe');
  const undos=async()=>expect(page.getByRole('dialog',{name:'Edit dimensions'})).toHaveCount(0);
  const width=page.getByLabel('Width (mm)',{exact:true});await width.fill('2000');await width.press('Enter');await expect(page.locator('.cad-size')).toHaveText('W 2000 · H 2200 · D 600');
  // CutPlan starts this width with three bays; the reel has two equal ones.
  await page.getByRole('group',{name:/^Front view/}).getByRole('button',{name:'Select upright: Compartment partition'}).last().click();await page.keyboard.press('Delete');await button(page,'Equal bays').click();expect((await design(page)).compartments.map((c:{doorCount:number})=>c.doorCount)).toEqual([2,2]);
  const both=async(name:string)=>{await tool(page,name).click();for(const n of [0,1]){const at=await inside(page,n);await page.mouse.click(at.x,at.y);}await page.keyboard.press('Escape');};
  await both('shoe rack');await strip(page).getByRole('button',{name:'More: Shoe racks'}).click();await expect(strip(page)).toContainText('2 each · 4 total');
  await both('drawer');await strip(page).getByRole('button',{name:'More: Drawers'}).click();await expect(strip(page)).toContainText('2 each · 4 total');
  await tool(page,'shelf').click();const at=await inside(page,1),box=(await gaps(page).nth(1).boundingBox())!;await page.mouse.click(at.x,box.y-80);await page.keyboard.press('Escape');await expect(gaps(page)).toHaveCount(3);
  await gaps(page).nth(2).click();const field=page.getByLabel(/^Clear height.*\(mm\)$/);await field.fill('350');await field.press('Enter');await expect(gaps(page).nth(2)).toHaveText('350');
  await strip(page).getByRole('button',{name:'Extend shelf into the bay on the left'}).click();await expect(gaps(page)).toHaveCount(4);
  const heights=await gaps(page).allTextContents();expect(heights[0]).toBe(heights[2]);expect([heights[1],heights[3]]).toEqual(['350','350']);await page.keyboard.press('Escape');
  await tool(page,'rail').click();for(const n of [0,2]){const spot=await inside(page,n);await page.mouse.click(spot.x,spot.y);}await page.keyboard.press('Escape');
  const offset=strip(page).getByLabel(/^Rail distance from the top/);await offset.fill('100');await offset.press('Enter');expect(await gaps(page).allTextContents()).toEqual(heights);
  await strip(page).getByRole('group',{name:'Contents'}).getByRole('button',{name:'Clothes',exact:true}).click();await page.keyboard.press('Escape');await button(page,'Bar handles').click();await undos();
  const built=JSON.stringify(await design(page)),count=await panels(page);expect(await types(page)).toEqual([['shelf','drawer','hanging','open'],['shelf','drawer','hanging','open']]);
  await mkdir(OUT,{recursive:true});await page.screenshot({path:`${OUT}/acceptance.png`});
  await button(page,'Save browser design').click();await expect(page.locator('.cad-save-state')).toContainText('Saved');await page.reload();await expect(model(page)).toHaveAttribute('data-panels',String(count));expect(JSON.stringify(await design(page))).toBe(built);
  await more(page,'Panels and cut list');const list=(await page.locator('.cad-panel-list li').allInnerTexts()).map(text=>text.replace(/\s+/g,' ').trim());
  // Checked by hand: 964 + 18 + 982 fills the 1964 mm between the sides, and two 479 mm doors with their gaps fill each 964 mm opening.
  const parts=(pattern:RegExp)=>list.filter(text=>pattern.test(text)).length;expect(list).toHaveLength(count);expect(count).toBe(52);
  expect([parts(/^(Left|Right) side 600 mm × 2200 mm × 18 mm$/),parts(/^(Top|Bottom) 1964 mm × 600 mm/),parts(/^Compartment partition 574 mm × 2164 mm/),parts(/^Door \S+ 479 mm × 2160 mm/)]).toEqual([2,2,1,4]);
  expect([parts(/^Shoe rack \d\.\d\.\d (964|982) mm/),parts(/^Shoe rack lip/),parts(/^Drawer face \S+ 960 mm × 176 mm/),parts(/^Drawer bottom/),parts(/^Section separator \d\.\d (964|982) mm/)]).toEqual([4,4,4,4,6]);await page.keyboard.press('Escape');await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button',{name:'Drawing sheet',exact:true}).click();const sheet=page.getByRole('dialog',{name:'Drawing sheet'});await expect(sheet.locator('[data-title]')).toContainText('2 rails');
  const [file]=await Promise.all([page.waitForEvent('download'),sheet.getByRole('button',{name:'Save PDF'}).click()]);await file.saveAs(`${OUT}/acceptance.pdf`);
  const {PDFDocument}=await import('pdf-lib'),pdf=await PDFDocument.load(await readFile(`${OUT}/acceptance.pdf`));expect(pdf.getPageCount()).toBe(1);
});
