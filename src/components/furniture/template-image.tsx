import Image from 'next/image';
import type {CabinetPresetId} from '@/lib/furniture/presets';

/** Parts of a custom cabinet have no picture of their own. */
const SIMILAR:Partial<Record<CabinetPresetId,string>>={'custom-hanging':'wardrobe-2-door-inside','custom-shelves':'cupboard-2-door-inside','custom-drawers':'tall-pantry-inside','custom-open':'bookshelf','custom-wall':'kitchen-wall','custom-loft':'kitchen-wall'};

/** Pre-rendered from the same export geometry. No WebGL contexts are needed to browse the library. */
export function TemplateImage({id,inside=false}:{id:CabinetPresetId;inside?:boolean}){
 return <Image className="cad-template-image" unoptimized width={480} height={360} alt="" draggable={false} src={'/cabinet-templates/'+(SIMILAR[id]??id+(inside?'-inside':''))+'.webp'}/>;
}
