/**
 * Recognises a floor plan in a layered drawing. The caller gives real sizes (mm, y up) and the use of each layer.
 * Every recognised part keeps its drawn size; anything unclear is reported. Pure.
 */
import type { Vec } from '../model.ts';
import { apply, inside, mapDrawing, rectOf, touches, type Drawing, type Ink, type Matrix, type Rect } from './drawing.ts';
import type { Role, Roles } from './layer-roles.ts';
import { areLoose, looseWalls, type LooseWalls } from './loose-walls.ts';
import { readDoors } from './read-doors.ts';
import { gapsAndGlass } from './wall-gaps.ts';
import { namesRoom, roomLabels } from './room-names.ts';
import { readFurniture } from './read-furniture.ts';
import { closedOutlines, clusters, linePairs, solidBoxes, straightLines, unionAll } from './outlines.ts';
import { ImportError, type Box, type DraftPart, type Note, type PlanDraft } from './plan-draft.ts';

/** Parts of one plan touch each other within this distance. With loose lines, doors and windows are often not known, so the gaps are wider. */
const TOUCH = 30, LOOSE_TOUCH = 1500;
const area = (r: Rect) => (r[2] - r[0]) * (r[3] - r[1]);
const middle = (r: Rect): Vec => ({ x: (r[0] + r[2]) / 2, y: (r[1] + r[3]) / 2 });
const isSize = (text: string) => /^\s*(x\s*)?\d/i.test(text);

/** Turns the plan so that its walls are level and its room names can be read. */
function straighten(drawing: Drawing, roles: Roles): { drawing: Drawing; angle: number } {
  const turns: { t: number; length: number }[] = [], bins = new Array<number>(90).fill(0), wrap = (t: number) => ((t + 45) % 90 + 90) % 90 - 45;
  for (const ink of drawing.inks) if (roles[ink.layer] === 'wall' && !ink.curve) for (let i = 1; i < ink.points.length + (ink.closed ? 1 : 0); i++) {
    const a = ink.points[i - 1], b = ink.points[i % ink.points.length], length = Math.hypot(b.x - a.x, b.y - a.y), t = wrap(Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI);
    turns.push({ t, length }); bins[(Math.round(t) + 90) % 90] += length;
  }
  // The most common direction first, then the mean of the lines close to it: slanted lines must not turn a level plan.
  const most = bins.indexOf(Math.max(...bins)), near = turns.filter(({ t }) => Math.abs(wrap(t - most)) <= 1), total = near.reduce((sum, n) => sum + n.length, 0);
  const lean = total ? wrap(most + near.reduce((sum, n) => sum + wrap(n.t - most) * n.length, 0) / total) : 0, small = Math.abs(lean) < 0.02 ? 0 : lean;
  const names = drawing.labels.filter(l => roles[l.layer] === 'room' && !isSize(l.text)), votes = [0, 0, 0, 0];
  for (const label of names) votes[((Math.round((label.angle - small) / 90) % 4) + 4) % 4]++;
  const angle = small + votes.indexOf(Math.max(...votes)) * 90;
  if (!angle) return { drawing, angle: 0 };
  const t = -angle * Math.PI / 180;
  return { drawing: mapDrawing(drawing, [Math.cos(t), Math.sin(t), -Math.sin(t), Math.cos(t), 0, 0]), angle };
}

export type LayerSource = { drawing: Drawing; roles: Roles; name: string; /** PDF page the drawing comes from, and mm for one point. */ page?: { index: number; scale: number } };

