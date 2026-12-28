'use client';

import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
import { FileUp } from 'lucide-react';

/** The preview brings the plan readers with it, so it loads only when a file is chosen. */
const ImportPreview = dynamic(() => import('./home-import-preview').then(m => m.ImportPreview), { ssr: false });

/** Import button for the Projects page. A file dropped anywhere on the page works too. */
export function HomeImport() {
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const open = file !== null;

  useEffect(() => {
    if (open) return;
    const hasFiles = (event: DragEvent) => Boolean(event.dataTransfer?.types.includes('Files'));
    const over = (event: DragEvent) => { if (hasFiles(event)) { event.preventDefault(); setDragging(true); } };
    const leave = (event: DragEvent) => { if (!event.relatedTarget) setDragging(false); };
    const drop = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      setDragging(false);
      const dropped = event.dataTransfer?.files[0];
      if (dropped) setFile(dropped);
    };
    window.addEventListener('dragover', over); window.addEventListener('dragleave', leave); window.addEventListener('drop', drop);
    return () => { window.removeEventListener('dragover', over); window.removeEventListener('dragleave', leave); window.removeEventListener('drop', drop); };
  }, [open]);

  return <>
    <button type="button" className="button inline-flex items-center justify-center min-h-10 gap-2 rounded-[7px] pt-[10px] pr-4 pb-[10px] pl-4 text-[length:12px] font-[550] whitespace-nowrap [transition:background-color_150ms,_color_150ms] [@media(width<=760px)]:min-h-11 [&:disabled]:opacity-[.75] secondary bg-surface text-ink [border:1px_solid_var(--border)] [&:hover]:bg-elevated" onClick={() => input.current?.click()}><FileUp size={17} aria-hidden="true" />Import floor plan</button>
    <input ref={input} type="file" accept=".pdf,.json,.dxf,.dwg,.jpg,.jpeg,.png,.webp" className="sr-only" tabIndex={-1} aria-label="Floor plan file" onChange={event => { const chosen = event.target.files?.[0]; event.target.value = ''; if (chosen) setFile(chosen); }} />
    {dragging && <div className="fixed inset-0 z-50 flex items-center justify-center pointer-events-none [border:3px_dashed_var(--accent)] bg-accent-soft text-ink text-[length:18px] font-[550]">Drop the floor plan to import it</div>}
    {file && <ImportPreview file={file} onClose={() => setFile(null)} />}
  </>;
}
