/** Finds furniture: inserted blocks by name, loose lines by the size and pattern of library blocks, built-ins by their outline. Pure; mm, y up. */
import type { Vec } from '../model.ts';
import { inside, rectOf, touches, type Group, type Ink, type Label, type Rect } from './drawing.ts';
import { itemOfBlock, LIBRARY_ITEMS, posesOf, type LibraryItem, type Pose } from './library-match.ts';
import { clusters } from './outlines.ts';
import { cleanText, type DraftFurniture, type PlanSide } from './plan-draft.ts';

const INCH = 25.4, TOLERANCE = 3.2;
/** Plotting rounds every line, so a small block can come out this much larger or smaller (mm). Its size then comes from the library. */
const PLOTTED = 5;
/** Patterns this alike could be either way round. */
const ALIKE = 0.1;
export type FoundItem = Omit<DraftFurniture, 'id' | 'x' | 'y' | 'shape'> & { rect: Rect; outline?: Vec[] };
type Source = { inks: Ink[]; cases: Ink[]; groups: Group[]; notes: Label[] };
type Listed = { name: string; width: number; depth: number };

const FRONT: Record<number, PlanSide> = { 0: 'up', 90: 'left', 180: 'down', 270: 'right' };
const quarter = (angle: number) => ((Math.round(angle / 90) % 4) + 4) % 4 * 90;
const size = (r: Rect) => [r[2] - r[0], r[3] - r[1]];
const title = (text: string) => text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();

/** The furniture list on the sheet: "1   Closet, BED 1   63 x 24" in inches. */
function listed(notes: Label[]): Listed[] {
  return notes.flatMap(l => {
    const m = /^(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)$/i.exec(l.text);
    if (!m) return [];
    const row = notes.filter(o => o !== l && o.x < l.x && Math.abs(o.y - l.y) <= l.height * 0.6 && /[a-z]{2}/i.test(o.text)).sort((a, b) => b.x - a.x)[0];
    return row ? [{ name: row.text, width: Number(m[1]) * INCH, depth: Number(m[2]) * INCH }] : [];
  });
}
/** The side that stands against a wall is the back. */
function backOf(rect: Rect, solids: Rect[], sides: PlanSide[]): { front: PlanSide; sure: boolean } {
  const near = 450, touching = (side: PlanSide) => {
    const level = side === 'left' || side === 'right', [a, b] = level ? [rect[1], rect[3]] : [rect[0], rect[2]], at = { left: rect[0], down: rect[1], right: rect[2], up: rect[3] }[side];
    let covered = 0;
    for (const s of solids) { const [from, to, lo, hi] = level ? [s[1], s[3], s[0], s[2]] : [s[0], s[2], s[1], s[3]]; const away = Math.max(0, lo - at, at - hi); if (away < near) covered += Math.max(0, Math.min(b, to) - Math.max(a, from)) * (1 - away / near); }
    return Math.min(1, covered / (b - a));
  };
  const opposite: Record<PlanSide, PlanSide> = { left: 'right', right: 'left', up: 'down', down: 'up' }, scores = sides.map(side => ({ side, score: touching(side) })).sort((a, b) => b.score - a.score);
  return { front: opposite[scores[0].side], sure: scores[0].score > 0.3 && scores[0].score - (scores[1]?.score ?? 0) > 0.05 };
}

