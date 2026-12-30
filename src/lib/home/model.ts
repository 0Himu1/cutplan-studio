/**
 * Home floor-layout model. Pure (only the pure furniture catalog is imported) so `node --test` can load it.
 * All lengths are millimetres; plan coordinates use +x right and +y down (screen-aligned).
 * Stored only in browser localStorage until the schema is finalised (no Supabase table yet).
 */
import { isColour, validViews } from './views.ts';
import { validKitchen, type Kitchen } from './kitchen.ts';
import { catalogItem, validParams } from './catalog.ts';
import { furnitureInput, type FurnitureInput } from '../furniture/families.ts';

export const HOME_SCHEMA_VERSION = 1;
export const MAX_HOMES = 50;
export const MAX_ELEMENTS = 2000;
export const MAX_HOME_BYTES = 4_000_000;

export type Vec = { x: number; y: number };
export type WallRole = 'exterior' | 'interior' | 'partition';
/** `open` is a plain opening: no frame, leaf or swing. */
export type DoorType = 'swing' | 'double-swing' | 'sliding' | 'open';
export type WindowType = 'casement' | 'sliding' | 'fixed' | 'vent';
export type ColumnShape = 'rect' | 'round';
export type RailingType = 'glass' | 'metal' | 'parapet';
export type FloorFinish = 'wood' | 'wood-dark' | 'tile' | 'tile-dark' | 'stone' | 'marble';
export type WallFinish = 'tile' | 'wood' | 'stone';
export type RoomLight = 'warm' | 'neutral' | 'cool' | 'off';
export type Side = 'left' | 'right';

interface Base { id: string; name?: string }
/** A straight wall between two shared nodes. depth = thickness. */
export interface Wall extends Base { kind: 'wall'; startNode: string; endNode: string; thickness: number; height: number; baseOffset: number; role: WallRole }
/** Hosted on a wall: `offset` is the distance from the wall's start node to the opening centre. */
export interface Door extends Base { kind: 'door'; parentId: string; offset: number; width: number; height: number; depth: number; subtype: DoorType; hinge: Side; swing: Side }
export interface Window extends Base { kind: 'window'; parentId: string; offset: number; width: number; height: number; depth: number; sill: number; subtype: WindowType }
export interface Column extends Base { kind: 'column'; x: number; y: number; rotation: number; width: number; depth: number; height: number; shape: ColumnShape }
export type BeamEnd = { x: number; y: number; columnId?: string };
/** depth = vertical drop below the soffit; bottomElevation = underside height above floor. */
export interface Beam extends Base { kind: 'beam'; start: BeamEnd; end: BeamEnd; width: number; depth: number; bottomElevation: number }
/** Projects from the `side` face of its parent wall. */
export interface Balcony extends Base { kind: 'balcony'; parentId: string; offset: number; width: number; projection: number; slabThickness: number; railing: RailingType; railingHeight: number; side: Side }

export type ParamValue = number | string;
/** Attaches an item's back to a wall face; position follows the wall. offset = centre along the wall; gap = space between back and wall face. */
export type WallAnchor = { wallId: string; side: Side; offset: number; gap: number };
/**
 * Placed furniture. (x, y) is the footprint centre; rotation (degrees) turns the item's local frame, whose +y is its front.
 * width runs across the front, depth front-to-back, height up from `elevation` (underside above the floor).
 */
export interface Furniture extends Base { kind: 'furniture'; product: string; tag: string; x: number; y: number; rotation: number; width: number; depth: number; height: number; elevation: number; params: Record<string, ParamValue>; anchor?: WallAnchor; locked?: boolean;
  /** Parts of one custom cabinet have the same group. */
  group?: string;
  /** Cabinetry only: the cabinet-engine input that is manufactured (kept in step with the footprint). */
  cabinet?: FurnitureInput;
  /** Plain shapes and counters only: corner points as parts of the width and depth (-0.5 to 0.5), when the shape is not a rectangle. */
  outline?: [number, number][] }

