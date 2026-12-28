/** Recognises blocks of the 360 furniture library by name, by size, and by the pattern of their lines. Pure. */
import type { Vec } from '../model.ts';
import { rectOf, type Rect } from './drawing.ts';
import { LIBRARY } from './furniture-library.ts';

export type LibraryItem = { item: string; name: string; group: string; width: number; depth: number; marks: string };
export const LIBRARY_ITEMS: LibraryItem[] = LIBRARY.map(([item, name, group, width, depth, marks]) => ({ item, name, group, width, depth, marks }));
const GRID = 8;

/** Which cells of an 8 × 8 grid the lines pass through, front (y up in the block) last. 64 cells as 16 hex digits. */
export function marksOf(lines: { points: Vec[]; closed: boolean }[], frame: Rect): string {
  const cells = new Uint8Array(GRID * GRID), w = frame[2] - frame[0] || 1, h = frame[3] - frame[1] || 1;
  const cell = (v: number) => Math.min(GRID - 1, Math.max(0, Math.floor(v * GRID)));
  for (const { points, closed } of lines) for (let i = 1; i < points.length + (closed ? 1 : 0); i++) {
    const a = points[i - 1], b = points[i % points.length], steps = Math.max(1, Math.ceil(Math.max(Math.abs(b.x - a.x) / w, Math.abs(b.y - a.y) / h) * GRID * 6));
    for (let s = 0; s <= steps; s++) cells[cell((a.y + (b.y - a.y) * s / steps - frame[1]) / h) * GRID + cell((a.x + (b.x - a.x) * s / steps - frame[0]) / w)] = 1;
  }
  let hex = '';
  for (let i = 0; i < cells.length; i += 4) hex += (cells[i] * 8 + cells[i + 1] * 4 + cells[i + 2] * 2 + cells[i + 3]).toString(16);
  return hex;
}
const bits = (hex: string) => [...hex].flatMap(c => { const v = parseInt(c, 16); return [v >> 3 & 1, v >> 2 & 1, v >> 1 & 1, v & 1]; });
/** 1 when both patterns are the same, 0 when they share nothing. */
export function likeness(a: string, b: string): number {
  const x = bits(a), y = bits(b); let both = 0, any = 0;
  for (let i = 0; i < x.length; i++) { both += x[i] & y[i]; any += x[i] | y[i]; }
  return any ? both / any : 1;
}
/** Block name to library item: F-BED-QUEEN is bed_queen. */
export const itemOfBlock = (name: string) => LIBRARY_ITEMS.find(entry => `F-${entry.item.replaceAll('_', '-')}`.toUpperCase() === name.toUpperCase());

/** Turns by 0, 90, 180 or 270 degrees, then a mirror first if needed: from the plan back to the block's own frame. */
export function toBlockFrame(points: Vec[], angle: number, mirror: boolean): Vec[] {
  const t = -angle * Math.PI / 180, cos = Math.round(Math.cos(t)), sin = Math.round(Math.sin(t));
  return points.map(p => { const x = p.x * cos - p.y * sin, y = p.x * sin + p.y * cos; return { x: mirror ? -x : x, y }; });
}
export type Pose = { angle: 0 | 90 | 180 | 270; mirror: boolean; score: number };
/** Every way the item can lie so that its size fits, best pattern first. */
export function posesOf(entry: LibraryItem, lines: { points: Vec[]; closed: boolean }[], tolerance: number, scale: number): Pose[] {
  const r = rectOf(lines.flatMap(l => l.points)), w = r[2] - r[0], h = r[3] - r[1], poses: Pose[] = [];
  for (const angle of [0, 90, 180, 270] as const) {
    const [a, b] = angle % 180 ? [h, w] : [w, h];
    if (Math.abs(a - entry.width * scale) > tolerance || Math.abs(b - entry.depth * scale) > tolerance) continue;
    for (const mirror of [false, true]) {
      const local = lines.map(l => ({ ...l, points: toBlockFrame(l.points, angle, mirror) }));
      poses.push({ angle, mirror, score: likeness(marksOf(local, rectOf(local.flatMap(l => l.points))), entry.marks) });
    }
  }
  return poses.sort((a, b) => b.score - a.score || Number(a.mirror) - Number(b.mirror));
}
