/**
 * Reads the drawing parts of an ASCII DXF file. Only plain geometry, text and blocks are taken; everything else is
 * skipped, and nothing in the file is ever run. The file is untrusted: sizes, depth and counts are limited. Pure.
 */
import type { Vec } from '../model.ts';
import { apply, IDENTITY, MAX_INKS, MAX_POINTS, multiply, tidyInk, type Drawing, type Group, type Ink, type Label, type Matrix } from './drawing.ts';
import { ImportError, cleanText } from './plan-draft.ts';

type Entity = { type: string; codes: [number, string][]; vertices?: Vec[]; bulges?: number[] };
type Block = { base: Vec; entities: Entity[]; /** Its content is in another file. */ linked: boolean };
/** Millimetres for each $INSUNITS value that a plan can use. */
const UNITS: Record<number, number> = { 1: 25.4, 2: 304.8, 4: 1, 5: 10, 6: 1000, 14: 100 };
const MAX_DEPTH = 8, STEPS = 48;
export type DxfFile = { drawing: Drawing; /** Size of one drawing unit in mm, or null when the file does not say. */ unit: number | null; /** Lengths are written as feet and inches, so one unit is one inch. */ feetInches?: boolean; /** Things in the drawing that cannot be read, in words. */ lost: string[] };
/** Objects that never hold a wall or furniture line, so leaving them out needs no note. */
const PLAIN = new Set(['HATCH', 'DIMENSION', 'ARC_DIMENSION', 'LARGE_RADIAL_DIMENSION', 'SOLID', 'TRACE', 'POINT', 'ATTRIB', 'ATTDEF', 'SEQEND', 'VERTEX', 'VIEWPORT', 'LEADER', 'MULTILEADER', 'MLEADER', 'TOLERANCE', 'WIPEOUT', 'XLINE', 'RAY']);
const DRAWN = new Set(['LINE', 'ARC', 'CIRCLE', 'ELLIPSE', 'LWPOLYLINE', 'POLYLINE', 'SPLINE']);

function decode(bytes: Uint8Array): string {
  if (new TextDecoder('latin1').decode(bytes.subarray(0, 22)).startsWith('AutoCAD Binary DXF')) throw new ImportError('This is a binary DXF. Save it again as an ASCII (text) DXF, then try again.');
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { return new TextDecoder('windows-1252').decode(bytes); }
}

function pairsOf(text: string): [number, string][] {
  const lines = text.split(/\r\n|\n|\r/), pairs: [number, string][] = [];
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const code = lines[i].trim();
    if (!/^-?\d{1,4}$/.test(code)) throw new ImportError('This is not a DXF file, or it is damaged.');
    pairs.push([Number(code), lines[i + 1].trim()]);
    if (code === '0' && lines[i + 1].trim() === 'EOF') return pairs;
  }
  throw new ImportError('This DXF file is cut short. Save it again, then try again.');
}

const num = (e: Entity, code: number, fallback = 0) => { const found = e.codes.find(([c]) => c === code); const v = found ? Number(found[1]) : fallback; return Number.isFinite(v) ? v : fallback; };
const str = (e: Entity, code: number) => e.codes.find(([c]) => c === code)?.[1] ?? '';
const point = (e: Entity, code = 10): Vec => ({ x: num(e, code), y: num(e, code + 10) });

/** Entities of one block or of the drawing. Old polylines keep their corners in records that follow them. */
function entitiesOf(pairs: [number, string][], from: number, stop: string): { entities: Entity[]; end: number } {
  const entities: Entity[] = [];
  let i = from, poly: Entity | null = null;
  while (i < pairs.length && !(pairs[i][0] === 0 && pairs[i][1] === stop)) {
    if (pairs[i][0] !== 0) { i++; continue; }
    const entity: Entity = { type: pairs[i][1], codes: [] };
    for (i++; i < pairs.length && pairs[i][0] !== 0; i++) entity.codes.push(pairs[i]);
    if (entity.type === 'POLYLINE') { poly = { ...entity, vertices: [], bulges: [] }; entities.push(poly); }
    else if (entity.type === 'VERTEX' && poly) { poly.vertices!.push(point(entity)); poly.bulges!.push(num(entity, 42)); }
    else if (entity.type === 'SEQEND') poly = null;
    else entities.push(entity);
  }
  return { entities, end: i };
}

const arcPoints = (c: Vec, r: number, from: number, sweep: number): Vec[] => {
  const steps = Math.max(8, Math.ceil(Math.abs(sweep) / (Math.PI * 2) * STEPS * 2));
  return Array.from({ length: steps + 1 }, (_, i) => { const t = from + sweep * i / steps; return { x: c.x + r * Math.cos(t), y: c.y + r * Math.sin(t) }; });
};
/** A polyline side that bulges into an arc (DXF: tan of a quarter of the angle). */
function bulged(a: Vec, b: Vec, bulge: number): Vec[] {
  const sweep = 4 * Math.atan(bulge), chord = Math.hypot(b.x - a.x, b.y - a.y);
  if (!bulge || chord < 1e-9) return [b];
  const r = chord / 2 / Math.sin(sweep / 2), h = r * Math.cos(sweep / 2), c = { x: (a.x + b.x) / 2 - (b.y - a.y) / chord * h, y: (a.y + b.y) / 2 + (b.x - a.x) / chord * h };
  return arcPoints(c, Math.abs(r), Math.atan2(a.y - c.y, a.x - c.x), sweep).slice(1);
}

