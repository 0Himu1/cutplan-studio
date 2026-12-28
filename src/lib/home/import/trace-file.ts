/** Turns a file into something to trace: a picture with, when it has them, the exact lines of the drawing. Pure; the browser draws the picture. */
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { Pdfjs } from './read-pdf.ts';
import { MAX_PICTURE_PIXELS, MAX_PICTURE_SIDE, MAX_TRACE_LINES, pictureSize, type ScaleSource } from '../trace.ts';
import { apply, inside, rectOf, union, type Drawing, type Ink, type Matrix, type Rect } from './drawing.ts';
import { findScale } from './drawing-scale.ts';
import { readPdfDrawing } from './pdf-drawing.ts';
import { ImportError } from './plan-draft.ts';

export type Known = { /** mm for one pixel. */ mm: number; scale: ScaleSource; text: string };
/** One page, ready to draw. Lines are x1, y1, x2, y2 in pixels of the picture. */
export type TraceSheet = { width: number; height: number; /** Pixels for one PDF point. */ paper?: number; lines: Float32Array; dropped: number; /** Objects that stand far away from this part of the drawing. */ apart?: number; known?: Known; draw: (canvas: HTMLCanvasElement) => Promise<void> };
export type TraceFile = { kind: 'picture'; type: string; bytes: Uint8Array } | { kind: 'sheets'; /** A PDF has a plot scale. */ source: 'pdf' | 'dxf' | 'dwg'; pages: number; read: (index: number) => Promise<TraceSheet>; close: () => void };

export function readPicture(bytes: Uint8Array): TraceFile {
  const size = pictureSize(bytes);
  if (!size) throw new ImportError('This picture could not be read. Use a JPG, PNG or WebP file. For an iPhone HEIC photo, save it as JPG first.');
  if (size.width * size.height > MAX_PICTURE_PIXELS) throw new ImportError('This picture is too large. Save it smaller than 100 megapixels.');
  if (size.width < 50 || size.height < 50) throw new ImportError('This picture is too small to trace.');
  return { kind: 'picture', type: size.type, bytes };
}

/** Straight lines of a drawing. When there are too many, the longest are kept. */
export function straightLines(drawing: Drawing, matrix: Matrix, limit = MAX_TRACE_LINES): { lines: Float32Array; dropped: number } {
  const all: [number, number, number, number, number][] = [];
  for (const ink of drawing.inks) {
    if (ink.curve) continue;
    const points = ink.points.map(p => apply(matrix, p));
    for (let i = ink.closed ? 0 : 1; i < points.length; i++) {
      const a = points[(i || points.length) - 1], b = points[i], length = Math.hypot(b.x - a.x, b.y - a.y);
      if (length > 0.01) all.push([a.x, a.y, b.x, b.y, length]);
    }
  }
  const dropped = Math.max(0, all.length - limit);
  if (dropped) { all.sort((a, b) => b[4] - a[4]); all.length = limit; }
  const lines = new Float32Array(all.length * 4);
  all.forEach((line, i) => { for (let k = 0; k < 4; k++) lines[i * 4 + k] = line[k]; });
  return { lines, dropped };
}

export function tracePdf(pdfjs: Pdfjs, document: PDFDocumentProxy, close: () => void): TraceFile {
  return { kind: 'sheets', source: 'pdf', pages: document.numPages, close, read: async index => {
    const page = await document.getPage(index + 1), size = page.getViewport({ scale: 1 }), scale = Math.min(6, MAX_PICTURE_SIDE / Math.max(size.width, size.height)), viewport = page.getViewport({ scale });
    let drawing: Drawing = { inks: [], labels: [], groups: [], layers: [] }, dropped = 0, lines = new Float32Array();
    try { drawing = await readPdfDrawing(document, page, pdfjs.OPS); ({ lines, dropped } = straightLines(drawing, viewport.transform as Matrix) as { lines: Float32Array<ArrayBuffer>; dropped: number }); }
    catch (error) { if (!(error instanceof ImportError)) throw error; dropped = -1; /* Too many lines to snap to; the picture is still good. */ }
    const found = lines.length ? findScale(drawing) : null;
    return { width: Math.ceil(viewport.width), height: Math.ceil(viewport.height), paper: scale, lines, dropped,
      ...(found ? { known: { mm: found.scale / scale, scale: 'written' as const, text: `${found.agree} of ${found.total} written sizes agree${found.name ? ` on ${found.name}` : ''}.` } } : {}),
      draw: async canvas => { await page.render({ canvas, viewport }).promise; page.cleanup(); } };
  } };
}

