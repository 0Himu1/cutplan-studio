/** Starts the DWG worker for one file and stops it afterwards, also when the user cancels or it takes too long. */
import { ImportError } from './plan-draft.ts';
import { DWG_HELP } from './read-dwg.ts';
import type { DxfFile } from './read-dxf.ts';

const MAX_TIME = 120_000;
export function openDwg(bytes: Uint8Array, signal: AbortSignal): Promise<DxfFile> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./dwg-worker.ts', import.meta.url), { type: 'module' });
    const end = (act: () => void) => { clearTimeout(timer); signal.removeEventListener('abort', cancel); worker.terminate(); act(); };
    const fail = (text: string) => end(() => reject(new ImportError(text))), cancel = () => fail('The import was cancelled.');
    const timer = setTimeout(() => fail(`This DWG takes too long to read. ${DWG_HELP}`), MAX_TIME);
    worker.onmessage = (event: MessageEvent<{ file?: DxfFile; error?: string }>) => { const { file, error } = event.data; if (file) end(() => resolve(file)); else fail(error || `This DWG could not be read. ${DWG_HELP}`); };
    worker.onerror = () => fail(`This DWG could not be read. ${DWG_HELP}`);
    if (signal.aborted) cancel(); else { signal.addEventListener('abort', cancel); worker.postMessage(bytes); }
  });
}
