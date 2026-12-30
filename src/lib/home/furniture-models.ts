/**
 * Parametric ready-made furniture: 3D primitives and 2D plan symbols built from the same parameters.
 * Resizing changes parameters (seat span, mattress size), never scales the model, so arms, legs and
 * cushions keep believable sizes. Pure; plan (x, y) and height z in mm.
 */
import { roundedOutline } from '../furniture/detail-profiles.ts';
import { furnitureToPlan } from './geometry.ts';
import type { Furniture } from './model.ts';
import type { Box, Cylinder, MeshMaterial, Primitive } from './mesh-plan.ts';
import { fixtureModel, fixtureSymbol } from './fixture-models.ts';
import { cabinetBoxes, isCabinetProduct, type CabinetBox } from './cabinetry.ts';

export type Pose = Pick<Furniture, 'x' | 'y' | 'rotation' | 'elevation'> & { id: string };
const DEG = Math.PI / 180;

/** Box in the item's local frame: centre (lx, ly), size w (across) × d (front-back), z0..z1 above the item's base. */
export function lbox(p: Pose, lx: number, ly: number, w: number, d: number, z0: number, z1: number, material: MeshMaterial): Box {
  const c = furnitureToPlan(p, lx, ly);
  return { type: 'box', elementId: p.id, center: { x: c.x, y: c.y, z: p.elevation + (z0 + z1) / 2 }, size: { x: Math.max(1, w), y: Math.max(1, d), z: Math.max(1, z1 - z0) }, angle: p.rotation * DEG, material };
}
export function lcyl(p: Pose, lx: number, ly: number, r: number, z0: number, z1: number, material: MeshMaterial): Cylinder {
  const c = furnitureToPlan(p, lx, ly);
  return { type: 'cylinder', elementId: p.id, center: { x: c.x, y: c.y, z: p.elevation + (z0 + z1) / 2 }, radius: Math.max(1, r), height: Math.max(1, z1 - z0), material };
}
const legs = (p: Pose, w: number, d: number, inset: number, size: number, top: number, material: MeshMaterial) =>
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => lbox(p, sx * (w / 2 - inset), sy * (d / 2 - inset), size, size, 0, top, material));

// ---------- sizing rules shared by 3D and plan ----------
export const SOFA = { arm: 180, back: 200, seatHeight: 430, armHeight: 620, chaise: 850 };
export function sofaLayout(f: Pick<Furniture, 'width' | 'depth' | 'params'>) {
  const shape = String(f.params.shape ?? 'straight'), chaise = shape === 'l-left' ? -1 : shape === 'l-right' ? 1 : 0;
  const mainDepth = chaise ? Math.min(f.depth, 950) : f.depth, seats = Math.max(1, Number(f.params.seats ?? 3));
  return { chaise, mainDepth, seats, inner: f.width - 2 * SOFA.arm };
}

export type ChairSpot = { lx: number; ly: number; turn: number };
/** Chairs around a dining table, in the table's frame; `turn` makes each chair face the table. */
export function chairSpots(f: Pick<Furniture, 'width' | 'depth' | 'params'>): ChairSpot[] {
  if (f.params.chairs === 'no') return [];
  const seats = Math.max(0, Number(f.params.seats ?? 4)), pull = 180;
  if (f.params.shape === 'round') {
    const r = Math.min(f.width, f.depth) / 2 + pull;
    return Array.from({ length: seats }, (_, i) => { const a = (i / seats) * 2 * Math.PI - Math.PI / 2; return { lx: r * Math.cos(a), ly: r * Math.sin(a), turn: Math.atan2(Math.cos(a), -Math.sin(a)) / DEG }; });
  }
  const ends = seats >= 6 ? 2 : seats % 2, sides = seats - ends, back = Math.ceil(sides / 2), front = sides - back, spots: ChairSpot[] = [];
  const row = (count: number, ly: number, turn: number) => { for (let i = 0; i < count; i++) spots.push({ lx: -f.width / 2 + (f.width / count) * (i + 0.5), ly, turn }); };
  row(back, -f.depth / 2 - pull, 0);
  row(front, f.depth / 2 + pull, 180);
  if (ends >= 1) spots.push({ lx: -f.width / 2 - pull, ly: 0, turn: -90 });
  if (ends >= 2) spots.push({ lx: f.width / 2 + pull, ly: 0, turn: 90 });
  return spots;
}
const CHAIR = { width: 450, depth: 500, height: 860 };

