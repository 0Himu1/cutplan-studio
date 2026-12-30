'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { MeasurementInput } from '@/components/measurement/measurement-input';
import { add, dist, moveNode, scale, updateElement, wallDir, wallLength } from '@/lib/home/geometry';
import { DOOR_LABELS, FLOOR_LABELS, RAILING_LABELS, WALL_LABELS, WINDOW_LABELS, elementLabel, homeData, type RoomMeta, type HomeData, type HomeElement, type Wall } from '@/lib/home/model';
import type { Room } from '@/lib/home/rooms';
import { LIGHT_LABELS, WALL_FINISH_COLOURS, WALL_FINISH_LABELS } from '@/lib/home/finishes';
import { UNIT_SHORT, formatArea, formatMeasurement, lengthText, measurementNumber, parseLength, type MeasurementUnit } from '@/lib/measurement';
import { UnitSelect } from '@/components/measurement/unit-provider';
import { FurnitureInspector } from './home-furniture-inspector';
import { CabinetInspector } from './home-cabinet-inspector';
import { isCabinetProduct } from '@/lib/home/cabinetry';
import type { Selection } from './home-plan';

/** Canonical-mm length field that commits once, on blur or Enter, so each edit is one undo step. */
function LengthField({ label, mm, onCommit, min = 1 }: { label: string; mm: number; onCommit: (mm: number) => void; min?: number }) {
  const [raw, setRaw] = useState<string | null>(null);
  const value = raw ?? String(Math.round(mm * 10) / 10);
  const commit = () => {
    if (raw === null) return;
    const next = measurementNumber(raw);
    setRaw(null);
    if (Number.isFinite(next) && next >= min && next !== mm) onCommit(next);
  };
  return <div onBlur={commit} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); commit(); } if (event.key === 'Escape') setRaw(null); }}>
    <MeasurementInput label={label} value={value} onChange={setRaw} invalid={raw !== null && !(measurementNumber(raw) >= min)} />
  </div>;
}

/** Signed plan coordinate in mm (plan positions may be negative). */
function CoordField({ label, value, unit, onCommit }: { label: string; value: number; unit: MeasurementUnit; onCommit: (value: number) => void }) {
  return <label>{label} ({UNIT_SHORT[unit]})<input type="text" inputMode="decimal" autoComplete="off" defaultValue={lengthText(value, unit)} key={`${value}-${unit}`} onBlur={event => { const next = parseLength(event.target.value, unit, true); if (Number.isFinite(next) && Math.abs(next - value) > 0.01) onCommit(Math.round(next * 1000) / 1000); }} onKeyDown={event => { if (event.key === "Enter") (event.target as HTMLInputElement).blur(); }} /></label>;
}

function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: Record<T, string>; onChange: (value: T) => void }) {
  return <label>{label}<select value={value} onChange={event => onChange(event.target.value as T)}>{(Object.keys(options) as T[]).map(key => <option key={key} value={key}>{options[key]}</option>)}</select></label>;
}

/** The browser reports every colour while the picker moves; only the last one becomes an edit. */
function WallColour({ value, onCommit }: { value: string; onCommit: (colour: string) => void }) {
  const [draft, setDraft] = useState(value), timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return <label>Wall colour<input type="color" value={draft} onChange={event => { const next = event.target.value; setDraft(next); window.clearTimeout(timer.current); timer.current = window.setTimeout(() => onCommit(next), 300); }} /></label>;
}

const SIDES = { left: 'Left side', right: 'Right side' } as const;
const HINGES = { left: 'Left', right: 'Right' } as const;
const SHAPES = { rect: 'Rectangular', round: 'Round' } as const;

