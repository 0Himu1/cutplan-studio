import Image from 'next/image';
import type {CabinetPresetId} from '@/lib/furniture/presets';

/** Pre-rendered from the same export geometry. No WebGL contexts are needed to browse the library. */
export function TemplateImage({id,inside=false}:{id:CabinetPresetId;inside?:boolean}){
 return <Image className="cad-template-image" unoptimized width={480} height={360} alt="" draggable={false} src={'/cabinet-templates/'+id+(inside?'-inside':'')+'.webp'}/>;
}