export type HomeElement = Wall | Door | Window | Column | Beam | Balcony | Furniture;
export type ElementKind = HomeElement['kind'];
export type Opening = Door | Window;
export type Hosted = Door | Window | Balcony;
/** `wall` is a colour (#rrggbb) for the wall faces in this room; without it they keep the theme colour. */
export type RoomMeta = { name: string; floor?: FloorFinish; wall?: string; wallFinish?: WallFinish; light?: RoomLight };
/** A saved 3D camera: `at` and `to` are [x, height, y] in mm. */
export type SavedView = { id: string; name: string; mode: 'orbit' | 'walk'; at: [number, number, number]; to: [number, number, number] };

export type RoomJoin = [string, string, number?];

export interface HomeData {
  kitchens?: Kitchen[];
  level: { height: number; slabThickness: number };
  nodes: Record<string, Vec>;
  elements: Record<string, HomeElement>;
  roomMeta: Record<string, RoomMeta>;
  /**
   * Extra lines for finding rooms, between wall ends that touch without sharing a node (a step, a change of thickness,
   * a column). [node, node, thickness of the column it follows]. Their nodes need not belong to a wall.
   */
  joins?: RoomJoin[];
  views?: SavedView[];
}
export interface HomeProject extends HomeData { id: string; name: string; createdAt: string; updatedAt: string; version: number }
export interface HomeEnvelope { schemaVersion: 1; homes: HomeProject[] }
export type HomeState = { status: 'loading' | 'ready' | 'unavailable' | 'corrupt' | 'newer-version'; homes: HomeProject[] };

export const WALL_DEFAULTS: Record<WallRole, { thickness: number }> = { exterior: { thickness: 200 }, interior: { thickness: 115 }, partition: { thickness: 75 } };
/** Top of doors and windows: 84 in, as the 3D designer builds them. The sill is 30 in, walls are 114 in and the slab is 6 in. */
const HEAD = 2133.6, SILL = 762;
export const DOOR_DEFAULTS: Record<DoorType, { width: number; height: number }> = { swing: { width: 900, height: HEAD }, 'double-swing': { width: 1200, height: HEAD }, sliding: { width: 1800, height: HEAD }, open: { width: 900, height: HEAD } };
export const WINDOW_DEFAULTS: Record<WindowType, { width: number; height: number; sill: number }> = {
  casement: { width: 1200, height: HEAD - SILL, sill: SILL }, sliding: { width: 1500, height: HEAD - SILL, sill: SILL }, fixed: { width: 1000, height: HEAD - 600, sill: 600 }, vent: { width: 600, height: 400, sill: HEAD - 400 }
};
export const COLUMN_DEFAULT = { width: 300, depth: 300 };
export const BEAM_DEFAULT = { width: 230, depth: 450 };
export const BALCONY_DEFAULT = { width: 2400, projection: 1200, slabThickness: 150, railingHeight: 1050 };
export const LEVEL_DEFAULT = { height: 2895.6, slabThickness: 152.4 };

export const KIND_LABELS: Record<ElementKind, string> = { wall: 'Wall', door: 'Door', window: 'Window', column: 'Column', beam: 'Beam', balcony: 'Balcony', furniture: 'Furniture' };
export const WALL_LABELS: Record<WallRole, string> = { exterior: 'Exterior wall', interior: 'Interior wall', partition: 'Partition' };
export const DOOR_LABELS: Record<DoorType, string> = { swing: 'Swing door', 'double-swing': 'Double swing door', sliding: 'Sliding door', open: 'Opening without a door' };
export const WINDOW_LABELS: Record<WindowType, string> = { casement: 'Casement window', sliding: 'Sliding window', fixed: 'Fixed window', vent: 'Vent' };
export const RAILING_LABELS: Record<RailingType, string> = { glass: 'Glass rail', metal: 'Metal rail', parapet: 'Parapet' };
export const FLOOR_LABELS: Record<FloorFinish, string> = { wood: 'Wood', 'wood-dark': 'Dark wood', tile: 'Tile', 'tile-dark': 'Dark tile', stone: 'Stone', marble: 'Marble' };

