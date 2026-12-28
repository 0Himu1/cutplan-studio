/** 3D parts and plan symbols of the catalog-fixtures items. Every part stays inside the item's own width, depth and height. Pure; mm. */
import { furnitureToPlan } from './geometry.ts';
import { lbox, lcyl, tableModel, type PlanShape, type Pose, type SymbolStyle } from './furniture-models.ts';
import type { MeshMaterial, Primitive } from './mesh-plan.ts';
import type { Furniture } from './model.ts';

const ellipse = (cx: number, cy: number, rx: number, ry: number): [number, number][] => Array.from({ length: 28 }, (_, i) => { const a = i / 14 * Math.PI; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; });
const prism = (p: Pose, points: [number, number][], z0: number, z1: number, material: MeshMaterial): Primitive => ({ type: 'prism', elementId: p.id, material, z0: p.elevation + z0, z1: p.elevation + z1, polygon: points.map(([x, y]) => furnitureToPlan(p, x, y)) });
const across = (width: number, unit: number) => Math.max(1, Math.ceil(width / unit - 0.001));

/** Doors, drawers or shelves in front of a body; 36 mm of the depth is for the fronts and handles. */
function cabinet(p: Pose, w: number, d: number, z0: number, h: number, front: string): Primitive[] {
  if (front === 'open') {
    const shelves = Math.max(1, Math.round((h - z0) / 400)), out = [lbox(p, 0, -d / 2 + 6, w, 12, z0, h, 'cab-back'), lbox(p, -w / 2 + 9, 0, 18, d, z0, h, 'cab-body'), lbox(p, w / 2 - 9, 0, 18, d, z0, h, 'cab-body')];
    for (let i = 0; i <= shelves; i++) { const z = z0 + (h - z0 - 18) * i / shelves; out.push(lbox(p, 0, 0, w - 36, d, z, z + 18, 'cab-body')); }
    return out;
  }
  const out: Primitive[] = [lbox(p, 0, -18, w, d - 36, z0, h, 'cab-body')], columns = across(w, front === 'drawers' ? 900 : 600), rows = front === 'drawers' ? Math.max(1, Math.round((h - z0) / 250)) : 1, cw = w / columns, rh = (h - z0) / rows;
  for (let i = 0; i < columns; i++) for (let j = 0; j < rows; j++) {
    const x = -w / 2 + cw * (i + 0.5), z = z0 + rh * j;
    out.push(lbox(p, x, d / 2 - 27, cw - 4, 18, z + 2, z + rh - 2, 'cab-front'));
    if (front === 'drawers') out.push(lbox(p, x, d / 2 - 9, Math.min(160, cw / 2), 18, z + rh * 0.75, z + rh * 0.75 + 12, 'metal'));
    else { const side = i % 2 ? -1 : 1, mid = z0 + (h - z0) * (h > 1200 ? 0.5 : 0.8), half = Math.min(70, (h - z0) * 0.15); out.push(lbox(p, x + side * (cw / 2 - 40), d / 2 - 9, 14, 18, mid - half, mid + half, 'metal')); }
  }
  return out;
}

