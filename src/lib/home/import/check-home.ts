/**
 * Measures the finished home against the draft. It works out the real faces again from the home itself,
 * so a mistake in the builder cannot hide here. Pure; mm.
 */
import { columnOutline, beamOutline, fromWallLocal, furnitureOutline, pointInPolygon, toWallLocal, wallOutline, walls } from '../geometry.ts';
import { outlines } from '../kitchen.ts';
import { buildKitchen } from '../kitchen-parts.ts';
import { boxCorners } from '../kitchen-review.ts';
import { childrenOf, isOpening, type HomeElement, type Vec } from '../model.ts';
import { detectRooms, roomAt } from '../rooms.ts';
import type { BuiltHome, Notes } from './build-home.ts';
import { boxCenter, boxHeight, boxWidth, type Box, type Note, type PlanDraft } from './plan-draft.ts';

/** 1/8 inch. */
export const TOLERANCE_MM = 3.2;
export type Count = { found: number; built: number };
export type ItemError = { id: string; kind: string; error: number; box: Box };
export type ImportReport = Notes & { counts: Record<'walls' | 'columns' | 'windows' | 'openings' | 'parapets' | 'beams' | 'rooms' | 'furniture' | 'marks', Count>; errors: ItemError[]; largestError: number; /** Room sizes written in the drawing against the rooms as built. */ written: (Note & { agrees: boolean })[] };

const bounds = (points: Vec[]): Box => ({ x0: Math.min(...points.map(p => p.x)), y0: Math.min(...points.map(p => p.y)), x1: Math.max(...points.map(p => p.x)), y1: Math.max(...points.map(p => p.y)) });
const difference = (a: Box, b: Box) => Math.max(Math.abs(a.x0 - b.x0), Math.abs(a.y0 - b.y0), Math.abs(a.x1 - b.x1), Math.abs(a.y1 - b.y1));

/**
 * How far a face is off at one wrong cell: the short side of the largest wrong rectangle that starts there.
 * Two thin slivers that meet in a corner stay thin; they do not count by their length.
 */
export function wrongSize(wrong: (i: number, j: number) => boolean, xs: number[], ys: number[], i: number, j: number): number {
  let best = 0, end = Infinity;
  for (let row = j; wrong(i, row); row++) {
    let to = i; while (to + 1 < end && wrong(to + 1, row)) to++;
    end = to + 1;
    best = Math.max(best, Math.min(xs[end] - xs[i], ys[row + 1] - ys[j]));
    if (xs[end] - xs[i] <= best) break;
  }
  return best;
}

