/** Builds a home from a plan draft. The only place that does, whatever file the draft came from. Pure. */
import { fromWallLocal, wallLength } from '../geometry.ts';
import { BEAM_DEFAULT, DOOR_DEFAULTS, LEVEL_DEFAULT, WINDOW_DEFAULTS, type Door, type Furniture, type HomeData, type HomeElement, type RoomJoin, type Wall } from '../model.ts';
import { defaultFloor, detectRooms, roomAt } from '../rooms.ts';
import { boxCenter, boxHeight, boxWidth, type DraftOpening, type DraftPart, type Note, type PlanDraft } from './plan-draft.ts';
import { furnish, type FurnishOptions } from './furnish.ts';
import { wallGraph, wallRuns, type RunPart } from './wall-runs.ts';

export type ImportHeights = { ceiling: number; door: number; windowSill: number; window: number };
export const IMPORT_HEIGHTS: ImportHeights = { ceiling: LEVEL_DEFAULT.height, door: DOOR_DEFAULTS.swing.height, windowSill: WINDOW_DEFAULTS.sliding.sill, window: WINDOW_DEFAULTS.sliding.height };
const PARAPET_HEIGHT = 1000;
export type BuildOptions = FurnishOptions & { heights?: Partial<ImportHeights> };
export type Notes = { assumed: Note[]; guessed: Note[]; changed: Note[]; leftOut: Note[] };
export type BuiltHome = { home: HomeData; /** Draft id to the elements made for it. */ made: Record<string, string[]>; notes: Notes };

