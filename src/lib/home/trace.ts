/**
 * A picture (scan, photo, PDF page or CAD drawing) placed behind the plan for tracing. Pure.
 * Picture points are in pixels from its top left corner. `mm` is the real size of one pixel.
 */
import type { Vec } from './model.ts';

/** left, top, right, bottom, in pixels. */
export type Crop = [number, number, number, number];
/** How the size was set: from two points, from the scale list, from the sizes written in the drawing, or given in the file. */
export type ScaleSource = 'points' | 'list' | 'written' | 'file';
export type TracePlace = {
  /** Place of the top left corner of the picture in the plan. */
  x: number; y: number; rotation: number; mm: number;
  /** Null until the user or the file has given the real size. */
  scale: ScaleSource | null;
  /** Last check of a second distance, in mm. */
  check?: { drawn: number; real: number };
  crop: Crop; fade: number; locked: boolean; hidden: boolean;
};
export type TraceSnapKind = 'trace-corner' | 'trace-centre' | 'trace-line';
export type TraceSnap = { point: Vec; kind: TraceSnapKind };

/** The largest difference between a drawn and a real distance that is still good: 1/2 inch. */
export const TRACE_TOLERANCE_MM = 12.7;
export const MAX_PICTURE_PIXELS = 100_000_000, MAX_PICTURE_SIDE = 5000, MAX_TRACE_LINES = 100_000;
/** Walls are looked for between two faces this far apart. */
const THIN = 50, THICK = 500;
/** A wall line runs on past its faces by this much, through a column or a crossing wall. */
const BEYOND = 650;
const FIRST_WIDTH_MM = 12_000;

export function newPlace(width: number, height: number, known?: { mm: number; scale: ScaleSource }): TracePlace {
  return { x: 0, y: 0, rotation: 0, mm: known?.mm ?? FIRST_WIDTH_MM / width, scale: known?.scale ?? null, crop: [0, 0, width, height], fade: 0.85, locked: false, hidden: false };
}

export function toPlan(place: TracePlace, p: Vec): Vec {
  const t = place.rotation * Math.PI / 180, x = p.x * place.mm, y = p.y * place.mm;
  return { x: place.x + x * Math.cos(t) - y * Math.sin(t), y: place.y + x * Math.sin(t) + y * Math.cos(t) };
}
export function toPicture(place: TracePlace, p: Vec): Vec {
  const t = place.rotation * Math.PI / 180, x = p.x - place.x, y = p.y - place.y;
  return { x: (x * Math.cos(t) + y * Math.sin(t)) / place.mm, y: (y * Math.cos(t) - x * Math.sin(t)) / place.mm };
}
/** Moves the picture so that one of its points stands at `at`. */
const pin = (place: TracePlace, p: Vec, at: Vec): TracePlace => { const now = toPlan(place, p); return { ...place, x: place.x + at.x - now.x, y: place.y + at.y - now.y }; };
/** An angle from -180 (not included) to 180. */
export const turnOf = (degrees: number) => { const t = ((degrees % 360) + 360) % 360; return t > 180 ? t - 360 : t; };