export function readLayers(source: LayerSource): PlanDraft {
  const { drawing, angle } = straighten(source.drawing, source.roles), notes: { guessed: Note[]; leftOut: Note[] } = { guessed: [], leftOut: [] };
  const of = (...roles: Role[]) => drawing.inks.filter(ink => roles.includes(source.roles[ink.layer])), said = (role: Role) => drawing.labels.filter(l => source.roles[l.layer] === role);

  const solids = (role: Role) => { const { loops, open } = closedOutlines(of(role)); return { ...solidBoxes(loops), open }; };
  /** Closed outlines are read as they are. Only when many lines do not close, two loose faces are taken as one wall. */
  const faces = (role: Role) => { const read = solids(role); if (!areLoose(of(role), read.open, read.boxes)) return { ...read, loose: null }; const loose = looseWalls(of(role)); return loose.boxes.length ? { boxes: loose.boxes, odd: loose.odd, open: [] as Ink[], loose } : { ...read, loose: null }; };
  const walls = faces('wall'), columns = solids('column'), parapets = faces('parapet'), touch = walls.loose ? LOOSE_TOUCH : TOUCH;
  if (!walls.boxes.length) throw new ImportError(of('wall').length ? 'The lines on the wall layer do not form closed outlines or pairs of faces, so no walls could be read.' : 'No walls were found on the chosen layers.');
  const closedBoxes = (inks: Ink[]) => inks.filter(i => i.closed && !i.curve).map(i => rectOf(i.points));
  const once = (rects: Rect[]) => rects.filter((r, i) => !rects.slice(0, i).some(o => o.every((v, k) => Math.abs(v - r[k]) <= 3)));
  const glass = of('window'), frames = once(closedBoxes(glass));
  const windows = [...frames, ...linePairs(glass.filter(i => !frames.some(f => { const r = rectOf(i.points); return r[0] >= f[0] - 3 && r[1] >= f[1] - 3 && r[2] <= f[2] + 3 && r[3] <= f[3] + 3; })), 600)];
  const solid = [...walls.boxes, ...columns.boxes, ...parapets.boxes, ...windows];
  const doors = readDoors(of('door'), linePairs(of('open'), 600), solid, walls.loose !== null);
  // Some offices draw glass on the wall layer or even on the text layer.
  const stray = walls.loose ? [...walls.loose.left, ...straightLines(of('room').filter(i => !i.curve), 2).map((l): Rect => l.axis === 'x' ? [l.from, l.at, l.to, l.at] : [l.at, l.from, l.at, l.to])] : [];
  const extra = walls.loose ? gapsAndGlass(walls.boxes, columns.boxes, glass, stray, [...windows, ...doors.openings.map(d => d.rect)], [...parapets.boxes, ...doors.problems.map(p => p.rect)]) : { windows: [], doorways: [], guessed: [] };
  windows.push(...extra.windows);
  doors.openings.push(...extra.doorways.map(rect => ({ rect, kind: 'open' as const, hinge: null, swing: null, guessed: 'A gap between two walls, with no door drawn. It is read as an opening without a door.' })));

  // Said once the plan is known, because an id needs the final order.
  const windowNotes = () => windows.filter(keep).forEach((r, i) => { if (extra.guessed.includes(r)) notes.guessed.push({ id: `W${i + 1}`, box: toBox(r), text: `Window W${i + 1} is read from lines that cross a gap in a wall. They are not on a window layer.` }); });

  // The plan is the connected group with the most wall. Other groups outside it are a legend or details.
  type Piece = { rect: Rect; wall: number };
  const pieces: Piece[] = [...walls.boxes.map(rect => ({ rect, wall: area(rect) })), ...[...columns.boxes, ...parapets.boxes, ...windows, ...doors.openings.map(d => d.rect)].map(rect => ({ rect, wall: 0 }))];
  const groups = clusters(pieces, p => p.rect, touch).map(list => ({ rect: unionAll(list.map(p => p.rect)), wall: list.reduce((sum, p) => sum + p.wall, 0), count: list.length })).sort((a, b) => b.wall - a.wall);
  const plan = groups[0].rect, keep = (r: Rect) => touches(plan, r, TOUCH), within = (r: Rect) => inside(plan, middle(r).x, middle(r).y, 300);
  const away = groups.slice(1).filter(g => !keep(g.rect));

  const left = plan[0], bottom = plan[1], height = plan[3] - plan[1];
  const toBox = (r: Rect): Box => ({ x0: r[0] - left, y0: plan[3] - r[3], x1: r[2] - left, y1: plan[3] - r[1] }), toPlan = (p: Vec): Vec => ({ x: p.x - left, y: plan[3] - p.y });
  const parts = (letter: string, rects: Rect[]): DraftPart[] => rects.filter(keep).map((r, i) => ({ id: `${letter}${i + 1}`, box: toBox(r) }));

  if (away.length) notes.leftOut.push({ text: `${away.reduce((sum, g) => sum + g.count, 0)} shapes stand apart from the plan (such as the legend), so they are not built.` });
  for (const [what, found] of [['wall', walls], ['column', columns], ['parapet', parapets]] as const) {
    for (const r of found.odd.filter(keep)) notes.leftOut.push({ box: toBox(r), text: `A ${what} with slanted or curved sides is not built. Draw it in the app.` });
    const loose = clusters(found.open, i => rectOf(i.points), 1).map(list => unionAll(list.map(i => rectOf(i.points)))).filter(keep);
    if (loose.length) notes.leftOut.push({ box: toBox(unionAll(loose)), text: `${loose.length} loose lines on the ${what} layer do not close, so they are not built.` });
  }
  for (const [what, loose] of [['wall', walls.loose], ['parapet', parapets.loose]] as const) if (loose) {
    notes.guessed.push({ text: looseNote(what, loose) });
    if (loose.explained < 0.95) notes.leftOut.unshift({ text: `${Math.round((1 - loose.explained) * 100)}% of the straight lines on the ${what} layer are not part of a ${what} that was found. The largest error does not count them, so compare the picture.` });
    const rest = clusters(loose.left, r => r, 300).map(list => ({ rect: unionAll(list), count: list.length })).filter(g => keep(g.rect)).sort((a, b) => b.count - a.count);
    for (const { rect, count } of rest.slice(0, 12)) notes.leftOut.push({ box: toBox(rect), text: `${count} ${count === 1 ? 'line' : 'lines'} on the ${what} layer ${count === 1 ? 'has' : 'have'} no second face, so no ${what} is built from ${count === 1 ? 'it' : 'them'}.` });
    if (rest.length > 12) notes.leftOut.push({ text: `${rest.length - 12} more places on the ${what} layer have lines without a second face.` });
  }
  windowNotes();
  for (const problem of doors.problems.filter(p => keep(p.rect))) notes.leftOut.push({ box: toBox(problem.rect), text: problem.text });
  const openings = doors.openings.filter(d => keep(d.rect)).map((d, i) => ({ id: `D${i + 1}`, box: toBox(d.rect), label: '', kind: d.kind, hinge: d.hinge, swing: d.swing}));
  doors.openings.filter(d => keep(d.rect)).forEach((d, i) => { if (d.guessed) notes.guessed.push({ id: openings[i].id, box: openings[i].box, text: d.guessed }); });

  const boxesOf = (role: Role, width: number, ends: boolean) => once([...closedBoxes(of(role)), ...linePairs(of(role).filter(i => !i.closed), width, ends)]);
  const voids = boxesOf('void', 30_000, true).filter(within), unknown = boxesOf('unmeasured', 30_000, true).filter(r => touches(plan, r, 3000));
  const flights = stairFlights(of('stairs')).filter(f => within(f.rect));
  const furniture = readFurniture({ inks: of('furniture'), cases: of('builtin'), groups: drawing.groups, notes: said('note') }, solid, within);
  // A single line has no depth, so it is no piece of furniture.
  const items = furniture.items.filter(i => Math.min(i.rect[2] - i.rect[0], i.rect[3] - i.rect[1]) >= 5), strokes = furniture.items.length - items.length;
  if (strokes) notes.leftOut.push({ text: `${strokes} single ${strokes === 1 ? 'line' : 'lines'} on the furniture layers ${strokes === 1 ? 'is' : 'are'} not built.` });
  notes.guessed.push(...furniture.guessed.map(({ text, rect }) => ({ text, ...(rect ? { box: toBox(rect) } : {}) })));

  // Without a layer for room names, the names on other layers count.
  const named = said('room'), labels = named.some(l => !isSize(l.text)) ? named : drawing.labels.filter(l => !['note', 'unmeasured'].includes(source.roles[l.layer]) && namesRoom(l.text));
  const rooms = roomLabels(labels.filter(l => inside(plan, l.x, l.y)));
  const spot = (l: { x: number; y: number }): Box => toBox([l.x - 1, l.y - 1, l.x + 1, l.y + 1]);
  const shown: Rect = [plan[0] - 1500, plan[1] - 1500, plan[2] + 1500, plan[3] + 1500];
  const t = angle * Math.PI / 180, scale = source.page?.scale ?? 1, turn: Matrix = [Math.cos(t), Math.sin(t), -Math.sin(t), Math.cos(t), 0, 0], origin = apply(turn, { x: left, y: bottom });
  return {
    name: source.name, height,
    walls: parts('WL', walls.boxes), parapets: parts('P', parapets.boxes), columns: parts('C', columns.boxes), windows: parts('W', windows), beams: parts('B', boxesOf('beam', 1500, false)),
    openings,
    voids: voids.map((r, i) => ({ id: `V${i + 1}`, box: toBox(r) })), stairs: flights.map((f, i) => ({ id: `S${i + 1}`, box: toBox(f.rect), treads: f.treads })),
    rooms: rooms.map(l => ({ name: l.name, open: true, boxes: [spot(l)], ...(l.written ? { written: l.written } : {}) })),
    furniture: items.map(({ rect, outline, ...item }, i) => { const c = toPlan(middle(rect)); return { ...item, id: `F${i + 1}`, x: c.x, y: c.y, ...(outline ? { shape: outline.map(toPlan) } : {}) }; }),
    unmeasured: unknown.map(r => ({ box: toBox(r), label: said('unmeasured').filter(l => inside(r, l.x, l.y)).sort((a, b) => b.y - a.y).map(l => l.text).join(' ').slice(0, 80) || 'Unnamed area' })),
    notes,
    sketch: {
      lines: drawing.inks.filter(i => source.roles[i.layer] !== 'ignore' && touches(shown, rectOf(i.points))).map(i => (i.closed ? [...i.points, i.points[0]] : i.points).map(toPlan)),
      texts: rooms.map(l => ({ text: l.name, ...toPlan(l), height: l.height })),
    },
    ...(source.page ? { page: { index: source.page.index, pointsPerUnit: 25.4 / scale, origin: [origin.x / scale, origin.y / scale] as [number, number], ...(angle ? { angle } : {}) } } : {}),
  };
}