/** Every place where solid wall is missing or extra, as a grid of cells between all face lines. */
function solidErrors(draft: PlanDraft, { home }: BuiltHome): ItemError[] {
  const source = [...draft.walls.map(w => ({ ...w, kind: 'wall' })), ...draft.parapets.map(w => ({ ...w, kind: 'parapet' }))], holes = [...draft.windows, ...draft.openings];
  const built = walls(home).map(wall => ({ wall, outline: wallOutline(home, wall), spans: childrenOf(home, wall.id).filter(isOpening).map(o => [o.offset - o.width / 2, o.offset + o.width / 2]) }));
  const columnBoxes = [...draft.columns.map(c => c.box)], builtColumns = Object.values(home.elements).filter(e => e.kind === 'column').map(c => bounds(columnOutline(c)));
  const points = [...built.flatMap(b => [...b.outline, ...b.spans.flat().map(u => fromWallLocal(home, b.wall, u, 0))]), ...[...source, ...holes].map(p => p.box).concat(columnBoxes, builtColumns).flatMap(b => [{ x: b.x0, y: b.y0 }, { x: b.x1, y: b.y1 }])];
  const lines = (values: number[]) => [...values].sort((a, b) => a - b).filter((v, i, list) => i === 0 || v - list[i - 1] > 1e-4);
  const xs = lines(points.map(p => p.x)), ys = lines(points.map(p => p.y)), nx = xs.length - 1, ny = ys.length - 1;
  const wanted = new Uint8Array(nx * ny), solid = new Uint8Array(nx * ny);
  // The probe sits off the middle, so it never falls on a mitre line between two walls.
  const px = xs.slice(0, -1).map((x, i) => x + (xs[i + 1] - x) * 0.431), py = ys.slice(0, -1).map((y, i) => y + (ys[i + 1] - y) * 0.567);
  const each = (box: Box, visit: (i: number, x: number, y: number) => void) => { for (let j = 0; j < ny; j++) if (py[j] > box.y0 && py[j] < box.y1) for (let i = 0; i < nx; i++) if (px[i] > box.x0 && px[i] < box.x1) visit(j * nx + i, px[i], py[j]); };
  for (const part of source) each(part.box, i => { wanted[i] = 1; });
  for (const part of holes) each(part.box, i => { wanted[i] = 0; });
  for (const b of built) each(bounds(b.outline), (i, x, y) => {
    if (solid[i] || !pointInPolygon({ x, y }, b.outline)) return;
    const { u } = toWallLocal(home, b.wall, { x, y });
    if (!b.spans.some(([from, to]) => u > from && u < to)) solid[i] = 1;
  });
  // Columns have their own check; walls may run into them.
  for (const box of [...columnBoxes, ...builtColumns]) each(box, i => { wanted[i] = 2; solid[i] = 2; });

  const errors = new Map<string, ItemError>(source.map(part => [part.id, { id: part.id, kind: part.kind, error: 0, box: part.box }]));
  const wrong = (i: number, j: number) => i >= 0 && j >= 0 && i < nx && j < ny && wanted[j * nx + i] !== solid[j * nx + i];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    if (!wrong(i, j)) continue;
    const error = wrongSize(wrong, xs, ys, i, j), cell = { x0: xs[i], y0: ys[j], x1: xs[i + 1], y1: ys[j + 1] };
    const touching = source.filter(({ box }) => box.x0 <= cell.x1 + 0.01 && box.x1 >= cell.x0 - 0.01 && box.y0 <= cell.y1 + 0.01 && box.y1 >= cell.y0 - 0.01);
    for (const part of touching) { const entry = errors.get(part.id)!; entry.error = Math.max(entry.error, error); }
    if (!touching.length && error > (errors.get('extra')?.error ?? 0)) errors.set('extra', { id: 'extra', kind: 'extra wall', error, box: cell });
  }
  return [...errors.values()];
}

/** Offices round a written size to the inch and measure to plaster or brick, so up to two inches still agree. */
const WRITTEN_MM = 51;
const feet = (mm: number) => { const inches = Math.round(mm / 25.4); return `${Math.floor(inches / 12)}'-${inches % 12}"`; };
/** The clear width and depth through a point of a room, wall face to wall face. */
function clear(polygon: Vec[], p: Vec): [number, number] {
  const span = (u: 'x' | 'y', v: 'x' | 'y') => {
    let before = -Infinity, after = Infinity;
    polygon.forEach((a, i) => { const b = polygon[(i + 1) % polygon.length]; if (a[v] > p[v] === b[v] > p[v]) return; const at = a[u] + (p[v] - a[v]) / (b[v] - a[v]) * (b[u] - a[u]); if (at <= p[u]) before = Math.max(before, at); else after = Math.min(after, at); });
    return after - before;
  };
  return [span('x', 'y'), span('y', 'x')];
}
function writtenSizes(draft: PlanDraft, { home }: BuiltHome): ImportReport['written'] {
  const rooms = detectRooms(home);
  return draft.rooms.flatMap(({ name, boxes, written }) => {
    if (!written || !boxes.length) return [];
    const at = boxCenter(boxes[0]), room = roomAt(rooms, at), said = `${name}: written ${feet(written[0])} x ${feet(written[1])}`;
    if (!room) return [{ box: boxes[0], agrees: false, text: `${said}, but no closed room is built here.` }];
    const [w, d] = clear(room.inner, at), off = Math.min(Math.max(Math.abs(w - written[0]), Math.abs(d - written[1])), Math.max(Math.abs(d - written[0]), Math.abs(w - written[1])));
    return [{ box: boxes[0], agrees: off <= WRITTEN_MM, text: `${said}, built ${feet(w)} x ${feet(d)}${off <= WRITTEN_MM ? '.' : `. ${Math.round(off)} mm different.`}` }];
  });
}

