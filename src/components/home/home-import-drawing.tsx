'use client';

import { cloneElement, useMemo, useState, type MouseEvent, type ReactElement, type ReactNode, type SVGProps } from 'react';
import { USUAL, parseLength } from '@/lib/home/import/drawing-scale';
import { rectOf } from '@/lib/home/import/drawing';
import { ROLES, type Role, type Roles } from '@/lib/home/import/layer-roles';
import { ImportError, type DraftFurniture, type DraftOpening, type PlanDraft, type PlanSide } from '@/lib/home/import/plan-draft';
import { UNIT_CHOICES, draftFromDrawing, type DrawingFile, type Fixes } from '@/lib/home/import/read-drawing';
import type { Vec } from '@/lib/home/model';

const secondary = 'button inline-flex items-center justify-center min-h-10 gap-2 rounded-[7px] pt-[10px] pr-4 pb-[10px] pl-4 text-[length:12px] font-[550] whitespace-nowrap [&:disabled]:opacity-[.75] secondary bg-surface text-ink [border:1px_solid_var(--border)] [&:hover]:bg-elevated';
const field = 'min-h-10 px-3 rounded-[7px] bg-canvas text-ink [border:1px_solid_var(--border)] text-[length:13px]';

/** 3378 mm (11' 1") */
export function lengthText(mm: number): string {
  const eighths = Math.round(mm / 25.4 * 8), feet = Math.floor(eighths / 96), inches = Math.floor((eighths - feet * 96) / 8), rest = eighths % 8, part = rest ? ` ${rest % 4 === 0 ? '1/2' : rest % 2 === 0 ? `${rest / 2}/4` : `${rest}/8`}` : '';
  return `${Math.round(mm).toLocaleString('en-US')} mm (${feet}' ${inches}${part}")`;
}

/** Settles the size and the layers of a drawing, then shows the plan that follows from them. */
export function DrawingSetup({ file, onClose, onTrace, children }: { file: DrawingFile; onClose: () => void; /** The scale in mm for one drawing unit, and whether the user set it. */ onTrace: (scale: number | null, own: boolean) => void; children: (draft: PlanDraft, settings: ReactNode, onRescale: (factor: number) => void) => ReactNode }) {
  const [roles, setRoles] = useState<Roles>(file.guess.roles), [scale, setScale] = useState<number | null>(file.scale);
  const result = useMemo(() => {
    if (!scale) return null;
    try { return { draft: draftFromDrawing(file, roles, scale) }; } catch (problem) { return { error: problem instanceof ImportError ? problem.message : 'This drawing could not be read.' }; }
  }, [file, roles, scale]);
  const raw = useMemo(() => file.drawing.inks.map(ink => (ink.closed ? [...ink.points, ink.points[0]] : ink.points).map(p => ({ x: p.x, y: -p.y }))), [file]);
  const settings = <><ScaleSettings file={file} scale={scale} onChange={setScale} /><LayerSettings file={file} roles={roles} open={!result?.draft || file.guess.unknown.length + file.guess.guessed.length > 0} onChange={setRoles} /></>;
  if (scale && result?.draft) return children(result.draft, settings, factor => setScale(scale * factor));
  return <div className="text-[length:13px] flex flex-col gap-5 mt-4">
    {result?.error && <p role="alert" className="text-danger-ink">{result.error}</p>}
    {!scale && <><p role="alert" className="font-[550]">{file.source !== 'pdf' ? `This ${file.source.toUpperCase()} does not say which unit it is drawn in. Choose the unit.` : 'The size of this drawing is not clear. Choose its scale, or measure a distance you know.'}</p>
      <RawPicture lines={raw} onLength={(units, mm) => setScale(mm / units)} /></>}
    {settings}
    <div className="flex justify-end gap-[10px]"><button type="button" className={secondary} onClick={() => onTrace(scale, scale !== file.scale)}>Trace it instead</button><button type="button" className={secondary} onClick={onClose}>Cancel</button></div>
  </div>;
}

