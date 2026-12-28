'use client';

import { useState } from 'react';
import { EditorDialog } from '@/components/furniture/editor-dialog';
import { USUAL, parseLength as parseWritten } from '@/lib/home/import/drawing-scale';
import { TRACE_TOLERANCE_MM, rotatePlace, scalePlace, straighten, traceDistance, withScale, type ScaleSource } from '@/lib/home/trace';
import { UNIT_SHORT, formatMeasurement, parseLength, type MeasurementUnit } from '@/lib/measurement';
import type { Trace, TraceMode } from './use-trace';

const HOW: Record<ScaleSource, string> = { points: 'Set from two points.', list: 'Set from the scale list.', written: 'Taken from the sizes written in the drawing.', file: 'Given in the file.' };
const NEXT: Record<TraceMode, string> = {
  move: 'Drag the picture to move it.', scale: 'Click two points whose real distance you know. A long distance gives a better size.',
  check: 'Click two other points whose real distance you know, best in the other direction.', level: 'Click two points along one straight wall. The picture turns until that wall is level or upright.',
  crop: 'Drag the four handles to hide the parts you do not need.',
};

/** Size, place and look of the picture behind the plan. */
export function TracePanel({ trace, unit, onAdd, onClose }: { trace: Trace; unit: MeasurementUnit; onAdd: () => void; onClose: () => void }) {
  const { picture, place, mode, points } = trace, [removing, setRemoving] = useState(false);
  if (!picture || !place) return <EditorDialog docked title="Trace a picture" onClose={onClose}><div className="home-inspector">
    <p className="cad-help">Put a scan, a photo or a PDF behind the plan at its real size, then draw the walls on top.</p>
    {trace.message && <p role="alert" className="cad-error">{trace.message}</p>}
    <div className="cad-dialog-actions"><button type="button" className="cad-primary" onClick={onAdd}>Choose a file…</button></div>
  </div></EditorDialog>;
  const off = place.locked, set = (patch: Partial<typeof place>) => trace.change({ ...place, ...patch });
  const modeButton = (value: TraceMode, label: string) => <button type="button" aria-pressed={mode === value} disabled={off && value !== 'check'} onClick={() => trace.choose(mode === value ? 'move' : value)}>{label}</button>;
  const distance = points.length === 2 ? traceDistance(place, points[0], points[1]) : 0, difference = place.check ? place.check.drawn - place.check.real : 0, good = Math.abs(difference) <= TRACE_TOLERANCE_MM;
  const usual = USUAL.map(u => ({ ...u, mm: u.scale }));
  return <EditorDialog docked title="Trace a picture" onClose={onClose}><div className="home-inspector home-trace">
    <p className="cad-readonly">{picture.name}</p>
    {trace.message && <p role="alert" className="cad-error">{trace.message}</p>}
    <h3 className="cad-section-title">Size</h3>
    {place.scale ? <p className="cad-help">{HOW[place.scale]}{!place.check && ' Check a second distance before you draw.'}</p> : <p role="alert" className="cad-error">The size is not set. Set it before you draw, or every wall will be wrong.</p>}
    <div className="cad-dialog-actions">{modeButton('scale', 'Set size')}{modeButton('check', 'Check a distance')}</div>
    {(mode === 'scale' || mode === 'check') && (distance > 0
      ? <RealLength key={`${mode}-${points[0].x}-${points[1].x}`} label={mode === 'scale' ? 'Real distance' : `Drawn: ${formatMeasurement(Math.round(distance * 10) / 10, unit)}. Real distance`} action={mode === 'scale' ? 'Set' : 'Compare'} unit={unit}
        onSet={mm => { if (mode === 'scale') { trace.change(scalePlace(place, points[0], points[1], mm)); trace.choose('check'); } else { trace.change({ ...place, check: { drawn: distance, real: mm } }); trace.setPoints([]); } }} />
      : <p className="cad-help" role="status">{NEXT[mode]}{points.length === 1 && ' One point is set.'}</p>)}
    {place.check && <p role="status" className={good ? 'cad-help' : 'cad-error'} data-testid="trace-check">Check: drawn {formatMeasurement(Math.round(place.check.drawn * 10) / 10, unit)}, real {formatMeasurement(Math.round(place.check.real * 10) / 10, unit)}. Difference {Math.abs(difference).toFixed(1)} mm ({(Math.abs(difference) / 25.4).toFixed(2)} in). {good ? 'Good: within 1/2 inch.' : 'Too large: more than 1/2 inch. Set the size again, or use a flatter scan.'}</p>}
    {place.scale && picture.source === 'picture' && place.mm > TRACE_TOLERANCE_MM / 2 && <p role="status" className="cad-help">One dot of this picture is {place.mm.toFixed(0)} mm wide, so 1/2 inch is hard to reach. Use a sharper scan if you have one, and type the lengths you know.</p>}
    {picture.source === 'pdf' && picture.paper && <fieldset className="cad-fields"><label>Drawing scale<select disabled={off} value="" onChange={event => { const choice = usual[Number(event.target.value)]; if (event.target.value !== '' && choice) trace.change(withScale(place, choice.mm / picture.paper!, 'list')); }}>
      <option value="">{usual.find(u => Math.abs(u.mm / picture.paper! / place.mm - 1) < 1e-4)?.name ?? 'Choose…'}</option>{usual.map((u, i) => <option key={u.name} value={i}>{u.name}</option>)}</select></label></fieldset>}
    <h3 className="cad-section-title">Place</h3>
    <div className="cad-dialog-actions">{modeButton('level', 'Straighten')}<button type="button" disabled={off} onClick={() => trace.change(rotatePlace(place, 90))}>Turn 90°</button>{modeButton('crop', mode === 'crop' ? 'Finish crop' : 'Crop')}</div>
    {(mode === 'move' || mode === 'level' || mode === 'crop') && <p className="cad-help">{off ? 'The picture is locked.' : NEXT[mode]}</p>}
    {mode === 'level' && points.length === 2 && <div className="cad-dialog-actions"><button type="button" className="cad-primary" onClick={() => { trace.change(straighten(place, points[0], points[1])); trace.choose('move'); }}>Straighten now</button></div>}
    <fieldset className="cad-fields"><Angle key={place.rotation} value={place.rotation} disabled={off} onChange={angle => trace.change(rotatePlace(place, angle - place.rotation))} /></fieldset>
    {place.crop.join() !== `0,0,${picture.width},${picture.height}` && <div className="cad-dialog-actions"><button type="button" disabled={off} onClick={() => set({ crop: [0, 0, picture.width, picture.height] })}>Show the whole picture</button></div>}
    <h3 className="cad-section-title">Look</h3>
    <label className="home-trace-row">Strength<input type="range" min={10} max={100} step={5} value={Math.round(place.fade * 100)} onChange={event => set({ fade: Number(event.target.value) / 100 })} /></label>
    <label className="home-trace-row"><input type="checkbox" checked={place.locked} onChange={event => { set({ locked: event.target.checked }); trace.choose('move'); }} />Lock the picture</label>
    <label className="home-trace-row"><input type="checkbox" checked={place.hidden} onChange={event => set({ hidden: event.target.checked })} />Hide the picture</label>
    {picture.lines.length > 0 && <label className="home-trace-row"><input type="checkbox" checked={trace.thickness} onChange={event => trace.setThickness(event.target.checked)} />Take the wall thickness from the drawing</label>}
    <p className="cad-help">The picture is kept in this browser with this home. It is not in Download layout, and Undo does not change it.</p>
    <div className="cad-dialog-actions">{!removing ? <><button type="button" onClick={onAdd}>Change file…</button><button type="button" onClick={() => setRemoving(true)}>Remove…</button></>
      : <><span className="cad-error">Remove the picture? Your walls stay.</span><button type="button" className="btn btn-danger" onClick={() => { setRemoving(false); void trace.remove(); }}>Remove</button><button type="button" onClick={() => setRemoving(false)}>Keep</button></>}</div>
  </div></EditorDialog>;
}

