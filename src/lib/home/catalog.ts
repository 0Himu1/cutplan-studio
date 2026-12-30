/**
 * Ready-made furniture catalog: size presets ("types"), free parameters with limits,
 * clearance zones and defaults. Pure; sizes in mm. Cabinetry products join this catalog later
 * and are built by the cabinet engine instead.
 */
import type { Furniture, ParamValue } from './model.ts';
import { CABINET_PRESETS, CUSTOM_PARTS, type CabinetPresetId } from '../furniture/presets.ts';
import { syncCabinet } from './cabinetry.ts';
import { FIXTURES } from './catalog-fixtures.ts';

export type RoomTag = 'drawing' | 'dining' | 'bedroom' | 'study' | 'kitchen' | 'bathroom' | 'hall' | 'any';
export const ROOM_TABS: { id: RoomTag; label: string }[] = [
  { id: 'drawing', label: 'Drawing room' }, { id: 'dining', label: 'Dining' }, { id: 'bedroom', label: 'Bedroom' }, { id: 'study', label: 'Study' }, { id: 'kitchen', label: 'Kitchen' }, { id: 'bathroom', label: 'Bathroom' }, { id: 'hall', label: 'Hallway' }, { id: 'any', label: 'All' },
];

export type NumberParam = { key: string; label: string; kind: 'number'; min: number; max: number; step: number; unit?: 'count' | 'inch' };
export type ChoiceParam = { key: string; label: string; kind: 'choice'; options: { value: string; label: string }[] };
export type ParamSpec = NumberParam | ChoiceParam;
type Range = { min: number; max: number };
export type Size = { width: number; depth: number; height: number };
export type Preset = { id: string; label: string; size: Partial<Size>; params?: Record<string, ParamValue> };
/** Clear space to keep free around the footprint (mm), in the item's own frame (front = room side). */
export type Clearance = { front?: number; back?: number; left?: number; right?: number; reason: string };

export interface CatalogItem {
  id: string; label: string; plural?: string; tagPrefix: string; rooms: RoomTag[]; description: string;
  limits: { width: Range; depth: Range; height: Range };
  defaults: Size & { elevation: number; params: Record<string, ParamValue> };
  presets: Preset[]; params: ParamSpec[]; clearance?: Clearance;
  /** Back goes against a wall when placed near one (beds, sofas, TVs). */
  wallFriendly: boolean;
  /** Height above floor is editable (TV, wall items). */
  liftable?: boolean;
  /** Set on cabinetry: the cabinet-engine preset that builds it (made in our workshop, goes to the cut list). */
  cabinet?: CabinetPresetId;
  /** Made by importing a plan or by the Custom cabinet form; not offered in the catalog panel. */
  hidden?: boolean;
  /** The plan shows the item's own name instead of its tag. */
  named?: boolean;
  /** Can have an outline that is not a rectangle. */
  outlined?: boolean;
  /** Walk-through obstacle (rugs are not). */
  solid: boolean;
}

const BED_PRESETS: Preset[] = [
  { id: 'single', label: 'Single · 900 × 1900 mattress', size: { width: 1000, depth: 2050 } },
  { id: 'double', label: 'Double · 1350 × 1900', size: { width: 1450, depth: 2050 } },
  { id: 'queen', label: 'Queen · 1500 × 2000', size: { width: 1600, depth: 2150 } },
  { id: 'king', label: 'King · 1800 × 2000', size: { width: 1900, depth: 2150 } },
  { id: 'bd-5x7', label: 'Local 5 × 7 ft', size: { width: 1624, depth: 2283 } },
  { id: 'bd-6x7', label: 'Local 6 × 7 ft', size: { width: 1929, depth: 2283 } },
];