function ScaleSettings({ file, scale, onChange }: { file: DrawingFile; scale: number | null; onChange: (scale: number) => void }) {
  const choices = file.source !== 'pdf' ? UNIT_CHOICES : USUAL.map(u => ({ label: u.name, scale: u.scale })), index = scale === null ? -1 : choices.findIndex(c => Math.abs(c.scale / scale - 1) < 1e-6);
  const why = scale === null ? '' : scale !== file.scale ? 'Set by you.' : file.source !== 'pdf' ? 'Given in the file.' : `${file.found!.agree} of ${file.found!.total} written sizes agree.`;
  return <label className="block text-[length:12px] text-muted">{file.source !== 'pdf' ? 'Drawing unit' : 'Drawing scale'}
    <select className={`${field} w-full mt-1`} value={index < 0 ? '' : index} onChange={event => { const choice = choices[Number(event.target.value)]; if (event.target.value !== '' && choice) onChange(choice.scale); }}>
      {index < 0 && <option value="">{scale === null ? 'Choose…' : 'Measured'}</option>}{choices.map((c, i) => <option key={c.label} value={i}>{c.label}</option>)}
    </select>{why && <span className="block mt-1">{why}</span>}</label>;
}

function LayerSettings({ file, roles, open, onChange }: { file: DrawingFile; roles: Roles; open: boolean; onChange: (roles: Roles) => void }) {
  const { guessed, unknown } = file.guess, order = [...unknown, ...guessed, ...file.drawing.layers.filter(l => !unknown.includes(l) && !guessed.includes(l))];
  return <details open={open}><summary className="font-[550] cursor-pointer">Layers ({order.length}){unknown.length > 0 && `, ${unknown.length} not known`}</summary>
    {unknown.length + guessed.length > 0 && <p className="mt-1 text-[length:12px]">Some layer names are not known. Check what each layer holds.</p>}
    <ul className="mt-2 max-h-[240px] overflow-auto">{order.map(layer => <li key={layer} className="py-1"><label className="grid grid-cols-[1fr_1fr] gap-2 items-center text-[length:12px]"><span className="wrap-anywhere">{layer}</span>
      <select className={field} value={roles[layer]} onChange={event => onChange({ ...roles, [layer]: event.target.value as Role })}>{Object.entries(ROLES).map(([role, label]) => <option key={role} value={role}>{label}</option>)}</select></label></li>)}</ul></details>;
}

const SIDES: Record<PlanSide, string> = { up: 'top', down: 'bottom', left: 'left', right: 'right' };
/** Corrects a door whose kind was only guessed. */
export function OpeningFix({ opening, onChange }: { opening: DraftOpening; onChange: (fix: Fixes['openings'][string]) => void }) {
  const upright = opening.box.y1 - opening.box.y0 > opening.box.x1 - opening.box.x0, hinges: PlanSide[] = upright ? ['up', 'down'] : ['left', 'right'], swings: PlanSide[] = upright ? ['left', 'right'] : ['up', 'down'];
  const choices = [{ label: 'Sliding door', kind: 'sliding' as const, hinge: null, swing: null }, { label: 'Opening without a door', kind: 'open' as const, hinge: null, swing: null },
    ...hinges.flatMap(hinge => swings.map(swing => ({ label: `Door, hinge ${SIDES[hinge]}, opens to ${SIDES[swing]}`, kind: 'swing' as const, hinge, swing }))), ...swings.map(swing => ({ label: `Double door, opens to ${SIDES[swing]}`, kind: 'double' as const, hinge: null, swing }))];
  return <select aria-label={`Kind of opening ${opening.id}`} className={`${field} w-full mt-2`} defaultValue="" onChange={event => { const { kind, hinge, swing } = choices[Number(event.target.value)]; onChange({ kind, hinge, swing }); }}>
    <option value="" disabled>Change it to…</option>{choices.map((c, i) => <option key={c.label} value={i}>{c.label}</option>)}</select>;
}

export function FurnitureFixes({ items, fixes, onChange, onShow }: { items: DraftFurniture[]; fixes: Fixes['furniture']; onChange: (fixes: Fixes['furniture']) => void; onShow: (item: DraftFurniture) => void }) {
  if (!items.length) return null;
  const set = (id: string, fix: Fixes['furniture'][string]) => onChange({ ...fixes, [id]: { ...fixes[id], ...fix } });
  return <details><summary className="font-[550] cursor-pointer">Correct furniture ({items.length})</summary><ul className="mt-1 max-h-[300px] overflow-auto text-[length:12px]">{items.map(item => <li key={item.id} className="py-2 grid grid-cols-[1fr_auto_auto] gap-2 items-center [border-bottom:1px_solid_var(--border)]">
    <input className={`${field} w-full min-w-0`} aria-label={`Name of ${item.id}`} maxLength={80} value={fixes[item.id]?.name ?? item.name} onFocus={() => onShow(item)} onChange={event => set(item.id, { name: event.target.value })} />
    <select className={field} aria-label={`Front of ${item.id}`} value={fixes[item.id]?.front ?? item.front} onChange={event => set(item.id, { front: event.target.value as PlanSide })}>{Object.entries(SIDES).map(([side, label]) => <option key={side} value={side}>Front {label}</option>)}</select>
    <label className="flex items-center gap-1 min-h-10"><input type="checkbox" aria-label={`Leave out ${item.id}`} checked={fixes[item.id]?.leaveOut ?? false} onChange={event => set(item.id, { leaveOut: event.target.checked })} />Leave out</label></li>)}</ul></details>;
}