export function readFurniture(source: Source, solids: Rect[], keep: (rect: Rect) => boolean): { items: FoundItem[]; guessed: { text: string; rect?: Rect }[] } {
  const items: FoundItem[] = [], guessed: { text: string; rect?: Rect }[] = [], list = listed(source.notes);
  const unsure = { plain: 0, front: 0 };

  // Blocks keep their name, so nothing is guessed.
  const loose: Ink[] = [], blocks = new Map<number, Ink[]>();
  for (const ink of source.inks) if (ink.group === undefined) loose.push(ink); else blocks.set(ink.group, [...(blocks.get(ink.group) ?? []), ink]);
  for (const [index, inks] of blocks) {
    const group = source.groups[index], rect = rectOf(inks.flatMap(i => i.points)), entry = itemOfBlock(group.name), angle = quarter(group.angle), [w, h] = size(rect);
    if (!keep(rect)) continue;
    const [width, depth] = angle % 180 ? [h, w] : [w, h], name = entry?.name ?? (title(cleanText(group.name.replace(/^F-/i, '').replace(/[-_]+/g, ' '))) || 'Item');
    if (Math.abs(((group.angle - angle + 540) % 360) - 180) > 0.5) guessed.push({ rect, text: `${name} is turned by ${Math.round(((group.angle % 360) + 360) % 360)}°. It is placed straight, in the space it covers.` });
    items.push({ item: entry?.item ?? null, builtIn: false, name, front: FRONT[angle], mirror: group.mirror, rect, ...exact(entry, width, depth) });
  }

  for (const layer of new Set(loose.map(i => i.layer))) {
    const inks = loose.filter(i => i.layer === layer), { groups, rest } = libraryRuns(inks);
    for (const { lines, entry: first } of groups) {
      const rect = rectOf(lines.flatMap(l => l.points));
      if (!keep(rect)) continue;
      const plain = lines.length === 1 && lines[0].points.length === 4, poses = posesOf(first, lines, PLOTTED, INCH), wall = backOf(rect, solids, ['up', 'down', 'left', 'right'].filter(side => poses.some(p => FRONT[p.angle] === opposite(side as PlanSide))) as PlanSide[]);
      // The pattern shows where the front is. When it looks the same both ways, the wall behind decides.
      const equal: Pose[] = plain ? poses : poses.filter(p => p.score >= poses[0].score - ALIKE), pose = equal.find(p => FRONT[p.angle] === wall.front && !p.mirror) ?? equal.find(p => FRONT[p.angle] === wall.front) ?? equal[0];
      if (plain) unsure.plain++;
      items.push({ item: first.item, builtIn: false, name: first.name, front: FRONT[pose.angle], mirror: pose.mirror && !plain, rect, width: first.width * INCH, depth: first.depth * INCH });
    }
    for (const cluster of clusters(rest, i => rectOf(i.points), 2)) {
      const rect = rectOf(cluster.flatMap(i => i.points)), [w, h] = size(rect);
      if (!keep(rect) || Math.max(w, h) < 50) continue;
      const { front } = backOf(rect, solids, longSides(rect)), [width, depth] = front === 'left' || front === 'right' ? [h, w] : [w, h], known = nameBySize(list, width, depth);
      guessed.push({ rect, text: `${known ?? 'An item'} (${Math.round(width)} × ${Math.round(depth)} mm) is not a block of the furniture library, so it is a plain shape.` });
      items.push({ item: null, builtIn: false, name: known ?? 'Item', front, mirror: false, rect, width, depth });
    }
  }

  const seen: Rect[] = [];
  for (const ink of source.cases) {
    if (!ink.closed) continue;
    const rect = rectOf(ink.points), [w, h] = size(rect);
    if (!keep(rect) || seen.some(r => r.every((v, i) => Math.abs(v - rect[i]) <= TOLERANCE))) continue;
    seen.push(rect);
    // For a nearly square unit the furniture list says which side is its width.
    const sides = longSides(rect), square = sides.length === 4, upright = square && !!nameBySize(list, h, w), level = square && !!nameBySize(list, w, h);
    const { front, sure } = backOf(rect, solids, upright === level ? sides : upright ? ['left', 'right'] : ['up', 'down']), [width, depth] = front === 'left' || front === 'right' ? [h, w] : [w, h];
    const written = source.notes.filter(l => inside(rect, l.x, l.y) && /[a-z]{2}/i.test(l.text)).sort((a, b) => b.y - a.y).map(l => l.text).join(' ');
    if (!sure) unsure.front++;
    const known = nameBySize(list, width, depth, written);
    items.push({ item: null, builtIn: true, name: known ?? (title(cleanText(written)) || 'Built-in'), front, mirror: false, rect, width, depth, ...(ink.points.length > 4 ? { outline: ink.points } : {}) });
  }
  if (unsure.plain) guessed.push({ text: `${unsure.plain} pieces of furniture are drawn as plain boxes. Their names come from their size, and their fronts from the wall behind them.` });
  if (unsure.front) guessed.push({ text: `${unsure.front} built-in units do not stand clearly against one wall. Check which side their front is on.` });
  return { items, guessed };
}
const opposite = (side: PlanSide): PlanSide => ({ left: 'right', right: 'left', up: 'down', down: 'up' } as const)[side];
const longSides = (r: Rect): PlanSide[] => { const [w, h] = size(r); return w > h * 1.2 ? ['up', 'down'] : h > w * 1.2 ? ['left', 'right'] : ['up', 'down', 'left', 'right']; };
/** The library's own size when the drawing agrees with it, so that every kind of file gives the same home. */
const exact = (entry: LibraryItem | undefined, width: number, depth: number) => entry && Math.abs(entry.width * INCH - width) <= TOLERANCE && Math.abs(entry.depth * INCH - depth) <= TOLERANCE ? { width: entry.width * INCH, depth: entry.depth * INCH } : { width, depth };
function nameBySize(list: Listed[], width: number, depth: number, written = ''): string | null {
  const off = (l: Listed) => Math.max(Math.abs(l.width - width), Math.abs(l.depth - depth)), fits = list.filter(l => off(l) <= 0.65 * INCH).sort((a, b) => off(a) - off(b));
  const word = written.toLowerCase(), match = word ? fits.find(l => l.name.toLowerCase().includes(word)) : fits[0];
  // "Closet, BED 1" names the item and its room; only the item is needed.
  return match ? cleanText(match.name.replace(/,\s*[A-Z][A-Z0-9 .\-]*( side)?$/, '')) : null;
}