/** Sets the size from two picture points and the real distance between them. The first point stays in place. */
export function scalePlace(place: TracePlace, a: Vec, b: Vec, real: number): TracePlace {
  const pixels = Math.hypot(b.x - a.x, b.y - a.y);
  return pixels > 0 && real > 0 ? withScale(place, real / pixels, 'points', a) : place;
}
export function withScale(place: TracePlace, mm: number, scale: ScaleSource, keep: Vec = { x: place.crop[0], y: place.crop[1] }): TracePlace {
  return pin({ ...place, mm, scale, check: undefined }, keep, toPlan(place, keep));
}
export function rotatePlace(place: TracePlace, degrees: number, about: Vec = { x: (place.crop[0] + place.crop[2]) / 2, y: (place.crop[1] + place.crop[3]) / 2 }): TracePlace {
  return pin({ ...place, rotation: turnOf(place.rotation + degrees) }, about, toPlan(place, about));
}
/** Turns the picture by less than 45 degrees, so that the line between two picture points is level or upright. */
export function straighten(place: TracePlace, a: Vec, b: Vec): TracePlace {
  if (Math.hypot(b.x - a.x, b.y - a.y) < 1) return place;
  const angle = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI + place.rotation;
  return rotatePlace(place, Math.round(angle / 90) * 90 - angle, a);
}
export const traceDistance = (place: TracePlace, a: Vec, b: Vec) => Math.hypot(b.x - a.x, b.y - a.y) * place.mm;
export const traceCorners = (place: TracePlace): Vec[] => { const [l, t, r, b] = place.crop; return [[l, t], [r, t], [r, b], [l, b]].map(([x, y]) => toPlan(place, { x, y })); };

const isNumber = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
/** Checks a place read from the browser. Returns null when anything is wrong. */
export function validPlace(raw: unknown, width: number, height: number): TracePlace | null {
  if (raw === null || typeof raw !== 'object') return null;
  const { x, y, rotation, mm, scale, check, crop, fade, locked, hidden } = raw as Record<string, unknown>;
  if (!isNumber(x, -1e7, 1e7) || !isNumber(y, -1e7, 1e7) || !isNumber(rotation, -180, 180) || !isNumber(mm, 1e-4, 1e5) || !isNumber(fade, 0.05, 1) || typeof locked !== 'boolean' || typeof hidden !== 'boolean') return null;
  if (scale !== null && scale !== 'points' && scale !== 'list' && scale !== 'written' && scale !== 'file') return null;
  if (!Array.isArray(crop) || crop.length !== 4 || !isNumber(crop[0], 0, width) || !isNumber(crop[1], 0, height) || !isNumber(crop[2], crop[0] + 1, width) || !isNumber(crop[3], crop[1] + 1, height)) return null;
  const pair = check as { drawn?: unknown; real?: unknown } | undefined;
  if (pair !== undefined && (pair === null || !isNumber(pair.drawn, 0, 1e8) || !isNumber(pair.real, 0, 1e8))) return null;
  return { x, y, rotation, mm, scale, ...(pair ? { check: { drawn: pair.drawn as number, real: pair.real as number } } : {}), crop: [...crop] as Crop, fade, locked, hidden };
}

// ---------- finding lines ----------
type Line = { x: number; y: number; dx: number; dy: number; length: number };
type Middle = { x: number; y: number; dx: number; dy: number; spacing: number; from: number; to: number };

/** Lines within `reach` pixels of a point. Lines are stored as x1, y1, x2, y2. */
function linesNear(lines: Float32Array, q: Vec, reach: number, shortest = 0): Line[] {
  const found: Line[] = [];
  for (let i = 0; i + 3 < lines.length; i += 4) {
    const x1 = lines[i], y1 = lines[i + 1], x2 = lines[i + 2], y2 = lines[i + 3];
    if (Math.min(x1, x2) > q.x + reach || Math.max(x1, x2) < q.x - reach || Math.min(y1, y2) > q.y + reach || Math.max(y1, y2) < q.y - reach) continue;
    const length = Math.hypot(x2 - x1, y2 - y1);
    if (length > 1e-6 && length >= shortest) found.push({ x: x1, y: y1, dx: (x2 - x1) / length, dy: (y2 - y1) / length, length });
  }
  return found;
}
const along = (l: { x: number; y: number; dx: number; dy: number }, p: Vec) => (p.x - l.x) * l.dx + (p.y - l.y) * l.dy;
const across = (l: { x: number; y: number; dx: number; dy: number }, p: Vec) => (p.y - l.y) * l.dx - (p.x - l.x) * l.dy;