export const emptyHome = (): HomeData => ({ level: { ...LEVEL_DEFAULT }, nodes: {}, elements: {}, roomMeta: {} });
export const isHosted = (element: HomeElement): element is Hosted => element.kind === 'door' || element.kind === 'window' || element.kind === 'balcony';
export const isOpening = (element: HomeElement): element is Opening => element.kind === 'door' || element.kind === 'window';

export function elementLabel(element: HomeElement): string {
  if (element.name) return element.name;
  switch (element.kind) {
    case 'wall': return WALL_LABELS[element.role];
    case 'door': return DOOR_LABELS[element.subtype];
    case 'window': return WINDOW_LABELS[element.subtype];
    case 'balcony': return `Balcony · ${RAILING_LABELS[element.railing].toLowerCase()}`;
    case 'column': return element.shape === 'round' ? 'Round column' : 'Column';
    case 'beam': return 'Beam';
    case 'furniture': return `${catalogItem(element.product)?.label ?? 'Furniture'} ${element.tag}`;
  }
}

/** Derived, never stored: children of a parent element. */
export const childrenOf = (home: HomeData, parentId: string): Hosted[] =>
  Object.values(home.elements).filter((element): element is Hosted => isHosted(element) && element.parentId === parentId);

export function validateHomeName(name: string): string | null {
  if (!name.trim()) return 'Enter a project name.';
  if (name.trim().length > 120) return 'Use 120 characters or fewer.';
  if (/[\u0000-\u001f\u007f]/.test(name)) return 'Use a name without control characters.';
  return null;
}

// ---------- strict parsing (whitelist; anything unexpected => null) ----------
type Rec = Record<string, unknown>;
const isRecord = (value: unknown): value is Rec => value !== null && typeof value === 'object' && !Array.isArray(value);
const UUID = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i;
const ID = /^[\w-]{1,64}$/;
const num = (value: unknown, min: number, max: number): number | null => typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max ? value : null;
const len = (value: unknown, min = 1, max = 100_000) => num(value, min, max);
const coord = (value: unknown) => num(value, -1_000_000, 1_000_000);
const oneOf = <T extends string>(value: unknown, options: readonly T[]): T | null => typeof value === 'string' && options.includes(value as T) ? value as T : null;
const optionalName = (value: unknown): { name?: string } | null => value === undefined ? {} : typeof value === 'string' && value.length <= 80 && !/[\u0000-\u001f\u007f]/.test(value) ? (value.trim() ? { name: value } : {}) : null;

function all<T extends Rec>(fields: { [K in keyof T]: T[K] | null }): T | null {
  return Object.values(fields).some(value => value === null) ? null : fields as T;
}

function parseOutline(raw: unknown): [number, number][] | null {
  if (!Array.isArray(raw) || raw.length < 3 || raw.length > 60) return null;
  const points = raw.map(p => Array.isArray(p) && p.length === 2 && p.every(v => num(v, -0.501, 0.501) !== null) ? [p[0], p[1]] as [number, number] : null);
  return points.some(p => p === null) ? null : points as [number, number][];
}

