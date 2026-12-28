'use client';

import { useRouter } from 'next/navigation';
import { useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { outlines } from '@/lib/home/kitchen';
import { columnOutline, fromWallLocal, furnitureOutline, homeBounds, wallOutline, walls } from '@/lib/home/geometry';
import { IMPORT_HEIGHTS, buildHome, type BuildOptions, type ImportHeights } from '@/lib/home/import/build-home';
import { TOLERANCE_MM, checkHome, type ImportReport } from '@/lib/home/import/check-home';
import { ImportError, type Box, type Note, type PlanDraft, type PlanSide } from '@/lib/home/import/plan-draft';
import { NO_FIXES, applyFixes, type Fixes } from '@/lib/home/import/read-drawing';
import { openDwg } from '@/lib/home/import/open-dwg';
import { loadPdf, type TracePage } from '@/lib/home/import/open-trace';
import { traceDrawing } from '@/lib/home/import/trace-file';
import { MAX_FILE_BYTES, readPlanFile, type ReadResult } from '@/lib/home/import/read-file';
import type { PdfPage } from '@/lib/home/import/read-pdf';
import { emptyHome, isOpening, type HomeData, type HomeProject, type Vec } from '@/lib/home/model';
import { detectRooms } from '@/lib/home/rooms';
import { createHome, deleteHome } from '@/lib/home/store';
import { saveTrace } from '@/lib/home/trace-store';
import { TraceSetup } from './home-trace-setup';
import { firstPlace } from './use-trace';
import { DrawingSetup, FurnitureFixes, MeasureTool, OpeningFix } from './home-import-drawing';

const button = 'button inline-flex items-center justify-center min-h-10 gap-2 rounded-[7px] pt-[10px] pr-4 pb-[10px] pl-4 text-[length:12px] font-[550] whitespace-nowrap [&:disabled]:opacity-[.75]';
const primary = `${button} primary [border:0] bg-accent-button text-white [&:hover:not(:disabled)]:bg-button-hover [&:disabled]:bg-elevated [&:disabled]:text-muted`;
const secondary = `${button} secondary bg-surface text-ink [border:1px_solid_var(--border)] [&:hover]:bg-elevated`;
const field = 'w-full min-h-10 px-3 rounded-[7px] bg-canvas text-ink [border:1px_solid_var(--border)] text-[length:13px]';
const LABELS: Record<keyof ImportReport['counts'], string> = { walls: 'Walls', columns: 'Columns', windows: 'Windows', openings: 'Doors and openings', parapets: 'Parapets', beams: 'Beams', rooms: 'Named spaces', furniture: 'Furniture', marks: 'Stairs and voids' };
const HEIGHT_FIELDS: { key: keyof ImportHeights; label: string; min: number; max: number }[] = [
  { key: 'ceiling', label: 'Ceiling', min: 2000, max: 6000 }, { key: 'door', label: 'Doors', min: 1500, max: 4000 }, { key: 'windowSill', label: 'Window sill', min: 0, max: 2500 }, { key: 'window', label: 'Window height', min: 200, max: 4000 },
];

export function ImportPreview({ file, onClose }: { file: File; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [result, setResult] = useState<ReadResult | null>(null);
  const [error, setError] = useState('');
  const [traceOnly, setTraceOnly] = useState(false);

  useEffect(() => {
    const element = dialog.current, trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    element?.showModal();
    return () => { element?.close(); requestAnimationFrame(() => { if (trigger?.isConnected) trigger.focus(); }); };
  }, []);

  useEffect(() => {
    const control = new AbortController();
    let cancelled = false, page: { close: () => void } | undefined;
    (async () => {
      try {
        if (file.size > MAX_FILE_BYTES) throw new ImportError('This file is too large to import.');
        const read = await readPlanFile(file.name, new Uint8Array(await file.arrayBuffer()), loadPdf, { openDwg: bytes => openDwg(bytes, control.signal), trace: traceOnly });
        if (read.kind === 'plan') page = read.page;
        if (read.kind === 'trace' && read.file.kind === 'sheets') page = read.file;
        if (cancelled) page?.close(); else setResult(read);
      } catch (problem) {
        if (!cancelled) setError(problem instanceof ImportError ? problem.message : 'This file could not be opened.');
      }
    })();
    return () => { cancelled = true; control.abort(); page?.close(); };
  }, [file, traceOnly]);

  return <dialog ref={dialog} aria-labelledby="import-title" onCancel={event => { event.preventDefault(); onClose(); }} className="m-auto p-0 bg-surface text-ink [border:1px_solid_var(--border)] rounded-[12px] w-[min(1240px,calc(100vw_-_24px))] max-w-none max-h-[calc(100dvh_-_24px)] overflow-auto [&::backdrop]:bg-black/50">
    <div className="p-6 [@media(width<=540px)]:p-4">
      <h2 id="import-title" className="text-[length:18px] font-[550]">Import floor plan</h2>
      <p className="text-[length:12px] text-muted mt-1 wrap-anywhere">{file.name}. The file stays on this computer.</p>
      {!result && !error && <p role="status" className="text-[length:13px] mt-6">Reading the plan…{/\.dwg$/i.test(file.name) && ' A large DWG can take 15 seconds or more.'}</p>}
      {!result && !error && <div className="flex justify-end mt-6"><button type="button" className={secondary} onClick={onClose}>Cancel</button></div>}
      {error && <><p role="alert" className="text-danger-ink text-[length:13px] mt-6">{error}</p><div className="flex justify-end mt-6"><button type="button" className={secondary} onClick={onClose}>Close</button></div></>}
      {result?.kind === 'plan' && <PlanPreview draft={result.draft} page={result.page} onClose={onClose} />}
      {result?.kind === 'drawing' && <DrawingSetup file={result.file} onClose={onClose} onTrace={(scale, own) => {
        if (result.file.source === 'pdf') { setResult(null); setTraceOnly(true); return; }
        setResult({ kind: 'trace', name: result.file.name, file: traceDrawing(result.file.drawing, scale ? { mm: scale, scale: own ? 'list' : 'file', text: own ? 'set by you.' : 'given in the file.' } : null, result.file.source) });
      }}>{(draft, settings, onRescale) => <PlanPreview draft={draft} settings={settings} onRescale={onRescale} onClose={onClose} />}</DrawingSetup>}
      {result?.kind === 'trace' && <TraceSetup file={result.file} name={result.name}>{page => <TraceActions key={result.name} name={result.name} page={page} onClose={onClose} />}</TraceSetup>}
      {result?.kind === 'layout' && <LayoutPreview name={result.name} home={result.home} onClose={onClose} />}
    </div>
  </dialog>;
}

function LayoutPreview({ name, home, onClose }: { name: string; home: HomeData; onClose: () => void }) {
  return <>
    <p className="text-[length:13px] mt-4">This is a layout downloaded from this app. It opens exactly as it was saved.</p>
    <PlanPicture home={home} />
    <ImportActions name={name} home={home} onClose={onClose} />
  </>;
}

function PlanPreview({ draft: source, page, settings, onRescale, onClose }: { draft: PlanDraft; page?: PdfPage; settings?: ReactNode; onRescale?: (factor: number) => void; onClose: () => void }) {
  // Corrections belong to one reading of the drawing: a new scale or other layers start again.
  const [fixed, setFixed] = useState({ source, fixes: NO_FIXES }), fixes = fixed.source === source ? fixed.fixes : NO_FIXES, setFixes = (change: (all: Fixes) => Fixes) => setFixed({ source, fixes: change(fixes) });
  const draft = useDeferredValue(useMemo(() => applyFixes(source, fixes), [source, fixes]));
  const [heights, setHeights] = useState<ImportHeights>(IMPORT_HEIGHTS);
  const [climbs, setClimbs] = useState<Record<string, PlanSide>>({});
  const [plain, setPlain] = useState<string[]>([]);
  const [sizes, setSizes] = useState<NonNullable<BuildOptions['sizes']>>({});
  const [focus, setFocus] = useState<Box | null>(null);
  const options = useDeferredValue(useMemo<BuildOptions>(() => ({ heights, plain, sizes, climbs }), [heights, plain, sizes, climbs]));
  const { home, report } = useMemo(() => {
    const built = buildHome(draft, () => crypto.randomUUID(), options);
    return { home: built.home, report: checkHome(draft, built) };
  }, [draft, options]);
  const place = (note: Note) => note.box ?? report.errors.find(e => e.id === note.id)?.box ?? null;
  const wrong = report.errors.filter(e => e.error > TOLERANCE_MM);
  const nameOf = (id: string) => draft.furniture.find(f => f.id === id)?.name ?? id;
  const row = (note: Note, extra?: ReactNode, key = `${note.id ?? ''}${note.text}`) => {
    const box = place(note);
    return <li key={key} className="py-2 [border-bottom:1px_solid_var(--border)] last:[border-bottom:0]">
      {box ? <button type="button" className="text-left underline-offset-4 [&:hover]:underline" onClick={() => setFocus(box)}>{note.text}</button> : note.text}{extra}
    </li>;
  };
  // One row per item, so ticking the box changes the row and does not replace it.
  const kept = plain.map((id): Note => ({ id, text: `${nameOf(id)} is one plain shape.` })), changed = [...report.changed.filter(note => !note.id || !plain.includes(note.id)), ...kept];
  const climbing = Object.keys(climbs).map((id): Note => ({ id, text: `Stairs ${id}: you chose which way they climb.` }));
  const guessed = [...climbing, ...report.guessed].filter(note => !note.id || !plain.includes(note.id));
  const toggle = (id: string, on: boolean) => <label className="flex items-center gap-2 mt-1 min-h-8"><input type="checkbox" checked={on} onChange={event => setPlain(list => event.target.checked ? [...list, id] : list.filter(item => item !== id))} />Use one plain shape instead</label>;

  return <>
    <div className="grid grid-cols-[minmax(0,1.6fr)_minmax(300px,1fr)] gap-6 mt-4 [@media(width<=900px)]:grid-cols-[minmax(0,1fr)]">
      <div className="self-start [@media(width>900px)]:sticky [@media(width>900px)]:top-4"><PlanPicture home={home} draft={draft} page={page} focus={focus} onFocusEnd={() => setFocus(null)} onRescale={onRescale} /><p className="text-[length:12px] text-muted mt-2">Blue shows what will be built, on top of the drawing. Choose a line in the report to see its place.</p></div>
      <div className="text-[length:13px] flex flex-col gap-5" aria-label="Import report" role="region">
        {settings}
        <div>
          <table className="w-full tabular-nums"><thead><tr className="text-left text-[length:12px] text-muted"><th className="font-[500] pb-1">In the plan</th><th className="font-[500] pb-1 text-right">Found</th><th className="font-[500] pb-1 text-right">Built</th></tr></thead>
            <tbody>{(Object.keys(LABELS) as (keyof ImportReport['counts'])[]).filter(kind => report.counts[kind].found).map(kind => { const { found, built } = report.counts[kind]; return <tr key={kind}><td className="py-[2px]">{LABELS[kind]}</td><td className="text-right">{found}</td><td className={`text-right ${built < found ? 'text-danger-ink font-[600]' : ''}`}>{built}</td></tr>; })}</tbody></table>
          <p className={`mt-3 font-[550] ${report.largestError > TOLERANCE_MM ? 'text-danger-ink' : ''}`}>Largest error: {report.largestError.toFixed(1)} mm <span className="font-[400] text-muted">(limit {TOLERANCE_MM} mm)</span></p>
        </div>
        {wrong.length > 0 && <Section title="Wrong or missing" count={wrong.length} alert>{wrong.map(e => row({ id: e.id, box: e.box, text: `${nameOf(e.id)} (${e.kind}): ${e.error.toFixed(0)} mm` }))}</Section>}
        {report.leftOut.length > 0 && <Section title="Left out" count={report.leftOut.length}>{report.leftOut.map((note, i) => row(note, null, `out-${i}`))}</Section>}
        {guessed.length > 0 && <Section title="Guessed" count={guessed.length}>{guessed.map(note => row(note, note.id && draft.furniture.some(f => f.id === note.id) ? <>
          {/^dining_/.test(draft.furniture.find(f => f.id === note.id)?.item ?? '') && <TableSize name={nameOf(note.id)} onChange={size => setSizes(all => ({ ...all, [note.id!]: size }))} />}{toggle(note.id, false)}</> : note.id && draft.openings.some(o => o.id === note.id) ? <OpeningFix opening={draft.openings.find(o => o.id === note.id)!} onChange={fix => setFixes(all => ({ ...all, openings: { ...all.openings, [note.id!]: fix } }))} /> : note.id && /climb/.test(note.text) ? <label className="flex items-center gap-2 mt-1">Climbs towards<select aria-label={`Stairs ${note.id} climb towards`} value={climbs[note.id] ?? ''} onChange={event => { const side = event.target.value as PlanSide; if (side) setClimbs(all => ({ ...all, [note.id!]: side })); }}><option value="">Not known</option><option value="up">Top of the plan</option><option value="down">Bottom of the plan</option><option value="left">Left</option><option value="right">Right</option></select></label> : null, /climb/.test(note.text) ? `climb-${note.id}` : `guess-${note.id ?? ''}${note.text}`))}</Section>}
        {changed.length > 0 && <Section title="Moved or resized" count={changed.length}>{changed.map(note => row(note, note.id ? toggle(note.id, plain.includes(note.id)) : null, note.id ?? note.text))}</Section>}
        <Section title="Assumed, not in the drawing" count={report.assumed.length}>{report.assumed.map((note, i) => row(note, null, `assumed-${i}`))}</Section>
        {settings && <FurnitureFixes items={source.furniture} fixes={fixes.furniture} onChange={furniture => setFixes(all => ({ ...all, furniture }))} onShow={item => { const turned = item.front === 'left' || item.front === 'right', w = (turned ? item.depth : item.width) / 2, d = (turned ? item.width : item.depth) / 2; setFocus({ x0: item.x - w, y0: item.y - d, x1: item.x + w, y1: item.y + d }); }} />}
        <fieldset><legend className="font-[550] mb-2">Heights (mm)</legend><div className="grid grid-cols-2 gap-3">
          {HEIGHT_FIELDS.map(({ key, label, min, max }) => <label key={key} className="text-[length:12px] text-muted">{label}<NumberInput value={heights[key]} min={min} max={max} onChange={value => setHeights(all => ({ ...all, [key]: value }))} /></label>)}
        </div></fieldset>
      </div>
    </div>
    <ImportActions name={draft.name} home={home} warn={report.largestError > TOLERANCE_MM} onClose={onClose} />
  </>;
}

function Section({ title, count, alert, children }: { title: string; count: number; alert?: boolean; children: ReactNode }) {
  return <details open={alert || count <= 6}><summary className={`font-[550] cursor-pointer ${alert ? 'text-danger-ink' : ''}`}>{title} ({count})</summary><ul className="mt-1 text-[length:12px]">{children}</ul></details>;
}

/** Keeps what is typed; reports a value only while it is inside the limits. */
function NumberInput({ value, min, max, label, placeholder, onChange }: { value: number | ''; min: number; max: number; label?: string; placeholder?: string; onChange: (value: number) => void }) {
  const [text, setText] = useState(String(value)), typed = Number(text), bad = text !== '' && !(typed >= min && typed <= max);
  return <input type="number" inputMode="numeric" className={`${field} mt-1`} aria-label={label} placeholder={placeholder} aria-invalid={bad || undefined} title={`${min} to ${max} mm`} min={min} max={max} value={text} onChange={event => { setText(event.target.value); const next = Number(event.target.value); if (event.target.value !== '' && next >= min && next <= max) onChange(next); }} />;
}

function TableSize({ name, onChange }: { name: string; onChange: (size: { width: number; depth: number }) => void }) {
  const [width, setWidth] = useState(0), [depth, setDepth] = useState(0);
  return <span className="grid grid-cols-[1fr_1fr_auto] gap-2 items-end mt-2">
    <NumberInput label={`${name}: table width`} placeholder="Width (mm)" value="" min={700} max={3200} onChange={setWidth} /><NumberInput label={`${name}: table depth`} placeholder="Depth (mm)" value="" min={700} max={1400} onChange={setDepth} />
    <button type="button" className={secondary} disabled={!width || !depth} onClick={() => onChange({ width, depth })}>Set size</button>
  </span>;
}

const EMPTY = emptyHome();
/** Makes a new, empty home with the picture behind it. Without the picture there is nothing to keep, so the home goes too. */
function TraceActions({ name, page, onClose }: { name: string; page: TracePage | null; onClose: () => void }) {
  return <ImportActions name={name} home={EMPTY} action="Create and trace" ready={page !== null} onClose={onClose} after={async home => {
    try { await saveTrace(home.id, { picture: page!.picture, place: firstPlace(page!) }); return null; }
    catch { await deleteHome(home.id, home.version); return 'The picture could not be saved in this browser. Allow site storage or free some space, then try again.'; }
  }} />;
}

function ImportActions({ name: suggested, home, warn, action = 'Import', ready = true, after, onClose }: { name: string; home: HomeData; warn?: boolean; action?: string; ready?: boolean; /** Runs once the home exists. Returns what went wrong. */ after?: (home: HomeProject) => Promise<string | null>; onClose: () => void }) {
  const router = useRouter();
  const [name, setName] = useState(suggested), [pending, setPending] = useState(false), [error, setError] = useState('');
  const submit = async () => {
    setPending(true); setError('');
    const result = await createHome(name, home);
    if (!result.ok) { setError(result.error); setPending(false); return; }
    const problem = await after?.(result.home!);
    if (problem) { setError(problem); setPending(false); return; }
    router.push(`/projects/home/${result.home!.id}`);
  };
  return <form className="flex items-end justify-between flex-wrap gap-3 mt-6 sticky bottom-0 py-4 bg-surface [border-top:1px_solid_var(--border)]" onSubmit={event => { event.preventDefault(); void submit(); }}>
    <label className="text-[length:12px] text-muted flex-1 min-w-[220px] max-w-[420px]">Project name<input className={`${field} mt-1`} value={name} maxLength={120} onChange={event => setName(event.target.value)} /></label>
    <div className="flex gap-[10px]"><button type="button" className={secondary} disabled={pending} onClick={onClose}>Cancel</button><button type="submit" className={primary} disabled={pending || !ready}>{pending ? 'Importing…' : warn ? 'Import with errors' : action}</button></div>
    {error && <p role="alert" className="basis-full text-danger-ink text-[length:13px]">{error}</p>}
  </form>;
}

const pts = (points: Vec[]) => points.map(p => `${p.x},${p.y}`).join(' ');

/** The source drawing (when there is a page) with the new home on top. */
function PlanPicture({ home, draft, page, focus, onFocusEnd, onRescale }: { home: HomeData; draft?: PlanDraft; page?: PdfPage; focus?: Box | null; onFocusEnd?: () => void; onRescale?: (factor: number) => void }) {
  const [picture, setPicture] = useState('');
  const rooms = useMemo(() => detectRooms(home), [home]);
  useEffect(() => {
    if (!page) return;
    let cancelled = false, url = '';
    const canvas = document.createElement('canvas');
    page.draw(canvas, Math.min(4, 2400 / Math.max(page.width, page.height))).then(() => canvas.toBlob(blob => { if (blob && !cancelled) { url = URL.createObjectURL(blob); setPicture(url); } }), () => { /* The outline below still shows the plan. */ });
    return () => { cancelled = true; if (url) URL.revokeObjectURL(url); };
  }, [page]);

  const bounds = homeBounds(home) ?? { min: { x: 0, y: 0 }, max: { x: 1000, y: 1000 } }, pad = 500;
  const view = { x: bounds.min.x - pad, y: bounds.min.y - pad, w: bounds.max.x - bounds.min.x + 2 * pad, h: bounds.max.y - bounds.min.y + 2 * pad };
  const line = Math.max(view.w, view.h) / 700, place = draft?.page, mm = place ? 25.4 / place.pointsPerUnit : 0;
  const mark = focus && { x: focus.x0 - 8 * line, y: focus.y0 - 8 * line, width: focus.x1 - focus.x0 + 16 * line, height: focus.y1 - focus.y0 + 16 * line };
  const sketch = draft?.sketch, lines = useMemo(() => sketch?.lines.map(points => `M${points.map(p => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L')}`).join('') ?? '', [sketch]);
  const drawing = <svg role="img" aria-label="Preview of the imported plan" viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} className="w-full max-h-[62dvh] mt-2 bg-white rounded-[8px] [border:1px_solid_var(--border)]" onClick={onFocusEnd}>
    {picture && place && page && draft && <image href={picture} x={-place.origin[0] * mm} y={draft.height - (page.height - place.origin[1]) * mm} width={page.width * mm} height={page.height * mm} preserveAspectRatio="none" />}
    {sketch && <path d={lines} fill="none" stroke="#94a3b8" strokeWidth={line} />}
    {sketch?.texts.map((t, i) => <text key={i} x={t.x} y={t.y + t.height / 2} fontSize={t.height * 1.3} textAnchor="middle" fill="#0f172a">{t.text}</text>)}
    {!picture && !sketch && rooms.map(room => <text key={room.key} x={room.label.x} y={room.label.y} fontSize={14 * line} textAnchor="middle" fill="#334155">{room.name}</text>)}
    {walls(home).map(wall => <polygon key={wall.id} points={pts(wallOutline(home, wall))} fill="#2563eb" fillOpacity={0.45} />)}
    {Object.values(home.elements).map(element => {
      if (element.kind === 'column') return <polygon key={element.id} points={pts(columnOutline(element))} fill="#1e3a8a" fillOpacity={0.6} />;
      if (element.kind === 'furniture') return <polygon key={element.id} points={pts(furnitureOutline(element))} fill="none" stroke="#2563eb" strokeWidth={line} />;
      if (!isOpening(element)) return null;
      const wall = home.elements[element.parentId];
      if (wall?.kind !== 'wall') return null;
      const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => fromWallLocal(home, wall, element.offset + u * element.width / 2, v * wall.thickness / 2));
      return <polygon key={element.id} points={pts(corners)} fill={element.kind === 'window' ? '#7dd3fc' : '#ffffff'} stroke="#0369a1" strokeWidth={line} />;
    })}
    {home.kitchens?.flatMap(kitchen => outlines(kitchen).map((outline, i) => <polygon key={`${kitchen.id}-${i}`} points={pts(outline)} fill="none" stroke="#2563eb" strokeWidth={line} />))}
    {mark && <rect {...mark} fill="#f59e0b" fillOpacity={0.2} stroke="#d97706" strokeWidth={3 * line} data-testid="import-focus" />}
  </svg>;
  return sketch ? <MeasureTool lines={sketch.lines} line={line} onRescale={onRescale}>{drawing}</MeasureTool> : drawing;
}
