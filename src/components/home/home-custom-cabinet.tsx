'use client';

import { useEffect, useMemo, useState } from 'react';
import { DOOR_STYLES } from '@/lib/home/cabinetry';
import { groupOf } from '@/lib/home/cabinet-group';
import { deleteElements } from '@/lib/home/geometry';
import { KEEP, MAX_PARTS, PART_INSIDES, partCount, partWidths, customPieces, placeCustom, readCustom, type CustomCabinet, type CustomPart, type PartInside } from '@/lib/home/custom-cabinet';
import { faceGeometry, freeSpans, type Face } from '@/lib/home/elevation';
import type { HomeData } from '@/lib/home/model';
import { UNIT_SHORT, formatMeasurement, lengthText, parseLength, type MeasurementUnit } from '@/lib/measurement';
import type { Outline } from './home-elevation';

/** A length that is read while the user types. An empty field gives null. */
function LengthInput({ label, mm, placeholder, unit, onChange }: { label: string; mm: number | null; placeholder?: string; unit: MeasurementUnit; onChange: (mm: number | null) => void }) {
  const [raw, setRaw] = useState<string | null>(null), bad = raw !== null && raw.trim() !== '' && !Number.isFinite(parseLength(raw, unit));
  return <input aria-label={label} aria-invalid={bad || undefined} inputMode="decimal" placeholder={placeholder} value={raw ?? (mm === null ? '' : lengthText(mm, unit))}
    onChange={event => { const next = event.target.value, value = parseLength(next, unit); setRaw(next); if (!next.trim()) onChange(null); else if (Number.isFinite(value)) onChange(value); }} onBlur={() => setRaw(null)} />;
}