/** The middle lines of walls at a point: two parallel faces with the point between them, or almost. Narrowest first. */
function middlesAt(lines: Float32Array, place: TracePlace, q: Vec, tolerance: number): Middle[] {
  const thin = THIN / place.mm, thick = THICK / place.mm, reach = tolerance / place.mm, near = linesNear(lines, q, BEYOND / place.mm + reach, thin)
    .map(line => ({ line, d: across(line, q) })).filter(l => Math.abs(l.d) <= thick + reach).sort((a, b) => Math.abs(a.d) - Math.abs(b.d)).slice(0, 160);
  const found: Middle[] = [];
  for (let i = 0; i < near.length; i++) for (let j = i + 1; j < near.length; j++) {
    const a = near[i].line, b = near[j].line;
    if (Math.abs(a.dx * b.dy - a.dy * b.dx) > 0.004) continue;
    const start = along(a, b), end = along(a, { x: b.x + b.dx * b.length, y: b.y + b.dy * b.length }), low = Math.min(start, end), high = Math.max(start, end);
    // The two faces stand beside each other for a part of their length.
    if (Math.min(a.length, high) - Math.max(0, low) < thin / 2) continue;
    const here = along(a, q), gap = across(a, { x: b.x + b.dx * Math.max(0, Math.min(b.length, along(b, q))), y: b.y + b.dy * Math.max(0, Math.min(b.length, along(b, q))) }), spacing = Math.abs(gap);
    if (spacing < thin || spacing > thick || Math.abs(across(a, q) - gap / 2) > spacing / 2 + reach) continue;
    const slack = BEYOND / place.mm;
    if (here < -slack || here > a.length + slack || here < low - slack || here > high + slack) continue;
    found.push({ x: a.x - a.dy * gap / 2, y: a.y + a.dx * gap / 2, dx: a.dx, dy: a.dy, spacing, from: Math.min(0, low), to: Math.max(a.length, high) });
  }
  return found.sort((a, b) => a.spacing - b.spacing);
}

/**
 * Finds a place in the drawing near a plan point. With `centre` (the wall tool) it is the middle of a wall or the
 * corner of two walls, because the app keeps walls by their middle line. Without it, it is a corner or a line.
 */
export function traceSnap(lines: Float32Array, place: TracePlace, p: Vec, tolerance: number, centre: boolean): TraceSnap | null {
  if (!lines.length || place.hidden) return null;
  const q = toPicture(place, p), reach = tolerance / place.mm, [l, t, r, b] = place.crop;
  if (q.x < l - reach || q.x > r + reach || q.y < t - reach || q.y > b + reach) return null;
  if (centre) {
    const middles = middlesAt(lines, place, q, tolerance), first = middles[0];
    if (first) {
      const second = middles.find(m => Math.abs(m.dx * first.dy - m.dy * first.dx) > 0.2);
      if (second) {
        const turn = first.dx * second.dy - first.dy * second.dx, k = ((second.x - first.x) * second.dy - (second.y - first.y) * second.dx) / turn;
        return { point: toPlan(place, { x: first.x + first.dx * k, y: first.y + first.dy * k }), kind: 'trace-corner' };
      }
      const here = along(first, q), end = [first.from, first.to].find(e => Math.abs(e - here) <= reach), at = end ?? here;
      return { point: toPlan(place, { x: first.x + first.dx * at, y: first.y + first.dy * at }), kind: end === undefined ? 'trace-centre' : 'trace-corner' };
    }
  }
  let corner: Vec | null = null, best: Vec | null = null, cornerDistance = reach, distance = reach;
  for (const line of linesNear(lines, q, reach)) {
    for (const s of [0, line.length]) { const x = line.x + line.dx * s, y = line.y + line.dy * s, d = Math.hypot(x - q.x, y - q.y); if (d <= cornerDistance) { cornerDistance = d; corner = { x, y }; } }
    const s = Math.max(0, Math.min(line.length, along(line, q))), x = line.x + line.dx * s, y = line.y + line.dy * s, d = Math.hypot(x - q.x, y - q.y);
    if (d <= distance) { distance = d; best = { x, y }; }
  }
  return corner ? { point: toPlan(place, corner), kind: 'trace-corner' } : best && { point: toPlan(place, best), kind: 'trace-line' };
}

