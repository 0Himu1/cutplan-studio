import type {CabinetPresetId} from './presets.ts';
import type {MaterialDefaults} from './materials.ts';

/** Colour previews only. A real board or face finish always takes precedence. */
export const FINISHES={
 linen:['Oak & linen','#b68c62','#f0e7d6','#d3b28b'],
 sage:['Walnut & sage','#80583e','#91a28d','#bb9571'],
 navy:['Maple & navy','#d6ae7a','#354b62','#c09973'],
 graphite:['Ash & graphite','#b79a7b','#49494a','#cbaf92'],
 natural:['Natural oak','#c89d6d','#cda87b','#b08a62'],
 clay:['Clay & ivory','#efe3cf','#b97860','#ddbf9c'],
 mist:['Mist & oak','#b78e69','#b5c5ca','#ddc7a9'],
 walnut:['Smoked walnut','#79533e','#936a50','#b68b6b'],
 pearl:['Warm white','#e9e2d4','#faf5eb','#dad3c9']
} as const;
export type FinishKey=keyof typeof FINISHES;
const byPreset={
 linen:['dressing-unit','study-hutch','wardrobe-2-door','bedside-table','wardrobe-corner-doors','chest-3-drawer','cupboard-glass-hutch','shoe-cabinet-3-bins-open','crockery-wall-recess','dressing-mirror-wall','study-bridge','kitchen-pantry-wall'],
 sage:['kitchen-base-doors','kitchen-wall','tall-pantry','wardrobe-2-door-panelled','dresser-8-drawer','sideboard-doors-drawers','cupboard-2-door','shoe-cabinet-4-bins-legs','dining-curved'],
 navy:['study-unit','kitchen-base-drawers','chest-2-4-drawer','vanity-wall-2-drawer','sideboard-2-door-legs','tv-bench-open-drawers','pedestal-file-drawer','tv-bridge'],
 graphite:['tv-unit','wardrobe-2-door-sliding','kitchen-wall-lift','tall-appliance-housing','wardrobe-sliding-open-ends','tv-bench-drop-doors','drawer-unit-castors','display-wall-glass','wardrobe-lit-glass','display-tower-glass'],
 natural:['corner-shelf','bookshelf','partition','wardrobe-corner-open','dresser-6-drawer','tv-cube-staggered','pedestal-5-drawer','sideboard-grooved-open','entry-arch'],
 clay:['wardrobe-kids-legs','sideboard-4-door-2-drawer','shoe-cabinet-drawer-bins-legs','arched-shop'],
 mist:['wardrobe-3-door','kitchen-sink','tall-fridge-housing','tv-cube-storage','shoe-cabinet-2-bins','kitchen-stepped'],
 walnut:['open-shelf','showcase','crockery-unit','bookcase-glass-doors','wardrobe-3-door-mirror','tv-bench-glass-doors','crockery-wall-loft','display-niche-drawers','vitrine-framed'],
 pearl:['kitchen-wall-glass','vanity-legs-2-drawer','cupboard-with-base','dining-stepped','wash-display-wall']
} satisfies Record<FinishKey,CabinetPresetId[]>;

const finishes=new Map<CabinetPresetId,FinishKey>();
for(const key of Object.keys(byPreset) as FinishKey[])for(const id of byPreset[key])finishes.set(id,key);
export const templateFinish=(id:CabinetPresetId)=>finishes.get(id)??'linen';

export function finishDefaults(key:FinishKey,existing?:MaterialDefaults):MaterialDefaults{
 const [,body,front,back]=FINISHES[key],colours={body,front,back},next={...existing};
 for(const slot of ['body','front','back'] as const)if(!next[slot]?.boardId)next[slot]={...next[slot],previewColor:colours[slot]};
 return next;
}