function strokes(e: Entity): { points: Vec[]; closed: boolean; curve: boolean }[] {
  const rad = Math.PI / 180;
  switch (e.type) {
    case 'LINE': return [{ points: [point(e), point(e, 11)], closed: false, curve: false }];
    case 'ARC': { const from = num(e, 50) * rad; let sweep = num(e, 51) * rad - from; while (sweep <= 1e-9) sweep += Math.PI * 2; return [{ points: arcPoints(point(e), num(e, 40), from, sweep), closed: false, curve: true }]; }
    case 'CIRCLE': return [{ points: arcPoints(point(e), num(e, 40), 0, Math.PI * 2), closed: true, curve: true }];
    case 'ELLIPSE': {
      const c = point(e), major = point(e, 11), ratio = num(e, 40, 1), from = num(e, 41); let to = num(e, 42, Math.PI * 2); while (to <= from) to += Math.PI * 2;
      return [{ points: Array.from({ length: STEPS + 1 }, (_, i) => { const t = from + (to - from) * i / STEPS; return { x: c.x + major.x * Math.cos(t) - major.y * ratio * Math.sin(t), y: c.y + major.y * Math.cos(t) + major.x * ratio * Math.sin(t) }; }), closed: false, curve: true }];
    }
    case 'LWPOLYLINE': case 'POLYLINE': {
      const corners = e.vertices ?? [], bulges = e.bulges ?? [];
      if (e.type === 'LWPOLYLINE') for (const [code, value] of e.codes) {
        const v = Number(value);
        if (code === 10) { corners.push({ x: v, y: 0 }); bulges.push(0); } else if (code === 20 && corners.length) corners[corners.length - 1].y = v; else if (code === 42 && corners.length) bulges[corners.length - 1] = v;
      }
      if (corners.length < 2) return [];
      const closed = (num(e, 70) & 1) === 1, points = [corners[0]];
      for (let i = 1; i < corners.length + (closed ? 1 : 0); i++) points.push(...bulged(corners[i - 1], corners[i % corners.length], bulges[i - 1]));
      return [{ points, closed, curve: bulges.some(b => b !== 0) }];
    }
    case 'SPLINE': {
      const at = (x: number, y: number) => { const points: Vec[] = []; for (const [code, value] of e.codes) { if (code === x) points.push({ x: Number(value), y: 0 }); else if (code === y && points.length) points[points.length - 1].y = Number(value); } return points; };
      const fit = at(11, 21); return [{ points: fit.length > 1 ? fit : at(10, 20), closed: false, curve: true }];
    }
    default: return [];
  }
}

/** Text without DXF's own codes: %%d, \P, {\f...;}, \U+0041, \L. */
const plainText = (value: string) => cleanText(value.replace(/\\U\+([0-9A-Fa-f]{4})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16))).replace(/%%[dD]/g, '°').replace(/%%[cC]/g, 'Ø').replace(/%%[pP]/g, '±').replace(/%%[uUoO]/g, '').replace(/\\[PX~]/g, ' ').replace(/\\[LlOoKk]/g, '').replace(/\\[A-Za-z][^;\\{}]*;/g, '').replace(/[{}]/g, ''), 120);