export function buildHome(draft: PlanDraft, newId: () => string, options: BuildOptions = {}): BuiltHome {
  const heights = { ...IMPORT_HEIGHTS, ...options.heights };
  const notes: Notes = { assumed: [], guessed: [...draft.notes?.guessed ?? []], changed: [], leftOut: [...draft.notes?.leftOut ?? []] }, made: Record<string, string[]> = {};
  const elements: Record<string, HomeElement> = {}, nodes: HomeData['nodes'] = {}, names = new Map<string, string>();
  const put = (source: string | null, element: HomeElement) => { elements[element.id] = element; if (source) (made[source] ??= []).push(element.id); };
  const leave = (part: DraftPart, text: string) => { notes.leftOut.push({ id: part.id, box: part.box, text }); };

  const hosted = new Map<string, { kind: 'window'; part: DraftPart } | { kind: 'door'; part: DraftOpening }>();
  const parts: RunPart[] = [];
  const thickness = (part: DraftPart) => Math.min(boxWidth(part.box), boxHeight(part.box)), size = (part: DraftPart) => Math.max(boxWidth(part.box), boxHeight(part.box));
  const usable = (part: DraftPart, what: string) => { const ok = thickness(part) >= 20 && thickness(part) <= 2000; if (!ok) leave(part, `${what} ${part.id} is ${Math.round(thickness(part))} mm thick. The app takes 20 to 2000 mm.`); return ok; };
  for (const part of draft.walls) if (usable(part, 'Wall')) parts.push({ ...part, kind: 'wall' });
  for (const part of draft.parapets) if (usable(part, 'Parapet')) parts.push({ ...part, kind: 'parapet' });
  for (const part of draft.windows) if (usable(part, 'Window')) { if (size(part) < 150 || size(part) > 10_000) { leave(part, `Window ${part.id} is ${Math.round(size(part))} mm wide. The app takes 150 to 10,000 mm.`); continue; } parts.push({ ...part, kind: 'opening' }); hosted.set(part.id, { kind: 'window', part }); }
  for (const part of draft.openings) if (usable(part, 'Opening')) { if (size(part) < 300 || size(part) > 6000) { leave(part, `Opening ${part.id} is ${Math.round(size(part))} mm wide. The app takes 300 to 6000 mm.`); continue; } parts.push({ id: part.id, box: part.box, kind: 'opening' }); hosted.set(part.id, { kind: 'door', part }); }

  // Walls with their windows, doors and openings.
  for (const part of draft.columns) parts.push({ ...part, kind: 'column' });
  const graph = wallGraph(wallRuns(parts));
  const node = (id: string) => { let made = names.get(id); if (!made) { made = newId(); names.set(id, made); nodes[made] = graph.nodes[id]; } return made; };
  for (const segment of graph.segments) {
    const { run } = segment, thick = run.hi - run.lo;
    if (segment.to - segment.from < 0.5) continue;
    const wall: Wall = { id: newId(), kind: 'wall', startNode: node(segment.start), endNode: node(segment.end), thickness: thick, height: run.kind === 'parapet' ? PARAPET_HEIGHT : heights.ceiling, baseOffset: 0, role: 'exterior' };
    put(null, wall);
    for (const part of run.parts) {
      const host = part.kind === 'opening' ? hosted.get(part.id) : undefined;
      if (!host) continue;
      const from = run.axis === 'x' ? part.box.x0 : part.box.y0, to = run.axis === 'x' ? part.box.x1 : part.box.y1, middle = (from + to) / 2;
      if (middle < segment.from || middle >= segment.to) continue;
      const place = { parentId: wall.id, offset: middle - segment.from, width: to - from, depth: Math.min(500, thick) };
      if (host.kind === 'window') { put(part.id, { id: newId(), kind: 'window', ...place, height: heights.window, sill: heights.windowSill, subtype: 'sliding' }); continue; }
      const { kind, hinge, swing, label } = host.part, start = run.axis === 'x' ? 'left' : 'up';
      // Walls are made left to right and top to bottom, so "left" of the wall is down for a lying wall and left for an upright one.
      const door: Door = { id: newId(), kind: 'door', ...(label ? { name: label } : {}), ...place, height: heights.door, subtype: kind === 'double' ? 'double-swing' : kind, hinge: hinge === null || hinge === start ? 'left' : 'right', swing: swing === (run.axis === 'x' ? 'down' : 'left') ? 'left' : 'right' };
      put(part.id, door);
      if ((kind === 'swing' && !hinge) || ((kind === 'swing' || kind === 'double') && !swing)) notes.guessed.push({ id: part.id, box: part.box, text: `Door ${label || part.id}: the drawing does not say which way it opens.` });
    }
  }

  for (const part of draft.columns) {
    const width = boxWidth(part.box), depth = boxHeight(part.box);
    if (Math.min(width, depth) < 50 || Math.max(width, depth) > 5000) { leave(part, `Column ${part.id} is ${Math.round(width)} × ${Math.round(depth)} mm. The app takes 50 to 5000 mm.`); continue; }
    put(part.id, { id: newId(), kind: 'column', ...boxCenter(part.box), rotation: 0, width, depth, height: heights.ceiling, shape: 'rect' });
  }
  for (const part of draft.beams) {
    const lying = boxWidth(part.box) >= boxHeight(part.box), c = boxCenter(part.box), width = thickness(part);
    if (width < 50 || width > 3000) { leave(part, `Beam ${part.id} is ${Math.round(width)} mm wide. The app takes 50 to 3000 mm.`); continue; }
    put(part.id, { id: newId(), kind: 'beam', start: lying ? { x: part.box.x0, y: c.y } : { x: c.x, y: part.box.y0 }, end: lying ? { x: part.box.x1, y: c.y } : { x: c.x, y: part.box.y1 }, width, depth: BEAM_DEFAULT.depth, bottomElevation: Math.max(0, heights.ceiling - BEAM_DEFAULT.depth) });
  }

  // Furniture, stairs and voids.
  let count = 0;
  const tag = () => `IM-${++count}`;
  for (const item of draft.furniture) {
    if (Math.min(item.width, item.depth) < 10 || Math.max(item.width, item.depth) > 30_000) { notes.leftOut.push({ id: item.id, text: `${item.name} is ${Math.round(item.width)} × ${Math.round(item.depth)} mm, which the app cannot hold.` }); continue; }
    const result = furnish(item, newId, tag, options);
    for (const element of result.elements) put(item.id, element);
    if (result.guessed) notes.guessed.push(result.guessed);
    if (result.changed) notes.changed.push(result.changed);
    if (result.assumed) notes.assumed.push(result.assumed);
  }
  for (const [mark, list] of [['stairs', draft.stairs], ['void', draft.voids]] as const) for (const part of list) {
    const c = boxCenter(part.box), furniture: Furniture = { id: newId(), kind: 'furniture', name: mark === 'stairs' ? 'Stairs' : 'Void', product: 'floor-mark', tag: tag(), ...c, rotation: 0, width: boxWidth(part.box), depth: boxHeight(part.box), height: 10, elevation: 0, params: { mark, treads: 'treads' in part ? (part as { treads: number }).treads : 0 } };
    put(part.id, furniture);
  }

  const joins = graph.joins.map(([a, b, thickness]): RoomJoin => thickness === undefined ? [node(a), node(b)] : [node(a), node(b), thickness]);
  let home: HomeData = { level: { height: heights.ceiling, slabThickness: LEVEL_DEFAULT.slabThickness }, nodes, elements, roomMeta: {}, ...(joins.length ? { joins } : {}) };

  // Rooms: one closed space can hold several named areas.
  const rooms = detectRooms(home), found = new Map<string, string[]>();
  for (const area of draft.rooms) {
    const main = area.boxes.reduce((a, b) => boxWidth(b) * boxHeight(b) > boxWidth(a) * boxHeight(a) ? b : a), room = roomAt(rooms, boxCenter(main));
    if (!room) { notes.leftOut.push({ box: main, text: `${area.name}: no walls close this space, so it is not a room in the app.` }); continue; }
    found.set(room.key, [...(found.get(room.key) ?? []), area.name]);
  }
  for (const [key, list] of found) {
    const name = [...new Set(list)].join(' / ');
    if (name.length > 80) notes.changed.push({ text: `One space has ${list.length} names, which is too long. It is shortened: ${name.slice(0, 80)}` });
    // A living room that is open to a kitchen is not tiled just because "kitchen" is in its name.
    const dry = list.length > 1 && list.some(part => defaultFloor(part) !== 'tile');
    home.roomMeta[key] = { name: name.slice(0, 80).trim(), ...(dry ? { floor: 'wood' as const } : {}) };
  }
  // A wall with a room on both sides is an interior wall.
  const roles = Object.fromEntries(Object.values(elements).flatMap(e => {
    if (e.kind !== 'wall') return [];
    const both = [1, -1].every(side => roomAt(rooms, fromWallLocal(home, e, wallLength(home, e) / 2, side * (e.thickness / 2 + 50))));
    return both ? [[e.id, { ...e, role: 'interior' as const }]] : [];
  }));
  home = { ...home, elements: { ...elements, ...roles } };

  const has = (...kinds: HomeElement['kind'][]) => Object.values(home.elements).some(e => kinds.includes(e.kind));
  notes.assumed.push({ text: `Ceiling height ${heights.ceiling} mm` });
  if (has('door')) notes.assumed.push({ text: `Door and opening height ${heights.door} mm` });
  if (has('window')) notes.assumed.push({ text: `Windows start ${heights.windowSill} mm above the floor and are ${heights.window} mm high, sliding` });
  if (has('beam')) notes.assumed.push({ text: `Beams are ${BEAM_DEFAULT.depth} mm deep` });
  if (draft.parapets.length) notes.assumed.push({ text: `Parapets are ${PARAPET_HEIGHT} mm high` });
  if (has('furniture')) notes.assumed.push({ text: 'Furniture heights are typical sizes' });
  const shapes = Object.values(home.elements).filter(e => e.kind === 'furniture' && e.product === 'shape').length;
  if (shapes) notes.assumed.push({ text: `${shapes} items have no model yet, so they are named boxes of the right size` });
  for (const area of draft.unmeasured) notes.leftOut.push({ box: area.box, text: `${area.label}: not measured on site, so it is not built.` });
  return { home, made, notes };
}