/** Accepts the units of the app and the way sizes are written on drawings, such as 11'-1 1/2". */
export const typedLength = (text: string, unit: MeasurementUnit) => { const mm = parseLength(text, unit); return mm > 0 ? mm : parseWritten(text) ?? NaN; };

function RealLength({ label, action, unit, onSet }: { label: string; action: string; unit: MeasurementUnit; onSet: (mm: number) => void }) {
  const [text, setText] = useState(''), mm = typedLength(text, unit), ready = mm >= 10;
  return <form className="cad-fields home-trace-length" onSubmit={event => { event.preventDefault(); if (ready) onSet(mm); }}>
    <label>{label} ({UNIT_SHORT[unit]})<input autoFocus autoComplete="off" value={text} placeholder={`e.g. 11' 1" or 3378mm`} aria-invalid={text !== '' && !ready} onChange={event => setText(event.target.value)} /></label>
    <button type="submit" className="cad-primary" disabled={!ready}>{action}</button>
  </form>;
}
function Angle({ value, disabled, onChange }: { value: number; disabled: boolean; onChange: (angle: number) => void }) {
  const [text, setText] = useState(String(Math.round(value * 100) / 100)), angle = Number(text);
  const apply = () => { if (text.trim() !== '' && Number.isFinite(angle) && Math.abs(angle) <= 360 && Math.abs(angle - value) > 0.005) onChange(angle); };
  return <label>Angle (degrees)<input inputMode="decimal" disabled={disabled} value={text} onChange={event => setText(event.target.value)} onBlur={apply} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); apply(); } }} /></label>;
}
