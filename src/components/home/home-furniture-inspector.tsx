'use client';

import { useMemo, useState } from 'react';
import { Lock, LockOpen, Magnet, Minus, Plus, TriangleAlert, Unlink } from 'lucide-react';
import { MeasurementInput } from '@/components/measurement/measurement-input';
import { catalogItem, reconcile, type NumberParam } from '@/lib/home/catalog';
import { updateElement } from '@/lib/home/geometry';
import { homeData, type Furniture, type HomeData } from '@/lib/home/model';
import { snapFurniture } from '@/lib/home/placement';
import { layoutWarnings } from '@/lib/home/clearances';
import { formatMeasurement, measurementNumber, type MeasurementUnit } from '@/lib/measurement';

/** Length that commits once on blur/Enter, so each edit is a single undo step. */
function Length({ label, mm, onCommit }: { label: string; mm: number; onCommit: (mm: number) => void }) {
  const [raw, setRaw] = useState<string | null>(null);
  const commit = () => { if (raw === null) return; const next = measurementNumber(raw); setRaw(null); if (Number.isFinite(next) && next !== mm) onCommit(next); };
  return <div onBlur={commit} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); commit(); } }}>
    <MeasurementInput label={label} value={raw ?? String(Math.round(mm * 10) / 10)} onChange={setRaw} />
  </div>;
}

/** − value + stepper for counts (seats) and inches (screen size). */
function Stepper({ spec, value, onChange }: { spec: NumberParam; value: number; onChange: (value: number) => void }) {
  const set = (next: number) => onChange(Math.min(spec.max, Math.max(spec.min, next)));
  return <div className="home-stepper" role="group" aria-label={spec.label}>
    <span>{spec.label}</span>
    <div><button type="button" aria-label={`Fewer ${spec.label.toLowerCase()}`} disabled={value <= spec.min} onClick={() => set(value - spec.step)}><Minus size={14} /></button>
      <output aria-live="polite">{value}{spec.unit === 'inch' ? '″' : ''}</output>
      <button type="button" aria-label={`More ${spec.label.toLowerCase()}`} disabled={value >= spec.max} onClick={() => set(value + spec.step)}><Plus size={14} /></button></div>
  </div>;
}

export function FurnitureInspector({ home, f, unit, onCommit }: { home: HomeData; f: Furniture; unit: MeasurementUnit; onCommit: (next: HomeData) => void }) {
  const [error, setError] = useState('');
  const warnings = useMemo(() => layoutWarnings(home).filter(w => w.id === f.id), [home, f.id]);
  const item = catalogItem(f.product);
  if (!item) return <p className="cad-help">This item is not in the catalog.</p>;
  const change = (next: Furniture, kind: 'preset' | 'param' | 'size' | 'pose') => {
    const reconciled = kind === 'pose' ? next : reconcile(item, next, kind);
    const result = updateElement(home, reconciled);
    if (!homeData(result)) { setError('That value is outside what this item allows.'); return; }
    setError('');
    onCommit(result);
  };
  const limits = (key: 'width' | 'depth' | 'height') => `${formatMeasurement(item.limits[key].min, unit)} – ${formatMeasurement(item.limits[key].max, unit)}`;
  const wall = f.anchor ? home.elements[f.anchor.wallId] : undefined;

  return <div className="home-inspector">
    <p className="cad-help">{item.description}{item.clearance ? ` ${item.clearance.reason}.` : ''}</p>
    {warnings.length > 0 && <ul className="home-warnings" aria-label="Layout warnings">{warnings.map((w, i) => <li key={i}><TriangleAlert size={13} aria-hidden="true" />{w.message}</li>)}</ul>}
    {item.presets.length > 0 && <fieldset className="cad-fields">
      <label style={{ gridColumn: '1 / -1' }}>Size
        <select value={String(f.params.preset ?? 'custom')} onChange={event => change({ ...f, params: { ...f.params, preset: event.target.value } }, 'preset')}>
          {item.presets.map(preset => <option key={preset.id} value={preset.id}>{preset.label}</option>)}
          <option value="custom">Custom size</option>
        </select>
      </label>
    </fieldset>}
    {item.params.length > 0 && <fieldset className="cad-fields">
      {item.params.map(spec => spec.kind === 'number'
        ? <Stepper key={spec.key} spec={spec} value={Number(f.params[spec.key] ?? item.defaults.params[spec.key] ?? spec.min)} onChange={value => change({ ...f, params: { ...f.params, [spec.key]: value } }, 'param')} />
        : <label key={spec.key}>{spec.label}
          <select value={String(f.params[spec.key] ?? item.defaults.params[spec.key])} onChange={event => change({ ...f, params: { ...f.params, [spec.key]: event.target.value } }, 'param')}>
            {spec.options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>)}
    </fieldset>}
    <fieldset className="cad-fields">
      <Length label="Width" mm={f.width} onCommit={width => change({ ...f, width }, 'size')} />
      <Length label="Depth" mm={f.depth} onCommit={depth => change({ ...f, depth }, 'size')} />
      <Length label="Height" mm={f.height} onCommit={height => change({ ...f, height }, 'size')} />
      {(item.liftable || f.elevation > 0) && <Length label="Height above floor" mm={f.elevation} onCommit={elevation => change({ ...f, elevation }, 'size')} />}
      <p className="cad-readonly">Allowed: W {limits('width')} · D {limits('depth')} · H {limits('height')}</p>
    </fieldset>
    <fieldset className="cad-fields">
      <label>Rotation (°)<input type="number" step={15} min={-360} max={360} defaultValue={Math.round(f.rotation)} key={`${f.id}-${f.rotation}`} disabled={f.locked}
        onBlur={event => { const rotation = Number(event.target.value); if (Number.isFinite(rotation) && rotation !== f.rotation) { const { anchor: _wall, ...free } = f; void _wall; change({ ...free, rotation: ((rotation % 360) + 360) % 360 }, 'pose'); } }}
        onKeyDown={event => { if (event.key === 'Enter') (event.target as HTMLInputElement).blur(); }} /></label>
      <label>Tag<input defaultValue={f.tag} key={`${f.id}-tag-${f.tag}`} maxLength={16} onBlur={event => { const tag = event.target.value.trim().toUpperCase(); if (/^[\w-]{1,16}$/.test(tag) && tag !== f.tag) change({ ...f, tag }, 'pose'); }} /></label>
      <p className="cad-readonly">{wall ? `Attached to a wall — it moves with the wall. Gap ${formatMeasurement(f.anchor!.gap, unit)}.` : 'Free-standing.'} Click a blue distance in the plan to type an exact gap.</p>
    </fieldset>
    <div className="cad-dialog-actions">
      {f.anchor
        ? <button type="button" onClick={() => { const { anchor: _wall, ...free } = f; void _wall; change(free, 'pose'); }}><Unlink size={15} />Detach from wall</button>
        : item.wallFriendly && <button type="button" onClick={() => { const snapped = snapFurniture(home, f, f, false); if (snapped.anchor) change(snapped, 'pose'); else setError('No wall close enough. Drag it nearer to a wall first.'); }}><Magnet size={15} />Attach to nearest wall</button>}
      <button type="button" aria-pressed={Boolean(f.locked)} onClick={() => change({ ...f, locked: !f.locked || undefined }, 'pose')}>{f.locked ? <Lock size={15} /> : <LockOpen size={15} />}{f.locked ? 'Locked' : 'Lock position'}</button>
    </div>
    {error && <p role="alert" className="cad-error">{error}</p>}
  </div>;
}