export function fixtureModel(p: Pose, f: Furniture): Primitive[] | null {
  const { width: w, depth: d, height: h } = f, back = -d / 2, front = d / 2;
  switch (f.product) {
    case 'wc': {
      const tank = Math.min(200, d * 0.28), seat = Math.min(420, h * 0.55), cy = tank / 2, ry = (d - tank) / 2;
      return [prism(p, ellipse(0, cy - ry * 0.15, w * 0.3, ry * 0.8), 0, seat * 0.6, 'linen'), prism(p, ellipse(0, cy, w * 0.47, ry), seat * 0.6, seat - 25, 'linen'), prism(p, ellipse(0, cy, w * 0.47, ry), seat - 25, seat, 'column'),
        lbox(p, 0, back + tank / 2, w, tank, seat * 0.6, h - 20, 'linen'), lbox(p, 0, back + tank / 2, w, tank, h - 20, h, 'column')];
    }
    case 'squat-pan': return [lbox(p, 0, 0, w, d, 0, h * 0.7, 'linen'), prism(p, ellipse(0, d * 0.05, w * 0.2, d * 0.35), h * 0.7, h, 'cushion')];
    case 'basin': {
      const tap = Math.min(110, h * 0.45), rim = h - tap, bowl = f.params.mount === 'pedestal' ? Math.min(180, rim / 2) : rim;
      const out = [lbox(p, 0, 0, w, d, rim - bowl, rim - 4, 'linen'), prism(p, ellipse(0, d * 0.08, w * 0.38, d * 0.34), rim - 4, rim, 'cushion'), lbox(p, 0, back + d * 0.09, 24, 24, rim - 4, h, 'metal'), lbox(p, 0, back + d * 0.2, 20, d * 0.24, h - 14, h, 'metal')];
      if (rim - bowl > 1) out.push(lcyl(p, 0, 0, Math.min(w, d) * 0.22, 0, rim - bowl, 'linen'));
      return out;
    }
    case 'shower': return [lbox(p, 0, 0, w, d, 0, h - 8, 'linen'), lbox(p, 0, 0, w - 100, d - 100, h - 8, h - 4, 'column'), lcyl(p, 0, 0, 45, h - 4, h, 'metal')];
    case 'shower-head': { const r = Math.min(w, d) / 2; return [lbox(p, 0, back + (d - r) / 2, 22, d - r, h - 22, h, 'metal'), lcyl(p, 0, front - r, 10, 14, h - 22, 'metal'), lcyl(p, 0, front - r, r, 0, 14, 'metal')]; }
    case 'bathtub': return [lbox(p, 0, 0, w, d, 0, h * 0.35, 'linen'), ...[-1, 1].flatMap(s => [lbox(p, s * (w / 2 - 35), 0, 70, d, h * 0.35, h, 'linen'), lbox(p, 0, s * (d / 2 - 35), w - 140, 70, h * 0.35, h, 'linen')]), lcyl(p, w / 2 - 170, 0, 30, h * 0.35, h * 0.35 + 5, 'metal')];
    case 'bar-stool': {
      const seat = h > 850 ? h - 280 : h - 30, legs = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => lbox(p, x * (w / 2 - 25), y * (d / 2 - 25), 28, 28, 0, seat, 'wood-dark'));
      return [...legs, lbox(p, 0, 0, w, d, seat, seat + 30, 'cushion'), ...(h > 850 ? [lbox(p, 0, back + 15, w, 30, seat + 30, h, 'wood')] : []), ...[-1, 1].map(s => lbox(p, 0, s * (d / 2 - 25), w - 50, 20, seat * 0.35, seat * 0.35 + 20, 'metal'))];
    }
    case 'side-table': case 'table': return tableModel(p, f);
    case 'office-chair': {
      const r = Math.min(w, d) / 2;
      return [lbox(p, 0, 0, 2 * r, 50, 0, 60, 'metal'), lbox(p, 0, 0, 50, 2 * r, 0, 60, 'metal'), lcyl(p, 0, 0, 28, 60, 420, 'metal'), lbox(p, 0, 10, w - 120, d - 80, 420, 490, 'cushion'), lbox(p, 0, back + 35, w - 140, 50, 520, h, 'cushion'), lbox(p, 0, back + 30, 60, 30, 440, 560, 'metal'),
        ...[-1, 1].flatMap(s => [lbox(p, s * (w / 2 - 25), 10, 50, d * 0.45, 640, 670, 'wood-dark'), lbox(p, s * (w / 2 - 35), 10, 25, 40, 450, 640, 'metal'), lbox(p, s * (w / 2 - 50), 10, 60, 40, 440, 465, 'metal')])];
    }
    case 'washing-machine': {
      const r = Math.min(w * 0.33, h * 0.27), cz = h * 0.43, slats = Array.from({ length: 12 }, (_, i) => { const v = (i + 0.5) / 6 - 1; return lbox(p, 0, front - 10, 2 * r * Math.sqrt(1 - v * v), 20, cz + r * v - r / 12, cz + r * v + r / 12, 'screen'); });
      return [lbox(p, 0, -10, w, d - 20, 0, h, 'linen'), ...slats, lbox(p, 0, front - 15, w - 40, 10, h * 0.85, h * 0.95, 'metal')];
    }
    case 'fridge': return [lbox(p, 0, -30, w, d - 60, 0, h, 'column'), ...[[20, h * 0.68], [h * 0.68 + 8, h]].flatMap(([z0, z1]) => [lbox(p, 0, front - 40, w, 40, z0, z1, 'frame'), lbox(p, -w / 2 + 45, front - 10, 18, 20, z0 + (z1 - z0) * 0.3, z0 + (z1 - z0) * 0.85, 'metal')])];
    case 'sink': {
      const bowls = w > 1000 ? 2 : 1, drain = w > 750 ? w * 0.32 : 0, bw = (w - drain - 30) / bowls;
      return [lbox(p, 0, 0, w, d, 0, h * 0.7, 'metal'), ...Array.from({ length: bowls }, (_, i) => lbox(p, -w / 2 + 15 + bw * (i + 0.5), 0, bw - 30, d - 70, h * 0.7, h, 'cab-back'))];
    }
    case 'hob': { const burners = w > 850 ? 3 : 2, r = Math.min(w / burners, d) * 0.32; return [lbox(p, 0, 0, w, d, 0, h * 0.6, 'screen'), ...Array.from({ length: burners }, (_, i) => lcyl(p, -w / 2 + w / burners * (i + 0.5), 0, r, h * 0.6, h, 'metal'))]; }
    case 'stairs': { const n = Math.max(1, Number(f.params.treads ?? 1)); return Array.from({ length: n }, (_, i) => lbox(p, 0, front - d / n * (i + 0.5), w, d / n, 0, h * (i + 1) / n, 'column')); }
    case 'void': return [lbox(p, 0, 0, w, d, 0, h, 'screen')];
    case 'lift': return [lbox(p, 0, 0, w, d, 0, 40, 'metal'), lbox(p, 0, 0, w, d, h - 40, h, 'metal'), ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => lbox(p, x * (w / 2 - 40), y * (d / 2 - 40), 80, 80, 40, h - 40, 'metal')),
      ...[-1, 1].flatMap(s => [lbox(p, 0, s * (d / 2 - 10), w - 160, 12, 40, h - 40, 'glass'), lbox(p, s * (w / 2 - 10), 0, 12, d - 160, 40, h - 40, 'glass')])];
    case 'counter': {
      const top = h - 38;
      if (f.outline) { const points = f.outline.map(([x, y]): [number, number] => [x * w, y * d]); return [prism(p, points, 0, top, 'cab-front'), prism(p, points, top, h, 'metal')]; }
      return [...cabinet(p, w, d, 0, top, 'doors'), lbox(p, 0, 0, w, d, top, h, 'metal')];
    }
    case 'built-in': return cabinet(p, w, d, 0, h, String(f.params.front ?? 'doors'));
    default: return null;
  }
}