export function HomeInspector({ onEditWhole, home, rooms, selection, unit, onCommit, onRename }: {
  onEditWhole?: () => void; home: HomeData; rooms: Room[]; selection: Selection; unit: MeasurementUnit;
  onCommit: (next: HomeData) => void;
  onRename: (key: string, patch: Partial<RoomMeta>) => void;
}) {
  const [error, setError] = useState('');
  const fmt = (mm: number) => formatMeasurement(Math.round(mm), unit);

  /** Apply an element change; reject anything that fails validation or no longer fits its wall. */
  function change(element: HomeElement) {
    const next = updateElement(home, element);
    if (next === home || !homeData(next)) { setError('That value does not fit here. Try a smaller size or another position.'); return; }
    setError('');
    onCommit(next);
  }

  let body: ReactNode;
  if (!selection) {
    const levelChange = (height: number) => { const next = { ...home, level: { ...home.level, height } }; if (homeData(next)) { setError(''); onCommit(next); } else setError('Use a storey height between 1000 and 20000 mm.'); };
    body = <>
      <p className="cad-help">New walls and columns use this storey height. Walls and columns already in the plan keep their own height; select one to change it.</p>
      <fieldset className="cad-fields"><UnitSelect /><span /><LengthField label="Storey height" mm={home.level.height} onCommit={levelChange} /><LengthField label="Slab thickness" mm={home.level.slabThickness} onCommit={value => { const next = { ...home, level: { ...home.level, slabThickness: value } }; if (homeData(next)) { setError(''); onCommit(next); } else setError('Use a slab thickness between 50 and 1000 mm.'); }} /></fieldset>
      <p className="cad-help">{rooms.length} {rooms.length === 1 ? 'room' : 'rooms'} · {Object.values(home.elements).filter(element => element.kind === 'wall').length} walls</p>
    </>;
  } else if (selection.kind === 'room') {
    const room = rooms.find(item => item.key === selection.key);
    body = room ? <>
      <p className="cad-help">Clear floor area inside the wall faces. Double-click the room in the plan to walk in.</p>
      <fieldset className="cad-fields">
        <label>Room name<input key={room.key} defaultValue={room.name} maxLength={80} onBlur={event => { const name = event.target.value.trim(); if (name && name !== room.name) onRename(room.key, { name }); }} onKeyDown={event => { if (event.key === 'Enter') (event.target as HTMLInputElement).blur(); }} /></label>
        <Choice label="Floor finish" value={room.floor} options={FLOOR_LABELS} onChange={floor => onRename(room.key, { floor })} />
        <Choice label="Wall finish" value={room.wallFinish ?? 'paint'} options={WALL_FINISH_LABELS} onChange={finish => onRename(room.key, { wallFinish: finish === 'paint' ? undefined : finish })} />
        <WallColour key={`${room.key}:${room.wall}:${room.wallFinish}`} value={room.wall ?? (room.wallFinish ? WALL_FINISH_COLOURS[room.wallFinish] : '#f7f5f1')} onCommit={wall => onRename(room.key, { wall })} />
        <Choice label="Ceiling light" value={room.light ?? 'neutral'} options={LIGHT_LABELS} onChange={light => onRename(room.key, { light })} />
        {room.wall && <button type="button" onClick={() => onRename(room.key, { wall: undefined })}>Use the usual wall colour</button>}
        <p className="cad-readonly">Area {formatArea(room.areaM2, unit)} · bounded by {room.wallIds.length} walls</p>
      </fieldset>
    </> : <p className="cad-help">This room changed shape. Select it again.</p>;
  } else {
    const element = home.elements[selection.id];
    if (!element) body = <p className="cad-help">This element was removed.</p>;
    else {
      const parent = 'parentId' in element ? home.elements[element.parentId] as Wall | undefined : undefined;
      const parentNote = parent && <p className="cad-readonly">Hosted on {elementLabel(parent).toLowerCase()} ({fmt(wallLength(home, parent))}). Drag along the wall to move it.</p>;
      switch (element.kind) {
        case 'wall': {
          const length = wallLength(home, element);
          const setLength = (value: number) => { const start = home.nodes[element.startNode], next = moveNode(home, element.endNode, add(start, scale(wallDir(home, element), value))); if (homeData(next)) { setError(''); onCommit(next); } };
          body = <fieldset className="cad-fields">
            <Choice label="Wall type" value={element.role} options={WALL_LABELS} onChange={role => change({ ...element, role })} />
            <LengthField label="Length" mm={length} onCommit={setLength} />
            <LengthField label="Thickness" mm={element.thickness} onCommit={thickness => change({ ...element, thickness })} min={20} />
            <LengthField label="Height" mm={element.height} onCommit={height => change({ ...element, height })} min={100} />
            <p className="cad-readonly">Length runs from the start corner; connected walls follow. Drag a corner grip to reshape.</p>
          </fieldset>;
          break;
        }
        case 'door': body = <fieldset className="cad-fields">
          <Choice label="Door type" value={element.subtype} options={DOOR_LABELS} onChange={subtype => change({ ...element, subtype })} />
          <LengthField label="Width" mm={element.width} onCommit={width => change({ ...element, width })} min={300} />
          <LengthField label="Height" mm={element.height} onCommit={height => change({ ...element, height })} min={300} />
          <LengthField label="Centre from wall start" mm={element.offset} onCommit={offset => change({ ...element, offset })} min={0} />
          {element.subtype === 'swing' && <Choice label="Hinge" value={element.hinge} options={HINGES} onChange={hinge => change({ ...element, hinge })} />}
          {element.subtype !== 'sliding' && element.subtype !== 'open' && <Choice label="Opens towards" value={element.swing} options={SIDES} onChange={swing => change({ ...element, swing })} />}
          {parentNote}
        </fieldset>; break;
        case 'window': body = <fieldset className="cad-fields">
          <Choice label="Window type" value={element.subtype} options={WINDOW_LABELS} onChange={subtype => change({ ...element, subtype })} />
          <LengthField label="Width" mm={element.width} onCommit={width => change({ ...element, width })} min={150} />
          <LengthField label="Height" mm={element.height} onCommit={height => change({ ...element, height })} min={100} />
          <LengthField label="Sill height" mm={element.sill} onCommit={sill => change({ ...element, sill })} min={0} />
          <LengthField label="Centre from wall start" mm={element.offset} onCommit={offset => change({ ...element, offset })} min={0} />
          {parentNote}
        </fieldset>; break;
        case 'balcony': body = <fieldset className="cad-fields">
          <Choice label="Railing" value={element.railing} options={RAILING_LABELS} onChange={railing => change({ ...element, railing })} />
          <Choice label="Side of wall" value={element.side} options={SIDES} onChange={side => change({ ...element, side })} />
          <LengthField label="Width" mm={element.width} onCommit={width => change({ ...element, width })} min={600} />
          <LengthField label="Projection" mm={element.projection} onCommit={projection => change({ ...element, projection })} min={300} />
          <LengthField label="Railing height" mm={element.railingHeight} onCommit={railingHeight => change({ ...element, railingHeight })} min={300} />
          <LengthField label="Slab thickness" mm={element.slabThickness} onCommit={slabThickness => change({ ...element, slabThickness })} min={50} />
          {parentNote}
        </fieldset>; break;
        case 'column': body = <fieldset className="cad-fields">
          <Choice label="Shape" value={element.shape} options={SHAPES} onChange={shape => change({ ...element, shape, depth: shape === 'round' ? element.width : element.depth })} />
          <LengthField label={element.shape === 'round' ? 'Diameter' : 'Width'} mm={element.width} onCommit={width => change({ ...element, width, depth: element.shape === 'round' ? width : element.depth })} min={50} />
          {element.shape === 'rect' && <LengthField label="Depth" mm={element.depth} onCommit={depth => change({ ...element, depth })} min={50} />}
          <LengthField label="Height" mm={element.height} onCommit={height => change({ ...element, height })} min={100} />
          <CoordField label="X position" unit={unit} value={element.x} onCommit={x => change({ ...element, x })} />
          <CoordField label="Y position" unit={unit} value={element.y} onCommit={y => change({ ...element, y })} />
          {element.shape === 'rect' && <label>Rotation (°)<input type="number" min={-360} max={360} step={15} defaultValue={element.rotation} key={`${element.id}-${element.rotation}`} onBlur={event => { const rotation = Number(event.target.value); if (Number.isFinite(rotation) && rotation !== element.rotation) change({ ...element, rotation }); }} /></label>}
        </fieldset>; break;
        case 'furniture': body = isCabinetProduct(element.product) ? <CabinetInspector key={element.id} onEditWhole={onEditWhole} home={home} f={element} unit={unit} onCommit={onCommit} /> : <FurnitureInspector home={home} f={element} unit={unit} onCommit={onCommit} />; break;
        case 'beam': body = <fieldset className="cad-fields">
          <LengthField label="Width" mm={element.width} onCommit={width => change({ ...element, width })} min={50} />
          <LengthField label="Depth (drop)" mm={element.depth} onCommit={depth => change({ ...element, depth })} min={50} />
          <LengthField label="Underside height" mm={element.bottomElevation} onCommit={bottomElevation => change({ ...element, bottomElevation })} min={0} />
          <p className="cad-readonly">Span {fmt(dist(element.start, element.end))}{element.start.columnId || element.end.columnId ? ' · attached to column, follows it when moved' : ''}. Beams draw dashed: they are overhead.</p>
        </fieldset>; break;
      }
    }
  }

  return <div className="home-inspector">
    {body}
    {error && <p role="alert" className="cad-error">{error}</p>}
  </div>;
}
