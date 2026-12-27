/** Matches imported furniture to the catalog. A model is used only when it can have the real size; otherwise a named shape is. Pure. */
import { buildCabinet } from '../cabinetry.ts';
import { catalogItem, reconcile } from '../catalog.ts';
import { furnitureToPlan, planToFurniture } from '../geometry.ts';
import type { Furniture, ParamValue } from '../model.ts';
import type { DraftFurniture, Note } from './plan-draft.ts';

export type FurnishOptions = { /** Draft ids to keep as plain shapes. */ plain?: string[]; /** Corrected sizes for guessed items (mm). */ sizes?: Record<string, { width: number; depth: number }> };
type Match = { products: string[]; params?: Record<string, ParamValue>; split?: boolean };

const ITEMS: Record<string, Match> = {
  bed_queen: { products: ['bed'] }, bed_king: { products: ['bed'] }, bed_single: { products: ['bed'] }, bed_double: { products: ['bed'] },
  side_table: { products: ['cabinet:bedside-table'] },
  sofa_1: { products: ['sofa'] }, sofa_2: { products: ['sofa'] }, sofa_3: { products: ['sofa'] }, sofa_4: { products: ['sofa'] }, sofa_corner: { products: ['sofa'], params: { shape: 'l-right' } },
  armchair: { products: ['armchair'] }, chair_office: { products: ['chair'] }, chair: { products: ['chair'] },
  table_coffee_glass: { products: ['coffee-table'], params: { shape: 'rect' } }, table_centre: { products: ['coffee-table'], params: { shape: 'rect' } }, table_round: { products: ['coffee-table'], params: { shape: 'round' } },
  tv: { products: ['tv'] }, plant_round: { products: ['plant'] },
};
/** Built-in furniture, by the first words that fit its name. */
const BUILT_IN: [RegExp, Match][] = [
  [/closet|wardrobe|almirah/i, { products: ['cabinet:wardrobe-2-door', 'cabinet:wardrobe-3-door', 'cabinet:wardrobe-2-door-sliding'], split: true }],
  [/\btv\b/i, { products: ['cabinet:tv-unit'] }],
  [/study|desk/i, { products: ['cabinet:study-unit'] }],
  [/dinner wagon|showcase|show cabinet/i, { products: ['cabinet:showcase'], split: true }],
  [/book/i, { products: ['cabinet:bookshelf'], split: true }],
  [/dressing/i, { products: ['cabinet:dressing-unit'] }],
];
/** Assumed height and height above the floor of plain shapes (mm). */
const HEIGHTS: [RegExp, number, number][] = [
  [/shower head/i, 100, 2000], [/shower/i, 100, 0], [/hob|stove|burner/i, 40, 875], [/sink/i, 30, 875], [/basin in counter/i, 60, 855], [/basin counter|vanity/i, 850, 0], [/basin/i, 200, 650],
  [/toilet|commode|\bwc\b/i, 780, 0], [/fridge/i, 1750, 0], [/washing/i, 850, 0], [/closet|wardrobe|wagon|showcase|show cabinet/i, 2100, 0], [/stool/i, 1000, 0], [/shelf/i, 2100, 0], [/buffet|shoe/i, 900, 0], [/tv/i, 450, 0], [/triangle/i, 420, 0], [/counter/i, 870, 0],
];
const ROTATION = { down: 0, left: 90, up: 180, right: 270 };
const MAX_UNITS = 12;
/** Dining blocks of the 360 furniture library (inches): the whole set, and the table drawn in the middle of it. */
const DINING_BLOCKS: Record<string, { set: [number, number]; table: [number, number] }> = { 6: { set: [91, 55], table: [72, 36] }, 8: { set: [118, 76], table: [84, 42] } };

