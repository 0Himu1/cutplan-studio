import {expect,type Page} from '@playwright/test';
import {defaultFurniture} from '../../src/lib/furniture/families';

/** Steps shared by the checks that work through the Advanced form. New cabinets open as an empty wardrobe, so these start
 * from the plain two-door cabinet, 800 × 1200 × 400 mm, saved as the project's design. */
export async function plainCabinet(page:Page,name:string){
  await page.goto('/projects/new?type=cabinet');await page.getByLabel('Project name',{exact:true}).fill(name);await page.getByRole('button',{name:'Create draft',exact:true}).click();
  await expect(page.locator('.cad-workspace')).toBeVisible();await expect(page).toHaveURL(/\/projects\/[0-9a-f-]+$/);
  await page.evaluate(cabinet=>{
    const key='cutplan.guest-drafts.v1',stored=JSON.parse(localStorage.getItem(key)!),id=location.pathname.split('/').at(-1);
    stored.projects.find((project:{id:string})=>project.id===id).cabinet=cabinet;localStorage.setItem(key,JSON.stringify(stored));
    for(const item of Object.keys(localStorage))if(item.startsWith('cutplan.editor.local.'))localStorage.removeItem(item);
    localStorage.setItem('cutplan.editor.tips','seen');
  },defaultFurniture('cabinet'));
  await page.reload();await expect(page.locator('.cad-size')).toHaveText('W 800 · H 1200 · D 400');await expect(page.getByText('Loading cabinet editor…')).toHaveCount(0);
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
