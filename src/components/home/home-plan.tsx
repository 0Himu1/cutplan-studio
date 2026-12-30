'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode, type WheelEvent as ReactWheelEvent } from 'react';
import { add, angleOf, balconyOutline, beamOutline, closestOnSegment, columnOutline, dist, fitHosted, furnitureOutline, furnitureToPlan, homeBounds, moveNode, moveWall, norm, rotationFacing, round, scale, sub, toWallLocal, updateElement, wallClearances, wallEnds, wallLength, wallMidpoint, wallOutline, walls, type Anchor } from '@/lib/home/geometry';
import { homeKey, isHosted, type Balcony, type Door, type Furniture, type HomeData, type HomeElement, type Hosted, type Vec, type Wall, type Window } from '@/lib/home/model';
import { catalogItem } from '@/lib/home/catalog';
import { planSymbol, type PlanShape } from '@/lib/home/furniture-models';
import { groupOf, moveWhole } from '@/lib/home/cabinet-group';
import { moveFurnitureTo, newFurniture, resizeFromEdge, setWallDistance, snapFurniture, type Side } from '@/lib/home/placement';
import { clearanceZones } from '@/lib/home/clearances';
import { roomAt, type Room } from '@/lib/home/rooms';
import { drawWall } from '@/lib/home/draw-wall';
import { snapPoint, type Snap } from '@/lib/home/snap';
import { toPicture, toPlan, traceCorners, traceDistance, traceSnap, traceThickness, type Crop, type TracePlace } from '@/lib/home/trace';
import { formatArea, formatMeasurement, gridSteps, isImperial, lengthText, parseLength, UNIT_SHORT, type MeasurementUnit } from '@/lib/measurement';
import type { Tool, Variants } from './home-tools';
import { typedLength } from './home-trace-panel';
import type { PlanTrace } from './use-trace';

export type Selection = { kind: 'element'; id: string } | { kind: 'room'; key: string } | null;
export type ToolParams = {
  wallThickness: number; wallHeight: number;
  doorWidth: number; doorHeight: number;
  windowWidth: number; windowHeight: number; windowSill: number;
  columnWidth: number; columnDepth: number;
  beamWidth: number; beamDepth: number;
  balconyWidth: number; balconyProjection: number;
};
export type ViewCommand = { kind: 'fit' | 'in' | 'out'; serial: number };
export type CursorInfo = { point: Vec; snap: Snap['kind'] } | null;

type View = { cx: number; cy: number; scale: number };
type Drag =
  | { kind: 'pan'; startX: number; startY: number; from: View }
  | { kind: 'node'; nodeId: string; base: HomeData }
  | { kind: 'wall'; id: string; start: Vec; base: HomeData }
  | { kind: 'hosted'; id: string; base: HomeData }
  | { kind: 'column'; id: string; start: Vec; base: HomeData }
  | { kind: 'beam'; id: string; start: Vec; base: HomeData }
  | { kind: 'furniture'; id: string; start: Vec; base: HomeData }
  | { kind: 'furniture-edge'; id: string; edge: Side; base: HomeData }
  | { kind: 'furniture-rotate'; id: string; base: HomeData }
  | { kind: 'trace'; start: Vec; from: TracePlace; last: TracePlace }
  | { kind: 'trace-crop'; edge: number; from: TracePlace; last: TracePlace };
/** Catalog item being placed (follows the cursor until clicked). */
export type Placing = { product: string; preset?: string } | null;

const pts = (polygon: Vec[]) => polygon.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
const deg = (radians: number) => radians * 180 / Math.PI;
const uid = () => crypto.randomUUID();
const NO_LINES = new Float32Array();

/** Nearest wall under a point (within its thickness plus a pick tolerance). */
function wallAt(home: HomeData, point: Vec, tolerance: number): { wall: Wall; offset: number; side: 'left' | 'right' } | null {
  let best: { wall: Wall; offset: number; side: 'left' | 'right'; d: number } | null = null;
  for (const wall of walls(home)) {
    const { a, b } = wallEnds(home, wall), hit = closestOnSegment(point, a, b);
    if (hit.distance <= wall.thickness / 2 + tolerance && (!best || hit.distance < best.d)) {
      const { v } = toWallLocal(home, wall, point);
      best = { wall, offset: hit.t * wallLength(home, wall), side: v >= 0 ? 'left' : 'right', d: hit.distance };
    }
  }
  return best && { wall: best.wall, offset: best.offset, side: best.side };
}

/** Places an element in its parent wall's local frame (u along the wall, v to its left). */
function WallFrame({ home, wall, children }: { home: HomeData; wall: Wall; children: ReactNode }) {
  const { a, b } = wallEnds(home, wall);
  return <g transform={`translate(${a.x} ${a.y}) rotate(${deg(angleOf(sub(b, a)))})`}>{children}</g>;
}

function OpeningSymbol({ element, wall, px, selected, ghost }: { element: Door | Window; wall: Wall; px: number; selected?: boolean; ghost?: boolean }) {
  const t = wall.thickness, c = element.offset, w = element.width, stroke = ghost ? 'var(--home-ghost)' : selected ? 'var(--home-wall-selected)' : 'var(--home-wall)';
  const line = { stroke, strokeWidth: 1.2 * px, fill: 'none' };
  const gap = <rect x={c - w / 2} y={-t / 2 - px} width={w} height={t + 2 * px} fill="var(--cad-canvas)" />;
  if (element.kind === 'window') {
    const vent = element.subtype === 'vent';
    return <g>{gap}
      <rect x={c - w / 2} y={-t / 2} width={w} height={t} {...line} />
      {vent ? [0.2, 0.4, 0.6, 0.8].map(f => <line key={f} x1={c - w / 2 + w * f - t / 2} y1={t / 2} x2={c - w / 2 + w * f + t / 2} y2={-t / 2} {...line} />)
        : element.subtype === 'sliding' ? <><line x1={c - w / 2} y1={-t / 8} x2={c + w * 0.1} y2={-t / 8} {...line} /><line x1={c - w * 0.1} y1={t / 8} x2={c + w / 2} y2={t / 8} {...line} /></>
          : <line x1={c - w / 2} y1={0} x2={c + w / 2} y2={0} {...line} />}
    </g>;
  }
  // No door: the wall's edges close the gap, and dashed lines show the wall above it.
  if (element.subtype === 'open') return <g>{gap}
    {[-1, 1].map(s => <g key={s}><line x1={c + s * w / 2} y1={-t / 2} x2={c + s * w / 2} y2={t / 2} {...line} /><line x1={c - w / 2} y1={s * t / 2} x2={c + w / 2} y2={s * t / 2} {...line} strokeDasharray={`${5 * px} ${4 * px}`} /></g>)}
  </g>;
  if (element.subtype === 'sliding') return <g>{gap}
    <rect x={c - w / 2} y={-t / 4} width={w / 2 + 40} height={t / 4} {...line} />
    <rect x={c - 40} y={0} width={w / 2 + 40} height={t / 4} {...line} />
  </g>;
  const s = element.swing === 'left' ? 1 : -1, face = s * t / 2;
  const leaves = element.subtype === 'double-swing' ? [{ hinge: c - w / 2, dir: 1, l: w / 2 }, { hinge: c + w / 2, dir: -1, l: w / 2 }]
    : [{ hinge: element.hinge === 'left' ? c - w / 2 : c + w / 2, dir: element.hinge === 'left' ? 1 : -1, l: w }];
  return <g>{gap}
    {leaves.map((leaf, i) => <g key={i}>
      <line x1={leaf.hinge} y1={face} x2={leaf.hinge} y2={face + s * leaf.l} {...line} strokeWidth={2 * px} />
      <path d={`M ${leaf.hinge + leaf.dir * leaf.l} ${face} A ${leaf.l} ${leaf.l} 0 0 ${leaf.dir * s > 0 ? 1 : 0} ${leaf.hinge} ${face + s * leaf.l}`} {...line} strokeDasharray={`${4 * px} ${3 * px}`} />
    </g>)}
  </g>;
}

