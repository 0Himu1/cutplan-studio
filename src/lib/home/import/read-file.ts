/** Chooses a reader for a file from its content and name. Nothing leaves the computer. */
import { guessRoles } from './layer-roles.ts';
import { likelyUnit } from './likely-unit.ts';
import { is360, read360 } from './read-360.ts';
import type { DrawingFile } from './read-drawing.ts';
import { DWG_HELP, type OpenDwg } from './read-dwg.ts';
import { readDxf } from './read-dxf.ts';
import { isLayout, readLayout } from './read-layout.ts';
import { parseJson, readPdfPlan, type Pdfjs, type PdfPage } from './read-pdf.ts';
import { ImportError, cleanText, type PlanDraft } from './plan-draft.ts';
import { readPicture, type TraceFile } from './trace-file.ts';
import type { HomeData } from '../model.ts';

export const MAX_FILE_BYTES = 50_000_000, MAX_JSON_BYTES = 5_000_000;
const PICTURES = new Set(['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif']);
export type ReadResult = { kind: 'plan'; draft: PlanDraft; page?: PdfPage } | { kind: 'layout'; name: string; home: HomeData } | { kind: 'drawing'; file: DrawingFile } | { kind: 'trace'; name: string; file: TraceFile };

export async function readPlanFile(name: string, bytes: Uint8Array, loadPdf: () => Promise<Pdfjs>, options: { /** Tests read our own PDF without its exact data. */ useAttachment?: boolean; openDwg?: OpenDwg; /** Open a PDF for tracing, whatever is in it. */ trace?: boolean } = {}): Promise<ReadResult> {
  const plain = cleanText(name.replace(/\.[a-z0-9]+$/i, ''), 120) || 'Imported home';
  const type = /\.([a-z0-9]+)$/i.exec(name)?.[1].toLowerCase() ?? '';
  if (type !== 'pdf' && type !== 'json' && type !== 'dxf' && type !== 'dwg' && !PICTURES.has(type)) throw new ImportError('Choose a PDF, DWG, DXF or JSON plan file, or a JPG, PNG or WebP picture.');
  if (!bytes.length) throw new ImportError('This file is empty.');
  if (bytes.length > (type === 'json' ? MAX_JSON_BYTES : MAX_FILE_BYTES)) throw new ImportError('This file is too large to import.');
  if (PICTURES.has(type)) return { kind: 'trace', name: plain, file: readPicture(bytes) };
  if (type === 'pdf') {
    if (!new TextDecoder('latin1').decode(bytes.subarray(0, 1024)).includes('%PDF-')) throw new ImportError('This is not a PDF file, even though its name says so.');
    return readPdfPlan(await loadPdf(), bytes, plain, options);
  }
  if (type === 'dxf' || type === 'dwg') {
    if (type === 'dwg' && !options.openDwg) throw new ImportError(`DWG files cannot be opened here. ${DWG_HELP}`);
    const { drawing, unit, feetInches, lost } = type === 'dwg' ? await options.openDwg!(bytes) : readDxf(bytes);
    if (!drawing.inks.length) throw new ImportError([`There are no lines in this ${type.toUpperCase()} file.`, ...lost.slice(0, 3)].join(' '));
    const guess = guessRoles(drawing.layers, drawing.labels), likely = unit === null ? likelyUnit(drawing, guess.roles, feetInches === true) : undefined;
    return { kind: 'drawing', file: { source: type, name: plain, drawing, guess, scale: unit, ...(likely ? { likely } : {}), lost } };
  }
  const raw = parseJson(bytes);
  if (is360(raw)) return { kind: 'plan', draft: read360(raw) };
  if (isLayout(raw)) return { kind: 'layout', ...readLayout(raw) };
  throw new ImportError('This JSON file is not a plan. Use a 360-plan file or a layout downloaded from this app.');
}
