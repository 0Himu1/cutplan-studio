/** Reads the exact plan attached inside our import PDF, or else the layers of the drawing. The caller loads pdf.js, so the editor never does. */
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import { findScale } from './drawing-scale.ts';
import { guessRoles } from './layer-roles.ts';
import { readPdfDrawing } from './pdf-drawing.ts';
import { read360 } from './read-360.ts';
import type { DrawingFile } from './read-drawing.ts';
import { tracePdf, type TraceFile } from './trace-file.ts';
import { MAX_PICTURE_PIXELS } from '../trace.ts';
import { ImportError, type PlanDraft } from './plan-draft.ts';

export type Pdfjs = Pick<typeof import('pdfjs-dist'), 'getDocument' | 'OPS'>;
export type PdfPage = { width: number; height: number; draw: (canvas: HTMLCanvasElement, scale: number) => Promise<void>; close: () => void };
const ATTACHMENT = '360-plan.json', MAX_ATTACHMENT = 5_000_000, MAX_PAGES = 30;

export function parseJson(bytes: Uint8Array): unknown {
  try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); }
  catch { throw new ImportError('The plan data could not be read. The file may be damaged or cut short.'); }
}

export async function readPdfPlan(pdfjs: Pdfjs, data: Uint8Array, name: string, { useAttachment = true, trace = false }: { useAttachment?: boolean; trace?: boolean } = {}): Promise<{ kind: 'plan'; draft: PlanDraft; page: PdfPage } | { kind: 'drawing'; file: DrawingFile } | { kind: 'trace'; name: string; file: TraceFile }> {
  const task = pdfjs.getDocument({ data: data.slice(), enableXfa: false, useSystemFonts: false, disableFontFace: true, maxImageSize: MAX_PICTURE_PIXELS });
  const close = () => { void task.destroy(); };
  let document: PDFDocumentProxy;
  try { document = await task.promise; }
  catch (error) {
    close();
    throw new ImportError(error instanceof Error && error.name === 'PasswordException' ? 'This PDF is locked with a password. Save a copy without one, then try again.' : 'This PDF could not be read. It may be damaged or cut short.');
  }
  try {
    if (trace) return { kind: 'trace', name, file: tracePdf(pdfjs, document, close) };
    const entry = [...(await document.getAttachments() ?? [])].find(([, file]) => file.filename === ATTACHMENT);
    if (!entry || !useAttachment) {
      const file = await readLayeredPdf(pdfjs, document, name);
      if (!file) return { kind: 'trace', name, file: tracePdf(pdfjs, document, close) };
      close(); return { kind: 'drawing', file };
    }
    const content: unknown = await document.getAttachmentContent(entry[0]);
    if (!(content instanceof Uint8Array) || !content.length || content.length > MAX_ATTACHMENT) throw new ImportError('The plan data inside this PDF is damaged or too large.');
    const draft = read360(parseJson(content)), number = (draft.page?.index ?? 0) + 1;
    if (number > document.numPages) throw new ImportError('The plan data names a page this PDF does not have.');
    const page: PDFPageProxy = await document.getPage(number), size = page.getViewport({ scale: 1, rotation: 0 });
    return { kind: 'plan', draft, page: { width: size.width, height: size.height, close, draw: async (canvas, scale) => {
      const viewport = page.getViewport({ scale, rotation: 0 });
      canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
      await page.render({ canvas, viewport }).promise;
    } } };
  } catch (error) {
    close();
    throw error instanceof ImportError ? error : new ImportError('This PDF could not be read. It may be damaged or cut short.');
  }
}

/** The page with the most lines on wall layers. Null when the PDF has no layers: its walls are never guessed. */
async function readLayeredPdf(pdfjs: Pdfjs, document: PDFDocumentProxy, name: string): Promise<DrawingFile | null> {
  let best: { file: DrawingFile; walls: number } | null = null;
  if (![...await document.getOptionalContentConfig() as unknown as Iterable<unknown>].length) return null;
  for (let index = 0; index < Math.min(document.numPages, MAX_PAGES); index++) {
    const page = await document.getPage(index + 1), drawing = await readPdfDrawing(document, page, pdfjs.OPS), guess = guessRoles(drawing.layers, drawing.labels);
    page.cleanup();
    const walls = drawing.inks.filter(ink => guess.roles[ink.layer] === 'wall').length;
    if (!drawing.layers.length || best && walls <= best.walls) continue;
    // Walls and furniture are not dimension lines.
    const found = findScale(drawing, new Set(drawing.layers.filter(l => ['wall', 'column', 'window', 'furniture', 'builtin', 'door'].includes(guess.roles[l]))));
    best = { walls, file: { source: 'pdf', name, drawing, guess, scale: found?.scale ?? null, ...(found ? { found } : {}), page: { index, count: document.numPages } } };
  }
  return best?.file ?? null;
}
