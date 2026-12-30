'use client';

import { useMemo, useState } from 'react';
import { Check, RotateCcw, TriangleAlert } from 'lucide-react';
import { MeasurementInput } from '@/components/measurement/measurement-input';
import { CabinetConfig } from '@/components/furniture/cabinet-config';
import { CATALOG, catalogItem, reconcile } from '@/lib/home/catalog';
import { DOOR_STYLES, HANDLES, cabinetFront, cabinetHints, cabinetReview, isCabinetProduct, layoutsFor, presetIdOf, syncCabinet, type DoorStyle, type HandleStyle } from '@/lib/home/cabinetry';
import {TemplateImage} from '../furniture/template-image';
import { presetById, type CabinetPresetId } from '@/lib/furniture/presets';
import { scheduleTotals } from '@/lib/furniture/purchased';
import { updateElement, wallClearances } from '@/lib/home/geometry';
import { homeData, type Furniture, type HomeData } from '@/lib/home/model';
import { layoutWarnings } from '@/lib/home/clearances';
import { groupBox, groupOf, join, partsOf, separate } from '@/lib/home/cabinet-group';
import { CEILING_GAP, MAIN_HEIGHT, readCustom } from '@/lib/home/custom-cabinet';
import { FILLER_GAP, addFillers, cutListCsv, fillersFit, fitOf, fittingNotes, isFiller, removeFillers } from '@/lib/home/fillers';
import { addLoft, loftRow } from '@/lib/home/loft';
import { nextTag } from '@/lib/home/placement';
import type { FurnitureInput } from '@/lib/furniture/families';
import { formatMeasurement, measurementNumber, type MeasurementUnit } from '@/lib/measurement';

const STEPS = ['Type', 'Size', 'Doors', 'Review', 'Advanced'] as const;
type Step = typeof STEPS[number];

/** Front elevation of a cabinet: carcass, fronts, glass and rods, scaled to fit. */
export function CabinetFrontView({ input, height = 150, labels = false, unit = 'mm' }: { input: FurnitureInput; height?: number; labels?: boolean; unit?: MeasurementUnit }) {
  const rects = cabinetFront(input), w = input.widthMm, h = input.heightMm, pad = Math.max(w, h) * (labels ? 0.14 : 0.04);
  const fill = { body: 'var(--home-furniture-soft)', back: 'var(--bg-elevated)', front: 'var(--home-cab-front)', glass: 'var(--home-cab-glass)', rod: 'var(--home-furniture-ink)' } as const;
  const stroke = Math.max(w, h) / 220, text = Math.max(w, h) / 22;
  return <svg className="home-cabinet-front" viewBox={`${-pad} ${-pad} ${w + pad * 2} ${h + pad * 2}`} style={{ height }} role="img" aria-label={`Front view, ${Math.round(w)} × ${Math.round(h)} mm`}>
    <g transform={`translate(0 ${h}) scale(1 -1)`}>
      {rects.map((r, i) => <rect key={i} x={r.x} y={r.y} width={Math.max(1, r.w)} height={Math.max(1, r.h)} fill={fill[r.role]} stroke="var(--home-furniture-ink)" strokeWidth={r.role === 'rod' ? 0 : stroke} opacity={r.role === 'glass' ? 0.85 : 1} />)}
    </g>
    {labels && <g fill="var(--text-muted)" fontSize={text} textAnchor="middle">
      <text x={w / 2} y={h + pad * 0.7}>{formatMeasurement(w, unit)}</text>
      <text x={-pad * 0.5} y={h / 2} transform={`rotate(-90 ${-pad * 0.5} ${h / 2})`}>{formatMeasurement(h, unit)}</text>
    </g>}
  </svg>;
}

function Length({ label, mm, onCommit }: { label: string; mm: number; onCommit: (mm: number) => void }) {
  const [raw, setRaw] = useState<string | null>(null);
  const commit = () => { if (raw === null) return; const next = measurementNumber(raw); setRaw(null); if (Number.isFinite(next) && next !== mm) onCommit(next); };
  return <div onBlur={commit} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); commit(); } }}><MeasurementInput label={label} value={raw ?? String(Math.round(mm * 10) / 10)} onChange={setRaw} /></div>;
}

