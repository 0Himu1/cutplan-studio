'use client';

/** Makes the picture that is kept for tracing. It is drawn again, so nothing else from the file is kept. */
import { MAX_PICTURE_SIDE } from '../trace.ts';
import type { StoredPicture } from '../trace-store.ts';
import { ImportError } from './plan-draft.ts';
import type { Known, TraceFile } from './trace-file.ts';

export async function loadPdf() {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
  return pdfjs;
}

export type TracePage = { picture: StoredPicture; known?: Known; dropped: number; apart?: number };

export async function openTracePage(file: TraceFile, index: number, name: string): Promise<TracePage> {
  const canvas = document.createElement('canvas'), blob = (type: string, quality?: number) => new Promise<Blob>((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new ImportError('This browser could not make the picture. Try a smaller file.')), type, quality));
  try {
    if (file.kind === 'picture') {
      let bitmap: ImageBitmap;
      try { bitmap = await createImageBitmap(new Blob([file.bytes as Uint8Array<ArrayBuffer>], { type: file.type }), { imageOrientation: 'from-image' }); }
      catch { throw new ImportError('This picture is damaged and could not be opened.'); }
      const scale = Math.min(1, MAX_PICTURE_SIDE / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext('2d')!;
      context.imageSmoothingQuality = 'high'; context.fillStyle = '#ffffff'; context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close();
      return { picture: { name, source: 'picture', width: canvas.width, height: canvas.height, lines: new Float32Array(), blob: await blob('image/jpeg', 0.92) }, dropped: 0 };
    }
    const sheet = await file.read(index);
    canvas.width = sheet.width; canvas.height = sheet.height;
    await sheet.draw(canvas);
    return { picture: { name, source: file.source, width: sheet.width, height: sheet.height, ...(sheet.paper ? { paper: sheet.paper } : {}), lines: sheet.lines, blob: await blob('image/png') }, dropped: sheet.dropped, apart: sheet.apart, ...(sheet.known ? { known: sheet.known } : {}) };
  } finally { canvas.width = 0; canvas.height = 0; }
}