function chairModel(p: Pose, w: number, d: number, h: number): Primitive[] {
  return [lbox(p, 0, 0, w, d, 430, 470, 'wood'), lbox(p, 0, -d / 2 + 20, w, 40, 470, h, 'wood'), ...legs(p, w, d, 30, 35, 430, 'wood-dark')];
}

function sofaModel(p: Pose, f: Furniture): Primitive[] {
  const { arm, back, seatHeight, armHeight, chaise: chaiseWidth } = SOFA, { chaise, mainDepth, seats, inner } = sofaLayout(f), out: Primitive[] = [];
  const top = -f.depth / 2, seatDepth = mainDepth - back;
  out.push(lbox(p, 0, top + back / 2, inner, back, 100, f.height, 'fabric'));
  for (const sx of [-1, 1]) out.push(lbox(p, sx * (f.width / 2 - arm / 2), top + (chaise === sx ? f.depth : mainDepth) / 2, arm, chaise === sx ? f.depth : mainDepth, 80, armHeight, 'fabric'));
  out.push(lbox(p, 0, top + back + seatDepth / 2, inner, seatDepth, 80, seatHeight - 120, 'fabric'));
  const cushion = inner / seats;
  for (let i = 0; i < seats; i++) {
    const lx = -inner / 2 + cushion * (i + 0.5);
    out.push(lbox(p, lx, top + back + seatDepth / 2, cushion - 16, seatDepth - 20, seatHeight - 120, seatHeight, 'cushion'));
    out.push(lbox(p, lx, top + back + 70, cushion - 24, 140, seatHeight, f.height - 60, 'cushion'));
  }
  if (chaise) {
    const lx = chaise * (inner / 2 - chaiseWidth / 2), depth = f.depth - mainDepth;
    out.push(lbox(p, lx, top + mainDepth + depth / 2, chaiseWidth, depth, 80, seatHeight - 120, 'fabric'));
    out.push(lbox(p, lx, top + mainDepth + depth / 2, chaiseWidth - 16, depth - 10, seatHeight - 120, seatHeight, 'cushion'));
  }
  out.push(...legs(p, f.width, mainDepth, 60, 40, 80, 'wood-dark'));
  return out;
}

function bedModel(p: Pose, f: Furniture): Primitive[] {
  const head = f.params.headboard === 'none' ? 0 : 80, headHeight = f.params.headboard === 'low' ? Math.min(f.height, 750) : f.height, top = -f.depth / 2;
  const out: Primitive[] = [lbox(p, 0, head / 2, f.width, f.depth - head, 0, 320, f.params.storage === 'no' ? 'wood' : 'wood-dark')];
  if (head) out.push(lbox(p, 0, top + head / 2, f.width, head, 0, headHeight, 'wood-dark'));
  const mattressDepth = f.depth - head - 50;
  out.push(lbox(p, 0, top + head + 10 + mattressDepth / 2, f.width - 60, mattressDepth, 320, 540, 'mattress'));
  const pillows = f.width >= 1300 ? 2 : 1, pw = (f.width - 160) / pillows - 40;
  for (let i = 0; i < pillows; i++) out.push(lbox(p, -((f.width - 160) / 2) + ((f.width - 160) / pillows) * (i + 0.5), top + head + 230, pw, 360, 540, 650, 'linen'));
  const duvetStart = top + head + 480;
  out.push(lbox(p, 0, (duvetStart + f.depth / 2 - 10) / 2, f.width - 30, f.depth / 2 - 10 - duvetStart, 520, 580, 'fabric'));
  return out;
}

/** Corners of a triangle table; its square corner is at the front. */
function triangle(f: Pick<Furniture, 'width' | 'depth' | 'params'>): [number, number][] | null {
  const w = f.width / 2, d = f.depth / 2, side = f.params.shape === 'triangle-left' ? -1 : f.params.shape === 'triangle-right' ? 1 : 0;
  return side ? [[side * w, d], [-side * w, d], [side * w, -d]] : null;
}

