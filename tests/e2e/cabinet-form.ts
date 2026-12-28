import {expect,type Locator,type Page} from '@playwright/test';
import {defaultFurniture,type FurnitureInput,type SupportedFamily} from '../../src/lib/furniture/families';

// Opening a page loads code and starts WebGL, which can take longer than the 5 seconds one check may wait. These steps
// wait for the page itself, for as long as the test may run. Use them before the first click after a page opens.

/** The editor has read its saved design and its 3D view, or the 2D view when WebGL is missing, takes clicks. */
export async function editorReady(page:Page){
  await page.locator('.cad-webgl canvas, [data-testid=studio-3d] canvas, .cad-mode-2d .cad-drawing').first().waitFor();
}
export async function reopen(page:Page){await page.reload();await editorReady(page);}
async function createDraft(page:Page,family:SupportedFamily,name:string){
  await page.goto(`/projects/new?type=${family}`);await page.getByLabel('Project name',{exact:true}).fill(name);await page.getByRole('button',{name:'Create draft',exact:true}).click();
  await page.waitForURL(/\/projects\/[0-9a-f-]+$/);
}
export async function newDraft(page:Page,family:SupportedFamily,name:string){await createDraft(page,family,name);await editorReady(page);}
/** A project that already has this design saved. */
export async function savedProject(page:Page,family:SupportedFamily,name:string,design:FurnitureInput){
  await createDraft(page,family,name);
  // The editor writes its recovery record once, when it opens. Replacing the design before that would lose it.
  await page.waitForFunction(()=>Object.keys(localStorage).some(item=>item.startsWith('cutplan.editor.local.')));
  await page.evaluate(({design,field})=>{
    const key='cutplan.guest-drafts.v1',stored=JSON.parse(localStorage.getItem(key)!),id=location.pathname.split('/').at(-1);
    stored.projects.find((project:{id:string})=>project.id===id)[field]=design;localStorage.setItem(key,JSON.stringify(stored));
    for(const item of Object.keys(localStorage))if(item.startsWith('cutplan.editor.local.'))localStorage.removeItem(item);
    localStorage.setItem('cutplan.editor.tips','seen');
  },{design,field:family==='cabinet'?'cabinet':'design'});
  await reopen(page);await expect(page.locator('.cad-size')).toHaveText(`W ${design.widthMm} · H ${design.heightMm} · D ${design.depthMm}`);
}
/** Steps shared by the checks that work through the Advanced form. New cabinets open as an empty wardrobe, so these start
 * from the plain two-door cabinet, 800 × 1200 × 400 mm, saved as the project's design. */
export async function plainCabinet(page:Page,name:string){await savedProject(page,'cabinet',name,defaultFurniture('cabinet'));}
/** Records every value an attribute takes from now on, so a state that lasts a moment cannot be missed. Start it before
 * the click, then read the values once the change is over. */
export async function record(target:Locator,attribute:string){
  const seen=await target.evaluateHandle((element,attribute)=>{const values:string[]=[];new MutationObserver(()=>values.push(element.getAttribute(attribute)??'')).observe(element,{attributes:true,attributeFilter:[attribute]});return values;},attribute);
  return ()=>seen.jsonValue();
}
/** Wait until the click editor has drawn the model straight from the front or the side. */
export async function facing(page:Page,side:'front'|'side'){
  await expect.poll(async()=>{const [x,y,z,tx,ty,tz]=(await model(page).getAttribute('data-camera')??'').split(',').map(Number);return Math.abs(y-ty)<1&&(side==='front'?Math.abs(x-tx)<1&&z>tz:Math.abs(z-tz)<1&&x>tx);}).toBe(true);
}
/** Open the Advanced form. On small screens it is inside Setup. */
export async function advanced(page:Page){
  const setup=page.getByRole('button',{name:'Setup',exact:true}),open=page.getByRole('button',{name:'Advanced',exact:true});
  await expect(setup.or(open).filter({visible:true}).first()).toBeEnabled();
  if(await setup.isVisible())await setup.click();await open.click();
  // The form slides in under the pointer, where a hint would open and take the first Escape.
  await page.mouse.move(0,0);await expect(page.getByRole('tooltip')).toHaveCount(0);
}
/** Choose from the header's More menu. */
export async function more(page:Page,name:string){await page.getByRole('button',{name:'More actions',exact:true}).click();await page.getByRole('group',{name:'More cabinet actions'}).getByRole('button',{name,exact:true}).click();}
export const model=(page:Page)=>page.getByTestId('studio-3d');
/** Turn X-ray, Explode or Back on or off. The Inspect panel is left open. */
export async function inspect(page:Page,name:'X-ray'|'Explode'|'Back'){
  const panel=page.getByRole('group',{name:'Inspect',exact:true});if(!await panel.count())await page.getByRole('button',{name:'Inspect',exact:true}).click();
  await panel.getByRole('button',{name,exact:true}).click();
}
/** Swing every door fully open or shut with the slider. */
export async function swingDoors(page:Page,open:boolean){
  const slider=page.getByRole('slider',{name:'Open'});if(!await slider.count())await page.getByRole('button',{name:'Door settings',exact:true}).click();
  await slider.focus();await page.keyboard.press(open?'End':'Home');
  if(open)await expect.poll(async()=>/=1\.00/.test(await model(page).getAttribute('data-open')??'')).toBe(true);else await expect(model(page)).toHaveAttribute('data-open','');
}
