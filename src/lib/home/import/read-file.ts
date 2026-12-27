/** Chooses a reader for a file from its content and name. Nothing leaves the computer. */
import { is360, read360 } from './read-360.ts';
import { isLayout, readLayout } from './read-layout.ts';
import { parseJson, readPdfPlan, type Pdfjs, type PdfPage } from './read-pdf.ts';
import { ImportError, type PlanDraft } from './plan-draft.ts';
import type { HomeData } from '../model.ts';

export const MAX_FILE_BYTES = 50_000_000, MAX_JSON_BYTES = 5_000_000;
export type ReadResult = { kind: 'plan'; draft: PlanDraft; page?: PdfPage } | { kind: 'layout'; name: string; home: HomeData };

export async function readPlanFile(name: string, bytes: Uint8Array, loadPdf: () => Promise<Pdfjs>): Promise<ReadResult> {
  const type = /\.([a-z0-9]+)$/i.exec(name)?.[1].toLowerCase() ?? '';
  if (type === 'dwg') throw new ImportError('DWG files cannot be opened yet. Use the "-import.pdf" file of this plan.');
  if (type === 'dxf') throw new ImportError('DXF files cannot be opened yet. Use the "-import.pdf" file of this plan.');
  if (type !== 'pdf' && type !== 'json') throw new ImportError('Choose a PDF or JSON plan file.');
  if (!bytes.length) throw new ImportError('This file is empty.');
  if (bytes.length > (type === 'pdf' ? MAX_FILE_BYTES : MAX_JSON_BYTES)) throw new ImportError('This file is too large to import.');
  if (type === 'pdf') {
    if (!new TextDecoder('latin1').decode(bytes.subarray(0, 1024)).includes('%PDF-')) throw new ImportError('This is not a PDF file, even though its name says so.');
    return { kind: 'plan', ...await readPdfPlan(await loadPdf(), bytes) };
  }
  const raw = parseJson(bytes);
  if (is360(raw)) return { kind: 'plan', draft: read360(raw) };
  if (isLayout(raw)) return { kind: 'layout', ...readLayout(raw) };
  throw new ImportError('This JSON file is not a plan. Use a 360-plan file or a layout downloaded from this app.');
}
