/** Collects the strokes and texts of one PDF page with their layers. Coordinates are PDF points from the bottom-left corner. */
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import type { Vec } from '../model.ts';
import { apply, IDENTITY, MAX_INKS, MAX_POINTS, multiply, tidyInk, type Drawing, type Ink, type Label, type Matrix } from './drawing.ts';
import { ImportError, cleanText } from './plan-draft.ts';

export type PdfOps = typeof import('pdfjs-dist')['OPS'];
const CURVE_STEPS = 24;
type Glyph = { unicode?: unknown; width?: unknown };
const isMatrix = (value: unknown): value is Matrix => (Array.isArray(value) || value instanceof Float32Array) && value.length === 6 && Array.from(value).every(v => typeof v === 'number' && Number.isFinite(v));

export async function readPdfDrawing(document: PDFDocumentProxy, page: PDFPageProxy, OPS: PdfOps): Promise<Drawing> {
  const optional = await document.getOptionalContentConfig(), names = new Map<string, string>();
  for (const [id, group] of optional as unknown as Iterable<[string, { name?: unknown }]>) names.set(id, cleanText(group.name, 120) || id);
  const { fnArray, argsArray } = await page.getOperatorList();
  const inks: Ink[] = [], labels: Label[] = [], layers = new Set<string>();
  let matrix: Matrix = IDENTITY, text: Matrix = IDENTITY, size = 1, spread = 1, points = 0;
  const states: { matrix: Matrix; size: number; spread: number }[] = [], marks: (string | null)[] = [];
  const layerNow = () => { for (let i = marks.length - 1; i >= 0; i--) if (marks[i] !== null) return marks[i]!; return ''; };
  const add = (stroke: { points: Vec[]; closed: boolean; curve: boolean }) => {
    const ink = tidyInk({ layer: layerNow(), ...stroke });
    if (!ink) return;
    layers.add(ink.layer); inks.push(ink); points += ink.points.length;
    if (inks.length > MAX_INKS || points > MAX_POINTS) throw new ImportError('This drawing has too many lines to import. Save a copy with only the floor plan in it.');
  };
  const path = (data: ArrayLike<number>) => {
    let stroke = null as { points: Vec[]; closed: boolean; curve: boolean } | null, last: Vec = { x: 0, y: 0 };
    const at = (i: number): Vec => ({ x: data[i], y: data[i + 1] }), finish = () => { if (stroke) add({ ...stroke, points: stroke.points.map(p => apply(matrix, p)) }); stroke = null; };
    const line = () => stroke ??= { points: [last], closed: false, curve: false };
    for (let i = 0; i < data.length;) {
      const op = data[i++];
      if (op === 0) { finish(); last = at(i); i += 2; }
      else if (op === 1) { line().points.push(last = at(i)); i += 2; }
      else if (op === 2 || op === 3) {
        const a = last, count = op === 2 ? 3 : 2, c = Array.from({ length: count }, (_, k) => at(i + k * 2)), target = line();
        const [b1, b2, b3] = op === 2 ? c : [{ x: a.x + (c[0].x - a.x) * 2 / 3, y: a.y + (c[0].y - a.y) * 2 / 3 }, { x: c[1].x + (c[0].x - c[1].x) * 2 / 3, y: c[1].y + (c[0].y - c[1].y) * 2 / 3 }, c[1]];
        for (let s = 1; s <= CURVE_STEPS; s++) { const t = s / CURVE_STEPS, u = 1 - t, w = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]; target.points.push({ x: w[0] * a.x + w[1] * b1.x + w[2] * b2.x + w[3] * b3.x, y: w[0] * a.y + w[1] * b1.y + w[2] * b2.y + w[3] * b3.y }); }
        target.curve = true; last = b3; i += count * 2;
      } else if (op === 4) { if (stroke) { stroke.closed = true; last = stroke.points[0]; finish(); } }
      else break;
    }
    finish();
  };
  for (let i = 0; i < fnArray.length; i++) {
    const args = argsArray[i] as unknown[] | null;
    switch (fnArray[i]) {
      case OPS.save: states.push({ matrix, size, spread }); break;
      case OPS.restore: { const state = states.pop(); if (state) ({ matrix, size, spread } = state); break; }
      case OPS.transform: if (isMatrix(args)) matrix = multiply(matrix, Array.from(args) as Matrix); break;
      case OPS.paintFormXObjectBegin: states.push({ matrix, size, spread }); if (isMatrix(args?.[0])) matrix = multiply(matrix, Array.from(args[0]) as Matrix); break;
      case OPS.paintFormXObjectEnd: { const state = states.pop(); if (state) ({ matrix, size, spread } = state); break; }
      case OPS.beginMarkedContent: marks.push(null); break;
      case OPS.beginMarkedContentProps: {
        const props = args?.[1] as { type?: string; id?: string; ids?: string[] } | null, id = args?.[0] === 'OC' ? props?.id ?? props?.ids?.[0] : undefined;
        marks.push(id ? names.get(id) ?? null : null); break;
      }
      case OPS.endMarkedContent: marks.pop(); break;
      case OPS.constructPath: if (args?.[0] !== OPS.endPath) for (const data of args?.[1] as (ArrayLike<number> | null)[] ?? []) if (data) path(data); break;
      case OPS.beginText: text = IDENTITY; break;
      case OPS.setFont: if (typeof args?.[1] === 'number') size = args[1]; break;
      case OPS.setHScale: if (typeof args?.[0] === 'number') spread = args[0] > 5 ? args[0] / 100 : args[0]; break;
      case OPS.setTextMatrix: { const m = isMatrix(args) ? args : args?.[0]; if (isMatrix(m)) text = Array.from(m) as Matrix; break; }
      case OPS.moveText: if (typeof args?.[0] === 'number' && typeof args[1] === 'number') text = multiply(text, [1, 0, 0, 1, args[0], args[1]]); break;
      case OPS.showText: {
        const glyphs = (Array.isArray(args?.[0]) ? args[0] : []) as (Glyph | number | null)[];
        let value = '', wide = 0;
        for (const glyph of glyphs) { if (typeof glyph === 'number') wide -= glyph; else if (glyph) { value += typeof glyph.unicode === 'string' ? glyph.unicode : ''; wide += typeof glyph.width === 'number' ? glyph.width : 500; } }
        const width = wide / 1000 * size * spread, clean = cleanText(value, 120), all = multiply(matrix, text);
        if (clean) { const layer = layerNow(); layers.add(layer); labels.push({ layer, text: clean, ...apply(all, { x: width / 2, y: size * 0.36 }), height: Math.abs(size) * 0.72 * Math.hypot(all[2], all[3]), angle: Math.atan2(all[1], all[0]) * 180 / Math.PI }); }
        text = multiply(text, [1, 0, 0, 1, width, 0]);
        break;
      }
    }
  }
  layers.delete('');
  return { inks, labels, groups: [], layers: [...layers].sort() };
}