function BalconySymbol({ home, balcony, px, selected, ghost }: { home: HomeData; balcony: Balcony; px: number; selected?: boolean; ghost?: boolean }) {
  const outline = balconyOutline(home, balcony);
  if (!outline) return null;
  const [w0, w1, o1, o0] = outline, ink = ghost ? 'var(--home-ghost)' : selected ? 'var(--home-wall-selected)' : 'var(--home-wall)';
  const rail = `M ${w1.x} ${w1.y} L ${o1.x} ${o1.y} L ${o0.x} ${o0.y} L ${w0.x} ${w0.y}`;
  return <g>
    <polygon points={pts(outline)} fill={ghost ? 'none' : 'var(--home-balcony)'} stroke={ink} strokeWidth={px} strokeDasharray={ghost ? `${5 * px} ${4 * px}` : undefined} />
    {balcony.railing === 'parapet' ? <path d={rail} fill="none" stroke={ink} strokeWidth={100} strokeLinejoin="miter" opacity={0.9} />
      : balcony.railing === 'glass' ? <path d={rail} fill="none" stroke={ink} strokeWidth={3 * px} strokeDasharray={`${10 * px} ${3 * px}`} />
        : <path d={rail} fill="none" stroke={ink} strokeWidth={2.5 * px} />}
  </g>;
}

/** Plan symbol of one furniture item, drawn in its own frame. */
function FurnitureSymbol({ f, px, selected, ghost }: { f: Furniture; px: number; selected?: boolean; ghost?: boolean }) {
  const ink = ghost ? 'var(--home-ghost)' : selected ? 'var(--home-wall-selected)' : 'var(--home-furniture-ink)';
  const style = (s: PlanShape['style']) => ({
    outline: { fill: ghost ? 'none' : 'var(--home-furniture-fill)', stroke: ink, strokeWidth: 1.3 * px },
    fill: { fill: ink, stroke: 'none' },
    soft: { fill: ghost ? 'none' : 'var(--home-furniture-soft)', stroke: ink, strokeWidth: 0.9 * px },
    dash: { fill: 'none', stroke: ink, strokeWidth: 1.1 * px, strokeDasharray: `${6 * px} ${4 * px}` },
    detail: { fill: 'none', stroke: ink, strokeWidth: 0.8 * px },
  }[s]);
  const lifted = f.elevation >= 1200; // wall-hung above eye level: dashed, as in drafting
  return <g transform={`translate(${f.x} ${f.y}) rotate(${f.rotation})`} opacity={ghost ? 0.85 : 1} strokeDasharray={lifted ? `${6 * px} ${4 * px}` : undefined}>
    {planSymbol(f).map((shape, i) => {
      const s = style(shape.style);
      if (shape.kind === 'rect') return <rect key={i} x={shape.x} y={shape.y} width={shape.w} height={shape.h} rx={shape.r} {...s} />;
      if (shape.kind === 'circle') return <circle key={i} cx={shape.cx} cy={shape.cy} r={shape.r} {...s} />;
      if (shape.kind === 'line') return <line key={i} x1={shape.x1} y1={shape.y1} x2={shape.x2} y2={shape.y2} {...s} />;
      return <polygon key={i} points={shape.points.map(([x, y]) => `${x},${y}`).join(' ')} {...s} />;
    })}
  </g>;
}

type TextStyle = (size: number) => Record<string, string | number>;
const SIDES: Side[] = ['front', 'back', 'left', 'right'];

/** Live wall distances (click to type), outline and resize/rotate handles for one item. */
function FurnitureOverlay({ f, home, px, fmt, text, unit, interactive }: { f: Furniture; home: HomeData; px: number; fmt: (mm: number) => string; text: TextStyle; unit: MeasurementUnit; interactive: boolean }) {
  const clearances = wallClearances(home, f), handles = interactive && !f.locked;
  const edges: [Side, number, number][] = [['left', -f.width / 2, 0], ['right', f.width / 2, 0], ['front', 0, f.depth / 2], ['back', 0, -f.depth / 2]];
  const rotate = furnitureToPlan(f, 0, f.depth / 2 + 30 * px), frontMid = furnitureToPlan(f, 0, f.depth / 2);
  return <g>
    <polygon points={pts(furnitureOutline(f))} fill="none" stroke="var(--home-wall-selected)" strokeWidth={1.5 * px} strokeDasharray={`${5 * px} ${3 * px}`} pointerEvents="none" />
    {SIDES.map(side => {
      const { from, dir, distance } = clearances[side];
      if (!Number.isFinite(distance) || distance < 1 || distance > 8000) return null;
      const to = add(from, scale(dir, distance)), mid = scale(add(from, to), 0.5), tick = scale({ x: -dir.y, y: dir.x }, 5 * px);
      return <g key={side}>
        <g pointerEvents="none" stroke="var(--home-ghost)" strokeWidth={px}>
          <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} strokeDasharray={`${3 * px} ${2 * px}`} />
          <line x1={to.x - tick.x} y1={to.y - tick.y} x2={to.x + tick.x} y2={to.y + tick.y} />
        </g>
        <g data-hit={interactive ? 'distance' : undefined} data-id={f.id} data-side={side} data-value={lengthText(distance, unit)} style={{ cursor: interactive ? 'text' : undefined }} pointerEvents={interactive ? undefined : 'none'}>
          <rect x={mid.x - 30 * px} y={mid.y - 9 * px} width={60 * px} height={18 * px} rx={4 * px} fill="var(--bg-base)" stroke="var(--home-ghost)" strokeWidth={px} />
          <text x={mid.x} y={mid.y} {...text(10)} stroke="none" fill="var(--home-ghost)">{fmt(distance)}</text>
          {interactive && <title>{`Distance to wall (${side}). Click to type an exact value.`}</title>}
        </g>
      </g>;
    })}
    {handles && <>
      {edges.filter(([side]) => !(side === 'back' && f.anchor)).map(([side, lx, ly]) => { const at = furnitureToPlan(f, lx, ly); return <rect key={side} data-hit="furniture-edge" data-id={f.id} data-edge={side} x={at.x - 5 * px} y={at.y - 5 * px} width={10 * px} height={10 * px} rx={2 * px} fill="var(--bg-base)" stroke="var(--home-wall-selected)" strokeWidth={1.5 * px} style={{ cursor: side === 'left' || side === 'right' ? 'ew-resize' : 'ns-resize' }}><title>{`Drag to change ${side === 'left' || side === 'right' ? 'width' : 'depth'}`}</title></rect>; })}
      <line x1={frontMid.x} y1={frontMid.y} x2={rotate.x} y2={rotate.y} stroke="var(--home-wall-selected)" strokeWidth={px} pointerEvents="none" />
      <circle data-hit="furniture-rotate" data-id={f.id} cx={rotate.x} cy={rotate.y} r={6 * px} fill="var(--home-wall-selected)" style={{ cursor: 'grab' }}><title>Drag to rotate (15° steps, Shift for 90°)</title></circle>
    </>}
  </g>;
}

import { KitchenFootprint } from './kitchen-drawings';

