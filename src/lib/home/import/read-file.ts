/** Chooses a reader for a file from its content and name. Nothing leaves the computer. */
import { guessRoles } from './layer-roles.ts';
import { is360, read360 } from './read-360.ts';
import type { DrawingFile } from './read-drawing.ts';
import { readDxf } from './read-dxf.ts';
import { isLayout, readLayout } from './read-layout.ts';
import { parseJson, readPdfPlan, type Pdfjs, type PdfPage } from './read-pdf.ts';
import { ImportError, cleanText, type PlanDraft } from './plan-draft.ts';
import type { HomeData } from '../model.ts';

export const MAX_FILE_BYTES = 50_000_000, MAX_JSON_BYTES = 5_000_000;
export type ReadResult = { kind: 'plan'; draft: PlanDraft; page?: PdfPage } | { kind: 'layout'; name: string; home: HomeData } | { kind: 'drawing'; file: DrawingFile };

export async function readPlanFile(name: string, bytes: Uint8Array, loadPdf: () => Promise<Pdfjs>, options: { /** Tests read our own PDF without its exact data. */ useAttachment?: boolean } = {}): Promise<ReadResult> {
  const plain = cleanText(name.replace(/\.[a-z0-9]+$/i, ''), 120) || 'Imported home';
  const type = /\.([a-z0-9]+)$/i.exec(name)?.[1].toLowerCase() ?? '';
  if (type === 'dwg') throw new ImportError('DWG files cannot be opened yet. In your CAD program, save the drawing as DXF, then import that file.');
  if (type !== 'pdf' && type !== 'json' && type !== 'dxf') throw new ImportError('Choose a PDF, DXF or JSON plan file.');
  if (!bytes.length) throw new ImportError('This file is empty.');
  if (bytes.length > (type === 'json' ? MAX_JSON_BYTES : MAX_FILE_BYTES)) throw new ImportError('This file is too large to import.');
  if (type === 'pdf') {
    if (!new TextDecoder('latin1').decode(bytes.subarray(0, 1024)).includes('%PDF-')) throw new ImportError('This is not a PDF file, even though its name says so.');
    return readPdfPlan(await loadPdf(), bytes, plain, options.useAttachment);
  }
  if (type === 'dxf') {
    const { drawing, unit } = readDxf(bytes);
    if (!drawing.inks.length) throw new ImportError('There are no lines in this DXF file.');
    return { kind: 'drawing', file: { source: 'dxf', name: plain, drawing, guess: guessRoles(drawing.layers), scale: unit } };
  }
  const raw = parseJson(bytes);
  if (is360(raw)) return { kind: 'plan', draft: read360(raw) };
  if (isLayout(raw)) return { kind: 'layout', ...readLayout(raw) };
  throw new ImportError('This JSON file is not a plan. Use a 360-plan file or a layout downloaded from this app.');
}
