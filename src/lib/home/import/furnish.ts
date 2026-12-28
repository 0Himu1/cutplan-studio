/** Matches imported furniture to the catalog. A model is used only when it can have the real size; otherwise a named shape is. Pure. */
import { buildCabinet } from '../cabinetry.ts';
import { catalogItem, reconcile } from '../catalog.ts';
import { furnitureToPlan, planToFurniture } from '../geometry.ts';
import type { Furniture, ParamValue } from '../model.ts';
import { COUNTER_HEIGHT, rotationOf } from './counters.ts';
import type { DraftFurniture, Note } from './plan-draft.ts';

export type FurnishOptions = { /** Draft ids to keep as plain shapes. */ plain?: string[]; /** Corrected sizes for guessed items (mm). */ sizes?: Record<string, { width: number; depth: number }> };
type Match = { products: string[]; params?: Record<string, ParamValue>; split?: boolean; /** Assumed height and height above the floor (mm). */ height?: number; elevation?: number };

const ITEMS: Record<string, Match> = {
  bed_queen: { products: ['bed'] }, bed_king: { products: ['bed'] }, bed_single: { products: ['bed'] }, bed_double: { products: ['bed'] },
  side_table: { products: ['cabinet:bedside-table', 'side-table'], params: { shape: 'rect' } }, side_table_lamp: { products: ['cabinet:bedside-table', 'side-table'], params: { shape: 'rect' } },
  sofa_1: { products: ['sofa'] }, sofa_2: { products: ['sofa'] }, sofa_3: { products: ['sofa'] }, sofa_4: { products: ['sofa'] }, sofa_corner: { products: ['sofa'], params: { shape: 'l-right' } }, sofa_3_round: { products: ['sofa'] }, sofa_2_button: { products: ['sofa'] },
  armchair: { products: ['armchair'] }, armchair_round: { products: ['armchair'] }, chair_verandah: { products: ['armchair', 'chair'] }, chair_office: { products: ['office-chair', 'chair'] }, chair: { products: ['chair'] }, chair_dining: { products: ['chair'] }, chair_visitor: { products: ['chair'] }, stool_bar: { products: ['bar-stool'] },
  table_coffee_glass: { products: ['coffee-table'], params: { shape: 'rect' } }, table_centre: { products: ['coffee-table'], params: { shape: 'rect' } }, table_coffee_tray: { products: ['coffee-table'], params: { shape: 'rect' } },
  table_round: { products: ['side-table', 'coffee-table'], params: { shape: 'round' } }, table_triangle: { products: ['coffee-table'], params: { shape: 'triangle-right' } },
  tv: { products: ['tv'] }, plant_round: { products: ['plant'] }, plant: { products: ['plant'] },
  wc: { products: ['wc'] }, wc_round: { products: ['wc'] }, pan_squat: { products: ['squat-pan'] }, bathtub: { products: ['bathtub'] }, shower_36: { products: ['shower'] }, shower_48: { products: ['shower'] }, shower_head: { products: ['shower-head'] },
  basin: { products: ['basin'] }, basin_oval: { products: ['basin'] }, basin_counter: { products: ['basin'], params: { mount: 'counter' }, height: 160, elevation: 850 },
  washing_machine: { products: ['washing-machine'] }, fridge: { products: ['fridge'] }, fridge_wide: { products: ['fridge'] },
  sink_1_bowl: { products: ['sink'] }, sink_2_bowl: { products: ['sink'] }, sink_square: { products: ['sink'] }, hob_2: { products: ['hob'] }, hob_2_round: { products: ['hob'] },
};
/** Built-in furniture, by the first words that fit its name. */
const BUILT_IN: [RegExp, Match][] = [
  [/closet|wardrobe|almirah/i, { products: ['cabinet:wardrobe-2-door', 'cabinet:wardrobe-3-door', 'cabinet:wardrobe-2-door-sliding'], split: true }],
  [/basin|vanity/i, { products: ['counter'], height: 850 }],
  [/counter|worktop/i, { products: ['counter'], height: COUNTER_HEIGHT }],
  [/shower/i, { products: ['shower'] }],
  [/\btv\b/i, { products: ['cabinet:tv-unit'], split: true }],
  [/study|desk/i, { products: ['cabinet:study-unit', 'table'] }],
  [/shoe/i, { products: ['cabinet:shoe-cabinet-4-bins-legs'] }],
  [/table/i, { products: ['table'] }],
  [/dinner wagon|showcase|show cabinet/i, { products: ['cabinet:showcase'], split: true }],
  [/book|shelf/i, { products: ['cabinet:bookshelf'], split: true }],
  [/buffet|sideboard/i, { products: ['cabinet:sideboard-doors-drawers', 'cabinet:sideboard-4-door-2-drawer'], split: true }],
  [/dressing/i, { products: ['cabinet:dressing-unit'] }],
];
/** Assumed height and height above the floor of plain shapes (mm). */
const HEIGHTS: [RegExp, number, number][] = [
  [/shower head/i, 100, 2000], [/shower/i, 100, 0], [/hob|stove|burner/i, 40, 875], [/sink/i, 30, 875], [/basin in counter/i, 60, 855], [/basin counter|vanity/i, 850, 0], [/basin/i, 200, 650],
  [/toilet|commode|\bwc\b/i, 780, 0], [/fridge/i, 1750, 0], [/washing/i, 850, 0], [/closet|wardrobe|wagon|showcase|show cabinet/i, 2100, 0], [/stool/i, 1000, 0], [/shelf/i, 2100, 0], [/buffet|shoe/i, 900, 0], [/tv/i, 450, 0], [/triangle/i, 420, 0], [/dressing/i, 750, 0], [/counter/i, COUNTER_HEIGHT, 0],
];
const MAX_UNITS = 12;
/** Dining blocks of the 360 furniture library (inches): the whole set, and the table drawn in the middle of it. */
const DINING_BLOCKS: Record<string, { set: [number, number]; table: [number, number] }> = { 6: { set: [91, 55], table: [72, 36] }, 8: { set: [118, 76], table: [84, 42] } };