export function tableModel(p: Pose, f: Furniture, material: MeshMaterial = 'wood'): Primitive[] {
  const corners = triangle(f);
  if (corners) return [{ type: 'prism', elementId: p.id, material, z0: p.elevation + f.height - 35, z1: p.elevation + f.height, polygon: corners.map(([x, y]) => furnitureToPlan(p, x, y)) },
    ...corners.map(([x, y]) => { const [cx, cy] = [corners.reduce((s, c) => s + c[0], 0) / 3, corners.reduce((s, c) => s + c[1], 0) / 3]; return lbox(p, x + (cx - x) * 0.3, y + (cy - y) * 0.3, 45, 45, 0, f.height - 35, 'wood-dark'); })];
  if (f.params.shape === 'round') return [lcyl(p, 0, 0, Math.min(f.width, f.depth) / 2, f.height - 35, f.height, material), lcyl(p, 0, 0, 60, 0, f.height - 35, 'wood-dark'), lcyl(p, 0, 0, Math.min(f.width, f.depth) / 4, 0, 25, 'wood-dark')];
  return [lbox(p, 0, 0, f.width, f.depth, f.height - 35, f.height, material), ...legs(p, f.width, f.depth, 70, 60, f.height - 35, 'wood-dark')];
}

const CABINET_MATERIAL: Record<CabinetBox['role'], MeshMaterial> = { body: 'cab-body', front: 'cab-front', back: 'cab-back', glass: 'glass', rod: 'metal' };

/** All primitives for one placed item (ready-made models, or cabinet panels from the cabinet engine). */
export function furniturePrimitives(f: Furniture): Primitive[] {
  const p: Pose = { id: f.id, x: f.x, y: f.y, rotation: f.rotation, elevation: f.elevation };
  // Cabinet boxes already include the height above the floor, so pose them from the floor.
  if (isCabinetProduct(f.product)) return cabinetBoxes(f).map((b): Primitive => b.round ? {
    type: 'prism', elementId: p.id, material: CABINET_MATERIAL[b.role], z0: b.z0, z1: b.z1,
    polygon: roundedOutline(b.w,b.d,b.round==='left').map(([x,z]) => furnitureToPlan(p,b.lx+x-b.w/2,b.ly+z-b.d/2))
  } : lbox({ ...p, elevation: 0 }, b.lx, b.ly, b.w, b.d, b.z0, b.z1, CABINET_MATERIAL[b.role]));
  switch (f.product) {
    case 'bed': return bedModel(p, f);
    case 'sofa': case 'armchair': return sofaModel(p, f.product === 'armchair' ? { ...f, params: { seats: 1, shape: 'straight' } } : f);
    case 'coffee-table': return tableModel(p, f);
    case 'dining-table': {
      const out = tableModel(p, f);
      for (const spot of chairSpots(f)) {
        const c = furnitureToPlan(f, spot.lx, spot.ly);
        out.push(...chairModel({ ...p, x: c.x, y: c.y, rotation: f.rotation + spot.turn }, CHAIR.width, CHAIR.depth, CHAIR.height));
      }
      return out;
    }
    case 'chair': return chairModel(p, f.width, f.depth, f.height);
    case 'tv': {
      const stand = f.params.mount === 'stand', out: Primitive[] = [];
      if (stand) out.push(lbox(p, 0, 0, f.width * 0.35, Math.max(f.depth, 220), 0, 18, 'metal'), lbox(p, 0, 0, 60, 30, 18, 120, 'metal'));
      out.push(lbox(p, 0, 0, f.width, f.depth, stand ? 100 : 0, (stand ? 100 : 0) + f.height, 'screen'));
      return out;
    }
    case 'rug': return [lbox(p, 0, 0, f.width, f.depth, 0, f.height, 'rug')];
    case 'plant': {
      const r = Math.min(f.width, f.depth) / 2;
      return [lcyl(p, 0, 0, r * 0.55, 0, f.height * 0.32, 'pot'), lcyl(p, 0, 0, r, f.height * 0.32, f.height * 0.8, 'leaf'), lcyl(p, 0, 0, r * 0.6, f.height * 0.8, f.height, 'leaf')];
    }
    case 'shape': return f.outline ? [{ type: 'prism', elementId: p.id, material: 'wood', z0: p.elevation, z1: p.elevation + f.height, polygon: f.outline.map(([x, y]) => furnitureToPlan(p, x * f.width, y * f.depth)) }] : [lbox(p, 0, 0, f.width, f.depth, 0, f.height, 'wood')];
    case 'filler': return [lbox(p, 0, 0, f.width, f.depth, 0, f.height, 'cab-front')];
    case 'floor-mark': return [lbox(p, 0, 0, f.width, f.depth, 0, f.height, f.params.mark === 'void' ? 'screen' : 'column')];
    default: return fixtureModel(p, f) ?? [lbox(p, 0, 0, f.width, f.depth, 0, f.height, 'wood')];
  }
}

