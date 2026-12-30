'use client';

import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { inside, rectOf, type Drawing, type Ink, type Rect } from '@/lib/home/import/drawing';
import type { Roles } from '@/lib/home/import/layer-roles';
import { cropDrawing, partsOf, type FoundPlans } from '@/lib/home/import/plan-parts';
import type { Vec } from '@/lib/home/model';

/** The part of a file that is read. `margin` is in mm around the box; without it, the usual one. */
export type PlanChoice = { box: Rect; margin?: number; title: string };

const feet = (mm: number) => { const inches = Math.round(mm / 25.4); return `${Math.floor(inches / 12)}' ${inches % 12}"`; };
const sizeText = (box: Rect, scale: number) => { const [w, d] = [(box[2] - box[0]) * scale, (box[3] - box[1]) * scale]; return `${(w / 1000).toFixed(1)} × ${(d / 1000).toFixed(1)} m (${feet(w)} × ${feet(d)})`; };
const PAD = 0.04, MAX_AREAS = 30, AREA_GAP_MM = 3000;

/** The lines of a drawing inside `box`. A canvas, because a file can hold more than a hundred thousand of them. */
function Lines({ inks, box, roles, className }: { inks: Ink[]; box: Rect; roles: Roles; className: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const element = canvas.current, context = element?.getContext('2d');
    if (!element || !context) return;
    const draw = () => {
      const ratio = window.devicePixelRatio || 1, { width, height } = element.getBoundingClientRect();
      element.width = Math.max(1, Math.round(width * ratio)); element.height = Math.max(1, Math.round(height * ratio));
      const k = Math.min(element.width / (box[2] - box[0]), element.height / (box[3] - box[1])), dx = (element.width - (box[2] - box[0]) * k) / 2, dy = (element.height - (box[3] - box[1]) * k) / 2;
      for (const wall of [false, true]) {
        context.beginPath(); context.strokeStyle = wall ? '#0f172a' : '#94a3b8'; context.lineWidth = ratio * (wall ? 1 : 0.6);
        let count = 0;
        for (const ink of inks) if ((roles[ink.layer] === 'wall' || roles[ink.layer] === 'column') === wall) {
          ink.points.forEach((p, i) => { const x = dx + (p.x - box[0]) * k, y = dy + (box[3] - p.y) * k; if (i) context.lineTo(x, y); else context.moveTo(x, y); });
          if (ink.closed) context.closePath();
          // One path with a hundred thousand lines takes seconds to draw; many short paths do not.
          if (++count % 500 === 0) { context.stroke(); context.beginPath(); }
        }
        context.stroke();
      }
    };
    const watch = new ResizeObserver(draw);
    watch.observe(element);
    return () => watch.disconnect();
  }, [inks, box, roles]);
  return <canvas ref={canvas} aria-hidden="true" className={className} />;
}
const padded = (box: Rect): Rect => { const by = Math.max(box[2] - box[0], box[3] - box[1]) * PAD || 1; return [box[0] - by, box[1] - by, box[2] + by, box[3] + by]; };

/** Lets the user choose which plan of a file is read. */
export function PlanPicker({ drawing, found, roles, scale, chosen, onChoose }: { drawing: Drawing; found: FoundPlans; roles: Roles; scale: number; chosen: PlanChoice | null; onChoose: (choice: PlanChoice) => void }) {
  const [boxing, setBoxing] = useState(!found.plans.length);
  const cards = useMemo(() => found.plans.map(plan => ({ ...plan, view: padded(plan.box), inks: cropDrawing(drawing, plan.box, scale, found.frames).drawing.inks })), [drawing, found, scale]);
  return <section aria-label="Choose a plan">
    {cards.length > 0 && <>
      <p className="font-[550]">{cards.length === 1 ? 'One floor plan was found in this file.' : `This file holds ${cards.length} floor plans. Choose the one to import.`}</p>
      <ul className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-3">{cards.map((plan, i) => {
        const title = plan.title || `Plan ${i + 1}`, current = chosen?.box === plan.box;
        return <li key={plan.box.join()}><button type="button" aria-pressed={current} onClick={() => onChoose({ box: plan.box, title: plan.title })} className={`flex flex-col justify-start w-full h-full p-3 text-left rounded-[var(--radius-surface)] [transition:border-color_150ms,background-color_150ms] ${current ? 'bg-[var(--selected-fill)] [border:1px_solid_var(--selected-border)]' : 'bg-surface [border:1px_solid_var(--border)] [&:hover]:border-accent'}`}>
          <Lines inks={plan.inks} box={plan.view} roles={roles} className="block w-full h-[170px] bg-white rounded-[var(--radius-control)]" />
          <span className="block mt-2 font-[550] wrap-anywhere">{title}</span><span className="block text-[length:12px] text-muted tabular-nums">{sizeText(plan.box, scale)}</span></button></li>;
      })}</ul>
      <button type="button" className="btn mt-4" aria-expanded={boxing} onClick={() => setBoxing(!boxing)}>{boxing ? 'Hide the whole drawing' : 'Draw a box instead'}</button></>}
    {boxing && <BoxPicker drawing={drawing} roles={roles} scale={scale} onChoose={onChoose} />}
  </section>;
}