export function HomePlan({ home, onKitchen, rooms, tool, variants, params, selection, showGrid, showDims, showLabels, snapOn, unit, viewCommand, placing, onPlaced, trace, warned, showClearances, onSelect, onCommit, onPreview, onCursor, onEnterRoom, onCancel }: {
  onKitchen?:(id:string,bay:string)=>void;
  warned: Set<string>; showClearances: boolean;
  placing: Placing; onPlaced: (id: string) => void;
  trace: PlanTrace | null;
  home: HomeData; rooms: Room[]; tool: Tool; variants: Variants; params: ToolParams; selection: Selection;
  showGrid: boolean; showDims: boolean; showLabels: boolean; snapOn: boolean; unit: MeasurementUnit; viewCommand: ViewCommand;
  onSelect: (selection: Selection) => void; onCommit: (home: HomeData) => void; onPreview: (home: HomeData | null) => void;
  onCursor: (info: CursorInfo) => void; onEnterRoom: (point: Vec) => void; onCancel: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 1000, h: 700 });
  const [view, setView] = useState<View>({ cx: 5000, cy: 4000, scale: 0.07 });
  const [cursor, setCursor] = useState<{ raw: Vec; snap: Snap; alt: boolean } | null>(null);
  const [distanceEdit, setDistanceEdit] = useState<{ id: string; side: Side; left: number; top: number; text: string } | null>(null);
  const [chain, setChain] = useState<{ anchor: Anchor; startNode?: string } | null>(null);
  const [beamStart, setBeamStart] = useState<{ point: Vec; columnId?: string } | null>(null);
  const [measure, setMeasure] = useState<Vec[]>([]);
  const [typed, setTyped] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const [spacePan, setSpacePan] = useState(false);
  const [panning, setPanning] = useState(false);
  const drag = useRef<Drag | null>(null);
  const preview = useRef<HomeData | null>(null);
  /** Time of the last fit. A panel that opens or closes just after it changes the canvas, so the plan is fitted again. */
  const fitted = useRef(0), refit = useRef<() => void>(() => {});
  const px = 1 / view.scale; // one screen pixel in mm
  const tolerance = 12 * px;

  useLayoutEffect(() => {
    const element = host.current;
    if (!element) return;
    // When the inspector docks and pushes the canvas, shift the view so the plan stays put under the cursor.
    let last = element.getBoundingClientRect();
    const observer = new ResizeObserver(([entry]) => {
      const rect = element.getBoundingClientRect(), shift = rect.left + rect.width / 2 - (last.left + last.width / 2);
      last = rect;
      setSize({ w: Math.max(1, entry.contentRect.width), h: Math.max(1, entry.contentRect.height) });
      if (performance.now() - fitted.current < 1000) refit.current();
      else if (Math.abs(shift) > 0.5) setView(previous => ({ ...previous, cx: previous.cx + shift / previous.scale }));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const fit = useCallback(() => {
    const corners = trace && !trace.place.hidden ? traceCorners(trace.place) : [], plan = homeBounds(home), all = [...corners, ...(plan ? [plan.min, plan.max] : [])];
    const bounds = all.length ? { min: { x: Math.min(...all.map(p => p.x)), y: Math.min(...all.map(p => p.y)) }, max: { x: Math.max(...all.map(p => p.x)), y: Math.max(...all.map(p => p.y)) } } : null;
    const rect = host.current?.getBoundingClientRect(), w = rect?.width || size.w, h = rect?.height || size.h;
    if (!bounds) { setView({ cx: 5000, cy: 3500, scale: Math.min(w / 16_000, h / 11_000) }); return; }
    const bw = bounds.max.x - bounds.min.x + 3000, bh = bounds.max.y - bounds.min.y + 3000;
    setView({ cx: (bounds.min.x + bounds.max.x) / 2, cy: (bounds.min.y + bounds.max.y) / 2, scale: Math.max(0.005, Math.min(2, Math.min(w / bw, (h - 120) / bh))) });
  }, [home, trace, size.w, size.h]);

  useEffect(() => { refit.current = fit; }, [fit]);

  // Fit once on mount and whenever the editor asks.
  const lastCommand = useRef(-1);
  useEffect(() => {
    if (lastCommand.current === viewCommand.serial) return;
    const first = lastCommand.current === -1;
    lastCommand.current = viewCommand.serial;
    if (first || viewCommand.kind === 'fit') { fitted.current = performance.now(); fit(); return; }
    fitted.current = 0;
    setView(previous => ({ ...previous, scale: Math.max(0.005, Math.min(2, previous.scale * (viewCommand.kind === 'in' ? 1.25 : 0.8))) }));
  }, [viewCommand, fit]);

  // Leaving a drawing tool abandons its in-progress state.
  const [toolSeen, setToolSeen] = useState(tool);
  if (toolSeen !== tool) { setToolSeen(tool); setChain(null); setBeamStart(null); setMeasure([]); setTyped(null); setNotice(''); }

  const toWorld = (clientX: number, clientY: number): Vec => {
    const rect = host.current!.getBoundingClientRect();
    return { x: view.cx + (clientX - rect.left - rect.width / 2) / view.scale, y: view.cy + (clientY - rect.top - rect.height / 2) / view.scale };
  };

  // Snap/nudge steps land on round values in the display unit (10 mm / 50 mm, or 1 in / 6 in).
  const imperial = isImperial(unit), nudge = imperial ? 12.7 : 10;
  // While a picture is traced, points stay where they are clicked: rounding them would change the sizes in the drawing.
  const tracing = trace && !trace.place.hidden ? trace : null, picking = trace?.mode === 'scale' || trace?.mode === 'check' || trace?.mode === 'level';
  const snapFor = (raw: Vec, extra: Partial<Parameters<typeof snapPoint>[2]> = {}) => snapPoint(home, raw, { enabled: snapOn, tolerance, ...(tracing ? { trace: { lines: tool === 'column' ? NO_LINES : tracing.picture.lines, place: tracing.place, centre: tool === 'wall' || tool === 'select' } } : {}), step: tracing ? 0.1 : imperial ? 25.4 : 10, grid: imperial ? (view.scale > 0.15 ? 25.4 : 152.4) : (view.scale > 0.15 ? 10 : 50), ...extra });

  const selectedId = selection?.kind === 'element' ? selection.id : null;
  const selectedWall = selectedId && home.elements[selectedId]?.kind === 'wall' ? home.elements[selectedId] as Wall : null;
  const selectedFurniture = selectedId && home.elements[selectedId]?.kind === 'furniture' ? home.elements[selectedId] as Furniture : null;

  // ---------- ghost previews for placement tools ----------
  const ghost = useMemo((): { element: HomeElement; wall?: Wall } | null => {
    if (!cursor) return null;
    const p = cursor.raw;
    if (tool === 'door' || tool === 'window' || tool === 'balcony') {
      const target = wallAt(home, p, tolerance);
      if (!target) return null;
      const { wall, side } = target, offsetRaw = round(target.offset, nudge);
      if (tool === 'door') {
        const width = params.doorWidth, offset = fitHosted(home, wall.id, offsetRaw, width, { kind: 'door' });
        if (offset === null) return null;
        const door: Door = { id: 'ghost', kind: 'door', parentId: wall.id, offset, width, height: params.doorHeight, depth: wall.thickness, subtype: variants.door, hinge: 'left', swing: side };
        return { element: door, wall };
      }
      if (tool === 'window') {
        const width = params.windowWidth, offset = fitHosted(home, wall.id, offsetRaw, width, { kind: 'window' });
        if (offset === null) return null;
        const window: Window = { id: 'ghost', kind: 'window', parentId: wall.id, offset, width, height: params.windowHeight, depth: wall.thickness, sill: params.windowSill, subtype: variants.window };
        return { element: window, wall };
      }
      const width = params.balconyWidth, offset = fitHosted(home, wall.id, offsetRaw, width, { kind: 'balcony', side });
      if (offset === null) return null;
      const balcony: Balcony = { id: 'ghost', kind: 'balcony', parentId: wall.id, offset, width, projection: params.balconyProjection, slabThickness: 150, railing: variants.balcony, railingHeight: variants.balcony === 'parapet' ? 1000 : 1050, side };
      return { element: balcony, wall };
    }
    if (tool === 'column') return { element: { id: 'ghost', kind: 'column', x: cursor.snap.point.x, y: cursor.snap.point.y, rotation: 0, width: params.columnWidth, depth: variants.column === 'round' ? params.columnWidth : params.columnDepth, height: home.level.height, shape: variants.column } };
    return null;
  }, [cursor, tool, home, params, variants, tolerance, nudge]);

  /** Catalog item following the cursor, already snapped to walls and corners (Alt places freely). */
  const furnitureGhost = useMemo((): Furniture | null => {
    if (!placing || !cursor) return null;
    const item = catalogItem(placing.product);
    if (!item) return null;
    return snapFurniture(home, newFurniture(home, item, 'ghost', cursor.raw, placing.preset), cursor.raw, cursor.alt, nudge);
  }, [placing, cursor, home, nudge]);

  /** Move the selected item so the given side is exactly `distance` from its wall. */
  function applyDistance(text: string) {
    const edit = distanceEdit;
    setDistanceEdit(null);
    if (!edit) return;
    const f = home.elements[edit.id], value = parseLength(text, unit);
    if (f?.kind !== 'furniture' || !Number.isFinite(value) || value < 0) return;
    const to = setWallDistance(home, f, edit.side, value), next = groupOf(home, f.id).length ? moveWhole(home, f, item => moveFurnitureTo(home, item, add(item, sub(to, f)))) : updateElement(home, to);
    if (next !== home) onCommit(next);
  }

  const columnAt = (p: Vec) => Object.values(home.elements).find(element => element.kind === 'column' && dist(element, p) <= Math.max(element.width, element.depth) / 2 + tolerance) as Extract<HomeElement, { kind: 'column' }> | undefined;

  /** Ends the wall being drawn at `anchor` and starts the next one there. */
  function placeWall(anchor: Anchor): boolean {
    if (!chain) return false;
    const result = drawWall(home, chain.anchor, anchor, { thickness: wallThickness(anchor.point), height: params.wallHeight, role: variants.wall }, uid);
    if (result.blocked) { setNotice('A door, window or balcony is in the way. Move it first, then draw this wall.'); return false; }
    if (!result.drawn) return false;
    onCommit(result.home);
    const startNode = chain.startNode ?? Object.entries(result.home.nodes).find(([, q]) => dist(q, chain.anchor.point) < 1)?.[0];
    if (startNode && result.endNodeId === startNode) setChain(null); // closed the loop
    else setChain({ anchor: { point: result.home.nodes[result.endNodeId], nodeId: result.endNodeId }, startNode });
    return true;
  }
  /** Thickness of the wall being drawn: from the drawing behind the plan when it shows both faces, else from the options. */
  function wallThickness(end: Vec): number {
    const measured = tracing?.thickness && chain ? traceThickness(tracing.picture.lines, tracing.place, chain.anchor.point, end) : null;
    return measured ?? params.wallThickness;
  }
  function placeBeam(point: Vec, columnId?: string): boolean {
    if (!beamStart || dist(point, beamStart.point) < 100) return false;
    const id = uid();
    onCommit({ ...home, elements: { ...home.elements, [id]: { id, kind: 'beam', start: { ...beamStart.point, ...(beamStart.columnId ? { columnId: beamStart.columnId } : {}) }, end: { ...point, ...(columnId ? { columnId } : {}) }, width: params.beamWidth, depth: params.beamDepth, bottomElevation: home.level.height - params.beamDepth } } });
    onSelect({ kind: 'element', id });
    setBeamStart(null);
    return true;
  }
  /** The end of a line with a typed length, in the direction of the pointer. */
  function typedEnd(text: string): Vec | null {
    const from = tool === 'wall' ? chain?.anchor.point : tool === 'beam' ? beamStart?.point : undefined, to = cursor?.snap.point, mm = typedLength(text, unit);
    return from && to && dist(from, to) > 1 && mm >= 10 && mm <= 1_000_000 ? add(from, scale(norm(sub(to, from)), mm)) : null;
  }
  function commitTyped(text: string): boolean {
    const end = typedEnd(text);
    if (!end) return false;
    const done = tool === 'wall' ? placeWall({ point: end }) : placeBeam(end);
    setTyped(null);
    host.current?.focus({ preventScroll: true });
    return done;
  }

  // ---------- picture behind the plan ----------
  /** A picture point under the pointer, on a corner or line of the drawing when one is near. */
  const pickTrace = (p: Vec): Vec => trace ? toPicture(trace.place, (snapOn && traceSnap(trace.picture.lines, trace.place, p, tolerance, false)?.point) || p) : p;
  function pressTrace(event: ReactPointerEvent<SVGSVGElement>, p: Vec): boolean {
    if (!trace) return false;
    if (picking) { trace.onPoint(pickTrace(p)); return true; }
    const target = (event.target as Element).closest('[data-hit]') as SVGElement | null, hit = target?.dataset.hit;
    if (trace.place.locked || hit !== 'trace' && hit !== 'trace-crop') return false;
    drag.current = hit === 'trace' ? { kind: 'trace', start: p, from: trace.place, last: trace.place } : { kind: 'trace-crop', edge: Number(target!.dataset.edge), from: trace.place, last: trace.place };
    event.currentTarget.setPointerCapture(event.pointerId);
    return true;
  }
  function dragTrace(current: Extract<Drag, { kind: 'trace' | 'trace-crop' }>, p: Vec) {
    if (!trace) return;
    if (current.kind === 'trace') current.last = { ...current.from, x: current.from.x + p.x - current.start.x, y: current.from.y + p.y - current.start.y };
    else {
      const q = toPicture(current.from, p), crop = [...current.from.crop] as Crop, e = current.edge, least = 40, end = [0, 0, trace.picture.width, trace.picture.height][e], value = e % 2 ? q.y : q.x;
      crop[e] = e < 2 ? Math.max(end, Math.min(crop[e + 2] - least, value)) : Math.min(end, Math.max(crop[e - 2] + least, value));
      current.last = { ...current.from, crop };
    }
    trace.onPlace(current.last, false);
  }

  // ---------- pointer handling ----------
  function pointerDown(event: ReactPointerEvent<SVGSVGElement>) {
    host.current?.focus({ preventScroll: true });
    fitted.current = 0;
    setNotice('');
    const p = toWorld(event.clientX, event.clientY);
    if (event.button === 1 || (event.button === 0 && (tool === 'pan' || spacePan))) {
      event.preventDefault();
      drag.current = { kind: 'pan', startX: event.clientX, startY: event.clientY, from: view };
      setPanning(true);
      event.currentTarget.setPointerCapture(event.pointerId);
      return;
    }
    if (event.button === 2) { if (chain) { event.preventDefault(); setChain(null); } setBeamStart(null); return; }
    if (event.button !== 0) return;
    if (tool === 'select' && trace?.mode && pressTrace(event, p)) return;
    if (typed !== null && commitTyped(typed)) return;
    const snap = tool === 'wall' && chain ? snapFor(p, { from: chain.anchor.point }) : snapFor(p);
    setDistanceEdit(null);

    if (placing) {
      // Place the item where the preview is (computed with this pointer's Alt state).
      const item = catalogItem(placing.product);
      if (!item) return;
      const placed = snapFurniture(home, newFurniture(home, item, uid(), p, placing.preset), p, event.altKey, nudge);
      onCommit(updateElement({ ...home, elements: { ...home.elements, [placed.id]: placed } }, placed));
      onPlaced(placed.id);
      return;
    }

    if (tool === 'select') {
      const target = (event.target as Element).closest('[data-hit]') as SVGElement | null;
      const hit = target?.dataset.hit, id = target?.dataset.id ?? '';
      if (hit === 'node') { drag.current = { kind: 'node', nodeId: id, base: home }; }
      else if (hit === 'distance' && home.elements[id]) {
        // Click a live distance to type an exact value.
        const rect = host.current!.getBoundingClientRect();
        setDistanceEdit({ id, side: target!.dataset.side as Side, left: event.clientX - rect.left, top: event.clientY - rect.top, text: target!.dataset.value ?? '' });
        return;
      }
      else if (hit === 'furniture-edge') drag.current = { kind: 'furniture-edge', id, edge: target!.dataset.edge as Side, base: home };
      else if (hit === 'furniture-rotate') drag.current = { kind: 'furniture-rotate', id, base: home };
      else if (hit === 'element' && home.elements[id]) {
        const element = home.elements[id];
        onSelect({ kind: 'element', id });
        if (element.kind === 'furniture' && element.locked) return;
        drag.current = element.kind === 'wall' ? { kind: 'wall', id, start: p, base: home }
          : isHosted(element) ? { kind: 'hosted', id, base: home }
            : element.kind === 'column' ? { kind: 'column', id, start: p, base: home }
              : element.kind === 'furniture' ? { kind: 'furniture', id, start: p, base: home }
                : { kind: 'beam', id, start: p, base: home };
      } else {
        const room = roomAt(rooms, p);
        onSelect(room ? { kind: 'room', key: room.key } : null);
        return;
      }
      event.currentTarget.setPointerCapture(event.pointerId);
      return;
    }
    if (tool === 'wall') {
      const anchor: Anchor = { point: snap.point, nodeId: snap.nodeId, wallId: snap.wallId };
      if (!chain) { setChain({ anchor, startNode: snap.nodeId }); return; }
      placeWall(anchor);
      return;
    }
    if ((tool === 'door' || tool === 'window' || tool === 'balcony' || tool === 'column') && ghost) {
      const id = uid();
      onCommit({ ...home, elements: { ...home.elements, [id]: { ...ghost.element, id } as HomeElement } });
      onSelect({ kind: 'element', id });
      return;
    }
    if (tool === 'beam') {
      const column = columnAt(p), point = column ? { x: column.x, y: column.y } : snap.point;
      if (!beamStart) { setBeamStart({ point, columnId: column?.id }); return; }
      placeBeam(point, column?.id);
      return;
    }
    if (tool === 'measure') setMeasure(previous => previous.length >= 2 ? [snap.point] : [...previous, snap.point]);
  }

  function pointerMove(event: ReactPointerEvent<SVGSVGElement>) {
    const p = toWorld(event.clientX, event.clientY), current = drag.current;
    if (current?.kind === 'pan') {
      setView({ ...current.from, cx: current.from.cx - (event.clientX - current.startX) / view.scale, cy: current.from.cy - (event.clientY - current.startY) / view.scale });
      return;
    }
    if (current?.kind === 'trace' || current?.kind === 'trace-crop') { dragTrace(current, p); return; }
    let snap: Snap;
    if (current?.kind === 'node') {
      const attached = walls(current.base).filter(wall => wall.startNode === current.nodeId || wall.endNode === current.nodeId).map(wall => wall.id);
      snap = snapFor(p, { ignoreNodes: [current.nodeId], ignoreWalls: attached });
    } else snap = tool === 'wall' && chain ? snapFor(p, { from: chain.anchor.point }) : tool === 'measure' && measure.length === 1 ? snapFor(p, { from: measure[0] }) : snapFor(p);
    setCursor({ raw: p, snap, alt: event.altKey });
    onCursor({ point: snap.point, snap: snap.kind });
    if (!current) return;
    let next: HomeData | null = null;
    if (current.kind === 'node') next = moveNode(current.base, current.nodeId, snap.point);
    if (current.kind === 'wall') { const delta = { x: round(p.x - current.start.x, nudge), y: round(p.y - current.start.y, nudge) }; next = moveWall(current.base, current.id, delta); }
    if (current.kind === 'hosted') {
      const element = current.base.elements[current.id] as Hosted, wall = current.base.elements[element.parentId] as Wall;
      const { u, v } = toWallLocal(current.base, wall, p);
      const moved = element.kind === 'balcony' ? { ...element, offset: round(u, nudge), side: v >= 0 ? 'left' as const : 'right' as const } : element.kind === 'door' && element.subtype !== 'sliding' && element.subtype !== 'open' ? { ...element, offset: round(u, nudge), swing: v >= 0 ? 'left' as const : 'right' as const } : { ...element, offset: round(u, nudge) };
      next = updateElement(current.base, moved);
    }
    if (current.kind === 'column') {
      const element = current.base.elements[current.id] as Extract<HomeElement, { kind: 'column' }>;
      const target = snapFor({ x: element.x + p.x - current.start.x, y: element.y + p.y - current.start.y });
      next = updateElement(current.base, { ...element, x: target.point.x, y: target.point.y });
    }
    if (current.kind === 'beam') {
      const element = current.base.elements[current.id] as Extract<HomeElement, { kind: 'beam' }>, dx = round(p.x - current.start.x, nudge), dy = round(p.y - current.start.y, nudge);
      next = updateElement(current.base, { ...element, start: { x: element.start.x + dx, y: element.start.y + dy }, end: { x: element.end.x + dx, y: element.end.y + dy } });
    }
    if (current.kind === 'furniture' || current.kind === 'furniture-edge' || current.kind === 'furniture-rotate') {
      const element = current.base.elements[current.id];
      if (element?.kind === 'furniture') {
        const shift = current.kind === 'furniture' ? sub(p, current.start) : null;
        if (shift) next = moveWhole(current.base, element, item => snapFurniture(current.base, item, add(item, shift), event.altKey, nudge));
        if (current.kind === 'furniture-edge') next = updateElement(current.base, resizeFromEdge(current.base, element, current.edge, p, nudge));
        if (current.kind === 'furniture-rotate') {
          // Turn the front towards the pointer, in 15° steps (90° with Shift); rotating frees it from its wall.
          const step = event.shiftKey ? 90 : 15, raw = rotationFacing(sub(p, element));
          next = moveWhole(current.base, element, ({ anchor: _wall, ...free }) => { void _wall; return { ...free, rotation: ((Math.round(raw / step) * step) % 360 + 360) % 360 }; });
        }
      }
    }
    if (next) { preview.current = next; onPreview(next); }
  }

  function pointerUp(event: ReactPointerEvent<SVGSVGElement>) {
    const current = drag.current;
    drag.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    setPanning(false);
    if (!current || current.kind === 'pan') return;
    if (current.kind === 'trace' || current.kind === 'trace-crop') { trace?.onPlace(current.last, true); return; }
    const next = preview.current;
    preview.current = null;
    onPreview(null);
    if (next && homeKey(next) !== homeKey(current.base)) onCommit(next);
  }

  function wheel(event: ReactWheelEvent<SVGSVGElement>) {
    fitted.current = 0;
    const rect = host.current!.getBoundingClientRect(), p = toWorld(event.clientX, event.clientY);
    const factor = Math.exp(-event.deltaY * 0.0015), scale = Math.max(0.005, Math.min(2, view.scale * factor));
    const sx = event.clientX - rect.left - rect.width / 2, sy = event.clientY - rect.top - rect.height / 2;
    setView({ scale, cx: p.x - sx / scale, cy: p.y - sy / scale });
  }

  function keyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key === ' ' && !spacePan) { event.preventDefault(); setSpacePan(true); return; }
    // Typing a number while a wall or beam is being drawn sets its length.
    if ((chain && tool === 'wall' || beamStart && tool === 'beam') && typed === null && /^[\d.]$/.test(event.key) && !event.ctrlKey && !event.metaKey && !event.altKey) { event.preventDefault(); event.stopPropagation(); setTyped(event.key); return; }
    if (event.key === 'Escape') {
      if (chain || beamStart || measure.length) { event.stopPropagation(); setChain(null); setBeamStart(null); setMeasure([]); return; }
      if (drag.current) { event.stopPropagation(); const held = drag.current; if (held.kind === 'trace' || held.kind === 'trace-crop') trace?.onPlace(held.from, true); drag.current = null; preview.current = null; onPreview(null); return; }
      onCancel();
    }
    if (event.key === 'Enter' && chain) { event.stopPropagation(); setChain(null); }
  }

  // ---------- rendering ----------
  const vb = { x: view.cx - size.w / 2 / view.scale, y: view.cy - size.h / 2 / view.scale, w: size.w / view.scale, h: size.h / view.scale };
  const steps = gridSteps(unit).filter(step => step >= 25), minor = steps.find(step => step * view.scale >= 9) ?? steps.at(-1)! * 2, major = minor * (minor === 500 || minor === 152.4 ? 2 : 10);
  const text = (size: number) => ({ fontSize: size * px, fill: 'var(--text-primary)', stroke: 'var(--cad-canvas)', strokeWidth: 3 * px, paintOrder: 'stroke' as const, textAnchor: 'middle' as const, dominantBaseline: 'middle' as const });
  const fmt = (mm: number) => formatMeasurement(Math.round(mm), unit);
  const wallList = walls(home); const wallNodes = new Set(wallList.flatMap(wall => [wall.startNode, wall.endNode]));
  const drawingFrom = tool === 'wall' && chain ? chain.anchor.point : tool === 'beam' && beamStart ? beamStart.point : tool === 'measure' && measure.length === 1 ? measure[0] : null;
  const tip = (typed !== null && typedEnd(typed)) || cursor?.snap.point, drawnThickness = tool === 'wall' && chain && tip ? wallThickness(tip) : params.wallThickness;
  const cursorStyle = panning ? 'grabbing' : tool === 'pan' || spacePan ? 'grab' : tool === 'select' ? (picking ? 'crosshair' : 'default') : 'crosshair';

  return <div ref={host} className="absolute inset-0 outline-none" tabIndex={-1} onKeyDown={keyDown} onKeyUp={event => { if (event.key === ' ') setSpacePan(false); }} onBlur={() => setSpacePan(false)}>
    <svg className="home-plan" role="application" aria-label="Floor plan canvas" aria-roledescription="drawing canvas"
      viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`} preserveAspectRatio="xMidYMid meet" style={{ cursor: cursorStyle }}
      onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={pointerUp}
      onPointerLeave={() => { if (!drag.current) { setCursor(null); onCursor(null); } }}
      onWheel={wheel} onContextMenu={event => event.preventDefault()}
      onDoubleClick={event => { if (tool === 'wall') { setChain(null); return; } const p = toWorld(event.clientX, event.clientY); if (tool === 'select' && roomAt(rooms, p)) onEnterRoom(p); }}>
      <defs>
        <pattern id="home-grid-minor" width={minor} height={minor} patternUnits="userSpaceOnUse"><path d={`M ${minor} 0 L 0 0 0 ${minor}`} fill="none" stroke="var(--home-grid-minor)" strokeWidth={px} /></pattern>
        <pattern id="home-grid-major" width={major} height={major} patternUnits="userSpaceOnUse"><rect width={major} height={major} fill="url(#home-grid-minor)" /><path d={`M ${major} 0 L 0 0 0 ${major}`} fill="none" stroke="var(--home-grid-major)" strokeWidth={px} /></pattern>
        <pattern id="home-clearance" width={18 * px} height={18 * px} patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2={18 * px} stroke="var(--cad-warning-border)" strokeWidth={3 * px} opacity="0.55" /></pattern>
        <pattern id="home-hatch" width={60} height={60} patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="60" stroke="var(--cad-canvas)" strokeWidth={14} /></pattern>
      </defs>
      <rect x={vb.x} y={vb.y} width={vb.w} height={vb.h} fill="var(--cad-canvas)" />
      {showGrid && <rect x={Math.floor(vb.x / major) * major} y={Math.floor(vb.y / major) * major} width={vb.w + 2 * major} height={vb.h + 2 * major} fill="url(#home-grid-major)" />}

      {/* Picture to trace */}
      {tracing && <g transform={`translate(${tracing.place.x} ${tracing.place.y}) rotate(${tracing.place.rotation}) scale(${tracing.place.mm})`}>
        <clipPath id="home-trace-crop"><rect x={tracing.place.crop[0]} y={tracing.place.crop[1]} width={tracing.place.crop[2] - tracing.place.crop[0]} height={tracing.place.crop[3] - tracing.place.crop[1]} /></clipPath>
        <image data-testid="trace-picture" data-hit={tracing.mode ? 'trace' : undefined} href={tracing.url} width={tracing.picture.width} height={tracing.picture.height} preserveAspectRatio="none" clipPath="url(#home-trace-crop)" opacity={tracing.place.fade} style={{ cursor: tracing.mode && !picking && !tracing.place.locked && tool === 'select' ? 'move' : undefined }} />
      </g>}

      {/* Rooms */}
      {rooms.map(room => <polygon key={room.key} data-hit="room" points={pts(room.inner)} fill={`var(--home-floor-${room.floor})`} fillOpacity={tracing ? 0.3 : undefined} stroke={selection?.kind === 'room' && selection.key === room.key ? 'var(--home-wall-selected)' : 'none'} strokeWidth={2 * px} />)}

      {/* Balconies sit outside walls */}
      {Object.values(home.elements).filter((element): element is Balcony => element.kind === 'balcony').map(balcony => <g key={balcony.id} data-hit="element" data-id={balcony.id} style={{ cursor: tool === 'select' ? 'move' : undefined }}><BalconySymbol home={home} balcony={balcony} px={px} selected={selectedId === balcony.id} /><title>{`Balcony ${fmt(balcony.width)} × ${fmt(balcony.projection)}`}</title></g>)}

      {/* Walls (poché) */}
      {wallList.map(wall => <polygon key={wall.id} data-hit="element" data-id={wall.id} points={pts(wallOutline(home, wall))} fill={selectedId === wall.id ? 'var(--home-wall-selected)' : 'var(--home-wall)'} fillOpacity={tracing ? 0.7 : undefined} style={{ cursor: tool === 'select' ? 'move' : undefined }}><title>{`${wall.role} wall, ${fmt(wallLength(home, wall))}`}</title></polygon>)}

      {/* Openings in their wall frames */}
      {wallList.map(wall => {
        const openings = Object.values(home.elements).filter((element): element is Door | Window => (element.kind === 'door' || element.kind === 'window') && element.parentId === wall.id);
        if (!openings.length) return null;
        return <WallFrame key={`o-${wall.id}`} home={home} wall={wall}>{openings.map(opening => <g key={opening.id} data-hit="element" data-id={opening.id} style={{ cursor: tool === 'select' ? 'ew-resize' : undefined }}>
          <rect x={opening.offset - opening.width / 2} y={-wall.thickness / 2 - 400} width={opening.width} height={wall.thickness + 800} fill="transparent" />
          <OpeningSymbol element={opening} wall={wall} px={px} selected={selectedId === opening.id} />
        </g>)}</WallFrame>;
      })}

      {/* Columns and beams */}
      {Object.values(home.elements).map(element => {
        if (element.kind === 'column') {
          const selected = selectedId === element.id, fill = selected ? 'var(--home-wall-selected)' : 'var(--home-column)';
          return <g key={element.id} data-hit="element" data-id={element.id} style={{ cursor: tool === 'select' ? 'move' : undefined }}>
            {element.shape === 'round' ? <circle cx={element.x} cy={element.y} r={element.width / 2} fill={fill} /> : <polygon points={pts(columnOutline(element))} fill={fill} />}
            {element.shape === 'round' ? <circle cx={element.x} cy={element.y} r={element.width / 2} fill="url(#home-hatch)" /> : <polygon points={pts(columnOutline(element))} fill="url(#home-hatch)" />}
          </g>;
        }
        if (element.kind === 'beam') return <g key={element.id} data-hit="element" data-id={element.id} style={{ cursor: tool === 'select' ? 'move' : undefined }}>
          <polygon points={pts(beamOutline(element))} fill="transparent" stroke={selectedId === element.id ? 'var(--home-wall-selected)' : 'var(--home-beam)'} strokeWidth={1.5 * px} strokeDasharray={`${8 * px} ${5 * px}`} />
          <line x1={element.start.x} y1={element.start.y} x2={element.end.x} y2={element.end.y} stroke={selectedId === element.id ? 'var(--home-wall-selected)' : 'var(--home-beam)'} strokeWidth={px} strokeDasharray={`${16 * px} ${4 * px} ${3 * px} ${4 * px}`} />
        </g>;
        return null;
      })}

      {/* Use / walking zones (Clearances toggle) */}
      {home.kitchens?.map(k=><g key={k.id} onPointerDown={event=>{if(tool==='select')event.stopPropagation();}}>
        <KitchenFootprint k={k} fmt={fmt} select={tool==='select'?bay=>onKitchen?.(k.id,bay):undefined}/>
      </g>)}
      {showClearances && Object.values(home.elements).flatMap(element => element.kind === 'furniture' ? clearanceZones(element).map((zone, i) => <polygon key={`z-${element.id}-${i}`} points={pts(zone)} fill="url(#home-clearance)" stroke="var(--cad-warning-border)" strokeWidth={px} strokeDasharray={`${4 * px} ${3 * px}`} pointerEvents="none" />) : [])}
      {/* Furniture: rugs first, then everything else; the selected item gets handles and live wall distances */}
      {Object.values(home.elements).filter((element): element is Furniture => element.kind === 'furniture').sort((a, b) => Number(b.product === 'rug') - Number(a.product === 'rug')).map(f => <g key={f.id} data-hit="element" data-id={f.id} style={{ cursor: tool === 'select' ? (f.locked ? 'not-allowed' : 'move') : undefined }}>
        <FurnitureSymbol f={f} px={px} selected={selectedId === f.id} />
        {warned.has(f.id) && <polygon points={pts(furnitureOutline(f))} fill="none" stroke="var(--cad-warning-ink)" strokeWidth={2.5 * px} strokeDasharray={`${7 * px} ${4 * px}`} pointerEvents="none" />}
        <title>{`${catalogItem(f.product)?.label ?? 'Furniture'} ${f.tag} · ${fmt(f.width)} × ${fmt(f.depth)}${f.locked ? ' · locked' : ''}`}</title>
      </g>)}
      {showLabels && Object.values(home.elements).filter((element): element is Furniture => element.kind === 'furniture' && element.product !== 'rug' && element.product !== 'filler').map(f => <text key={`t-${f.id}`} pointerEvents="none" x={f.x} y={f.y} {...text(9)} fill="var(--text-muted)">{catalogItem(f.product)?.named && f.name ? f.name : f.tag}</text>)}

      {/* Room labels */}
      {showLabels && rooms.map(room => <g key={`l-${room.key}`} pointerEvents="none">
        <text x={room.label.x} y={room.label.y - 8 * px} {...text(12)} fontWeight={600}>{room.name}</text>
        <text x={room.label.x} y={room.label.y + 8 * px} {...text(10)} fill="var(--text-muted)">{formatArea(room.areaM2, unit)}</text>
      </g>)}

      {/* Dimensions */}
      {wallList.filter(wall => showDims || wall.id === selectedId).map(wall => {
        const { a, b } = wallEnds(home, wall), mid = wallMidpoint(home, wall), angle = deg(angleOf(sub(b, a))), upright = angle > 90 || angle < -90 ? angle + 180 : angle;
        const n = norm({ x: -(b.y - a.y), y: b.x - a.x }), off = wall.thickness / 2 + 12 * px;
        return <text key={`d-${wall.id}`} pointerEvents="none" x={mid.x - n.x * off} y={mid.y - n.y * off} {...text(10)} fill="var(--text-muted)" transform={`rotate(${upright} ${mid.x - n.x * off} ${mid.y - n.y * off})`}>{fmt(wallLength(home, wall))}</text>;
      })}

      {/* Grips: wall nodes (drag to reshape) */}
      {tool === 'select' && Object.entries(home.nodes).filter(([id]) => wallNodes.has(id)).map(([id, node]) => {
        const active = selectedWall && (selectedWall.startNode === id || selectedWall.endNode === id);
        return <rect key={id} data-hit="node" data-id={id} x={node.x - 5 * px} y={node.y - 5 * px} width={10 * px} height={10 * px} fill={active ? 'var(--home-wall-selected)' : 'var(--cad-canvas)'} stroke="var(--home-wall-selected)" strokeWidth={px} opacity={active ? 1 : 0.55} style={{ cursor: 'move' }}><title>Drag to move this corner</title></rect>;
      })}

      {/* Selected furniture: live distances to walls (click to type), edge handles and a rotate handle */}
      {selectedFurniture && <FurnitureOverlay f={selectedFurniture} home={home} px={px} fmt={fmt} text={text} unit={unit} interactive={tool === 'select'} />}
      {furnitureGhost && <g pointerEvents="none"><FurnitureSymbol f={furnitureGhost} px={px} ghost /><FurnitureOverlay f={furnitureGhost} home={home} px={px} fmt={fmt} text={text} unit={unit} interactive={false} /></g>}

      {/* Ghosts and drawing previews */}
      {ghost?.wall && (ghost.element.kind === 'door' || ghost.element.kind === 'window') && <WallFrame home={home} wall={ghost.wall}><g pointerEvents="none" opacity={0.85}><OpeningSymbol element={ghost.element} wall={ghost.wall} px={px} ghost /></g></WallFrame>}
      {ghost?.element.kind === 'balcony' && <g pointerEvents="none"><BalconySymbol home={home} balcony={ghost.element} px={px} ghost /></g>}
      {ghost?.element.kind === 'column' && <g pointerEvents="none">{ghost.element.shape === 'round' ? <circle cx={ghost.element.x} cy={ghost.element.y} r={ghost.element.width / 2} fill="none" stroke="var(--home-ghost)" strokeWidth={1.5 * px} /> : <polygon points={pts(columnOutline(ghost.element))} fill="none" stroke="var(--home-ghost)" strokeWidth={1.5 * px} />}</g>}
      {drawingFrom && tip && <g pointerEvents="none">
        {tool === 'wall' && dist(drawingFrom, tip) > 1 && <polygon points={pts(beamOutline({ start: drawingFrom, end: tip, width: drawnThickness }))} fill="var(--home-ghost)" opacity={0.35} />}
        {tool === 'beam' && dist(drawingFrom, tip) > 1 && <polygon points={pts(beamOutline({ start: drawingFrom, end: tip, width: params.beamWidth }))} fill="none" stroke="var(--home-ghost)" strokeWidth={1.5 * px} strokeDasharray={`${8 * px} ${5 * px}`} />}
        <line x1={drawingFrom.x} y1={drawingFrom.y} x2={tip.x} y2={tip.y} stroke="var(--home-ghost)" strokeWidth={px} strokeDasharray={cursor?.snap.kind === 'angle' ? `${6 * px} ${4 * px}` : undefined} />
        <text x={(drawingFrom.x + tip.x) / 2} y={(drawingFrom.y + tip.y) / 2 - 14 * px} {...text(11)} fill="var(--home-ghost)">{fmt(dist(drawingFrom, tip))}{cursor?.snap.kind === 'angle' ? ` · ${Math.round(((deg(angleOf(sub(tip, drawingFrom))) % 360) + 360) % 360)}°` : ''}{tool === 'wall' && drawnThickness !== params.wallThickness ? ` · ${fmt(drawnThickness)} thick` : ''}</text>
      </g>}
      {measure.length === 2 && <g pointerEvents="none">
        <line x1={measure[0].x} y1={measure[0].y} x2={measure[1].x} y2={measure[1].y} stroke="var(--home-ghost)" strokeWidth={1.5 * px} />
        {measure.map((m, i) => <circle key={i} cx={m.x} cy={m.y} r={3 * px} fill="var(--home-ghost)" />)}
        <text x={(measure[0].x + measure[1].x) / 2} y={(measure[0].y + measure[1].y) / 2 - 14 * px} {...text(12)} fill="var(--home-ghost)" fontWeight={600}>{fmt(dist(measure[0], measure[1]))}</text>
      </g>}
      {chain && <circle cx={chain.anchor.point.x} cy={chain.anchor.point.y} r={4 * px} fill="var(--home-ghost)" pointerEvents="none" />}

      {/* Picture: clicked points and crop handles */}
      {tracing && picking && <g pointerEvents="none" stroke="var(--home-trace)" strokeWidth={1.5 * px} fill="none">
        {[...tracing.points, ...(tracing.points.length < 2 && cursor && tool === 'select' ? [pickTrace(cursor.raw)] : [])].map(p => toPlan(tracing.place, p)).map((p, i, all) => <g key={i}>
          <path d={`M ${p.x - 9 * px} ${p.y} H ${p.x + 9 * px} M ${p.x} ${p.y - 9 * px} V ${p.y + 9 * px}`} /><circle cx={p.x} cy={p.y} r={4 * px} />
          {i === 1 && <line x1={all[0].x} y1={all[0].y} x2={p.x} y2={p.y} />}
        </g>)}
        {tracing.points.length === 2 && tracing.place.scale && (() => { const [a, b] = tracing.points.map(p => toPlan(tracing.place, p)); return <text x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - 14 * px} {...text(12)} fill="var(--home-trace)">{fmt(traceDistance(tracing.place, tracing.points[0], tracing.points[1]))}</text>; })()}
      </g>}
      {tracing?.mode === 'crop' && !tracing.place.locked && <>
        <polygon points={pts(traceCorners(tracing.place))} fill="none" stroke="var(--home-trace)" strokeWidth={1.5 * px} pointerEvents="none" />
        {[0, 1, 2, 3].map(edge => { const [l, t, r, b] = tracing.place.crop, at = toPlan(tracing.place, edge % 2 ? { x: (l + r) / 2, y: tracing.place.crop[edge] } : { x: tracing.place.crop[edge], y: (t + b) / 2 }); return <rect key={edge} data-hit="trace-crop" data-edge={edge} data-testid={`trace-crop-${edge}`} x={at.x - 7 * px} y={at.y - 7 * px} width={14 * px} height={14 * px} rx={3 * px} fill="var(--bg-base)" stroke="var(--home-trace)" strokeWidth={2 * px} style={{ cursor: 'move' }}><title>Drag to crop the picture</title></rect>; })}
      </>}

      {/* Snap marker */}
      {tip && tool !== 'select' && tool !== 'pan' && cursor && <g pointerEvents="none" stroke="var(--home-ghost)" strokeWidth={1.5 * px} fill="none">
        {cursor.snap.kind === 'trace-corner' && <path d={`M ${tip.x - 6 * px} ${tip.y - 6 * px} L ${tip.x + 6 * px} ${tip.y + 6 * px} M ${tip.x + 6 * px} ${tip.y - 6 * px} L ${tip.x - 6 * px} ${tip.y + 6 * px}`} />}
        {(cursor.snap.kind === 'trace-centre' || cursor.snap.kind === 'trace-line') && <circle cx={tip.x} cy={tip.y} r={6 * px} />}
        {cursor.snap.kind === 'node' && <rect x={tip.x - 6 * px} y={tip.y - 6 * px} width={12 * px} height={12 * px} />}
        {cursor.snap.kind === 'midpoint' && <path d={`M ${tip.x} ${tip.y - 7 * px} L ${tip.x + 7 * px} ${tip.y + 5 * px} L ${tip.x - 7 * px} ${tip.y + 5 * px} Z`} />}
        {cursor.snap.kind === 'wall' && <><circle cx={tip.x} cy={tip.y} r={6 * px} /><path d={`M ${tip.x - 4 * px} ${tip.y - 4 * px} L ${tip.x + 4 * px} ${tip.y + 4 * px}`} /></>}
        {cursor.snap.kind === 'angle' && <path d={`M ${tip.x} ${tip.y - 6 * px} L ${tip.x + 6 * px} ${tip.y} L ${tip.x} ${tip.y + 6 * px} L ${tip.x - 6 * px} ${tip.y} Z`} />}
        {(cursor.snap.kind === 'grid' || cursor.snap.kind === 'free') && <path d={`M ${tip.x - 8 * px} ${tip.y} L ${tip.x + 8 * px} ${tip.y} M ${tip.x} ${tip.y - 8 * px} L ${tip.x} ${tip.y + 8 * px}`} />}
      </g>}
    </svg>
    {distanceEdit && <form className="home-distance-edit" style={{ left: distanceEdit.left, top: distanceEdit.top }} onSubmit={event => { event.preventDefault(); applyDistance(new FormData(event.currentTarget).get('distance') as string); }}>
      <label>Distance to wall ({UNIT_SHORT[unit]})<input name="distance" autoFocus defaultValue={distanceEdit.text} inputMode="decimal" autoComplete="off" onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); setDistanceEdit(null); } }} onBlur={event => applyDistance(event.currentTarget.value)} /></label>
    </form>}
    {typed !== null && drawingFrom && <form className="home-distance-edit" style={{ left: '50%', top: 150 }} onSubmit={event => { event.preventDefault(); commitTyped(typed); }}>
      <label>Length ({UNIT_SHORT[unit]}), then Enter<input name="length" autoFocus value={typed} inputMode="decimal" autoComplete="off" aria-invalid={!typedEnd(typed)} onChange={event => setTyped(event.target.value)}
        onKeyDown={event => { event.stopPropagation(); if (event.key === 'Escape') { setTyped(null); host.current?.focus({ preventScroll: true }); } }} onBlur={() => setTyped(null)} /></label>
    </form>}
    {notice && <p role="alert" className="home-notice">{notice}</p>}
  </div>;
}
