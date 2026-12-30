'use client';

import { useState } from 'react';
import { Ruler, X } from 'lucide-react';
import { ROOM_TABS, catalogItem, itemsForRoom, type CatalogItem, type RoomTag } from '@/lib/home/catalog';
import { planSymbol } from '@/lib/home/furniture-models';
import type { Placing } from './home-plan';
import {TemplateImage} from '../furniture/template-image';

/** Top-down thumbnail drawn from the same plan symbol the canvas uses. */
function Thumbnail({ item }: { item: CatalogItem }) {
  const f = { product: item.id, ...item.defaults };
  const pad = Math.max(f.width, f.depth) * 0.12 + (item.id === 'dining-table' ? 700 : 0);
  const w = f.width + pad * 2, h = f.depth + pad * 2, stroke = Math.max(w, h) / 90;
  return <svg viewBox={`${-w / 2} ${-h / 2} ${w} ${h}`} aria-hidden="true" preserveAspectRatio="xMidYMid meet">
    {planSymbol(f).map((shape, i) => {
      const fill = shape.style === 'fill' ? 'currentColor' : shape.style === 'soft' ? 'var(--home-furniture-soft)' : shape.style === 'outline' ? 'var(--home-furniture-fill)' : 'none';
      const props = { fill, stroke: shape.style === 'fill' ? 'none' : 'currentColor', strokeWidth: shape.style === 'detail' ? stroke * 0.6 : stroke, strokeDasharray: shape.style === 'dash' ? `${stroke * 4} ${stroke * 3}` : undefined };
      if (shape.kind === 'rect') return <rect key={i} x={shape.x} y={shape.y} width={shape.w} height={shape.h} rx={shape.r} {...props} />;
      if (shape.kind === 'circle') return <circle key={i} cx={shape.cx} cy={shape.cy} r={shape.r} {...props} />;
      if (shape.kind === 'line') return <line key={i} x1={shape.x1} y1={shape.y1} x2={shape.x2} y2={shape.y2} {...props} />;
      return <polygon key={i} points={shape.points.map(([x, y]) => `${x},${y}`).join(' ')} {...props} />;
    })}
  </svg>;
}

export function HomeCatalog({ onKitchen, onCustom, placing, onPick, onClose }: { onKitchen?:()=>void; onCustom?: () => void; placing: Placing; onPick: (product: string, preset?: string) => void; onClose: () => void }) {
  const [room, setRoom] = useState<RoomTag>('any');
  const [query, setQuery] = useState('');
  const items = itemsForRoom(room, query), active = placing ? catalogItem(placing.product) : undefined;
  return <aside className="home-catalog" aria-label="Furniture catalog">
    <header>Furniture<button type="button" aria-label="Close furniture catalog" onClick={onClose}><X size={16} /></button></header>
    <div className="home-catalog-tabs" role="group" aria-label="Room">{ROOM_TABS.map(tab => <button key={tab.id} type="button" aria-pressed={room === tab.id} onClick={() => setRoom(tab.id)}>{tab.label}</button>)}</div>
    <input className="home-catalog-search" type="search" placeholder="Search furniture…" aria-label="Search furniture" value={query} onChange={event => setQuery(event.target.value)} />
    {room==='kitchen'&&<button className="cad-primary" onClick={onKitchen}>Design a fitted kitchen</button>}
    {onCustom && <button type="button" className="btn mx-3 mb-2" onClick={onCustom}><Ruler size={15} aria-hidden="true" />Custom cabinet, any size</button>}
    <div className="home-catalog-grid">
      {[['Cabinetry · made to measure', items.filter(item => item.cabinet)], ['Furniture', items.filter(item => !item.cabinet)]].flatMap(([heading, group]) => (group as CatalogItem[]).length ? [<h3 key={heading as string} className="home-catalog-heading">{heading as string}</h3>, ...(group as CatalogItem[]).map(item => <button key={item.id} type="button" className="home-catalog-card" aria-pressed={placing?.product === item.id} onClick={() => onPick(item.id, placing?.product === item.id ? placing.preset : undefined)} title={item.description}>
        {item.cabinet ? <TemplateImage id={item.cabinet}/> : <Thumbnail item={item} />}<strong>{item.label}</strong><small>{item.description}</small>
      </button>)] : [])}
      {!items.length && <p className="cad-help">Nothing matches “{query}”.</p>}
    </div>
    {active && active.presets.length > 0 && <div className="home-catalog-presets" role="group" aria-label={`${active.label} sizes`}>
      <span>{active.label} size</span>
      {active.presets.map(preset => <button key={preset.id} type="button" aria-pressed={placing?.preset === preset.id} onClick={() => onPick(active.id, preset.id)}>{preset.label}</button>)}
    </div>}
    <p className="cad-help" style={{ margin: '0 12px 10px' }}>{placing ? 'Click in the plan to place. It attaches to a nearby wall; hold Alt to place freely. Esc stops.' : 'Pick an item, then click in the plan.'}</p>
  </aside>;
}