const looseNote = (what: string, { boxes, explained }: LooseWalls) => `The ${what} layer has loose lines, not closed outlines. ${boxes.length} pieces of ${what} are read from pairs of lines. They explain ${Math.round(explained * 100)}% of the straight lines on that layer. Compare the blue ${what}s with the drawing.`;

/** A flight is three or more equal lines at equal distances. */
function stairFlights(inks: Ink[]): { rect: Rect; treads: number }[] {
  const flights: { rect: Rect; treads: number }[] = [], rest = straightLines(inks.filter(i => i.points.length === 2)).sort((a, b) => a.at - b.at);
  while (rest.length) {
    const first = rest.shift()!, run = [first];
    for (let i = 0; i < rest.length;) {
      const line = rest[i], last = run[run.length - 1], step = line.at - last.at, before = run.length > 1 ? last.at - run[run.length - 2].at : step;
      if (line.axis === first.axis && Math.abs(line.from - first.from) <= 10 && Math.abs(line.to - first.to) <= 10 && step >= 100 && step <= 500 && Math.abs(step - before) <= before * 0.15) { run.push(line); rest.splice(i, 1); } else i++;
    }
    if (run.length < 3) continue;
    const lo = run[0].at, hi = run[run.length - 1].at;
    flights.push({ treads: run.length - 1, rect: first.axis === 'x' ? [first.from, lo, first.to, hi] : [lo, first.from, hi, first.to] });
  }
  if (!flights.length) for (const ink of inks) if (ink.closed && !ink.curve) flights.push({ rect: rectOf(ink.points), treads: 0 });
  return flights;
}