// ---------- plan symbols (drawn in the item's local frame) ----------
export type SymbolStyle = 'outline' | 'fill' | 'soft' | 'dash' | 'detail';
export type PlanShape =
  | { kind: 'rect'; x: number; y: number; w: number; h: number; r?: number; style: SymbolStyle }
  | { kind: 'circle'; cx: number; cy: number; r: number; style: SymbolStyle }
  | { kind: 'line'; x1: number; y1: number; x2: number; y2: number; style: SymbolStyle }
  | { kind: 'poly'; points: [number, number][]; style: SymbolStyle };

const rect = (cx: number, cy: number, w: number, h: number, style: SymbolStyle, r = 0): PlanShape => ({ kind: 'rect', x: cx - w / 2, y: cy - h / 2, w, h, r, style });

/** Architectural plan symbol for an item, in local coordinates (front = +y). */
export function planSymbol(f: Pick<Furniture, 'product' | 'width' | 'depth' | 'height' | 'params' | 'outline'>): PlanShape[] {
  const w = f.width, d = f.depth, top = -d / 2;
  if (isCabinetProduct(f.product)) {
    // Cabinet in plan: carcass outline, a line for the door/drawer fronts, and a dashed hanging rail in wardrobes.
    const shapes: PlanShape[] = [rect(0, 0, w, d, 'outline'), { kind: 'line', x1: -w / 2, y1: d / 2 - 20, x2: w / 2, y2: d / 2 - 20, style: 'detail' }];
    if (f.product.includes('wardrobe')) shapes.push({ kind: 'line', x1: -w / 2 + 60, y1: 0, x2: w / 2 - 60, y2: 0, style: 'dash' });
    else shapes.push({ kind: 'line', x1: -w / 2, y1: top, x2: w / 2, y2: d / 2 - 20, style: 'detail' });
    return shapes;
  }
  switch (f.product) {
    case 'bed': {
      const head = f.params.headboard === 'none' ? 0 : 80, pillows = w >= 1300 ? 2 : 1, span = (w - 160) / pillows, fold = top + head + 480;
      return [rect(0, 0, w, d, 'outline', 40), ...(head ? [rect(0, top + head / 2, w, head, 'fill')] : []),
        ...Array.from({ length: pillows }, (_, i) => rect(-(w - 160) / 2 + span * (i + 0.5), top + head + 230, span - 40, 360, 'detail', 60)),
        { kind: 'line', x1: -w / 2 + 20, y1: fold, x2: w / 2 - 20, y2: fold, style: 'detail' },
        { kind: 'line', x1: w / 2 - 20, y1: fold, x2: w / 2 - 260, y2: fold + 260, style: 'detail' }];
    }
    case 'sofa': case 'armchair': {
      const g = f.product === 'armchair' ? { ...f, params: { seats: 1, shape: 'straight' } } : f, { chaise, mainDepth, seats, inner } = sofaLayout(g), { arm, back } = SOFA;
      const outline: PlanShape = chaise
        ? { kind: 'poly', style: 'outline', points: chaise > 0 ? [[-w / 2, top], [w / 2, top], [w / 2, d / 2], [w / 2 - arm - SOFA.chaise, d / 2], [w / 2 - arm - SOFA.chaise, top + mainDepth], [-w / 2, top + mainDepth]] : [[-w / 2, top], [w / 2, top], [w / 2, top + mainDepth], [-w / 2 + arm + SOFA.chaise, top + mainDepth], [-w / 2 + arm + SOFA.chaise, d / 2], [-w / 2, d / 2]] }
        : rect(0, 0, w, d, 'outline', 30);
      const shapes: PlanShape[] = [outline, rect(0, top + back / 2, inner, back, 'soft')];
      for (const sx of [-1, 1]) { const depth = chaise === sx ? d : mainDepth; shapes.push(rect(sx * (w / 2 - arm / 2), top + depth / 2, arm, depth, 'soft', 30)); }
      const cushion = inner / seats;
      for (let i = 1; i < seats; i++) shapes.push({ kind: 'line', x1: -inner / 2 + cushion * i, y1: top + back, x2: -inner / 2 + cushion * i, y2: top + mainDepth, style: 'detail' });
      if (chaise) shapes.push({ kind: 'line', x1: chaise * (inner / 2 - SOFA.chaise), y1: top + mainDepth, x2: chaise * (inner / 2), y2: top + mainDepth, style: 'detail' });
      return shapes;
    }
    case 'coffee-table': { const corners = triangle(f); if (corners) return [{ kind: 'poly', points: corners, style: 'outline' }]; return [f.params.shape === 'round' ? { kind: 'circle', cx: 0, cy: 0, r: Math.min(w, d) / 2, style: 'outline' } : rect(0, 0, w, d, 'outline', 20)]; }
    case 'dining-table': {
      const table: PlanShape = f.params.shape === 'round' ? { kind: 'circle', cx: 0, cy: 0, r: Math.min(w, d) / 2, style: 'outline' } : rect(0, 0, w, d, 'outline', 10);
      const chairs = chairSpots(f).flatMap(spot => {
        const r = spot.turn * DEG, c = Math.cos(r), s = Math.sin(r);
        const at = (lx: number, ly: number): [number, number] => [spot.lx + lx * c - ly * s, spot.ly + lx * s + ly * c];
        const hw = CHAIR.width / 2, hd = CHAIR.depth / 2;
        return [{ kind: 'poly', style: 'soft', points: [at(-hw, -hd), at(hw, -hd), at(hw, hd), at(-hw, hd)] } as PlanShape, { kind: 'line', style: 'detail', x1: at(-hw, -hd + 40)[0], y1: at(-hw, -hd + 40)[1], x2: at(hw, -hd + 40)[0], y2: at(hw, -hd + 40)[1] } as PlanShape];
      });
      return [...chairs, table];
    }
    case 'chair': return [rect(0, 0, w, d, 'soft', 20), { kind: 'line', x1: -w / 2, y1: top + 40, x2: w / 2, y2: top + 40, style: 'detail' }];
    case 'tv': return [rect(0, 0, w, d, 'fill'), { kind: 'line', x1: -w / 2, y1: d / 2 + 60, x2: w / 2, y2: d / 2 + 60, style: 'dash' }];
    case 'rug': return [rect(0, 0, w, d, 'dash'), rect(0, 0, w - 120, d - 120, 'detail')];
    case 'plant': { const r = Math.min(w, d) / 2; return [{ kind: 'circle', cx: 0, cy: 0, r, style: 'soft' }, ...[0, 60, 120].map(a => ({ kind: 'line' as const, x1: -r * Math.cos(a * DEG), y1: -r * Math.sin(a * DEG), x2: r * Math.cos(a * DEG), y2: r * Math.sin(a * DEG), style: 'detail' as const }))]; }
    case 'filler': return [rect(0, 0, w, d, 'outline')];
    case 'shape': return [f.outline ? { kind: 'poly', style: 'outline', points: f.outline.map(([x, y]) => [x * w, y * d]) } : rect(0, 0, w, d, 'outline')];
    case 'floor-mark': {
      if (f.params.mark === 'void') return [rect(0, 0, w, d, 'dash'), { kind: 'line', x1: -w / 2, y1: top, x2: w / 2, y2: -top, style: 'dash' }, { kind: 'line', x1: w / 2, y1: top, x2: -w / 2, y2: -top, style: 'dash' }];
      // Treads cross the shorter side.
      const treads = Math.max(0, Number(f.params.treads ?? 0)), lines = Array.from({ length: Math.max(0, treads - 1) }, (_, i) => (i + 1) / treads - 0.5);
      return [rect(0, 0, w, d, 'outline'), ...lines.map((t): PlanShape => d >= w ? { kind: 'line', x1: -w / 2, y1: t * d, x2: w / 2, y2: t * d, style: 'detail' } : { kind: 'line', x1: t * w, y1: top, x2: t * w, y2: -top, style: 'detail' })];
    }
    default: return fixtureSymbol(f) ?? [rect(0, 0, w, d, 'outline')];
  }
}