/** The point under the pointer, moved to the nearest corner of the drawing when one is close. */
function pointAt(event: MouseEvent<SVGSVGElement>, corners: Vec[], reach: number): Vec | null {
  const matrix = event.currentTarget.getScreenCTM();
  if (!matrix) return null;
  const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
  let best: Vec = { x: p.x, y: p.y }, distance = reach;
  for (const c of corners) { const d = Math.hypot(c.x - p.x, c.y - p.y); if (d < distance) { distance = d; best = c; } }
  return best;
}

/** Shows the distance between two points, and corrects the scale when the real distance is typed. */
export function MeasureTool({ lines, line, onRescale, children }: { lines: Vec[][]; line: number; onRescale?: (factor: number) => void; children: ReactElement<SVGProps<SVGSVGElement>> }) {
  const [on, setOn] = useState(false), [points, setPoints] = useState<Vec[]>([]), corners = useMemo(() => lines.flat(), [lines]);
  const distance = points.length === 2 ? Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y) : 0;
  const picture = on ? cloneElement(children, { onClick: event => { const p = pointAt(event, corners, 12 * line); if (p) setPoints(list => list.length === 1 ? [list[0], p] : [p]); }, style: { cursor: 'crosshair' }, children: <>{children.props.children}<Marks points={points} line={line} /></> }) : children;
  return <>{picture}
    <div className="flex flex-wrap items-center gap-3 mt-2 text-[length:12px]"><button type="button" className={secondary} aria-pressed={on} onClick={() => { setOn(!on); setPoints([]); }}>{on ? 'Stop measuring' : 'Measure to check'}</button>
      {on && !distance && <span>Choose two points in the drawing.</span>}
      {distance > 0 && <><strong data-testid="import-distance">{lengthText(distance)}</strong>{onRescale && <RealLength onSet={mm => { onRescale(mm / distance); }} />}</>}</div></>;
}
function Marks({ points, line }: { points: Vec[]; line: number }) {
  return <>{points.length === 2 && <line x1={points[0].x} y1={points[0].y} x2={points[1].x} y2={points[1].y} stroke="#dc2626" strokeWidth={2 * line} />}{points.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={4 * line} fill="#dc2626" />)}</>;
}
function RealLength({ onSet }: { onSet: (mm: number) => void }) {
  const [text, setText] = useState(''), mm = parseLength(/^\d+(\.\d+)?$/.test(text.trim()) ? `${text}mm` : text);
  return <span className="flex items-center gap-2"><input className={`${field} w-[150px]`} aria-label="Real length of this distance" placeholder={'e.g. 11\' 1" or 3378'} value={text} onChange={event => setText(event.target.value)} /><button type="button" className={secondary} disabled={!mm} onClick={() => mm && onSet(mm)}>Set as real length</button></span>;
}
function RawPicture({ lines, onLength }: { lines: Vec[][]; onLength: (units: number, mm: number) => void }) {
  const [points, setPoints] = useState<Vec[]>([]), { all, box: [x0, y0, x1, y1], path } = useMemo(() => { const flat = lines.flat(); return { all: flat, box: rectOf(flat), path: lines.map(l => `M${l.map(p => `${p.x} ${p.y}`).join('L')}`).join('') }; }, [lines]);
  const line = Math.max(x1 - x0, y1 - y0) / 700 || 1, units = points.length === 2 ? Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y) : 0;
  return <div><svg role="img" aria-label="The drawing" viewBox={`${x0 - 10 * line} ${y0 - 10 * line} ${x1 - x0 + 20 * line} ${y1 - y0 + 20 * line}`} className="w-full max-h-[52dvh] bg-white rounded-[8px] [border:1px_solid_var(--border)] cursor-crosshair" onClick={event => { const p = pointAt(event, all, 12 * line); if (p) setPoints(list => list.length === 1 ? [list[0], p] : [p]); }}><path d={path} fill="none" stroke="#475569" strokeWidth={line} /><Marks points={points} line={line} /></svg>
    <div className="mt-2 text-[length:12px]">{units > 0 ? <RealLength onSet={mm => onLength(units, mm)} /> : 'Choose two points whose distance you know.'}</div></div>;
}