/** One cabinet of any size on this wall. The app divides it into parts that the workshop can build. */
export function CustomCabinetForm({ edit, home: all, face, unit, onOutlines, onDone, onClose }: { edit: string | null; home: HomeData; face: Face; unit: MeasurementUnit; onOutlines: (outlines: Outline[]) => void; onDone: (next: HomeData, ids: string[]) => void; onClose: () => void }) {
  const g = useMemo(() => faceGeometry(deleteElements(all, groupOf(all, edit).map(part => part.id)), face), [all, edit, face]);
  const [first] = useState(() => { const old = groupOf(all, edit), read = old.length ? readCustom(all, old) : null; return read && !('error' in read) ? read.cabinet : null; });
  const [height, setHeight] = useState(first?.height ?? 2100), [depth, setDepth] = useState(first?.depth ?? 600), [elevation, setElevation] = useState(first?.elevation ?? 0), [doors, setDoors] = useState(first?.doors ?? 'preset');
  const [start, setStart] = useState<number | null>(null), [typed, setTyped] = useState<number | null>(first?.width ?? null), [parts, setParts] = useState<CustomPart[] | null>(first?.parts ?? null);
  const spans = useMemo(() => g ? freeSpans(g, elevation, elevation + height).filter(([a, b]) => b - a >= 300).sort((a, b) => (b[1] - b[0]) - (a[1] - a[0])) : [], [g, elevation, height]);
  // A placed cabinet stays where it is until another place is chosen.
  const own = first && start === null ? spans.find(([a, b]) => first.from >= a - 1 && first.from < b) : undefined;
  const span = own ?? spans.find(([a]) => a === start) ?? spans[0], width = typed ?? (span ? span[1] - span[0] : 0);
  const list = useMemo<CustomPart[]>(() => parts ?? Array.from({ length: partCount(width) }, () => ({ inside: 'custom-hanging' })), [parts, width]);
  const cabinet = useMemo<CustomCabinet | null>(() => span ? { from: own && first ? Math.max(span[0], Math.min(first.from, span[1] - width)) : span[0], width, height, depth, elevation, doors, parts: list } : null, [own, first, span, width, height, depth, elevation, doors, list]);
  const show = useMemo(() => (mm: number) => formatMeasurement(Math.round(mm * 10) / 10, unit), [unit]);
  const result = useMemo(() => cabinet ? placeCustom(all, face, cabinet, () => crypto.randomUUID(), show, groupOf(all, edit)) : { error: 'This wall has no free space at this height.' }, [all, edit, face, cabinet, show]);
  const error = 'error' in result ? result.error : '', hung = elevation > 0, widths = partWidths(width, list, show);
  useEffect(() => { const pieces = cabinet ? customPieces(cabinet) : []; onOutlines(Array.isArray(pieces) ? pieces : []); return () => onOutlines([]); }, [cabinet, onOutlines]);

  const change = (i: number, patch: Partial<CustomPart>) => setParts(list.map((part, k) => k === i ? { ...part, ...patch } : part));
  const count = (n: number) => setParts(Array.from({ length: n }, (_, i) => ({ inside: list[Math.min(i, list.length - 1)].inside })));
  const resize = (mm: number | null) => { setTyped(mm); if (mm !== null && parts && !parts.some(part => part.width) && partCount(mm) !== parts.length) setParts(Array.from({ length: partCount(mm) }, (_, i) => ({ inside: parts[Math.min(i, parts.length - 1)].inside }))); };
  return <form className="home-fill home-custom" aria-label={first ? 'Change whole cabinet' : 'Custom cabinet'} onSubmit={event => { event.preventDefault(); if (!('error' in result)) onDone(result.home, result.ids); }}>
    <label>Where<select value={span ? span[0] : ''} onChange={event => { setStart(Number(event.target.value)); setTyped(null); setParts(null); }}>{spans.length ? spans.map(([a, b]) => <option key={a} value={a}>{show(b - a)} free · from {show(a - (g?.clear[0] ?? 0))}</option>) : <option value="">No free space at this height</option>}</select></label>
    <div className="grid grid-cols-2 gap-2">
      <label>Width ({UNIT_SHORT[unit]})<LengthInput label="Width" mm={width} unit={unit} onChange={resize} /></label>
      <label>Height ({UNIT_SHORT[unit]})<LengthInput label="Height" mm={height} unit={unit} onChange={mm => setHeight(mm ?? 0)} /></label>
      <label>Depth ({UNIT_SHORT[unit]})<LengthInput label="Depth" mm={depth} unit={unit} onChange={mm => setDepth(mm ?? 0)} /></label>
      <label>Above the floor ({UNIT_SHORT[unit]})<LengthInput label="Above the floor" mm={elevation} unit={unit} onChange={mm => setElevation(Math.max(0, mm ?? 0))} /></label>
    </div>
    <button type="button" className="btn" onClick={() => g && setHeight(g.height - elevation)}>Up to the ceiling</button>
    <label>Doors<select value={doors} onChange={event => setDoors(event.target.value)}>{first?.doors === KEEP && <option value={KEEP}>Different, as placed</option>}{DOOR_STYLES.map(style => <option key={style.value} value={style.value}>{style.value === 'preset' ? 'Plain' : style.label}</option>)}</select></label>
    <label>Number of parts<select value={list.length} onChange={event => count(Number(event.target.value))}>{Array.from({ length: MAX_PARTS }, (_, i) => i + 1).filter(n => n === list.length || (width / n >= 300 && width / n <= 1200)).map(n => <option key={n} value={n}>{n}{width && !list.some(part => part.width) ? ` × ${show(width / n)}` : ''}</option>)}</select></label>
    <ul className="flex flex-col gap-2" aria-label="Parts, from left to right">{list.map((part, i) => <li key={i} className="grid grid-cols-[16px_1fr_96px] items-center gap-2"><span>{i + 1}</span>
      <select aria-label={`Inside of part ${i + 1}`} value={hung ? 'wall' : part.inside} disabled={hung} onChange={event => change(i, { inside: event.target.value as PartInside })}>{hung ? <option value="wall">Shelves</option> : PART_INSIDES.map(inside => <option key={inside.value} value={inside.value}>{inside.label}</option>)}</select>
      <LengthInput label={`Width of part ${i + 1}`} mm={part.width ?? null} placeholder={Array.isArray(widths) ? lengthText(widths[i], unit) : 'Rest'} unit={unit} onChange={mm => change(i, { width: mm ?? undefined })} /></li>)}</ul>
    <p className="cad-help">Type a width only where you need one. The other parts share the rest.</p>
    {error && <p role="alert" className="cad-error">{error}</p>}
    <div className="cad-dialog-actions"><button type="button" onClick={onClose}>Cancel</button><button type="submit" className="cad-primary" disabled={Boolean(error)}>{first ? 'Apply changes' : 'Place cabinet'}</button></div>
  </form>;
}