function parseElement(id: string, raw: unknown): HomeElement | null {
  if (!isRecord(raw) || raw.id !== id) return null;
  const name = optionalName(raw.name);
  if (!name) return null;
  switch (raw.kind) {
    case 'wall': { const wall = all<Omit<Wall, 'name'>>({ id, kind: 'wall', startNode: typeof raw.startNode === 'string' ? raw.startNode : null, endNode: typeof raw.endNode === 'string' ? raw.endNode : null, thickness: len(raw.thickness, 20, 2000), height: len(raw.height, 100, 20_000), baseOffset: num(raw.baseOffset, 0, 10_000), role: oneOf(raw.role, ['exterior', 'interior', 'partition'] as const) }); return wall && wall.startNode !== wall.endNode ? { ...wall, ...name } : null; }
    case 'door': { const door = all<Omit<Door, 'name'>>({ id, kind: 'door', parentId: typeof raw.parentId === 'string' ? raw.parentId : null, offset: num(raw.offset, 0, 1_000_000), width: len(raw.width, 300, 6000), height: len(raw.height, 300, 6000), depth: len(raw.depth, 10, 500), subtype: oneOf(raw.subtype, ['swing', 'double-swing', 'sliding', 'open'] as const), hinge: oneOf(raw.hinge, ['left', 'right'] as const), swing: oneOf(raw.swing, ['left', 'right'] as const) }); return door && { ...door, ...name }; }
    case 'window': { const window = all<Omit<Window, 'name'>>({ id, kind: 'window', parentId: typeof raw.parentId === 'string' ? raw.parentId : null, offset: num(raw.offset, 0, 1_000_000), width: len(raw.width, 150, 10_000), height: len(raw.height, 100, 6000), depth: len(raw.depth, 10, 500), sill: num(raw.sill, 0, 6000), subtype: oneOf(raw.subtype, ['casement', 'sliding', 'fixed', 'vent'] as const) }); return window && { ...window, ...name }; }
    case 'column': { const column = all<Omit<Column, 'name'>>({ id, kind: 'column', x: coord(raw.x), y: coord(raw.y), rotation: num(raw.rotation, -360, 360), width: len(raw.width, 50, 5000), depth: len(raw.depth, 50, 5000), height: len(raw.height, 100, 20_000), shape: oneOf(raw.shape, ['rect', 'round'] as const) }); return column && { ...column, ...name }; }
    case 'beam': {
      const end = (value: unknown): BeamEnd | null => { if (!isRecord(value)) return null; const x = coord(value.x), y = coord(value.y); if (x === null || y === null) return null; if (value.columnId === undefined) return { x, y }; return typeof value.columnId === 'string' ? { x, y, columnId: value.columnId } : null; };
      const beam = all<Omit<Beam, 'name'>>({ id, kind: 'beam', start: end(raw.start), end: end(raw.end), width: len(raw.width, 50, 3000), depth: len(raw.depth, 50, 3000), bottomElevation: num(raw.bottomElevation, 0, 20_000) });
      return beam && { ...beam, ...name };
    }
    case 'balcony': { const balcony = all<Omit<Balcony, 'name'>>({ id, kind: 'balcony', parentId: typeof raw.parentId === 'string' ? raw.parentId : null, offset: num(raw.offset, 0, 1_000_000), width: len(raw.width, 600, 30_000), projection: len(raw.projection, 300, 10_000), slabThickness: len(raw.slabThickness, 50, 1000), railing: oneOf(raw.railing, ['glass', 'metal', 'parapet'] as const), railingHeight: len(raw.railingHeight, 300, 3000), side: oneOf(raw.side, ['left', 'right'] as const) }); return balcony && { ...balcony, ...name }; }
    case 'furniture': {
      const item = typeof raw.product === 'string' ? catalogItem(raw.product) : undefined;
      if (!item || !isRecord(raw.params)) return null;
      const params = validParams(item, raw.params);
      const { limits } = item;
      const base = all<Omit<Furniture, 'name' | 'anchor' | 'locked' | 'group'>>({ id, kind: 'furniture', product: item.id, tag: typeof raw.tag === 'string' && /^[\w-]{1,16}$/.test(raw.tag) ? raw.tag : null,
        x: coord(raw.x), y: coord(raw.y), rotation: num(raw.rotation, -360, 360), width: num(raw.width, limits.width.min, limits.width.max), depth: num(raw.depth, limits.depth.min, limits.depth.max), height: num(raw.height, limits.height.min, limits.height.max), elevation: num(raw.elevation, 0, 3000), params });
      if (!base) return null;
      let anchor: WallAnchor | undefined;
      if (raw.anchor !== undefined) {
        if (!isRecord(raw.anchor)) return null;
        const parsed = all<WallAnchor>({ wallId: typeof raw.anchor.wallId === 'string' ? raw.anchor.wallId : null, side: oneOf(raw.anchor.side, ['left', 'right'] as const), offset: num(raw.anchor.offset, -1_000_000, 1_000_000), gap: num(raw.anchor.gap, 0, 2000) });
        if (!parsed) return null;
        anchor = parsed;
      }
      if (raw.locked !== undefined && typeof raw.locked !== 'boolean') return null;
      if (raw.group !== undefined && (typeof raw.group !== 'string' || !ID.test(raw.group))) return null;
      // Cabinetry must carry a valid cabinet whose size matches its footprint; other items must not.
      let cabinet: FurnitureInput | undefined;
      if (item.cabinet) {
        const parsed = furnitureInput(raw.cabinet);
        if (!parsed || Math.abs(parsed.widthMm - base.width) > 1 || Math.abs(parsed.heightMm - base.height) > 1 || Math.abs(parsed.depthMm - base.depth) > 1) return null;
        cabinet = parsed;
      } else if (raw.cabinet !== undefined) return null;
      const outline = raw.outline === undefined ? undefined : item.outlined ? parseOutline(raw.outline) : null;
      if (outline === null) return null;
      return { ...base, ...name, ...(outline ? { outline } : {}), ...(anchor ? { anchor } : {}), ...(raw.locked ? { locked: true } : {}), ...(raw.group !== undefined ? { group: raw.group } : {}), ...(cabinet ? { cabinet } : {}) };
    }
    default: return null;
  }
}