/**
 * A plotted drawing has no blocks, but each block's lines still follow each other. This cuts the lines into runs that
 * have the size of a library block, using as few runs and as few left-over lines as possible.
 */
function libraryRuns(inks: Ink[]): { groups: { lines: Ink[]; entry: LibraryItem }[]; rest: Ink[] } {
  const n = inks.length, rects = inks.map(i => rectOf(i.points)), LONGEST = 260, RUN = 0.05, cost = new Float64Array(n + 1), step: ({ from: number; entry?: LibraryItem })[] = [{ from: 0 }];
  const largest = Math.max(...LIBRARY_ITEMS.map(e => Math.max(e.width, e.depth))) * INCH + PLOTTED;
  for (let end = 1; end <= n; end++) {
    cost[end] = cost[end - 1] + 3; step[end] = { from: end - 1 };
    let r: Rect = [Infinity, Infinity, -Infinity, -Infinity];
    for (let from = end - 1; from >= 0 && end - from <= LONGEST; from--) {
      const next = rects[from];
      r = [Math.min(r[0], next[0]), Math.min(r[1], next[1]), Math.max(r[2], next[2]), Math.max(r[3], next[3])];
      const [w, h] = size(r);
      if (Math.max(w, h) > largest) break;
      if (cost[from] + RUN >= cost[end]) continue;
      const near = (a: number, b: number) => Math.abs(a - b) <= PLOTTED, plain = end - from === 1 && inks[from].points.length === 4;
      for (const entry of LIBRARY_ITEMS) {
        const a = entry.width * INCH, b = entry.depth * INCH;
        if (!(near(w, a) && near(h, b)) && !(near(w, b) && near(h, a))) continue;
        const score = plain ? 0.9 : posesOf(entry, inks.slice(from, end), PLOTTED, INCH)[0]?.score ?? 0;
        if (!plain && score < 0.5) continue;
        const total = cost[from] + RUN + (1 - score) * 3;
        if (total < cost[end] - 1e-9) { cost[end] = total; step[end] = { from, entry }; }
      }
    }
  }
  const groups: { lines: Ink[]; entry: LibraryItem }[] = [], rest: Ink[] = [];
  for (let end = n; end > 0; end = step[end].from) { const { from, entry } = step[end]; if (entry) groups.unshift({ lines: inks.slice(from, end), entry }); else rest.unshift(...inks.slice(from, end)); }
  // Small parts of an item already found are not items themselves.
  return { groups, rest: rest.filter(i => !groups.some(g => { const a = rectOf(g.lines.flatMap(l => l.points)), b = rectOf(i.points); return touches(a, b, -TOLERANCE) && b[0] >= a[0] - TOLERANCE && b[1] >= a[1] - TOLERANCE && b[2] <= a[2] + TOLERANCE && b[3] <= a[3] + TOLERANCE; })) };
}
