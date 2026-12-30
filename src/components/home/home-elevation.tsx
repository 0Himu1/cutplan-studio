'use client';

import { useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { PanelsTopLeft, Ruler } from 'lucide-react';
import { CATALOG, catalogItem } from '@/lib/home/catalog';
import { cabinetFront } from '@/lib/home/cabinetry';
import { isFiller } from '@/lib/home/fillers';
import { moveFurnitureTo, withAnchor } from '@/lib/home/placement';
import { faceGeometry, fillSpan, freeSpans, placeOnFace, type Face } from '@/lib/home/elevation';
import { groupOf, moveWhole, partsOf, wholeOf } from '@/lib/home/cabinet-group';
import { deleteElements, updateElement } from '@/lib/home/geometry';
import { homeKey, type Furniture, type HomeData } from '@/lib/home/model';
import { UNIT_SHORT, formatMeasurement, lengthText, parseLength, type MeasurementUnit } from '@/lib/measurement';

import { CustomCabinetForm } from './home-custom-cabinet';
import { KitchenWall } from './kitchen-drawings';

export type Outline = { x: number; width: number; height: number; elevation: number };
type Drag = { kind: 'move' | 'left' | 'right' | 'top'; id: string; startX: number; startZ: number; x0: number; z0: number; width: number; height: number; base: HomeData };
const FRONT_FILL = { body: 'var(--home-furniture-soft)', back: 'var(--bg-elevated)', front: 'var(--home-cab-front)', glass: 'var(--home-cab-glass)', rod: 'var(--home-furniture-ink)' } as const;

/** Flat front view of one wall face: openings, attached furniture and cabinets, with dimension chains. */
/** `edit` is a part of the custom cabinet that is being changed. */
export type ElevationForm = 'fill' | 'custom' | { edit: string } | null;
export function HomeElevation({ form: formOpen, onForm, home, face, faces, selectedId, unit, onFace, onSelect, onCommit, onPreview }: {
  form: ElevationForm; onForm: (form: ElevationForm) => void;
  home: HomeData; face: Face; faces: (Face & { label: string; length: number })[]; selectedId: string | null; unit: MeasurementUnit;
  onFace: (face: Face) => void; onSelect: (id: string | null) => void; onCommit: (next: HomeData) => void; onPreview: (next: HomeData | null) => void;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<Drag | null>(null);
  const preview = useRef<HomeData | null>(null);
  /** Outlines of the custom cabinet that the open form describes. */
  const [outlines, setOutlines] = useState<Outline[]>([]);
  const [box, setBox] = useState({ w: 900, h: 500 });
  useLayoutEffect(() => {
    const element = svg.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setBox({ w: Math.max(1, entry.contentRect.width), h: Math.max(1, entry.contentRect.height) }));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const editing = formOpen !== null && typeof formOpen === 'object' ? formOpen.edit : null, custom = formOpen === 'custom' || editing !== null;
  // The form's outline takes the place of the cabinet that is being changed.
  const g = useMemo(() => faceGeometry(editing ? deleteElements(home, partsOf(home, editing).map(part => part.id)) : home, face), [home, face, editing]);
  const fmt = (mm: number) => formatMeasurement(Math.round(mm), unit);
  if (!g) return <p className="cad-center">This wall no longer exists. Pick another wall above.</p>;

  const whole = selectedId ? wholeOf(home, selectedId) : [];
  const margin = Math.max(500, g.length * 0.08), top = Math.max(g.height, ...g.items.map(i => i.z1)) + 450, bottom = -700;
  const vb = { x: g.clear[0] - margin, y: -top, w: g.clear[1] - g.clear[0] + margin * 2, h: top - bottom };
  const px = 1 / Math.min(box.w / vb.w, box.h / vb.h); // one screen pixel in mm (viewBox uses meet)
  const toWorld = (event: { clientX: number; clientY: number }) => {
    const m = svg.current!.getScreenCTM()!.inverse(), p = new DOMPoint(event.clientX, event.clientY).matrixTransform(m);
    return { x: p.x, z: -p.y };
  };

  function down(event: ReactPointerEvent<SVGSVGElement>) {
    // Delete, Ctrl+D and the arrow keys work on the chosen item.
    event.currentTarget.focus({ preventScroll: true });
    const target = (event.target as Element).closest('[data-hit]') as SVGElement | null, id = target?.dataset.id;
    if (!id) { onSelect(null); return; }
    const item = g!.items.find(i => i.id === id);
    onSelect(id);
    if (!item || item.f.locked) return;
    const p = toWorld(event);
    drag.current = { kind: (target!.dataset.hit as Drag['kind']) ?? 'move', id, startX: p.x, startZ: p.z, x0: item.x0, z0: item.z0, width: item.f.width, height: item.f.height, base: home };
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function move(event: ReactPointerEvent<SVGSVGElement>) {
    const d = drag.current;
    if (!d) return;
    const p = toWorld(event), dx = Math.round((p.x - d.startX) / 10) * 10, dz = Math.round((p.z - d.startZ) / 10) * 10;
    const f = d.base.elements[d.id] as Furniture, base = faceGeometry(d.base, face)!;
    const patch = d.kind === 'move' ? { x0: d.x0 + dx, elevation: d.z0 + dz }
      : d.kind === 'left' ? { x0: d.x0 + dx, width: d.width - dx }
        : d.kind === 'right' ? { x0: d.x0, width: d.width + dx } : { height: d.height + dz };
    if (d.kind === 'move' && groupOf(d.base, f.id).length) {
      const side = base.toU(1) - base.toU(0), hung = groupOf(d.base, f.id).filter(part => !isFiller(part)).every(part => catalogItem(part.product)?.liftable);
      preview.current = moveWhole(d.base, f, item => { const up = { ...item, elevation: hung ? Math.max(0, item.elevation + dz) : item.elevation }; return item.anchor ? withAnchor(d.base, up, { ...item.anchor, offset: item.anchor.offset + dx * side }) ?? up : moveFurnitureTo(d.base, up, item); });
    } else {
      const placed = placeOnFace(d.base, base, f, patch);
      if (!placed) return;
      preview.current = updateElement(d.base, placed);
    }
    onPreview(preview.current);
  }
  function up(event: ReactPointerEvent<SVGSVGElement>) {
    const d = drag.current;
    drag.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    const next = preview.current;
    preview.current = null;
    onPreview(null);
    if (d && next && homeKey(next) !== homeKey(d.base)) onCommit(next);
  }

  // Dimension chain along the floor: clear face edges, openings and items.
  const stops = [...new Set([g.clear[0], g.clear[1], ...g.openings.flatMap(o => [o.x0, o.x1]), ...g.items.flatMap(i => [i.x0, i.x1])].map(v => Math.round(v)))].filter(v => v >= g.clear[0] - 1 && v <= g.clear[1] + 1).sort((a, b) => a - b);
  const label = (size: number) => ({ fontSize: size * px, fill: 'var(--text-primary)', stroke: 'var(--cad-canvas)', strokeWidth: 3 * px, paintOrder: 'stroke' as const, textAnchor: 'middle' as const, dominantBaseline: 'middle' as const });

  return <div className="home-elevation">
    <div className="home-elevation-bar">
      <label>Wall<select value={`${face.wallId}:${face.side}`} onChange={event => { const [wallId, side] = event.target.value.split(':'); onFace({ wallId, side: side as Face['side'] }); }}>
        {faces.map(f => <option key={`${f.wallId}:${f.side}`} value={`${f.wallId}:${f.side}`}>{f.label} · {fmt(f.length)}</option>)}
        {!faces.some(f => f.wallId === face.wallId && f.side === face.side) && <option value={`${face.wallId}:${face.side}`}>Selected wall</option>}
      </select></label>
      <button type="button" aria-expanded={custom} onClick={() => onForm(custom ? null : 'custom')}><Ruler size={15} aria-hidden="true" />Custom cabinet</button>
      <button type="button" aria-expanded={formOpen === 'fill'} onClick={() => onForm(formOpen === 'fill' ? null : 'fill')}><PanelsTopLeft size={15} />Fill this wall</button>
    </div>
    {custom && <CustomCabinetForm key={`${face.wallId}:${face.side}:${editing}`} edit={editing} home={home} face={face} unit={unit} onOutlines={setOutlines} onDone={(next, ids) => { onCommit(next); onSelect(ids[0] ?? null); onForm(null); }} onClose={() => onForm(null)} />}
    {formOpen === 'fill' && <FillForm home={home} face={face} unit={unit} onDone={(next, ids) => { onCommit(next); onSelect(ids[0] ?? null); onForm(null); }} onClose={() => onForm(null)} />}
    <svg ref={svg} tabIndex={-1} className="home-elevation-svg outline-none" viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`} preserveAspectRatio="xMidYMid meet" role="application" aria-label="Wall elevation"
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <defs><pattern id="elev-hatch" width={60} height={60} patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="60" stroke="var(--home-wall)" strokeWidth={12} opacity={0.5} /></pattern></defs>
      {/* Wall face, cut side walls, floor and ceiling */}
      <rect x={g.clear[0]} y={-g.height} width={g.clear[1] - g.clear[0]} height={g.height} fill="var(--cad-canvas)" stroke="var(--home-wall)" strokeWidth={1.5 * px} />
      <rect x={g.clear[0] - 200} y={-g.height} width={200} height={g.height} fill="url(#elev-hatch)" stroke="var(--home-wall)" strokeWidth={px} />
      <rect x={g.clear[1]} y={-g.height} width={200} height={g.height} fill="url(#elev-hatch)" stroke="var(--home-wall)" strokeWidth={px} />
      <line x1={vb.x} y1={0} x2={vb.x + vb.w} y2={0} stroke="var(--home-wall)" strokeWidth={3 * px} />
      {/* Openings */}
      {g.openings.map(o => <g key={o.id} pointerEvents="none">
        <rect x={o.x0} y={-o.z1} width={o.x1 - o.x0} height={o.z1 - o.z0} fill={o.kind === 'window' ? 'var(--home-cab-glass)' : 'var(--bg-surface)'} stroke="var(--home-wall)" strokeWidth={1.2 * px} opacity={o.kind === 'window' ? 0.6 : 1} />
        {o.subtype === 'open' ? null : o.kind === 'door' ? <path d={`M ${o.x0} ${-o.z1} L ${o.x1} ${-o.z1 / 2} L ${o.x0} 0`} fill="none" stroke="var(--home-wall)" strokeWidth={px} strokeDasharray={`${6 * px} ${4 * px}`} /> : <line x1={(o.x0 + o.x1) / 2} y1={-o.z1} x2={(o.x0 + o.x1) / 2} y2={-o.z0} stroke="var(--home-wall)" strokeWidth={px} />}
        <text x={(o.x0 + o.x1) / 2} y={-o.z1 - 14 * px} {...label(10)} fill="var(--text-muted)">{o.kind === 'window' ? 'Window' : o.subtype === 'open' ? 'Opening' : 'Door'}</text>
      </g>)}
      <KitchenWall home={home} g={g}/>
      {/* Items on this face */}
      {g.items.map(i => {
        const selected = i.id === selectedId, along = !selected && whole.includes(i.id), item = catalogItem(i.f.product), w = i.x1 - i.x0, h = i.z1 - i.z0;
        return <g key={i.id}>
          <g data-hit="move" data-id={i.id} style={{ cursor: i.f.locked ? 'not-allowed' : 'move' }}>
            {i.f.cabinet
              ? <g transform={`translate(${i.x0} ${-i.z0}) scale(1 -1)`}>{cabinetFront(i.f.cabinet).map((r, k) => <rect key={k} x={r.x} y={r.y} width={Math.max(1, r.w)} height={Math.max(1, r.h)} fill={FRONT_FILL[r.role]} stroke="var(--home-furniture-ink)" strokeWidth={0.8 * px} />)}</g>
              : <rect x={i.x0} y={-i.z1} width={w} height={h} rx={20} fill="var(--home-furniture-soft)" stroke="var(--home-furniture-ink)" strokeWidth={1.2 * px} />}
            <rect x={i.x0} y={-i.z1} width={w} height={h} fill="transparent" stroke={selected || along ? 'var(--home-wall-selected)' : 'none'} strokeWidth={(along ? 1 : 2) * px} />
            <title>{`${item?.label ?? 'Item'} ${i.f.tag} · ${fmt(w)} × ${fmt(h)}`}</title>
          </g>
          <text x={i.x0 + w / 2} y={-i.z1 - 14 * px} {...label(11)} fontWeight={600} pointerEvents="none">{isFiller(i.f) ? '' : i.f.tag}</text>
          {selected && <text x={i.x0 + w / 2} y={-i.z0 - h / 2} {...label(11)} pointerEvents="none">{fmt(w)} × {fmt(h)}{i.z0 > 0 ? ` · ${fmt(i.z0)} above floor` : ''}</text>}
          {selected && !i.f.locked && <>
            {(['left', 'right'] as const).map(side => <rect key={side} data-hit={side} data-id={i.id} x={(side === 'left' ? i.x0 : i.x1) - 6 * px} y={-i.z0 - h / 2 - 12 * px} width={12 * px} height={24 * px} rx={3 * px} fill="var(--bg-base)" stroke="var(--home-wall-selected)" strokeWidth={1.5 * px} style={{ cursor: 'ew-resize' }}><title>Drag to change width</title></rect>)}
            <rect data-hit="top" data-id={i.id} x={i.x0 + w / 2 - 12 * px} y={-i.z1 - 6 * px} width={24 * px} height={12 * px} rx={3 * px} fill="var(--bg-base)" stroke="var(--home-wall-selected)" strokeWidth={1.5 * px} style={{ cursor: 'ns-resize' }}><title>Drag to change height</title></rect>
          </>}
        </g>;
      })}
      {/* Dimension chain along the floor, overall height at the right */}
      <g pointerEvents="none" stroke="var(--home-ghost)" strokeWidth={px}>
        <line x1={stops[0]} y1={300} x2={stops.at(-1)} y2={300} />
        {stops.map(x => <line key={x} x1={x} y1={260} x2={x} y2={340} />)}
      </g>
      {stops.slice(1).map((x, k) => { const a = stops[k]; return x - a > 60 ? <text key={x} x={(a + x) / 2} y={250} {...label(10)} fill="var(--home-ghost)">{fmt(x - a)}</text> : null; })}
      <text x={(stops[0] + stops.at(-1)!) / 2} y={450} {...label(11)} fontWeight={600}>{fmt(g.clear[1] - g.clear[0])} clear wall</text>
      <g pointerEvents="none" stroke="var(--home-ghost)" strokeWidth={px}><line x1={g.clear[1] + 300} y1={0} x2={g.clear[1] + 300} y2={-g.height} /><line x1={g.clear[1] + 260} y1={-g.height} x2={g.clear[1] + 340} y2={-g.height} /></g>
      <text x={g.clear[1] + 300} y={-g.height / 2} {...label(10)} fill="var(--home-ghost)" transform={`rotate(-90 ${g.clear[1] + 300} ${-g.height / 2})`}>{fmt(g.height)}</text>
      {custom && <g data-testid="custom-outline" pointerEvents="none" fill="var(--accent)" fillOpacity={0.12} stroke="var(--accent)" strokeWidth={1.5 * px}>{outlines.map((o, i) => <rect key={i} x={o.x} y={-(o.elevation + o.height)} width={o.width} height={o.height} />)}</g>}
    </svg>
    {!g.items.length && !formOpen && <p className="home-elevation-empty">Nothing on this wall yet. Use <b>Custom cabinet</b> or <b>Fill this wall</b>, or place cabinets from the Furniture catalog in Plan.</p>}
  </div>;
}

/** Fill a free stretch of the wall with equal modules of one cabinet product. */
function FillForm({ home, face, unit, onDone, onClose }: { home: HomeData; face: Face; unit: MeasurementUnit; onDone: (next: HomeData, ids: string[]) => void; onClose: () => void }) {
  const cabinets = CATALOG.filter(item => item.cabinet && !item.hidden);
  const [product, setProduct] = useState(cabinets.find(c => c.cabinet === 'wardrobe-2-door')?.id ?? cabinets[0].id);
  const [maxText, setMaxText] = useState<string | null>(null);
  const [error, setError] = useState('');
  const item = catalogItem(product)!, g = faceGeometry(home, face);
  const z0 = item.defaults.elevation, z1 = z0 + item.defaults.height;
  const spans = g ? freeSpans(g, z0, z1).filter(([a, b]) => b - a >= item.limits.width.min).sort((a, b) => (b[1] - b[0]) - (a[1] - a[0])) : [];
  const [spanIndex, setSpanIndex] = useState(0);
  const maxWidth = maxText === null ? item.defaults.width : parseLength(maxText, unit);
  return <form className="home-fill" aria-label="Fill this wall" onSubmit={event => {
    event.preventDefault();
    const span = spans[spanIndex];
    if (!span) { setError('No free stretch of this wall fits that product.'); return; }
    if (!(maxWidth > 0)) { setError('Enter a module width.'); return; }
    const result = fillSpan(home, face, span, item, maxWidth, () => crypto.randomUUID());
    if (typeof result === 'string') { setError(result); return; }
    onDone(result.home, result.ids);
  }}>
    <label>Product<select value={product} onChange={event => { setProduct(event.target.value); setMaxText(null); setSpanIndex(0); setError(''); }}>{cabinets.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
    <label>Where<select value={spanIndex} onChange={event => setSpanIndex(Number(event.target.value))}>{spans.length ? spans.map(([a, b], i) => <option key={i} value={i}>{formatMeasurement(Math.round(b - a), unit)} free · from {formatMeasurement(Math.round(a - (g?.clear[0] ?? 0)), unit)}</option>) : <option value={0}>No free space for this product</option>}</select></label>
    <label>Widest module ({UNIT_SHORT[unit]})<input value={maxText ?? lengthText(item.defaults.width, unit)} onChange={event => setMaxText(event.target.value)} inputMode="decimal" /></label>
    <p className="cad-help">Equal modules fill the stretch edge to edge, each between {formatMeasurement(item.limits.width.min, unit)} and {formatMeasurement(Math.min(maxWidth || Infinity, item.limits.width.max), unit)}.</p>
    {error && <p role="alert" className="cad-error">{error}</p>}
    <div className="cad-dialog-actions"><button type="button" onClick={onClose}>Cancel</button><button type="submit" className="cad-primary" disabled={!spans.length}>Fill</button></div>
  </form>;
}