/** Validate geometry + referential integrity; returns a clean copy with only known fields. */
export function homeData(raw: unknown): HomeData | null {
  if (!isRecord(raw) || !isRecord(raw.level) || !isRecord(raw.nodes) || !isRecord(raw.elements) || !isRecord(raw.roomMeta)) return null;
  const height = len(raw.level.height, 1000, 20_000), slabThickness = len(raw.level.slabThickness, 50, 1000);
  if (height === null || slabThickness === null) return null;
  const nodes: Record<string, Vec> = {};
  for (const [id, value] of Object.entries(raw.nodes)) {
    if (!ID.test(id) || !isRecord(value)) return null;
    const x = coord(value.x), y = coord(value.y);
    if (x === null || y === null) return null;
    nodes[id] = { x, y };
  }
  const ids = Object.keys(raw.elements);
  if (ids.length > MAX_ELEMENTS) return null;
  const elements: Record<string, HomeElement> = {};
  for (const id of ids) {
    if (!ID.test(id) || nodes[id]) return null;
    const element = parseElement(id, raw.elements[id]);
    if (!element) return null;
    elements[id] = element;
  }
  for (const element of Object.values(elements)) {
    if (element.kind === 'wall' && (!nodes[element.startNode] || !nodes[element.endNode])) return null;
    if (isHosted(element) && elements[element.parentId]?.kind !== 'wall') return null;
    if (element.kind === 'beam' && [element.start, element.end].some(end => end.columnId !== undefined && elements[end.columnId]?.kind !== 'column')) return null;
    if (element.kind === 'furniture' && element.anchor && elements[element.anchor.wallId]?.kind !== 'wall') return null;
  }
  const roomMeta: Record<string, RoomMeta> = {};
  for (const [key, value] of Object.entries(raw.roomMeta)) {
    if (key.length > 4000 || !isRecord(value) || typeof value.name !== 'string' || !value.name.trim() || value.name.length > 80) return null;
    const floor = value.floor === undefined ? undefined : oneOf(value.floor, Object.keys(FLOOR_LABELS) as FloorFinish[]);
    const wallFinish = value.wallFinish === undefined ? undefined : oneOf(value.wallFinish, ['tile', 'wood', 'stone'] as const), light = value.light === undefined ? undefined : oneOf(value.light, ['warm', 'neutral', 'cool', 'off'] as const);
    if (floor === null || wallFinish === null || light === null || value.wall !== undefined && !isColour(value.wall)) return null;
    roomMeta[key] = { name: value.name, ...(floor ? { floor } : {}), ...(value.wall !== undefined ? { wall: value.wall as string } : {}), ...(wallFinish ? { wallFinish } : {}), ...(light ? { light } : {}) };
  }
  let joins: RoomJoin[] | undefined;
  if (raw.joins !== undefined) {
    if (!Array.isArray(raw.joins) || raw.joins.length > MAX_ELEMENTS || !raw.joins.every(j => Array.isArray(j) && (j.length === 2 || j.length === 3 && num(j[2], 1, 5000) !== null) && typeof j[0] === 'string' && typeof j[1] === 'string')) return null;
    // A join only helps to find rooms, so one whose wall has gone is dropped instead of refusing the home.
    joins = (raw.joins as RoomJoin[]).filter(([a, b]) => a !== b && Object.hasOwn(nodes, a) && Object.hasOwn(nodes, b)).map(([a, b, t]) => t === undefined ? [a, b] : [a, b, t]);
  }
  const kitchens=raw.kitchens;
  if(kitchens!==undefined&&(!Array.isArray(kitchens)||kitchens.length>12||!kitchens.every(validKitchen)||new Set(kitchens.map(k=>k.id)).size!==kitchens.length))return null;
  if (raw.views !== undefined && !validViews(raw.views)) return null;
  const views = raw.views?.map(({ id, name, mode, at, to }): SavedView => ({ id, name, mode, at, to }));
  return { level: { height, slabThickness }, nodes, elements, roomMeta, ...(joins?.length?{joins}:{}), ...(kitchens?{kitchens}:{}), ...(views?.length ? { views } : {}) };
}