export function checkHome(draft: PlanDraft, built: BuiltHome): ImportReport {
  const { home, made, notes } = built, errors: ItemError[] = solidErrors(draft, built), guessed = new Set(notes.guessed.map(note => note.id));
  const count = (kind: string, found: number): Count => ({ found, built: errors.filter(e => e.kind === kind && e.error <= TOLERANCE_MM).length });
  /** Compare the outline of what was made with the box it came from. A missing item counts as wrong by its whole size. */
  const compare = (kind: string, id: string, box: Box, outline: (element: HomeElement) => Vec[] | null) => {
    const parts = (made[id] ?? []).map(key => home.elements[key]), shapes = parts.map(part => part ? outline(part) : null);
    const missing = !shapes.length || shapes.some(s => !s);
    errors.push({ id, kind, box, error: missing ? Math.max(boxWidth(box), boxHeight(box)) : difference(bounds(shapes.flatMap(s => s!)), box) });
  };
  const opening = (element: HomeElement) => {
    if (!isOpening(element)) return null;
    const wall = home.elements[element.parentId];
    if (wall?.kind !== 'wall') return null;
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => fromWallLocal(home, wall, element.offset + u * element.width / 2, v * wall.thickness / 2));
  };
  for (const part of draft.columns) compare('column', part.id, part.box, e => e.kind === 'column' ? columnOutline(e) : null);
  for (const part of draft.windows) compare('window', part.id, part.box, opening);
  for (const part of draft.openings) compare('opening', part.id, part.box, opening);
  for (const part of draft.beams) compare('beam', part.id, part.box, e => e.kind === 'beam' ? beamOutline(e) : null);
  const outline = (e: HomeElement) => e.kind === 'furniture' ? furnitureOutline(e) : null;
  for (const part of [...draft.stairs, ...draft.voids]) compare('mark', part.id, part.box, outline);
  for (const item of draft.furniture) {
    const turned = item.front === 'left' || item.front === 'right', w = (turned ? item.depth : item.width) / 2, d = (turned ? item.width : item.depth) / 2;
    const box = { x0: item.x - w, y0: item.y - d, x1: item.x + w, y1: item.y + d }, parts = (made[item.id] ?? []).map(key => home.elements[key]);
    // A dining table has no size of its own in the drawing, so only its place can be measured.
    const table = parts.length === 1 && parts[0]?.kind === 'furniture' && parts[0].product === 'dining-table' ? parts[0] : null;
    const inKitchen = made[item.id]?.[0]?.startsWith('kitchen:') ? made[item.id] : null;
    if (inKitchen) {
      // A counter is measured by its worktop, a sink or hob by the product as it is built.
      const points = inKitchen.map(key => { const [, id, bay] = key.split(':'), kitchen = home.kitchens?.find(k => k.id === id); if (!kitchen) return []; return bay ? buildKitchen(kitchen).parts.filter(p => p.elementId === key && (p.label === 'Sink' || p.label === 'Built-in hob')).flatMap(p => boxCorners(p)) : outlines(kitchen).flat(); });
      errors.push({ id: item.id, kind: 'furniture', box, error: points.some(p => !p.length) ? Math.max(item.width, item.depth) : difference(bounds(points.flat()), box) });
    } else if (table || guessed.has(item.id)) errors.push({ id: item.id, kind: 'furniture', box, error: table ? Math.max(Math.abs(table.x - item.x), Math.abs(table.y - item.y)) : Math.max(item.width, item.depth) });
    else compare('furniture', item.id, box, outline);
  }
  // Two rooms can have one name, so each name is looked for in the room where it stands.
  const rooms = detectRooms(home), stands = ({ name, boxes }: PlanDraft['rooms'][number]) => { const main = boxes.reduce((a, b) => boxWidth(b) * boxHeight(b) > boxWidth(a) * boxHeight(a) ? b : a), room = roomAt(rooms, boxCenter(main)); return !!room && ` / ${room.name} / `.includes(` / ${name} / `); };
  errors.sort((a, b) => b.error - a.error);
  const counts = {
    walls: count('wall', draft.walls.length), columns: count('column', draft.columns.length), windows: count('window', draft.windows.length), openings: count('opening', draft.openings.length), parapets: count('parapet', draft.parapets.length),
    beams: count('beam', draft.beams.length), furniture: count('furniture', draft.furniture.length), marks: count('mark', draft.stairs.length + draft.voids.length),
    rooms: { found: draft.rooms.length, built: draft.rooms.filter(stands).length },
  };
  return { ...notes, counts, errors, largestError: errors[0]?.error ?? 0, written: writtenSizes(draft, built).sort((a, b) => Number(a.agrees) - Number(b.agrees)) };
}