/** Offers a loft for a placed wardrobe, and for the wardrobes side by side with it. */
function LoftOffer({ home, f, unit, onCommit }: { home: HomeData; f: Furniture; unit: MeasurementUnit; onCommit: (next: HomeData) => void }) {
  const show = useMemo(() => (mm: number) => formatMeasurement(Math.round(mm * 10) / 10, unit), [unit]);
  const row = useMemo(() => loftRow(home, f.id), [home, f.id]);
  const one = useMemo(() => row.length ? addLoft(home, row.slice(0, 1), () => crypto.randomUUID(), show) : null, [home, row, show]);
  const all = useMemo(() => row.length > 1 ? addLoft(home, row, () => crypto.randomUUID(), show) : null, [home, row, show]);
  if (!one) return null;
  const best = all && !('error' in all) ? all : one, locked = row.some(item => item.locked);
  return <section aria-label="Loft" className="mb-3 p-3 rounded-[var(--radius-surface)] [border:1px_solid_var(--border)] text-[length:12px]">
    <p><strong>Up to the ceiling</strong></p>
    <p className="mt-1 text-muted">{'error' in best ? best.error : `The wardrobe becomes ${show(MAIN_HEIGHT)} high, and a separate empty body of ${show(best.height)} stands on it. ${show(CEILING_GAP)} stays free for fitting.`}</p>
    {all && 'error' in all && !('error' in one) && <p className="mt-1 text-muted">Not above all {row.length}: {all.error}</p>}
    <div className="flex flex-wrap gap-2 mt-2">
      {all && !('error' in all) && <button type="button" className="btn btn-main" disabled={locked} onClick={() => onCommit(all.home)}>Add loft above all {row.length}</button>}
      <button type="button" className={best === one ? 'btn btn-main' : 'btn'} disabled={'error' in one || f.locked} onClick={() => { if (!('error' in one)) onCommit(one.home); }}>{row.length > 1 ? `Only above ${f.tag}` : 'Add loft above'}</button>
    </div>
  </section>;
}

