/** What a layered PDF or a DXF file contains, before anything is recognised: strokes, texts and inserted blocks. Pure; y up. */
import type { Vec } from '../model.ts';

/** One stroke. Curves are sampled into points. A closed stroke does not repeat its first point. */
export type Ink = { layer: string; points: Vec[]; closed: boolean; curve: boolean; /** Index in `groups` of the inserted block it belongs to. */ group?: number };
/** A line of text. x and y are its middle; angle is in degrees. */
export type Label = { layer: string; text: string; x: number; y: number; height: number; angle: number };
export type Group = { name: string; layer: string; angle: number; mirror: boolean };
export type Drawing = { inks: Ink[]; labels: Label[]; groups: Group[]; layers: string[] };
/** left, bottom, right, top. */
export type Rect = [number, number, number, number];

export const MAX_INKS = 200_000, MAX_POINTS = 2_000_000;
/** An affine map as in PDF: x' = a x + c y + e, y' = b x + d y + f. */
export type Matrix = [number, number, number, number, number, number];
export const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];
export const multiply = (a: Matrix, b: Matrix): Matrix => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
export const apply = (m: Matrix, p: Vec): Vec => ({ x: m[0] * p.x + m[2] * p.y + m[4], y: m[1] * p.x + m[3] * p.y + m[5] });

export function rectOf(points: Vec[]): Rect {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const { x, y } of points) { if (x < a) a = x; if (y < b) b = y; if (x > c) c = x; if (y > d) d = y; }
  return [a, b, c, d];
}
export const union = (a: Rect, b: Rect): Rect => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
export const touches = (a: Rect, b: Rect, gap = 0) => a[0] <= b[2] + gap && b[0] <= a[2] + gap && a[1] <= b[3] + gap && b[1] <= a[3] + gap;
export const inside = (r: Rect, x: number, y: number, gap = 0) => x >= r[0] - gap && x <= r[2] + gap && y >= r[1] - gap && y <= r[3] + gap;

/** Drops repeated points and marks a stroke that returns to its start as closed. */
export function tidyInk(ink: Ink): Ink | null {
  const points = ink.points.filter((p, i, all) => i === 0 || Math.hypot(p.x - all[i - 1].x, p.y - all[i - 1].y) > 1e-9);
  if (points.length < 2 || !points.every(p => Number.isFinite(p.x) && Number.isFinite(p.y))) return null;
  const [a, b, c, d] = rectOf(points), end = points[points.length - 1], back = Math.hypot(points[0].x - end.x, points[0].y - end.y) <= Math.max(c - a, d - b) * 1e-6;
  if (back && points.length > 3) return { ...ink, points: points.slice(0, -1), closed: true };
  return { ...ink, points, closed: ink.closed && points.length > 2 };
}

export function mapDrawing(drawing: Drawing, m: Matrix): Drawing {
  const scale = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])), turn = Math.atan2(m[1], m[0]) * 180 / Math.PI;
  return {
    ...drawing,
    inks: drawing.inks.map(ink => ({ ...ink, points: ink.points.map(p => apply(m, p)) })),
    labels: drawing.labels.map(label => ({ ...label, ...apply(m, label), height: label.height * scale, angle: label.angle + turn })),
    groups: drawing.groups.map(group => ({ ...group, angle: group.angle + turn })),
  };
}