const READY_MADE: CatalogItem[] = [
  {
    id: 'bed', label: 'Bed', tagPrefix: 'BD', rooms: ['bedroom'], description: 'Bed frame with headboard and mattress.',
    limits: { width: { min: 900, max: 2400 }, depth: { min: 1800, max: 2500 }, height: { min: 300, max: 1400 } },
    defaults: { width: 1600, depth: 2150, height: 1000, elevation: 0, params: { preset: 'queen', headboard: 'panel', storage: 'no' } },
    presets: BED_PRESETS,
    params: [
      { key: 'headboard', label: 'Headboard', kind: 'choice', options: [{ value: 'panel', label: 'Panel' }, { value: 'low', label: 'Low' }, { value: 'none', label: 'None' }] },
      { key: 'storage', label: 'Under-bed storage', kind: 'choice', options: [{ value: 'no', label: 'No' }, { value: 'hydraulic', label: 'Hydraulic lift' }, { value: 'drawers', label: 'Drawers' }] },
    ],
    clearance: { front: 600, left: 600, right: 600, reason: 'Keep 600 mm to walk around the bed' }, wallFriendly: true, solid: true,
  },
  {
    id: 'sofa', label: 'Sofa', tagPrefix: 'SF', rooms: ['drawing'], description: 'Seats stretch; arms and back keep their size.',
    limits: { width: { min: 900, max: 4200 }, depth: { min: 750, max: 2400 }, height: { min: 650, max: 1100 } },
    defaults: { width: 2220, depth: 900, height: 850, elevation: 0, params: { preset: '3', seats: 3, shape: 'straight' } },
    presets: [
      { id: '2', label: '2-seater', size: { width: 1600, depth: 900 }, params: { seats: 2, shape: 'straight' } },
      { id: '3', label: '3-seater', size: { width: 2220, depth: 900 }, params: { seats: 3, shape: 'straight' } },
      { id: '4', label: '4-seater', size: { width: 2840, depth: 900 }, params: { seats: 4, shape: 'straight' } },
      { id: 'l', label: 'L-shaped · chaise right', size: { width: 2600, depth: 1600 }, params: { seats: 3, shape: 'l-right' } },
    ],
    params: [
      { key: 'seats', label: 'Seats', kind: 'number', min: 1, max: 6, step: 1, unit: 'count' },
      { key: 'shape', label: 'Shape', kind: 'choice', options: [{ value: 'straight', label: 'Straight' }, { value: 'l-left', label: 'L · chaise left' }, { value: 'l-right', label: 'L · chaise right' }] },
    ],
    clearance: { front: 400, reason: 'Leave 400–450 mm between sofa and coffee table' }, wallFriendly: true, solid: true,
  },
  {
    id: 'armchair', label: 'Armchair', tagPrefix: 'AC', rooms: ['drawing', 'bedroom'], description: 'Single upholstered chair.',
    limits: { width: { min: 600, max: 1200 }, depth: { min: 600, max: 1100 }, height: { min: 600, max: 1100 } },
    defaults: { width: 820, depth: 820, height: 850, elevation: 0, params: {} }, presets: [], params: [],
    clearance: { front: 400, reason: 'Leave legroom in front of the chair' }, wallFriendly: true, solid: true,
  },
  {
    id: 'coffee-table', label: 'Coffee table', tagPrefix: 'CT', rooms: ['drawing'], description: 'Low table in front of the sofa.',
    limits: { width: { min: 400, max: 1800 }, depth: { min: 400, max: 1200 }, height: { min: 300, max: 550 } },
    defaults: { width: 1100, depth: 600, height: 420, elevation: 0, params: { preset: 'rect', shape: 'rect' } },
    presets: [{ id: 'rect', label: 'Rectangular 1100 × 600', size: { width: 1100, depth: 600 }, params: { shape: 'rect' } }, { id: 'round', label: 'Round Ø 800', size: { width: 800, depth: 800 }, params: { shape: 'round' } }],
    params: [{ key: 'shape', label: 'Shape', kind: 'choice', options: [{ value: 'rect', label: 'Rectangular' }, { value: 'round', label: 'Round / oval' }, { value: 'triangle-left', label: 'Triangle · square corner front left' }, { value: 'triangle-right', label: 'Triangle · square corner front right' }] }],
    wallFriendly: false, solid: true,
  },
  {
    id: 'dining-table', label: 'Dining table', tagPrefix: 'DT', rooms: ['dining'], description: 'Table with chairs placed around it.',
    limits: { width: { min: 700, max: 3200 }, depth: { min: 700, max: 1400 }, height: { min: 700, max: 780 } },
    defaults: { width: 1800, depth: 900, height: 750, elevation: 0, params: { preset: '6', seats: 6, shape: 'rect', chairs: 'yes' } },
    presets: [
      { id: '4', label: '4 seats · 1200 × 800', size: { width: 1200, depth: 800 }, params: { seats: 4, shape: 'rect' } },
      { id: '6', label: '6 seats · 1800 × 900', size: { width: 1800, depth: 900 }, params: { seats: 6, shape: 'rect' } },
      { id: '8', label: '8 seats · 2400 × 1000', size: { width: 2400, depth: 1000 }, params: { seats: 8, shape: 'rect' } },
      { id: 'round-4', label: 'Round · 4 seats Ø 1000', size: { width: 1000, depth: 1000 }, params: { seats: 4, shape: 'round' } },
    ],
    params: [
      { key: 'seats', label: 'Seats', kind: 'number', min: 2, max: 12, step: 1, unit: 'count' },
      { key: 'shape', label: 'Shape', kind: 'choice', options: [{ value: 'rect', label: 'Rectangular' }, { value: 'round', label: 'Round' }] },
      { key: 'chairs', label: 'Show chairs', kind: 'choice', options: [{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }] },
    ],
    clearance: { front: 900, back: 900, left: 900, right: 900, reason: 'Chairs need 750–900 mm to pull out' }, wallFriendly: false, solid: true,
  },
  {
    id: 'chair', label: 'Chair', tagPrefix: 'CH', rooms: ['dining', 'study', 'bedroom'], description: 'Dining or desk chair.',
    limits: { width: { min: 380, max: 700 }, depth: { min: 400, max: 700 }, height: { min: 700, max: 1200 } },
    defaults: { width: 450, depth: 520, height: 860, elevation: 0, params: {} }, presets: [], params: [],
    clearance: { front: 300, reason: 'Room to pull the chair out' }, wallFriendly: false, solid: true,
  },
  {
    id: 'tv', label: 'TV', tagPrefix: 'TV', rooms: ['drawing', 'bedroom'], description: 'Screen size sets the width; centre at seated eye height.',
    limits: { width: { min: 600, max: 2200 }, depth: { min: 30, max: 300 }, height: { min: 350, max: 1300 } },
    defaults: { width: 1238, depth: 60, height: 705, elevation: 698, params: { preset: '55', diagonal: 55, mount: 'wall' } },
    presets: [32, 43, 55, 65, 75, 85].map(d => ({ id: String(d), label: `${d}″`, size: tvSize(d), params: { diagonal: d } })),
    params: [
      { key: 'diagonal', label: 'Screen size', kind: 'number', min: 24, max: 100, step: 1, unit: 'inch' },
      { key: 'mount', label: 'Mounting', kind: 'choice', options: [{ value: 'wall', label: 'On the wall' }, { value: 'stand', label: 'On a stand' }] },
    ],
    wallFriendly: true, liftable: true, solid: false,
  },
  {
    id: 'rug', label: 'Rug', tagPrefix: 'RG', rooms: ['drawing', 'bedroom', 'dining'], description: 'Floor rug.',
    limits: { width: { min: 600, max: 5000 }, depth: { min: 600, max: 5000 }, height: { min: 5, max: 30 } },
    defaults: { width: 2000, depth: 1400, height: 10, elevation: 0, params: { preset: 's' } },
    presets: [{ id: 's', label: '1400 × 2000', size: { width: 2000, depth: 1400 } }, { id: 'l', label: '2000 × 3000', size: { width: 3000, depth: 2000 } }], params: [],
    wallFriendly: false, solid: false,
  },
  {
    id: 'plant', label: 'Plant', tagPrefix: 'PL', rooms: ['any', 'drawing', 'bedroom', 'dining', 'study'], description: 'Potted plant.',
    limits: { width: { min: 200, max: 1200 }, depth: { min: 200, max: 1200 }, height: { min: 300, max: 2400 } },
    defaults: { width: 450, depth: 450, height: 1200, elevation: 0, params: {} }, presets: [], params: [],
    wallFriendly: false, solid: true,
  },
  {
    id: 'shape', label: 'Plain shape', tagPrefix: 'SH', rooms: [], description: 'A named box of the real size, for things without a model yet.', named: true, outlined: true,
    limits: { width: { min: 10, max: 30_000 }, depth: { min: 10, max: 30_000 }, height: { min: 5, max: 5000 } },
    defaults: { width: 600, depth: 600, height: 750, elevation: 0, params: {} }, presets: [], params: [],
    wallFriendly: false, liftable: true, solid: true, hidden: true,
  },
  {
    id: 'filler', label: 'Filler strip', tagPrefix: 'FL', rooms: [], description: 'A board that closes the space between a cabinet and the ceiling or a wall. It belongs to the cabinet beside it.',
    limits: { width: { min: 3, max: 2438 }, depth: { min: 18, max: 18 }, height: { min: 3, max: 2438 } },
    defaults: { width: 50, depth: 18, height: 2100, elevation: 0, params: {} }, presets: [], params: [],
    wallFriendly: true, liftable: true, solid: true, hidden: true,
  },
  {
    id: 'floor-mark', label: 'Floor mark', tagPrefix: 'FM', rooms: [], description: 'Stairs or a void, marked on the floor at the real size.', named: true,
    limits: { width: { min: 10, max: 30_000 }, depth: { min: 10, max: 30_000 }, height: { min: 5, max: 100 } },
    defaults: { width: 1000, depth: 1000, height: 10, elevation: 0, params: { mark: 'void', treads: 0 } }, presets: [],
    params: [
      { key: 'mark', label: 'Mark', kind: 'choice', options: [{ value: 'stairs', label: 'Stairs' }, { value: 'void', label: 'Void' }] },
      { key: 'treads', label: 'Treads', kind: 'number', min: 0, max: 60, step: 1, unit: 'count' },
    ],
    wallFriendly: false, solid: false, hidden: true,
  },
];