type Part = { inks: { ink: Ink; box: Rect }[]; box: Rect };
/** Cuts a drawing where there is a wide empty band across it. One sheet often holds several plans, and stray objects far away. */
function partsOf(inks: Ink[], gap: number): Part[] {
  const done: Part[] = [], open = [inks.map(ink => ({ ink, box: rectOf(ink.points) }))];
  while (open.length) {
    const group = open.pop()!;
    let cut: typeof open | null = null;
    for (const low of [0, 1]) {
      group.sort((a, b) => a.box[low] - b.box[low]);
      const pieces: typeof open = [[]];
      let end = Infinity;
      for (const item of group) { if (item.box[low] > end + gap) pieces.push([]); end = pieces.at(-1)!.length ? Math.max(end, item.box[low + 2]) : item.box[low + 2]; pieces.at(-1)!.push(item); }
      if (pieces.length > 1) { cut = pieces; break; }
    }
    if (cut) open.push(...cut); else done.push({ inks: group, box: group.map(g => g.box).reduce(union) });
  }
  return done.sort((a, b) => b.inks.length - a.inks.length);
}
const MAX_PARTS = 30, PART_GAP_MM = 3000;

/** A DXF, DWG or layered PDF whose walls could not be recognised. `scale` is mm for one drawing unit, when it is known. */
export function traceDrawing(drawing: Drawing, scale: { mm: number; scale: ScaleSource; text: string } | null, source: 'pdf' | 'dxf' | 'dwg'): TraceFile {
  if (!drawing.inks.length) throw new ImportError('There are no lines in this drawing.');
  const sizes = drawing.inks.map(ink => { const [a, b, c, d] = rectOf(ink.points); return Math.max(c - a, d - b); }).sort((a, b) => a - b);
  const all = partsOf(drawing.inks, scale ? PART_GAP_MM / scale.mm : sizes[Math.floor(sizes.length * 0.9)] * 3), parts = all.filter((part, i) => i === 0 || part.inks.length >= 20).slice(0, MAX_PARTS);
  return { kind: 'sheets', source, pages: parts.length, close: () => {}, read: async index => {
    const { box: [x0, y0, x1, y1] } = parts[index], inks = parts[index].inks.map(item => item.ink), labels = drawing.labels.filter(label => inside(parts[index].box, label.x, label.y));
    const pad = 20, k = (MAX_PICTURE_SIDE - 2 * pad) / Math.max(x1 - x0, y1 - y0), matrix: Matrix = [k, 0, 0, -k, pad - x0 * k, pad + y1 * k];
    const width = Math.ceil((x1 - x0) * k + 2 * pad), height = Math.ceil((y1 - y0) * k + 2 * pad), { lines, dropped } = straightLines({ ...drawing, inks }, matrix);
    return { width, height, lines, dropped, apart: drawing.inks.length - inks.length, ...(scale ? { known: { mm: scale.mm / k, scale: scale.scale, text: scale.text } } : {}), draw: async canvas => {
      const context = canvas.getContext('2d')!;
      context.fillStyle = '#ffffff'; context.fillRect(0, 0, width, height);
      context.strokeStyle = '#1f2937'; context.lineWidth = 1.5; context.beginPath();
      for (const ink of inks) { ink.points.forEach((p, i) => { const q = apply(matrix, p); if (i) context.lineTo(q.x, q.y); else context.moveTo(q.x, q.y); }); if (ink.closed) context.closePath(); }
      context.stroke(); context.fillStyle = '#1f2937'; context.textAlign = 'center'; context.textBaseline = 'middle';
      for (const label of labels) {
        const q = apply(matrix, label), size = label.height * k * 1.3;
        if (size < 3) continue;
        context.save(); context.translate(q.x, q.y); context.rotate(-label.angle * Math.PI / 180); context.font = `${size}px sans-serif`; context.fillText(label.text, 0, 0); context.restore();
      }
    } };
  } };
}
