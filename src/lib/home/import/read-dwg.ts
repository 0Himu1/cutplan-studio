/**
 * Reads a DWG by turning it into DXF text, which our own DXF reader then checks and reads. So every CAD file takes the
 * same tested path. The library is passed in, because only the worker loads it. Pure.
 */
import { ImportError, cleanText } from './plan-draft.ts';
import { readDxf, type DxfFile } from './read-dxf.ts';

export type Acad = Pick<typeof import('@node-projects/acad-ts'), 'DwgReader' | 'DxfWriter'>;
/** Reads a DWG away from the page. Rejects with an ImportError. */
export type OpenDwg = (bytes: Uint8Array) => Promise<DxfFile>;
export const DWG_HELP = 'In your CAD program, save the drawing as DXF, then import that file.';
const MAX_DXF = 150_000_000;

/** What the library says when it cannot read or write an object that can be seen in the drawing. */
const DROPPED = [/^Could not read (\S+)/, /DXF name (.+?) has been read as an UnknownEntity/, /^Exception while reading (\w+)/, /^Entity not implemented: (\w+)/, /^Invalid entity (\w+)/];

export function readDwg(acad: Acad, bytes: Uint8Array): DxfFile {
  if (!/^AC\d{4}$/.test(new TextDecoder('latin1').decode(bytes.subarray(0, 6)))) throw new ImportError('This is not a DWG file, even though its name says so.');
  const dropped = new Map<string, number>(), parts: string[] = [];
  const hear = (_: object, event: { message: string }) => {
    const kind = DROPPED.map(test => test.exec(event.message)?.[1]).find(Boolean);
    if (kind && kind !== 'UnknownEntity') dropped.set(cleanText(kind, 40), (dropped.get(cleanText(kind, 40)) ?? 0) + 1);
  };
  let size = 0;
  try {
    const document = acad.DwgReader.readFromStream(bytes.slice().buffer, hear);
    acad.DxfWriter.writeToStream({ write: (text: string) => { size += text.length; if (size > MAX_DXF) throw new ImportError('This drawing is too large to import. Save a copy with only the floor plan in it.'); parts.push(text); } }, document, false, undefined, hear);
  } catch (problem) {
    if (problem instanceof ImportError) throw problem;
    throw new ImportError(`This DWG is damaged, or it is of a kind that cannot be read. ${DWG_HELP}`);
  }
  const file = readDxf(new TextEncoder().encode(parts.join('')));
  return { ...file, lost: [...file.lost, ...[...dropped].slice(0, 20).map(([kind, count]) => `${count} × ${kind}: this kind of object cannot be read.`)] };
}