export function readDxf(bytes: Uint8Array): DxfFile {
  const pairs = pairsOf(decode(bytes)), blocks = new Map<string, Block>(), hidden = new Set<string>();
  let unit: number | null = null, feetInches = false, entities: Entity[] | null = null;
  for (let i = 0; i < pairs.length; i++) {
    const [code, value] = pairs[i];
    if (code === 9 && value === '$INSUNITS') unit = UNITS[Number(pairs[i + 1]?.[1])] ?? null;
    // Architectural and engineering formats exist only for drawings in inches.
    if (code === 9 && value === '$LUNITS') feetInches = ['3', '4'].includes(pairs[i + 1]?.[1]);
    if (code === 0 && value === 'LAYER') {
      const layer: Entity = { type: 'LAYER', codes: [] };
      for (let j = i + 1; j < pairs.length && pairs[j][0] !== 0; j++) layer.codes.push(pairs[j]);
      if (num(layer, 62, 7) < 0 || (num(layer, 70) & 1)) hidden.add(str(layer, 2));
    }
    if (code === 0 && value === 'BLOCK') {
      const head: Entity = { type: 'BLOCK', codes: [] };
      for (i++; i < pairs.length && pairs[i][0] !== 0; i++) head.codes.push(pairs[i]);
      const { entities: list, end } = entitiesOf(pairs, i, 'ENDBLK');
      blocks.set(str(head, 2).toUpperCase(), { base: point(head), entities: list, linked: (num(head, 70) & 12) !== 0 });
      i = end;
    }
    if (code === 0 && value === 'SECTION' && pairs[i + 1]?.[1] === 'ENTITIES') { const read = entitiesOf(pairs, i + 2, 'ENDSEC'); entities = read.entities; i = read.end; }
  }
  if (!entities) throw new ImportError('There is no drawing in this DXF file.');

  const inks: Ink[] = [], labels: Label[] = [], groups: Group[] = [], layers = new Set<string>();
  const skipped = new Map<string, number>(), linked = new Set<string>();
  let total = 0;
  const visit = (list: Entity[], m: Matrix, parent: string, group: number | undefined, depth: number) => {
    for (const e of list) {
      if (num(e, 67) === 1 || num(e, 60) === 1) continue; // paper space and invisible entities
      const own = str(e, 8) || '0', layer = cleanText(own === '0' && depth ? parent : own, 120);
      if (hidden.has(own)) continue;
      const flip: Matrix = num(e, 230, 1) < 0 ? [-1, 0, 0, 1, 0, 0] : IDENTITY; // drawn from behind
      if (e.type === 'INSERT') {
        const block = blocks.get(str(e, 2).toUpperCase());
        if (block?.linked && !block.entities.length) linked.add(cleanText(str(e, 2), 60));
        if (!block || depth >= MAX_DEPTH) continue;
        const at = point(e), sx = num(e, 41, 1) || 1, sy = num(e, 42, 1) || 1, angle = num(e, 50), t = angle * Math.PI / 180, cos = Math.cos(t), sin = Math.sin(t);
        const columns = Math.min(200, Math.max(1, num(e, 70, 1))), rows = Math.min(200, Math.max(1, num(e, 71, 1)));
        for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
          const dx = column * num(e, 44), dy = row * num(e, 45), place: Matrix = [cos * sx, sin * sx, -sin * sy, cos * sy, at.x + cos * dx - sin * dy, at.y + sin * dx + cos * dy];
          const local = multiply(multiply(multiply(m, flip), place), [1, 0, 0, 1, -block.base.x, -block.base.y]);
          let index = group;
          if (index === undefined) { const mirror = local[0] * local[3] - local[1] * local[2] < 0; index = groups.length; groups.push({ name: cleanText(str(e, 2), 60), layer, mirror, angle: Math.atan2(-local[2], local[3]) * 180 / Math.PI }); }
          visit(block.entities, local, layer, index, depth + 1);
        }
        continue;
      }
      if (e.type === 'TEXT' || e.type === 'MTEXT') {
        const text = plainText(e.type === 'MTEXT' ? e.codes.filter(([c]) => c === 3 || c === 1).map(([, v]) => v).join('') : str(e, 1));
        if (!text) continue;
        const height = num(e, 40, 1), angle = num(e, 50), across = e.type === 'TEXT' ? num(e, 72) : (num(e, 71, 1) - 1) % 3;
        const upright = e.type === 'TEXT' ? num(e, 73) : [3, 2, 1][Math.floor((num(e, 71, 1) - 1) / 3)], aligned = e.type === 'TEXT' && (across || upright) && e.codes.some(([c]) => c === 11), p = aligned ? point(e, 11) : point(e);
        // Text width is not in the file; 0.6 of the height for each letter is close enough to find the middle.
        const width = text.length * height * 0.6, u = across === 0 || across === 3 || across === 5 ? width / 2 : across === 2 ? -width / 2 : 0, v = upright === 3 ? -height / 2 : upright === 2 || across === 4 ? 0 : height / 2, t = angle * Math.PI / 180;
        const middle = apply(multiply(m, flip), { x: p.x + u * Math.cos(t) - v * Math.sin(t), y: p.y + u * Math.sin(t) + v * Math.cos(t) }), scale = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2]));
        layers.add(layer);
        labels.push({ layer, text, ...middle, height: height * scale, angle: angle + Math.atan2(m[1], m[0]) * 180 / Math.PI });
        continue;
      }
      if (!DRAWN.has(e.type)) { if (!PLAIN.has(e.type)) { const type = cleanText(e.type, 40); skipped.set(type, (skipped.get(type) ?? 0) + 1); } continue; }
      for (const stroke of strokes(e)) {
        const all = multiply(m, flip), ink = tidyInk({ layer, ...stroke, points: stroke.points.map(p => apply(all, p)), ...(group === undefined ? {} : { group }) });
        if (!ink) continue;
        layers.add(layer); inks.push(ink); total += ink.points.length;
        if (inks.length > MAX_INKS || total > MAX_POINTS) throw new ImportError('This drawing has too many lines to import. Save a copy with only the floor plan in it.');
      }
    }
  };
  visit(entities, IDENTITY, '0', undefined, 0);
  return { drawing: { inks, labels, groups, layers: [...layers].sort() }, unit, feetInches, lost: [
    ...[...linked].slice(0, 20).map(name => `${name}: this part is in another drawing file. Bind it in your CAD program, then save again.`),
    ...[...skipped].slice(0, 20).map(([type, count]) => `${count} × ${type}: this kind of object cannot be read.`)] };
}