export function furnish(item: DraftFurniture, newId: () => string, tag: () => string, options: FurnishOptions = {}): { elements: Furniture[]; guessed?: Note; changed?: Note; assumed?: Note; /** A picture only: too large, small or uneven for the workshop. */ picture?: true } {
  const rotation = rotationOf(item), note = (text: string): Note => ({ id: item.id, text });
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
  const [, seats, form] = /^dining_(\d+)(\w*)$/.exec(item.item ?? '') ?? [], round = form === '_round';
  if (seats) {
    const block = form ? undefined : DINING_BLOCKS[seats], known = block && Math.abs(item.width - block.set[0] * 25.4) < 1 && Math.abs(item.depth - block.set[1] * 25.4) < 1 ? { width: block.table[0] * 25.4, depth: block.table[1] * 25.4 } : undefined;
    const own = options.sizes?.[item.id] ?? known, preset = catalogItem('dining-table')!.presets.find(p => p.id === (round ? `round-${seats}` : seats))?.size ?? (round ? { width: 1500, depth: 1500 } : undefined);
    const width = own?.width ?? preset?.width, depth = own?.depth ?? preset?.depth, alongDepth = !own && item.depth > item.width;
    const table = width && depth ? exact('dining-table', width, depth, 0, { seats: Number(seats), shape: round ? 'round' : 'rect', chairs: 'yes', preset: 'custom' }) : null;
    if (table && (own || Math.max(width!, depth!) <= Math.max(item.width, item.depth) && Math.min(width!, depth!) <= Math.min(item.width, item.depth))) {
      const placed = alongDepth ? { ...table, rotation: (rotation + 90) % 360 } : table;
      if (own && own === known) return { elements: [placed], assumed: note(`${item.name}: the table is ${Math.round(own.width)} × ${Math.round(own.depth)} mm, from the furniture library`) };
      return own ? { elements: [placed] } : { elements: [placed], guessed: note(`${item.name}: the drawing gives the size with chairs. The table itself is set to ${width} × ${depth} mm.`) };
    }
    return { elements: [plain()] };
  }

  const match = item.shape && !(item.builtIn && /counter|worktop|vanity/i.test(item.name)) ? undefined : item.item ? ITEMS[item.item] : item.builtIn ? BUILT_IN.find(([test]) => test.test(item.name))?.[1] : undefined;
  if (match) {
    const wanted = { ...match.params };
    if (item.item === 'sofa_corner' && item.mirror) wanted.shape = 'l-left';
    if (item.item === 'table_triangle' && item.mirror) wanted.shape = 'triangle-left';
    for (let units = 1; units <= (match.split ? MAX_UNITS : 1); units++) for (const product of match.products) {
      const width = item.width / units, elements: Furniture[] = [], known = catalogItem(product)!.params, params = Object.fromEntries(Object.entries(wanted).filter(([key]) => known.some(p => p.key === key)));
      for (let i = 0; i < units; i++) { const unit = exact(product, width, item.depth, -item.width / 2 + width * (i + 0.5), params); if (unit) elements.push({ ...(units > 1 ? { ...unit, name: `${item.name} ${i + 1}`.slice(-80) } : unit), ...(match.height ? { height: match.height } : {}), ...(match.elevation ? { elevation: match.elevation } : {}), ...(item.shape ? { outline: plain().outline } : {}) }); }
      if (elements.length !== units) continue;
      const label = catalogItem(product)!.label;
      if (item.shape && !elements[0].outline) break;
      return { elements, ...(units > 1 ? { changed: note(`${item.name} is built as ${units} equal units (${label}, ${Math.round(width)} mm each). The total size is the same.`) } : {}) };
    }
  }
  // Built-in furniture the workshop cannot make at this size is still drawn as what it is.
  if (item.builtIn && !item.shape) {
    const [, height] = HEIGHTS.find(([test]) => test.test(item.name)) ?? [null, 0], open = /shelf|book|rack/i.test(item.name), made = height && exact('built-in', item.width, item.depth, 0, { front: open ? 'open' : /dressing|buffet|drawer/i.test(item.name) ? 'drawers' : 'doors' });
    if (made) return { elements: [{ ...made, height }], picture: true };
  }
  return { elements: [plain()] };
}
