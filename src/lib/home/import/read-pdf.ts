/** Reads the exact plan attached inside our import PDF. The caller loads pdf.js, so the editor never does. */
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import { read360 } from './read-360.ts';
import { ImportError, type PlanDraft } from './plan-draft.ts';

export type Pdfjs = Pick<typeof import('pdfjs-dist'), 'getDocument'>;
export type PdfPage = { width: number; height: number; draw: (canvas: HTMLCanvasElement, scale: number) => Promise<void>; close: () => void };
const ATTACHMENT = '360-plan.json', MAX_ATTACHMENT = 5_000_000;

export function parseJson(bytes: Uint8Array): unknown {
  try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)); }
  catch { throw new ImportError('The plan data could not be read. The file may be damaged or cut short.'); }
}

export async function readPdfPlan(pdfjs: Pdfjs, data: Uint8Array): Promise<{ draft: PlanDraft; page: PdfPage }> {
  const task = pdfjs.getDocument({ data: data.slice(), enableXfa: false, useSystemFonts: false, disableFontFace: true, maxImageSize: 40_000_000 });
  const close = () => { void task.destroy(); };
  let document: PDFDocumentProxy;
  try { document = await task.promise; }
  catch (error) {
    close();
    throw new ImportError(error instanceof Error && error.name === 'PasswordException' ? 'This PDF is locked with a password. Save a copy without one, then try again.' : 'This PDF could not be read. It may be damaged or cut short.');
  }
  try {
    const entry = [...(await document.getAttachments() ?? [])].find(([, file]) => file.filename === ATTACHMENT);
    if (!entry) throw new ImportError('This PDF has no exact plan data inside. Use the PDF whose name ends in "-import.pdf".');
    const content: unknown = await document.getAttachmentContent(entry[0]);
    if (!(content instanceof Uint8Array) || !content.length || content.length > MAX_ATTACHMENT) throw new ImportError('The plan data inside this PDF is damaged or too large.');
    const draft = read360(parseJson(content)), number = (draft.page?.index ?? 0) + 1;
    if (number > document.numPages) throw new ImportError('The plan data names a page this PDF does not have.');
    const page: PDFPageProxy = await document.getPage(number), size = page.getViewport({ scale: 1, rotation: 0 });
    return { draft, page: { width: size.width, height: size.height, close, draw: async (canvas, scale) => {
      const viewport = page.getViewport({ scale, rotation: 0 });
      canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
      await page.render({ canvas, viewport }).promise;
    } } };
  } catch (error) {
    close();
    throw error instanceof ImportError ? error : new ImportError('This PDF could not be read. It may be damaged or cut short.');
  }
}