/** Thickness of the wall drawn between two plan points, measured between its faces in the drawing. Null when there are none. */
export function traceThickness(lines: Float32Array, place: TracePlace, a: Vec, b: Vec): number | null {
  if (!lines.length || place.hidden || !place.scale) return null;
  const from = toPicture(place, a), to = toPicture(place, b), length = Math.hypot(to.x - from.x, to.y - from.y);
  if (length < 1e-6) return null;
  const dx = (to.x - from.x) / length, dy = (to.y - from.y) / length, votes = new Map<number, { count: number; mm: number }>();
  for (const k of [0.15, 0.3, 0.5, 0.7, 0.85]) {
    const q = { x: from.x + dx * length * k, y: from.y + dy * length * k };
    // The wall's own faces stand at equal distances on both sides. Glass and hatch lines between them are nearer.
    const wall = middlesAt(lines, place, q, 0).filter(m => Math.abs(m.dx * dy - m.dy * dx) < 0.01 && Math.abs(across(m, q)) * place.mm < 5).at(-1);
    if (!wall) continue;
    const mm = wall.spacing * place.mm, key = Math.round(mm), vote = votes.get(key) ?? { count: 0, mm };
    votes.set(key, { count: vote.count + 1, mm: vote.mm });
  }
  const best = [...votes.values()].sort((x, y) => y.count - x.count || y.mm - x.mm)[0];
  return best ? Math.round(best.mm * 10) / 10 : null;
}

// ---------- picture files ----------
/** Reads the type and size of a PNG, JPEG or WebP from its own bytes, before anything opens it. */
export function pictureSize(bytes: Uint8Array): { type: 'image/png' | 'image/jpeg' | 'image/webp'; width: number; height: number } | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), text = (at: number, n: number) => String.fromCharCode(...bytes.subarray(at, at + n));
  const size = (type: 'image/png' | 'image/jpeg' | 'image/webp', width: number, height: number) => width > 0 && height > 0 ? { type, width, height } : null;
  if (bytes.length >= 24 && view.getUint32(0) === 0x89504e47 && view.getUint32(4) === 0x0d0a1a0a && text(12, 4) === 'IHDR') return size('image/png', view.getUint32(16), view.getUint32(20));
  if (bytes.length >= 30 && text(0, 4) === 'RIFF' && text(8, 4) === 'WEBP') {
    const kind = text(12, 4), u24 = (at: number) => bytes[at] | bytes[at + 1] << 8 | bytes[at + 2] << 16;
    if (kind === 'VP8X') return size('image/webp', u24(24) + 1, u24(27) + 1);
    if (kind === 'VP8 ') return size('image/webp', view.getUint16(26, true) & 0x3fff, view.getUint16(28, true) & 0x3fff);
    if (kind === 'VP8L') { const bits = view.getUint32(21, true); return size('image/webp', (bits & 0x3fff) + 1, (bits >>> 14 & 0x3fff) + 1); }
    return null;
  }
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    for (let at = 2; at + 9 <= bytes.length;) {
      if (bytes[at] !== 0xff) return null;
      const marker = bytes[at + 1];
      if (marker === 0xff) { at++; continue; }
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) return size('image/jpeg', view.getUint16(at + 7), view.getUint16(at + 5));
      if (marker === 0xd8 || marker === 0x01 || marker >= 0xd0 && marker <= 0xd7) { at += 2; continue; }
      if (marker === 0xda || marker === 0xd9) return null;
      at += 2 + view.getUint16(at + 2);
    }
  }
  return null;
}