/** Plan symbol in the item's own frame (front = +y). */
export function fixtureSymbol(f: Pick<Furniture, 'product' | 'width' | 'depth' | 'params' | 'outline'>): PlanShape[] | null {
  const w = f.width, d = f.depth, back = -d / 2, front = d / 2;
  const rect = (x: number, y: number, rw: number, rh: number, style: SymbolStyle, r = 0): PlanShape => ({ kind: 'rect', x: x - rw / 2, y: y - rh / 2, w: rw, h: rh, r, style });
  const line = (x1: number, y1: number, x2: number, y2: number, style: SymbolStyle = 'detail'): PlanShape => ({ kind: 'line', x1, y1, x2, y2, style });
  const oval = (x: number, y: number, rx: number, ry: number, style: SymbolStyle): PlanShape => ({ kind: 'poly', points: ellipse(x, y, rx, ry), style });
  const circle = (cx: number, cy: number, r: number, style: SymbolStyle): PlanShape => ({ kind: 'circle', cx, cy, r, style });
  switch (f.product) {
    case 'wc': { const tank = Math.min(200, d * 0.28), ry = (d - tank) / 2; return [rect(0, back + tank / 2, w, tank, 'outline', 20), oval(0, tank / 2, w * 0.47, ry, 'outline'), oval(0, tank / 2 + ry * 0.05, w * 0.32, ry * 0.7, 'detail')]; }
    case 'squat-pan': return [rect(0, 0, w, d, 'outline', 30), oval(0, d * 0.05, w * 0.2, d * 0.35, 'detail')];
    case 'basin': return [rect(0, 0, w, d, 'outline', Math.min(w, d) * 0.2), oval(0, d * 0.08, w * 0.38, d * 0.34, 'detail'), circle(0, back + d * 0.1, 14, 'fill')];
    case 'shower': return [rect(0, 0, w, d, 'outline'), rect(0, 0, w - 100, d - 100, 'detail'), line(-w / 2 + 50, back + 50, w / 2 - 50, front - 50), line(w / 2 - 50, back + 50, -w / 2 + 50, front - 50), circle(0, 0, 45, 'fill')];
    case 'shower-head': { const r = Math.min(w, d) / 2; return [line(0, back, 0, front - r, 'outline'), circle(0, front - r, r, 'outline'), circle(0, front - r, r * 0.5, 'detail')]; }
    case 'bathtub': return [rect(0, 0, w, d, 'outline', 20), rect(0, 0, w - 140, d - 140, 'detail', (d - 140) * 0.4), circle(w / 2 - 170, 0, 30, 'fill')];
    case 'bar-stool': return [rect(0, 0, w, d, 'soft', Math.min(w, d) * 0.4), line(-w * 0.35, back + 40, w * 0.35, back + 40)];
    case 'side-table': case 'table': return [f.params.shape === 'round' ? circle(0, 0, Math.min(w, d) / 2, 'outline') : rect(0, 0, w, d, 'outline', 10)];
    case 'office-chair': return [rect(0, 10, w - 100, d - 80, 'soft', 60), rect(0, back + 35, w - 140, 50, 'fill', 20), rect(-w / 2 + 25, 10, 50, d * 0.45, 'outline', 15), rect(w / 2 - 25, 10, 50, d * 0.45, 'outline', 15)];
    case 'washing-machine': return [rect(0, 0, w, d, 'outline', 10), circle(0, 0, Math.min(w, d) * 0.32, 'detail'), line(-w / 2, front - 60, w / 2, front - 60)];
    case 'fridge': return [rect(0, 0, w, d, 'outline'), line(-w / 2, front - 60, w / 2, front - 60), line(-w / 2, back, w / 2, front - 60), line(w / 2, back, -w / 2, front - 60)];
    case 'sink': { const bowls = w > 1000 ? 2 : 1, drain = w > 750 ? w * 0.32 : 0, bw = (w - drain - 30) / bowls; return [rect(0, 0, w, d, 'outline', 20), ...Array.from({ length: bowls }, (_, i) => rect(-w / 2 + 15 + bw * (i + 0.5), 0, bw - 30, d - 70, 'detail', 30))]; }
    case 'hob': { const burners = w > 850 ? 3 : 2, r = Math.min(w / burners, d) * 0.32; return [rect(0, 0, w, d, 'outline', 20), ...Array.from({ length: burners }, (_, i) => circle(-w / 2 + w / burners * (i + 0.5), 0, r, 'detail'))]; }
    case 'stairs': {
      const n = Math.max(1, Number(f.params.treads ?? 1)), head = Math.min(w, d) * 0.12;
      return [rect(0, 0, w, d, 'outline'), ...Array.from({ length: n - 1 }, (_, i) => line(-w / 2, back + d * (i + 1) / n, w / 2, back + d * (i + 1) / n)), line(0, front - 60, 0, back + 60, 'outline'), line(0, back + 60, -head, back + 60 + head, 'outline'), line(0, back + 60, head, back + 60 + head, 'outline')];
    }
    case 'void': case 'lift': { const style = f.product === 'void' ? 'dash' : 'detail'; return [rect(0, 0, w, d, f.product === 'void' ? 'dash' : 'outline'), line(-w / 2, back, w / 2, front, style), line(w / 2, back, -w / 2, front, style)]; }
    case 'counter': return [f.outline ? { kind: 'poly', style: 'outline', points: f.outline.map(([x, y]) => [x * w, y * d]) } : rect(0, 0, w, d, 'outline')];
    case 'built-in': { const n = across(w, 600); return [rect(0, 0, w, d, 'outline'), line(-w / 2, front - 20, w / 2, front - 20), ...Array.from({ length: n - 1 }, (_, i) => line(-w / 2 + w / n * (i + 1), front - 20, -w / 2 + w / n * (i + 1), front)), line(-w / 2, back, w / 2, front - 20)]; }
    default: return null;
  }
}