function homeProject(raw: unknown): HomeProject | null {
  if (!isRecord(raw)) return null;
  const { id, name, createdAt, updatedAt, version } = raw;
  if (typeof id !== 'string' || !UUID.test(id) || typeof name !== 'string' || validateHomeName(name) !== null || name !== name.trim()) return null;
  if (typeof createdAt !== 'string' || typeof updatedAt !== 'string' || !Number.isFinite(Date.parse(createdAt)) || !Number.isFinite(Date.parse(updatedAt)) || Date.parse(updatedAt) < Date.parse(createdAt)) return null;
  if (!Number.isSafeInteger(version) || (version as number) < 1) return null;
  const data = homeData(raw);
  return data && { id, name, createdAt, updatedAt, version: version as number, ...data };
}

export function parseHomes(raw: string | null): HomeState {
  if (raw === null) return { status: 'ready', homes: [] };
  try {
    if (raw.length > MAX_HOME_BYTES) return { status: 'corrupt', homes: [] };
    const value: unknown = JSON.parse(raw);
    if (isRecord(value) && typeof value.schemaVersion === 'number' && value.schemaVersion > HOME_SCHEMA_VERSION) return { status: 'newer-version', homes: [] };
    if (!isRecord(value) || value.schemaVersion !== HOME_SCHEMA_VERSION || !Array.isArray(value.homes) || value.homes.length > MAX_HOMES) return { status: 'corrupt', homes: [] };
    const homes = value.homes.map(homeProject);
    if (homes.some(home => home === null)) return { status: 'corrupt', homes: [] };
    const valid = homes as HomeProject[];
    if (new Set(valid.map(home => home.id)).size !== valid.length) return { status: 'corrupt', homes: [] };
    return { status: 'ready', homes: valid.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)) };
  } catch { return { status: 'corrupt', homes: [] }; }
}

/** Stable comparison key for history de-duplication. */
export const homeKey = (home: HomeData) => JSON.stringify(home);
