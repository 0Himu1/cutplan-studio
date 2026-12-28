/** Finds the real size of a PDF drawing from its own dimensions. It never guesses: without dimensions that agree, the user must say. Pure. */
import { rectOf, type Drawing, type Label } from './drawing.ts';

const INCH = 25.4, POINT = INCH / 72;
/** Reads 11' 1", 5'-0 1/2", 133in, 250 in, 3378mm, 3.4 m into mm. A bare number has no unit, so it is null. */
export function parseLength(text: string): number | null {
  const s = text.trim().replace(/[’′]/g, "'").replace(/[”″]|''/g, '"'), number = (v: string | undefined) => v === undefined ? 0 : v.includes('/') ? Number(v.split('/')[0]) / Number(v.split('/')[1]) : Number(v);
  const inches = String.raw`(\d+(?:\.\d+)?)?(?:[\s-]*(\d+\/\d+))?\s*(?:"|in(?:ch(?:es)?)?\b\.?)`;
  let m = new RegExp(String.raw`^(\d+(?:\.\d+)?)\s*(?:'|ft\b\.?|feet\b)[\s-]*(?:${inches})?$`, 'i').exec(s);
  if (m) return positive((number(m[1]) * 12 + number(m[2]) + number(m[3])) * INCH);
  m = new RegExp(`^${inches}$`, 'i').exec(s);
  if (m && (m[1] || m[2])) return positive((number(m[1]) + number(m[2])) * INCH);
  m = /^(\d+(?:[.,]\d+)?)\s*(mm|cm|m)$/i.exec(s);
  return m ? positive(Number(m[1].replace(',', '.')) * { mm: 1, cm: 10, m: 1000 }[m[2].toLowerCase() as 'mm' | 'cm' | 'm']) : null;
}
const positive = (v: number) => Number.isFinite(v) && v > 0 ? v : null;

/** Usual plot scales, as mm of building for one PDF point. */
export const USUAL = [...[1 / 16, 3 / 32, 1 / 8, 3 / 16, 1 / 4, 3 / 8, 1 / 2, 3 / 4, 1, 1.5, 3].map(inch => ({ scale: 12 / inch * POINT, name: `${({ 0.0625: '1/16', 0.09375: '3/32', 0.125: '1/8', 0.1875: '3/16', 0.25: '1/4', 0.375: '3/8', 0.5: '1/2', 0.75: '3/4' } as Record<number, string>)[inch] ?? inch}" = 1'-0"` })),
  ...[10, 20, 25, 30, 40, 50, 60, 75, 100, 125, 150, 200, 250].map(n => ({ scale: n * POINT, name: `1:${n}` }))];
export type FoundScale = { /** mm for one drawing unit. */ scale: number; /** Dimensions that agree with it. */ agree: number; total: number; name?: string };

/** Compares every written dimension with the lines beside it. The scale most of them agree on wins. */
export function findScale(drawing: Drawing, skip: ReadonlySet<string> = new Set()): FoundScale | null {
  const sizes = drawing.labels.flatMap(label => { const mm = parseLength(label.text); return mm && mm > 50 ? [{ label, mm }] : []; });
  const lines = drawing.inks.flatMap(ink => {
    if (skip.has(ink.layer) || ink.points.length !== 2) return [];
    const [a, b] = ink.points, length = Math.hypot(b.x - a.x, b.y - a.y);
    return length > 0 ? [{ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, length, angle: Math.atan2(b.y - a.y, b.x - a.x) }] : [];
  });
  const votes: { scale: number; label: Label; mm: number }[] = [];
  for (const { label, mm } of sizes.slice(0, 400)) {
    const t = label.angle * Math.PI / 180, cos = Math.cos(t), sin = Math.sin(t);
    for (const line of lines) {
      const dx = line.x - label.x, dy = line.y - label.y, along = Math.abs(dx * cos + dy * sin), across = Math.abs(dy * cos - dx * sin), turned = Math.abs(Math.sin(line.angle - t));
      // A level text can also stand at the end of an upright dimension line.
      if (turned > 0.9999 && along <= label.height && across <= line.length / 2 + label.height * 8 && across >= line.length / 2 - label.height) votes.push({ scale: mm / line.length, label, mm });
      if (turned > 0.01) continue;
      if (across <= label.height * 3 && along <= Math.max(label.height, line.length * 0.04)) votes.push({ scale: mm / line.length, label, mm });
    }
  }
  let best: { group: typeof votes; agree: number } | null = null;
  for (const vote of votes) {
    const group = votes.filter(v => Math.abs(v.scale / vote.scale - 1) < 0.006), agree = new Set(group.map(v => v.label)).size;
    if (!best || agree > best.agree) best = { group, agree };
  }
  if (!best || new Set(best.group.map(v => Math.round(v.mm))).size < 2) return null;
  // Long dimensions are the most exact, so they decide.
  const measured = best.group.reduce((sum, v) => sum + v.mm, 0) / best.group.reduce((sum, v) => sum + v.mm / v.scale, 0);
  const usual = USUAL.find(u => Math.abs(u.scale / measured - 1) < 0.002);
  if (!usual && best.agree < 3) return null;
  return { scale: usual?.scale ?? measured, agree: best.agree, total: sizes.length, ...(usual ? { name: usual.name } : {}) };
}
/** Size of a set of strokes, for the check distance shown to the user. */
export const extentOf = (drawing: Drawing, layers: ReadonlySet<string>) => { const points = drawing.inks.filter(i => layers.has(i.layer)).flatMap(i => i.points); return points.length ? rectOf(points) : null; };
