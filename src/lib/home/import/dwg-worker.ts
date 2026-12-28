/** Runs the DWG reader away from the page, so a large file does not freeze it. Loaded only when a DWG is imported. */
import * as acad from '@node-projects/acad-ts';
import { ImportError } from './plan-draft.ts';
import { readDwg } from './read-dwg.ts';

const scope = self as unknown as { onmessage: ((event: MessageEvent<Uint8Array>) => void) | null; postMessage(message: unknown): void };
scope.onmessage = event => {
  try { scope.postMessage({ file: readDwg(acad, event.data) }); }
  catch (problem) { scope.postMessage({ error: problem instanceof ImportError ? problem.message : '' }); }
};