const OPEN_FRONT: CabinetPresetId[] = ['open-shelf', 'corner-shelf', 'bookshelf', 'partition', 'study-hutch', 'custom-open'];
const CABINET_TAGS: Record<CabinetPresetId, string> = { 'kitchen-base-doors': 'KB', 'kitchen-base-drawers': 'KD', 'kitchen-sink': 'KS', 'kitchen-wall': 'KW', 'kitchen-wall-lift': 'KL', 'kitchen-wall-glass': 'KG', 'bookcase-glass-doors': 'BG', 'tall-pantry': 'TP', 'tall-appliance-housing': 'TA', 'tall-fridge-housing': 'TF', 'wardrobe-3-door-mirror': 'WM', 'wardrobe-2-door-panelled': 'WP', 'wardrobe-sliding-open-ends': 'WS', 'wardrobe-corner-doors': 'WC', 'wardrobe-corner-open': 'WL', 'wardrobe-kids-legs': 'WK', 'dresser-6-drawer': 'D6', 'chest-2-4-drawer': 'C6', 'chest-3-drawer': 'C3', 'dresser-8-drawer': 'D8', 'vanity-wall-2-drawer': 'VW', 'vanity-legs-2-drawer': 'VL', 'sideboard-2-door-legs': 'S2', 'sideboard-grooved-open': 'SG', 'sideboard-4-door-2-drawer': 'S4', 'sideboard-doors-drawers': 'SD', 'cupboard-2-door': 'CP', 'cupboard-with-base': 'CB', 'cupboard-glass-hutch': 'CH', 'tv-cube-staggered': 'TS', 'tv-bench-drop-doors': 'TD', 'tv-bench-open-drawers': 'TO', 'tv-cube-storage': 'TC', 'tv-bench-glass-doors': 'TG', 'pedestal-5-drawer': 'P5', 'pedestal-file-drawer': 'PF', 'drawer-unit-castors': 'DC', 'shoe-cabinet-2-bins': 'H2', 'shoe-cabinet-3-bins-open': 'H3', 'shoe-cabinet-4-bins-legs': 'H4', 'shoe-cabinet-drawer-bins-legs': 'HD', 'crockery-wall-recess': 'CW', 'display-tower-glass': 'DT', 'crockery-wall-loft': 'CL', 'display-wall-glass': 'DG', 'display-niche-drawers': 'DN', 'dressing-mirror-wall': 'DM', 'wash-display-wall': 'WD', 'entry-arch': 'EA', 'kitchen-stepped': 'KT', 'kitchen-pantry-wall': 'KP', 'dining-stepped': 'DS', 'dining-curved': 'DCW', 'study-bridge': 'STB', 'tv-bridge': 'TWB', 'wardrobe-lit-glass': 'WLG', 'vitrine-framed': 'VFG', 'arched-shop': 'ASW', 'tv-unit': 'TVU', 'open-shelf': 'OS', 'corner-shelf': 'CS', bookshelf: 'BK', partition: 'PT', showcase: 'SC', 'crockery-unit': 'CR', 'dressing-unit': 'DR', 'study-unit': 'SU', 'study-hutch': 'SH', 'wardrobe-2-door': 'WR', 'wardrobe-2-door-sliding': 'WR', 'wardrobe-3-door': 'WR', 'bedside-table': 'BS', 'custom-hanging': 'CC', 'custom-shelves': 'CC', 'custom-drawers': 'CC', 'custom-open': 'CC', 'custom-wall': 'CW', 'custom-loft': 'LF' };
const CABINET_PARAMS: ParamSpec[] = [
  { key: 'doors', label: 'Doors', kind: 'choice', options: [{ value: 'preset', label: 'As designed' }, { value: 'slab', label: 'Wooden' }, { value: 'shaker', label: 'Shaker' }, { value: 'grooved', label: 'Grooved' }, { value: 'mirror', label: 'Mirror' }, { value: 'glass-alu', label: 'Glass · aluminium frame' }, { value: 'glass-wood', label: 'Glass · wooden frame' }, { value: 'none', label: 'No doors' }] },
  { key: 'doorKind', label: 'Opening', kind: 'choice', options: [{ value: 'preset', label: 'As designed' }, { value: 'hinged', label: 'Hinged' }, { value: 'sliding', label: 'Sliding' }] },
  { key: 'handle', label: 'Handles', kind: 'choice', options: [{ value: 'preset', label: 'As designed' }, { value: 'bar', label: 'Bar' }, { value: 'knob', label: 'Knob' }, { value: 'profile', label: 'Edge profile' }, { value: 'push', label: 'Push to open' }, { value: 'none', label: 'None' }] },
  { key: 'hinge', label: 'Hinge side', kind: 'choice', options: [{ value: 'auto', label: 'Automatic' }, { value: 'left', label: 'Left' }, { value: 'right', label: 'Right' }] },
  { key: 'custom', label: 'Custom layout', kind: 'choice', options: [{ value: 'no', label: 'No' }, { value: 'yes', label: 'Yes' }] },
];
/** Cabinetry products: one catalog entry per cabinet-engine preset. */
const CABINETRY: CatalogItem[] = [...CABINET_PRESETS, ...CUSTOM_PARTS].map(p => ({
  id: `cabinet:${p.id}`, label: p.label, tagPrefix: CABINET_TAGS[p.id], rooms: p.rooms, description: p.description, cabinet: p.id,
  limits: { width: { min: p.limits.widthMm[0], max: p.limits.widthMm[1] }, depth: { min: p.limits.depthMm[0], max: p.limits.depthMm[1] }, height: { min: p.limits.heightMm[0], max: p.limits.heightMm[1] } },
  defaults: { width: p.widthMm, depth: p.depthMm, height: p.heightMm, elevation: p.elevationMm, params: { doors: 'preset', doorKind: 'preset', handle: 'preset', hinge: 'auto', custom: 'no' } },
  presets: [], params: CABINET_PARAMS,
  clearance: OPEN_FRONT.includes(p.id) ? undefined : { front: p.id.startsWith('wardrobe') ? 700 : 600, reason: 'Leave room to open the doors and drawers' },
  wallFriendly: true, liftable: p.mounting === 'wall', solid: true, ...(p.id.startsWith('custom-') ? { hidden: true } : {}),
}));
export const CATALOG: CatalogItem[] = [...READY_MADE, ...FIXTURES, ...CABINETRY];

