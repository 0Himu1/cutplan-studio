'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { MAX_FILE_BYTES, readPlanFile } from '@/lib/home/import/read-file';
import { loadPdf, openTracePage, type TracePage } from '@/lib/home/import/open-trace';
import { ImportError } from '@/lib/home/import/plan-draft';
import type { TraceFile } from '@/lib/home/import/trace-file';

const secondary = 'button inline-flex items-center justify-center min-h-10 gap-2 rounded-[7px] pt-[10px] pr-4 pb-[10px] pl-4 text-[length:12px] font-[550] whitespace-nowrap [&:disabled]:opacity-[.75] secondary bg-surface text-ink [border:1px_solid_var(--border)] [&:hover]:bg-elevated';

/** Shows a page of a file as a picture. The caller decides what to do with it. */
export function TraceSetup({ file, name, children }: { file: TraceFile; name: string; children: (page: TracePage | null) => ReactNode }) {
  const [index, setIndex] = useState(0), [shown, setShown] = useState<{ index: number; page?: TracePage; url?: string; error?: string } | null>(null);
  const pages = file.kind === 'sheets' ? file.pages : 1, now = shown?.index === index ? shown : null;
  useEffect(() => {
    let cancelled = false, url = '';
    openTracePage(file, index, name).then(page => { if (cancelled) return; url = URL.createObjectURL(page.picture.blob); setShown({ index, page, url }); },
      problem => { if (!cancelled) setShown({ index, error: problem instanceof ImportError ? problem.message : 'This page could not be opened.' }); });
    return () => { cancelled = true; if (url) URL.revokeObjectURL(url); };
  }, [file, index, name]);
  const lines = now?.page ? now.page.picture.lines.length / 4 : 0;
  return <div className="text-[length:13px] mt-4">
    <p>The walls in this file cannot be read, so nothing is built from it. It goes behind an empty plan at its real size, and you draw the walls on top.</p>
    {pages > 1 && <label className="block mt-3 text-[length:12px] text-muted">{file.kind === 'sheets' && file.source !== 'pdf' ? 'Part of the drawing' : 'Page'}<select className="min-h-10 px-3 ml-2 rounded-[7px] bg-canvas text-ink [border:1px_solid_var(--border)] text-[length:13px]" value={index} onChange={event => setIndex(Number(event.target.value))}>{Array.from({ length: pages }, (_, i) => <option key={i} value={i}>{i + 1} of {pages}</option>)}</select></label>}
    {!now && <p role="status" className="mt-4">Opening the picture…</p>}
    {now?.error && <p role="alert" className="mt-4 text-danger-ink">{now.error}</p>}
    {/* A picture made in this browser; next/image cannot help with it. */}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {now?.url && <img src={now.url} alt="The drawing to trace" className="mt-3 block mx-auto max-w-full max-h-[52dvh] bg-white rounded-[8px] [border:1px_solid_var(--border)]" />}
    {now?.page && <p className="mt-2 text-[length:12px] text-muted">{now.page.known ? `Size known: ${now.page.known.text}` : 'The size is not known yet. You will set it with two points.'} {lines > 0 ? `Drawing snaps to its ${lines.toLocaleString('en-US')} lines.${now.page.dropped > 0 ? ` ${now.page.dropped.toLocaleString('en-US')} short lines are too many to snap to.` : ''}` : now.page.dropped < 0 ? 'It has too many lines to snap to, so place points by eye.' : 'It has no lines to snap to, so place points by eye.'}{now.page.apart ? ` ${now.page.apart.toLocaleString('en-US')} objects stand far away from this part and are not shown.` : ''}</p>}
    {children(now?.page ?? null)}
  </div>;
}

/** Adds a picture to a home that is already open. */
export function TraceDialog({ onAdd, onClose }: { onAdd: (page: TracePage) => Promise<boolean>; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null), [file, setFile] = useState<{ name: string; file: TraceFile } | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { const element = dialog.current; element?.showModal(); return () => element?.close(); }, []);
  useEffect(() => () => { if (file?.file.kind === 'sheets') file.file.close(); }, [file]);
  const read = async (chosen: File) => {
    setError(''); setFile(null); setBusy(true);
    try {
      if (chosen.size > MAX_FILE_BYTES) throw new ImportError('This file is too large to open.');
      if (!/\.(pdf|jpe?g|png|webp|heic|heif)$/i.test(chosen.name)) throw new ImportError('Choose a PDF, JPG, PNG or WebP file.');
      const result = await readPlanFile(chosen.name, new Uint8Array(await chosen.arrayBuffer()), loadPdf, { trace: true });
      if (result.kind === 'trace') setFile(result);
    } catch (problem) { setError(problem instanceof ImportError ? problem.message : 'This file could not be opened.'); }
    setBusy(false);
  };
  return <dialog ref={dialog} aria-labelledby="trace-title" onCancel={event => { event.preventDefault(); onClose(); }} className="m-auto p-6 bg-surface text-ink [border:1px_solid_var(--border)] rounded-[12px] w-[min(900px,calc(100vw_-_24px))] max-w-none max-h-[calc(100dvh_-_24px)] overflow-auto [&::backdrop]:bg-black/50">
    <h2 id="trace-title" className="text-[length:18px] font-[550]">Trace a picture</h2>
    <label className="block mt-4 text-[length:12px] text-muted">Scan, photo or PDF<input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" className="block mt-2 text-[length:13px] text-ink" onChange={event => { const chosen = event.target.files?.[0]; if (chosen) void read(chosen); }} /></label>
    {busy && <p role="status" className="mt-4 text-[length:13px]">Opening the file…</p>}
    {error && <p role="alert" className="mt-4 text-[length:13px] text-danger-ink">{error}</p>}
    {file && <TraceSetup file={file.file} name={file.name}>{page => <div className="flex justify-end mt-4"><button type="button" className={secondary} disabled={!page || busy} onClick={async () => { if (!page) return; setBusy(true); if (await onAdd(page)) onClose(); else { setBusy(false); setError('The picture could not be saved in this browser. Allow site storage or free some space, then try again.'); } }}>Place it behind the plan</button></div>}</TraceSetup>}
    <div className="flex justify-end mt-4"><button type="button" className={secondary} onClick={onClose}>Cancel</button></div>
  </dialog>;
}