/** Filler strips, the cut list and the fitting notes of a whole cabinet. */
function Fitting({ home, parts, unit, onCommit }: { home: HomeData; parts: Furniture[]; unit: MeasurementUnit; onCommit: (next: HomeData) => void }) {
  const show = (mm: number) => formatMeasurement(Math.round(mm * 10) / 10, unit);
  const fit = useMemo(() => fitOf(home, parts), [home, parts]), ok = useMemo(() => fillersFit(home, parts), [home, parts]);
  const strips = parts.filter(isFiller), locked = parts.some(part => part.locked);
  if (!fit) return null;
  const says = (gap: number | null) => gap === null ? 'door or window' : gap < FILLER_GAP.min ? 'closed' : gap > FILLER_GAP.max ? `${show(gap)}, too wide for a strip` : show(gap);
  const download = () => {
    const url = URL.createObjectURL(new Blob([cutListCsv(parts)], { type: 'text/csv;charset=utf-8' })), link = document.createElement('a');
    link.href = url; link.download = `cut-list-${parts[0].tag.replace(/[^\w-]+/g, '-')}.csv`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return <section aria-label="Fitting" className="mb-3 p-3 rounded-[var(--radius-surface)] [border:1px_solid_var(--border)] text-[length:12px]">
    <p><strong>Fitting</strong></p>
    <p className="mt-1 text-muted">Space on the left: {says(fit.gaps.left)}. Right: {says(fit.gaps.right)}. Ceiling: {says(fit.gaps.top)}.</p>
    {strips.length > 0 && <p className="mt-1 text-muted">{ok ? `${strips.length} filler ${strips.length > 1 ? 'strips close' : 'strip closes'} the space.` : 'The cabinet was moved or changed, so its filler strips no longer fit.'}</p>}
    <div className="flex flex-wrap gap-2 mt-2">
      {fit.strips.length > 0 && !(strips.length && ok) && <button type="button" className="btn btn-main" disabled={locked} onClick={() => onCommit(addFillers(home, parts, () => crypto.randomUUID()))}>{strips.length ? 'Update fillers' : 'Add fillers'}</button>}
      {strips.length > 0 && <button type="button" className="btn" disabled={locked} onClick={() => onCommit(removeFillers(home, parts))}>Remove fillers</button>}
      <button type="button" className="btn" onClick={download}>Cut list (CSV)</button>
    </div>
    <details className="mt-2"><summary>Fitting notes</summary><ol className="mt-1 pl-4 list-decimal text-muted">{fittingNotes(parts).map(note => <li key={note} className="mt-1">{note}</li>)}</ol>
      <p className="mt-1 text-muted">Proposed. The workshop and the fitter must check joints, wall fixings and loads.</p></details>
  </section>;
}

/** Step-by-step guide for a cabinet placed in the home; every step starts from working defaults. */
export function CabinetInspector({ onEditWhole, home, f, unit, onCommit }: { onEditWhole?: () => void; home: HomeData; f: Furniture; unit: MeasurementUnit; onCommit: (next: HomeData) => void }) {
  const [step, setStep] = useState<Step>('Type');
  const [errors, setErrors] = useState<string[]>([]);
  const [draft, setDraft] = useState<FurnitureInput | null>(null);
  const item = catalogItem(f.product), presetId = presetIdOf(f.product), preset = presetById(presetId);
  const review = useMemo(() => f.cabinet ? cabinetReview(f.cabinet) : null, [f.cabinet]);
  const warnings = useMemo(() => layoutWarnings(home).filter(w => w.id === f.id), [home, f.id]);
  if (!item || !preset || !f.cabinet) return <p className="cad-help">This cabinet is not in the catalog.</p>;
  const custom = f.params.custom === 'yes';
  const hasDoors = (f.cabinet.compartments ?? []).some(c => c.doorCount > 0) || f.cabinet.doorCount > 0;
  const hints = cabinetHints(presetId, f.cabinet), all = partsOf(home, f.id), parts = all.filter(part => !isFiller(part)), joined = groupOf(home, f.id).length > 0 && parts.length > 1, whole = parts.length ? groupBox(home, f, parts) : null, read = whole ? readCustom(home, parts) : null;

  /** Apply a change; blocking engine errors keep the previous design and explain why. */
  const change = (next: Furniture) => {
    const synced = syncCabinet(next);
    if (synced.errors.length) { setErrors(synced.errors); return; }
    const result = updateElement(home, synced.item);
    if (!homeData(result)) { setErrors(['That size is outside what this cabinet allows.']); return; }
    setErrors([]);
    onCommit(result);
  };
  const size = (patch: Partial<Pick<Furniture, 'width' | 'height' | 'depth' | 'elevation'>>) => change(reconcile(item, { ...f, ...patch }, 'size'));
  const option = (key: string, value: string) => {
    // Sliding needs paired doors: hop to the sliding layout of the same product when there is one.
    const slidingLayout = layoutsFor(presetId).find(id => id.endsWith('-sliding'));
    if (key === 'doorKind' && value === 'sliding' && slidingLayout && slidingLayout !== presetId && !(f.cabinet?.compartments ?? []).some(c => c.doorCount === 2)) { switchLayout(slidingLayout); return; }
    change({ ...f, params: { ...f.params, [key]: value } });
  };
  const switchLayout = (id: CabinetPresetId) => {
    const target = CATALOG.find(entry => entry.cabinet === id);
    if (!target || id === presetId) return;
    const tag = target.tagPrefix === item.tagPrefix ? f.tag : nextTag(home, target.tagPrefix);
    change(reconcile(target, { ...f, product: target.id, tag, params: { ...f.params, custom: 'no', doorKind: 'preset' } }, 'size'));
  };
  const fitWall = () => {
    const side = wallClearances(home, f), room = side.left.distance + side.right.distance + f.width;
    if (Number.isFinite(room)) size({ width: Math.min(room, item.limits.width.max) });
  };

  return <div className="home-inspector home-cabinet">
    {whole && <section aria-label="Whole cabinet" className="mb-3 p-3 rounded-[var(--radius-surface)] [border:1px_solid_var(--border)] text-[length:12px]">
      <p><strong>{joined ? `One cabinet of ${parts.length} parts` : parts.length > 1 ? `${parts.length} separate parts side by side` : 'Custom cabinet, one part'}</strong> · {formatMeasurement(Math.round(whole.width), unit)} wide × {formatMeasurement(Math.round(whole.height), unit)} high</p>
      {parts.length > 1 && <p className="mt-1 text-muted">{joined ? 'Moving, copying and deleting take all parts.' : 'Join them to move, copy and delete them together.'} The steps below change only {f.tag}.</p>}
      {read && 'error' in read && <p className="mt-1 text-muted">{read.error}</p>}
      <div className="flex flex-wrap gap-2 mt-2">
        <button type="button" className="btn btn-main" disabled={!read || 'error' in read || !onEditWhole || f.locked} onClick={onEditWhole}>Change whole cabinet</button>
        {joined ? <button type="button" className="btn" onClick={() => onCommit(separate(home, f.id))}>Separate parts</button>
          : parts.length > 1 && <button type="button" className="btn" onClick={() => onCommit(join(home, f.id, crypto.randomUUID()))}>Join {parts.length} parts into one cabinet</button>}</div>
    </section>}
    {whole && <Fitting home={home} parts={all} unit={unit} onCommit={onCommit} />}
    <LoftOffer home={home} f={f} unit={unit} onCommit={onCommit} />
    <div className="home-cabinet-preview">
      <CabinetFrontView input={f.cabinet} labels unit={unit} />
      <p>{preset.label}{custom ? ' · custom layout' : ''} · made in our workshop</p>
    </div>
    <nav className="home-steps" aria-label="Cabinet steps">
      {STEPS.map((name, i) => <button key={name} type="button" aria-current={step === name ? 'step' : undefined} onClick={() => setStep(name)}><span>{i + 1}</span>{name}</button>)}
    </nav>
    {warnings.length > 0 && <ul className="home-warnings" aria-label="Layout warnings">{warnings.map((w, i) => <li key={i}><TriangleAlert size={13} aria-hidden="true" />{w.message}</li>)}</ul>}

    {step === 'Type' && <>
      <p className="cad-help">What is this cabinet for? Each layout starts with sensible sizes and inside fittings.</p>
      <div className="home-layout-cards">
        {layoutsFor(presetId).map(id => { const p = presetById(id)!; return <button key={id} type="button" className="home-layout-card" aria-pressed={id === presetId} onClick={() => switchLayout(id)}>
          <TemplateImage id={id}/><strong>{p.label}</strong><small>{p.description}</small>{id === presetId && <Check size={14} className="home-layout-check" aria-hidden="true" />}
        </button>; })}
      </div>
      <details className="home-other-cabinets"><summary>Change to a different cabinet</summary>
        <div className="home-chip-row">{CATALOG.filter(entry => entry.cabinet && !entry.hidden && !layoutsFor(presetId).includes(entry.cabinet)).map(entry => <button key={entry.id} type="button" onClick={() => switchLayout(entry.cabinet!)}>{entry.label}</button>)}</div>
      </details>
    </>}

    {step === 'Size' && <>
      <p className="cad-help">Sizes are checked against what this cabinet can be built at. Type any unit, e.g. 1.2m or 4&apos; 6&quot;.</p>
      <fieldset className="cad-fields">
        <Length label="Width" mm={f.width} onCommit={width => size({ width })} />
        <Length label="Height" mm={f.height} onCommit={height => size({ height })} />
        <Length label="Depth" mm={f.depth} onCommit={depth => size({ depth })} />
        {item.liftable && <Length label="Height above floor" mm={f.elevation} onCommit={elevation => size({ elevation })} />}
        <p className="cad-readonly">Allowed: W {formatMeasurement(item.limits.width.min, unit)}–{formatMeasurement(item.limits.width.max, unit)} · H {formatMeasurement(item.limits.height.min, unit)}–{formatMeasurement(item.limits.height.max, unit)} · D {formatMeasurement(item.limits.depth.min, unit)}–{formatMeasurement(item.limits.depth.max, unit)}</p>
      </fieldset>
      {f.anchor && <div className="cad-dialog-actions"><button type="button" onClick={fitWall}>Fit to the free wall width</button></div>}
      {hints.length > 0 && <ul className="home-hints">{hints.map(hint => <li key={hint}>{hint}</li>)}</ul>}
    </>}

    {step === 'Doors' && <>
      {!hasDoors && <p className="cad-help">This layout is open-fronted. Pick a layout with doors in step 1 to add doors.</p>}
      {hasDoors && <>
        <fieldset className="home-choice-list" aria-label="Door style">
          {DOOR_STYLES.map(style => <label key={style.value} className="home-choice"><input type="radio" name={`doors-${f.id}`} checked={(f.params.doors ?? 'preset') === style.value} onChange={() => option('doors', style.value as DoorStyle)} /><span><strong>{style.label}</strong><small>{style.hint}</small></span></label>)}
        </fieldset>
        <div className="home-segment" role="group" aria-label="How the doors open">
          {(['preset', 'hinged', 'sliding'] as const).map(kind => <button key={kind} type="button" aria-pressed={(f.params.doorKind ?? 'preset') === kind} onClick={() => option('doorKind', kind)}>{kind === 'preset' ? 'As designed' : kind === 'hinged' ? 'Hinged' : 'Sliding'}</button>)}
        </div>
        <div className="home-segment" role="group" aria-label="Hinge side">
          {(['auto', 'left', 'right'] as const).map(side => <button key={side} type="button" aria-pressed={(f.params.hinge ?? 'auto') === side} onClick={() => option('hinge', side)}>{side === 'auto' ? 'Hinges: automatic' : `Hinges on the ${side}`}</button>)}
        </div>
        <div className="home-chip-row" role="group" aria-label="Handles">
          <span>Handles</span>{HANDLES.map(handle => <button key={handle.value} type="button" aria-pressed={(f.params.handle ?? 'preset') === handle.value} onClick={() => option('handle', handle.value as HandleStyle)}>{handle.label}</button>)}
        </div>
        <p className="cad-help">Glass doors and glass shelves are bought in and listed in the glass &amp; hardware schedule; the cabinet body still goes to the CNC.</p>
      </>}
    </>}

    {step === 'Review' && review && <>
      {review.overall && <p className="cad-help">Overall with fronts: {formatMeasurement(review.overall.width, unit)} × {formatMeasurement(review.overall.height, unit)} × {formatMeasurement(review.overall.depth, unit)}.</p>}
      <p className="cad-help">{review.panels} board panels go to the cut list. Bought-in items:</p>
      {review.purchased.length ? <table className="home-schedule"><thead><tr><th>Item</th><th>Spec</th><th>Qty</th></tr></thead><tbody>
        {scheduleTotals(review.purchased).map((row, i) => <tr key={i}><td>{row.label}</td><td>{row.spec}{row.widthMm ? ` · ${formatMeasurement(row.widthMm, unit)} × ${formatMeasurement(row.heightMm ?? 0, unit)}` : ''}{row.totalLengthMm ? ` · ${formatMeasurement(row.totalLengthMm, unit)}` : ''}</td><td>{row.quantity} {row.unit}</td></tr>)}
      </tbody></table> : <p className="cad-help">None — board only.</p>}
      {review.edgeBanding.length > 0 && <p className="cad-help">Edge banding: {review.edgeBanding.map(line => `${line.edges} edges, ${(line.withTrimMm / 1000).toFixed(1)} m with trim${line.thicknessMm ? ` (${line.thicknessMm} mm band)` : ''}`).join('; ')}.</p>}
      {review.boring.length > 0 && <p className="cad-help">Drilling for review (not machine output): {review.boring.map(b => `${b.holes} ${b.kind === 'hinge-cup' ? 'hinge cups' : b.kind === 'hinge-plate' ? 'hinge plate holes' : b.kind === 'shelf-pin' ? 'shelf-pin holes' : b.kind === 'slide' ? 'slide screw holes' : b.kind === 'cable' ? 'cable outlets' : 'joint fittings'}`).join(', ')}.</p>}
      {review.warnings.length > 0 && <ul className="home-hints">{review.warnings.map(w => <li key={w}>{w}</li>)}</ul>}
    </>}

    {step === 'Advanced' && <>
      <p className="cad-help">Edit compartments, shelves, hanging and drawers directly. Saving here keeps your layout as a custom design; resizing later keeps it.</p>
      {custom && <div className="cad-dialog-actions"><button type="button" onClick={() => change({ ...f, params: { ...f.params, custom: 'no' } })}><RotateCcw size={14} />Back to the designed layout</button></div>}
      {isCabinetProduct(f.product) && <CabinetConfig input={draft ?? f.cabinet} disabled={false} onChange={value => setDraft(value as FurnitureInput)}
        onCancel={() => setDraft(null)}
        onApply={() => {
          if (!draft) return;
          setDraft(null);
          change({ ...f, width: draft.widthMm, height: draft.heightMm, depth: draft.depthMm, ...(item.liftable && draft.elevationMm !== undefined ? { elevation: draft.elevationMm } : {}), cabinet: draft, params: { ...f.params, custom: 'yes' } });
        }} />}
    </>}

    {errors.length > 0 && <div role="alert" className="cad-error">{errors.map(e => <p key={e}>{e}</p>)}</div>}
  </div>;
}