const BY_ID = new Map(CATALOG.map(item => [item.id, item]));
export const catalogItem = (id: string) => BY_ID.get(id);
export const itemsForRoom = (room: RoomTag, query = '') => {
  const q = query.trim().toLowerCase();
  return CATALOG.filter(item => !item.hidden && (room === 'any' || item.rooms.includes(room) || item.rooms.includes('any')) && (!q || `${item.label} ${item.description}`.toLowerCase().includes(q)));
};

/** TV body size from the screen diagonal (16:9 panel plus a thin bezel). */
export function tvSize(diagonalInches: number): Size {
  const d = diagonalInches * 25.4;
  return { width: Math.round(d * 0.8716 + 20), height: Math.round(d * 0.4903 + 20), depth: 60 };
}

const clamp = (value: number, { min, max }: Range) => Math.min(max, Math.max(min, value));

/** Validate a stored param set against the catalog; returns a clean copy or null. */
export function validParams(item: CatalogItem, raw: Record<string, unknown>): Record<string, ParamValue> | null {
  const out: Record<string, ParamValue> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (key === 'preset') { if (typeof value !== 'string' || (value !== 'custom' && !item.presets.some(p => p.id === value))) return null; out.preset = value; continue; }
    const spec = item.params.find(p => p.key === key);
    if (!spec) return null;
    if (spec.kind === 'number') { if (typeof value !== 'number' || !Number.isFinite(value) || value < spec.min || value > spec.max) return null; out[key] = value; }
    else { if (typeof value !== 'string' || !spec.options.some(o => o.value === value)) return null; out[key] = value; }
  }
  return out;
}