export function furnish(item: DraftFurniture, newId: () => string, tag: () => string, options: FurnishOptions = {}): { elements: Furniture[]; guessed?: Note; changed?: Note; assumed?: Note } {
  const rotation = ROTATION[item.front], note = (text: string): Note => ({ id: item.id, text });
  const base = (product: string, width: number, depth: number, lx = 0): Furniture => {
    const entry = catalogItem(product)!, at = furnitureToPlan({ x: item.x, y: item.y, rotation }, lx, 0);
    return { id: newId(), kind: 'furniture', name: item.name, product, tag: tag(), x: at.x, y: at.y, rotation, width, depth, height: entry.defaults.height, elevation: entry.defaults.elevation, params: { ...entry.defaults.params } };
  };
  const plain = (): Furniture => {
    const shape = base('shape', item.width, item.depth), [, height, elevation] = HEIGHTS.find(([test]) => test.test(item.name)) ?? [null, 750, 0];
    const outline = item.shape?.map(p => { const l = planToFurniture(shape, p); return [Math.round(l.x / item.width * 1e6) / 1e6, Math.round(l.y / item.depth * 1e6) / 1e6] as [number, number]; });
    const fits = outline?.every(p => p.every(v => Math.abs(v) <= 0.501));
    return { ...shape, params: {}, height, elevation, ...(outline && fits ? { outline } : {}) };
  };
  if (options.plain?.includes(item.id)) return { elements: [plain()] };

  /** The catalog item at exactly this size, or null when any rule of the catalog would change it. */
  const exact = (product: string, width: number, depth: number, lx = 0, params: Record<string, ParamValue> = {}): Furniture | null => {
    const entry = catalogItem(product);
    if (!entry || width < entry.limits.width.min || width > entry.limits.width.max || depth < entry.limits.depth.min || depth > entry.limits.depth.max) return null;
    const raw = base(product, width, depth, lx), sized = reconcile(entry, { ...raw, params: { ...raw.params, ...params } }, 'size');
    if (Math.abs(sized.width - width) > 0.01 || Math.abs(sized.depth - depth) > 0.01) return null;
    if (entry.cabinet && buildCabinet(product, { width, depth, height: sized.height, elevation: sized.elevation }, sized.params).errors.length) return null;
    return sized;
  };

  // The drawing gives a dining set with its chairs. The library knows the table inside its own blocks; any other set gets a standard table until someone corrects it.
  const seats = /^dining_(\d+)$/.exec(item.item ?? '')?.[1];
  if (seats) {
    const block = DINING_BLOCKS[seats], known = block && Math.abs(item.width - block.set[0] * 25.4) < 1 && Math.abs(item.depth - block.set[1] * 25.4) < 1 ? { width: block.table[0] * 25.4, depth: block.table[1] * 25.4 } : undefined;
    const own = options.sizes?.[item.id] ?? known, preset = catalogItem('dining-table')!.presets.find(p => p.id === seats)?.size;
    const width = own?.width ?? preset?.width, depth = own?.depth ?? preset?.depth, alongDepth = !own && item.depth > item.width;
    const table = width && depth ? exact('dining-table', width, depth, 0, { seats: Number(seats), shape: 'rect', chairs: 'yes', preset: 'custom' }) : null;
    if (table && (own || Math.max(width!, depth!) <= Math.max(item.width, item.depth) && Math.min(width!, depth!) <= Math.min(item.width, item.depth))) {
      const placed = alongDepth ? { ...table, rotation: (rotation + 90) % 360 } : table;
      if (own && own === known) return { elements: [placed], assumed: note(`${item.name}: the table is ${Math.round(own.width)} × ${Math.round(own.depth)} mm, from the furniture library`) };
      return own ? { elements: [placed] } : { elements: [placed], guessed: note(`${item.name}: the drawing gives the size with chairs. The table itself is set to ${width} × ${depth} mm.`) };
    }
    return { elements: [plain()] };
  }

  const match = item.shape ? undefined : item.item ? ITEMS[item.item] : item.builtIn ? BUILT_IN.find(([test]) => test.test(item.name))?.[1] : undefined;
  if (match) {
    const params = { ...match.params };
    if (item.item === 'sofa_corner' && item.mirror) params.shape = 'l-left';
    for (let units = 1; units <= (match.split ? MAX_UNITS : 1); units++) for (const product of match.products) {
      const width = item.width / units, elements: Furniture[] = [];
      for (let i = 0; i < units; i++) { const unit = exact(product, width, item.depth, -item.width / 2 + width * (i + 0.5), params); if (unit) elements.push(units > 1 ? { ...unit, name: `${item.name} ${i + 1}`.slice(-80) } : unit); }
      if (elements.length !== units) continue;
      const label = catalogItem(product)!.label;
      return { elements, ...(units > 1 ? { changed: note(`${item.name} is built as ${units} equal units (${label}, ${Math.round(width)} mm each). The total size is the same.`) } : {}) };
    }
  }
  return { elements: [plain()] };
}
