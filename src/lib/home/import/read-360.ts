/** Strict reader for the 360-plan format (inches, y up). The file is untrusted: every value is checked. Pure. */
import { ImportError, cleanText, type Box, type DraftFurniture, type DraftOpening, type DraftPart, type PlanDraft, type PlanSide } from './plan-draft.ts';

const INCH = 25.4, MAX_PARTS = 1500, MAX_COORD = 30_000;
type Rec = Record<string, unknown>;
const isRecord = (value: unknown): value is Rec => value !== null && typeof value === 'object' && !Array.isArray(value);
const fail = (message: string): never => { throw new ImportError(message); };
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= MAX_COORD;
const SIDES: Record<string, PlanSide> = { left: 'left', right: 'right', top: 'up', bottom: 'down', up: 'up', down: 'down' };

export const is360 = (raw: unknown): raw is Rec => isRecord(raw) && raw.format === '360-plan';

export function read360(raw: unknown): PlanDraft {
  if (!is360(raw)) return fail('This is not a 360-plan file.');
  if (typeof raw.version !== 'number' || !Number.isInteger(raw.version) || raw.version < 1) fail('The plan file has no valid version number.');
  if ((raw.version as number) > 1) fail('This plan file was made for a newer version of the app.');
  if (raw.units !== 'in' || raw.yAxis !== 'up') fail('This plan file uses units or directions the app does not know.');

  let total = 0;
  const seen = new Set<string>();
  const list = (key: string): Rec[] => {
    const value = raw[key];
    if (value === undefined || value === null) return [];
    if (!Array.isArray(value) || !value.every(isRecord)) return fail(`The list of ${key} in this file is damaged.`);
    total += value.length;
    if (total > MAX_PARTS) fail(`This plan has too many parts (more than ${MAX_PARTS}).`);
    return value;
  };
  const idOf = (item: Rec, key: string): string => {
    const id = item.id;
    if (typeof id !== 'string' || !/^[\w.-]{1,40}$/.test(id)) return fail(`A part in ${key} has no valid id.`);
    if (seen.has(id)) fail(`The id ${id} is used twice.`);
    seen.add(id);
    return id;
  };
  type RawBox = [number, number, number, number];
  const rawBox = (value: unknown, id: string): RawBox => {
    if (!Array.isArray(value) || value.length !== 4 || !value.every(isNumber) || value[2] <= value[0] || value[3] <= value[1]) return fail(`${id} has a damaged size or position.`);
    return value as RawBox;
  };
  const parts = (key: string) => list(key).map(item => { const id = idOf(item, key); return { id, item, raw: rawBox(item.box, id) }; });
  const walls = parts('walls'), parapets = parts('parapets'), columns = parts('columns'), windows = parts('windows'), openings = parts('openings'), beams = parts('beams'), voids = parts('voids'), stairs = parts('stairs');
  if (!walls.length) fail('There are no walls in this plan.');

  const top = Math.max(...[...walls, ...parapets, ...columns, ...windows, ...openings].map(part => part.raw[3])), height = top * INCH;
  const toBox = (b: RawBox): Box => ({ x0: b[0] * INCH, y0: (top - b[3]) * INCH, x1: b[2] * INCH, y1: (top - b[1]) * INCH });
  const simple = (items: ReturnType<typeof parts>): DraftPart[] => items.map(({ id, raw: b }) => ({ id, box: toBox(b) }));
  const side = (value: unknown, id: string): PlanSide | null => {
    if (value === null || value === undefined || value === 'both') return null;
    return typeof value === 'string' && Object.hasOwn(SIDES, value) ? SIDES[value] : fail(`${id} has an unknown direction.`);
  };

  const furniture = list('furniture').map((item): DraftFurniture => {
    const id = idOf(item, 'furniture'), front = side(item.front, id), center = item.center;
    if (!front || !Array.isArray(center) || center.length !== 2 || !center.every(isNumber) || !isNumber(item.width) || !isNumber(item.depth) || item.width <= 0 || item.depth <= 0) return fail(`${id} has a damaged size or position.`);
    let shape: DraftFurniture['shape'];
    if (item.shape !== undefined && item.shape !== null) {
      if (!Array.isArray(item.shape) || item.shape.length < 3 || item.shape.length > 60 || !item.shape.every(p => Array.isArray(p) && p.length === 2 && p.every(isNumber))) return fail(`${id} has a damaged outline.`);
      shape = (item.shape as [number, number][]).map(([x, y]) => ({ x: x * INCH, y: (top - y) * INCH }));
    }
    return { id, item: typeof item.item === 'string' ? cleanText(item.item, 40) : null, builtIn: item.builtIn === true, name: cleanText(item.name) || 'Item', front, mirror: item.mirror === true,
      x: center[0] * INCH, y: (top - center[1]) * INCH, width: item.width * INCH, depth: item.depth * INCH, ...(shape ? { shape } : {}) };
  });
  const rooms = list('rooms').map(item => {
    const name = cleanText(item.name) || 'Room';
    if (!Array.isArray(item.boxes) || !item.boxes.length || item.boxes.length > 50) return fail(`The room ${name} is damaged.`);
    return { name, open: item.open === true, boxes: item.boxes.map(b => toBox(rawBox(b, `The room ${name}`))) };
  });
  const page = raw.page;
  const placed = isRecord(page) && Number.isInteger(page.index) && (page.index as number) >= 0 && isNumber(page.pointsPerUnit) && page.pointsPerUnit > 0 && Array.isArray(page.origin) && page.origin.length === 2 && page.origin.every(isNumber)
    ? { index: page.index as number, pointsPerUnit: page.pointsPerUnit, origin: [page.origin[0], page.origin[1]] as [number, number] } : undefined;

  return {
    name: cleanText(raw.name, 120) || 'Imported home', height,
    walls: simple(walls), parapets: simple(parapets), columns: simple(columns), windows: simple(windows), beams: simple(beams), voids: simple(voids),
    openings: openings.map(({ id, item, raw: b }): DraftOpening => {
      const kind = item.kind;
      if (kind !== 'swing' && kind !== 'double' && kind !== 'sliding' && kind !== 'open') return fail(`${id} is an unknown kind of opening.`);
      return { id, box: toBox(b), label: cleanText(item.use), kind, hinge: side(item.hinge, id), swing: side(item.swing, id) };
    }),
    stairs: stairs.map(({ id, item, raw: b }) => ({ id, box: toBox(b), treads: isNumber(item.treads) ? Math.min(60, Math.max(0, Math.round(item.treads))) : 0, up: side(item.up, id) })),
    rooms, furniture,
    unmeasured: list('unmeasured').map(item => ({ label: cleanText(item.label) || 'Unnamed area', box: toBox(rawBox(item.box, 'An unmeasured area')) })),
    ...(placed ? { page: placed } : {}),
  };
}