const SOFA_ARM = 180, SOFA_SEAT = 620;
/**
 * Keep size and parameters consistent after an edit. `changed` says what the user touched:
 * a preset, a parameter, or a dimension. Dimensions are always clamped to the item's limits.
 */
export function reconcile(item: CatalogItem, f: Furniture, changed: 'preset' | 'param' | 'size'): Furniture {
  let next: Furniture = { ...f, params: { ...f.params } };
  if (changed === 'preset') {
    const preset = item.presets.find(p => p.id === next.params.preset);
    if (preset) next = { ...next, ...preset.size, params: { ...next.params, ...preset.params } };
  }
  if (item.id === 'sofa') {
    const seats = Number(next.params.seats ?? 3), chaise = String(next.params.shape ?? 'straight') !== 'straight';
    if (changed === 'param') next.width = seats * SOFA_SEAT + 2 * SOFA_ARM + (chaise ? 300 : 0);
    if (changed === 'size') next.params.seats = Math.max(1, Math.min(6, Math.round((next.width - 2 * SOFA_ARM - (chaise ? 300 : 0)) / SOFA_SEAT)));
    if (chaise && next.depth < 1400) next.depth = 1500;
  }
  if (item.id === 'tv') {
    if (changed !== 'size') Object.assign(next, tvSize(Number(next.params.diagonal ?? 55)));
    else next.params.diagonal = Math.max(24, Math.min(100, Math.round((next.width - 20) / 0.8716 / 25.4)));
    if (changed === 'param' && next.params.mount === 'stand' && next.elevation > 900) next.elevation = 450;
  }
  if (item.id === 'dining-table' && changed === 'param') {
    const seats = Number(next.params.seats ?? 6);
    if (next.params.shape === 'round') { const d = seats <= 4 ? 1000 : seats <= 6 ? 1200 : 1500; next.width = d; next.depth = d; }
    else { const perSide = Math.ceil((seats - (seats >= 6 ? 2 : 0)) / 2); next.width = Math.max(800, perSide * 600); next.depth = seats >= 8 ? 1000 : seats >= 6 ? 900 : 800; }
  }
  if (item.id === 'basin' && changed === 'param') Object.assign(next, { wall: { height: 200, elevation: 650 }, pedestal: { height: 900, elevation: 0 }, counter: { height: 160, elevation: 850 } }[String(next.params.mount)]);
  if ((item.id === 'coffee-table' || item.id === 'dining-table') && next.params.shape === 'round' && changed !== 'size') next.depth = next.width;
  if (changed === 'size' && next.params.preset && next.params.preset !== 'custom') {
    const preset = item.presets.find(p => p.id === next.params.preset);
    if (preset && (preset.size.width !== undefined && preset.size.width !== next.width || preset.size.depth !== undefined && preset.size.depth !== next.depth)) next.params.preset = 'custom';
  }
  next.width = clamp(next.width, item.limits.width);
  next.depth = clamp(next.depth, item.limits.depth);
  next.height = clamp(next.height, item.limits.height);
  next.elevation = Math.max(0, Math.min(3000, next.elevation));
  // Cabinetry: floor units stay on the floor; the manufactured cabinet follows the new size and options.
  if (item.cabinet) { if (!item.liftable) next.elevation = 0; return syncCabinet(next).item; }
  return next;
}