function BoxPicker({ drawing, roles, scale, onChoose }: { drawing: Drawing; roles: Roles; scale: number; onChoose: (choice: PlanChoice) => void }) {
  const areas = useMemo(() => partsOf(drawing.inks, AREA_GAP_MM / scale).slice(0, MAX_AREAS).map(part => ({ inks: part.inks.map(item => item.ink), box: part.box, view: padded(part.box) })), [drawing, scale]);
  const [index, setIndex] = useState(0), [points, setPoints] = useState<Vec[]>([]), [over, setOver] = useState<Vec | null>(null);
  const area = areas[Math.min(index, areas.length - 1)], [x0, y0, x1, y1] = area.view, line = Math.max(x1 - x0, y1 - y0) / 700;
  const at = (event: MouseEvent<SVGSVGElement>): Vec | null => { const matrix = event.currentTarget.getScreenCTM(); if (!matrix) return null; const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse()); return { x: p.x, y: -p.y }; };
  const ends = points.length === 1 && over ? [points[0], over] : points, box = ends.length === 2 ? rectOf(ends) : null, done = points.length === 2 ? rectOf(points) : null;
  const holds = useMemo(() => done ? area.inks.filter(ink => ink.points.every(p => inside(done, p.x, p.y))).length : 0, [area, done]);
  return <div className="mt-4">
    <div className="flex flex-wrap items-center gap-3 text-[length:12px]">
      {areas.length > 1 && <label className="text-muted">Part of the drawing<select className="field ml-2 w-auto" value={index} onChange={event => { setIndex(Number(event.target.value)); setPoints([]); setOver(null); }}>{areas.map((part, i) => <option key={i} value={i}>{i + 1} of {areas.length}, {sizeText(part.box, scale)}</option>)}</select></label>}
      <span role="status">{!points.length ? 'Choose one corner of the plan.' : points.length === 1 ? 'Now choose the opposite corner.' : `${sizeText(done!, scale)}, ${holds.toLocaleString('en-US')} objects. Objects that cross the edge are left out.`}</span></div>
    <div className="relative mt-2 h-[min(56dvh,560px)] bg-white rounded-[var(--radius-surface)] [border:1px_solid_var(--border)] overflow-hidden">
      <Lines inks={area.inks} box={area.view} roles={roles} className="absolute inset-0 w-full h-full" />
      <svg role="img" aria-label="The whole drawing" viewBox={`${x0} ${-y1} ${x1 - x0} ${y1 - y0}`} className="absolute inset-0 w-full h-full cursor-crosshair" onMouseMove={event => { if (points.length === 1) setOver(at(event)); }} onClick={event => { const p = at(event); if (p) { setPoints(list => list.length === 1 ? [list[0], p] : [p]); setOver(null); } }}>
        {box && <rect x={box[0]} y={-box[3]} width={box[2] - box[0]} height={box[3] - box[1]} fill="#4f46e5" fillOpacity={0.12} stroke="#4f46e5" strokeWidth={2 * line} />}
        {points.map((p, i) => <circle key={i} cx={p.x} cy={-p.y} r={4 * line} fill="#4f46e5" />)}</svg></div>
    <div className="flex justify-end mt-3"><button type="button" className="btn btn-main" disabled={!done || !holds} onClick={() => done && onChoose({ box: done, margin: 0, title: '' })}>Use this box</button></div>
  </div>;
}
