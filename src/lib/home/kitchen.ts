/** Measured kitchens are stored separately from loose furniture. All distances in mm.
 * Runs follow the inside wall clockwise. Local +y always points into the room. */
import type { Vec } from './model.ts';

export const appliances = {
  oven: [595, 595, 540],
  microwave: [560, 380, 420],
  stack: [595, 595, 540],
  washer: [595, 820, 550],
  dishwasher: [595, 815, 550],
  fridge: [760, 1820, 670],
  sink: [560, 180, 450],
  hob: [590, 50, 500],
  hood: [600, 240, 320],
  cooker: [550, 90, 420],
};
export const mechanisms = ['hinged', 'tower', 'drawers', 'bottle'] as const;
export type Mechanism = (typeof mechanisms)[number];
export type Appliance = keyof typeof appliances;
export type Use = 'storage' | 'drawerBank' | 'empty' | Mechanism | Appliance;
export const uses: Record<Use, string> = {
  storage: 'Shelves & shutters',
  drawerBank: 'Base drawers',
  empty: 'Reserved opening',
  hinged: 'Hinged pantry',
  tower: 'Tall pull-out',
  drawers: 'Inner drawers',
  bottle: 'Bottle rack',
  oven: 'Oven',
  microwave: 'Microwave',
  stack: 'Oven + microwave',
  washer: 'Washing machine',
  dishwasher: 'Dishwasher',
  fridge: 'Refrigerator',
  sink: 'Sink',
  hob: 'Built-in hob',
  cooker: 'Surface cooker',
  hood: 'Extractor hood',
};
export type Tier = 'lower' | 'middle' | 'loft';
export type Opening = {
  id: string;
  width: number;
  support: number;
  direct: boolean;
  use: Use;
  hood: boolean;
  lower?: number;
  middle?: number;
  loft?: number;
  hideMiddle: boolean;
  hideLoft: boolean;
  shelves: number;
  right: boolean;
  glass: boolean;
  openMiddle?: boolean;
  lit?: boolean;
  clearance: number;
  product: number[];
  second: number[];
  cutW: number;
  cutD: number;
  cutX: number;
  cutY: number;
  baskets: number;
  pitch: number;
  travel: number;
  required: number;
  linked: boolean;
};
export const corners = ['closed', 'blind-left', 'blind-right', 'connected'] as const;
export type Corner = (typeof corners)[number];
export type Run = { id: string; bays: Opening[]; corner: Corner };
export type Kitchen = {
  id: string;
  x: number;
  y: number;
  angle: number;
  slab: boolean;
  depth: number;
  height: number;
  thickness: number;
  projection: number;
  service: number;
  lower?: number;
  middle: number;
  loft: number;
  gap: number;
  middleH: number;
  loftH: number;
  runs: Run[];
  finish: 'oak' | 'cream' | 'charcoal' | 'blush' | 'sage';
};
export function fittingDefaults(use: Use) {
  const product = Object.hasOwn(appliances, use) ? [...appliances[use as Appliance]] : [500, 500, 500];
  return {
    use,
    product,
    second: [...appliances.microwave],
    cutW: product[0] - 30,
    cutD: product[2] - 30,
    cutX: 0,
    cutY: 0,
    baskets: use === 'bottle' ? 2 : 5,
    pitch: use === 'bottle' ? 290 : 350,
    travel: 450,
    required: use === 'bottle' ? 150 : 350,
    linked: true,
  };
}
export function opening(id: string, width = 600, use: Use = 'storage'): Opening {
  return {
    id,
    width,
    support: 125,
    direct: false,
    hideMiddle: false,
    hideLoft: false,
    hood: false,
    right: false,
    glass: false,
    shelves: 1,
    clearance: 5,
    ...fittingDefaults(use),
  };
}
export const layouts = [
  'Straight slab',
  'Modular L',
  'Amena U',
  'Appliance wall',
  'Hinged pantry',
  'Pull-out tower',
  'Inner drawers',
  'Bottle rack',
  'Medha L',
  'Lakshmipur L',
  'Window return',
  'Spice pantry',
  'Washer bay',
] as const;
export function kitchenTemplate(index = 0, id = 'k1'): Kitchen {
  const run = (name: string, corner: Corner, ...items: [number, Use?][]): Run => ({
    id: name,
    corner,
    bays: items.map(([w, u], i) => opening(name + (i + 1), w, u)),
  });
  const a = run('A', 'closed', [600], [750]);
  a.bays[0].direct = true;
  const b = run('B', 'connected', [700, 'hob'], [640, 'washer']);
  b.bays[0].hood = true;

  const sets = [
    [a],
    [run('A', 'closed', [800, 'sink'], [600]), b],
    [
      run('A', 'connected', [700, 'drawerBank'], [700, 'sink']),
      run('B', 'blind-left', [600], [700, 'hob'], [600]),
      run('C', 'closed', [700, 'drawerBank'], [600]),
    ],
    [run('A', 'closed', [660, 'stack'], [700, 'hob'], [660, 'washer'], [810, 'fridge'])],
    ...mechanisms.map((m) => [run('A', 'closed', [m === 'bottle' ? 250 : 600, m], [750])]),
    [
      run('A', 'closed', [660, 'stack'], [750, 'sink'], [750, 'hob'], [120, 'empty']),
      run('B', 'closed', [670, 'washer'], [810, 'fridge']),
    ],
    [
      run('A', 'closed', [700, 'sink'], [300, 'bottle'], [600, 'drawerBank']),
      run('B', 'closed', [500], [750, 'hob'], [240, 'bottle'], [600]),
    ],
    [
      run('A', 'closed', [600, 'drawerBank'], [750, 'hob'], [520]),
      run('B', 'closed', [520], [750, 'sink'], [650, 'drawerBank']),
    ],
    [run('A', 'closed', [380, 'tower'], [500, 'drawerBank'], [700, 'hob'], [550])],
    [run('A', 'closed', [650, 'washer'], [650], [750, 'sink'])],
  ];
  const runs = sets[index] ?? sets[0];
  for (const r of runs)
    for (const o of r.bays) {
      if (o.use === 'hob') {
        o.hood = true;
        o.second = [...appliances.hood];
      }
      if (o.use === 'sink') o.hideMiddle = true;
    }
  for (const r of runs)
    for (const o of r.bays) {
      if ([2, 8, 10, 11].includes(index) && o.use === 'storage') {
        o.glass = true;
        o.lit = true;
      }
      if (index === 9 && o.use === 'storage') {
        o.openMiddle = true;
        o.lit = true;
      }
    }
  if (index === 9) runs[1].bays[0].right = true;
  if (index === 11) runs[0].bays[0].required = 300;
  return {
    id,
    x: 0,
    y: 0,
    angle: 0,
    slab: index === 0,
    depth: 609.6,
    height: 900,
    thickness: index === 0 ? 80 : 38,
    projection: 24,
    service: 20,
    middle: 330,
    loft: 550,
    gap: 600,
    middleH: 700,
    loftH: 450,
    finish: index === 2 ? 'blush' : index >= 8 ? 'cream' : 'oak',
    runs,
  };
}
export const available = (k: Kitchen) => k.depth - k.projection - k.service;
export const depthOf = (k: Kitchen, b: Opening, t: Tier) => b[t] ?? k[t] ?? available(k);
export const extra = (corner: Corner, left: boolean) =>
  corner === 'connected' || corner === (left ? 'blind-left' : 'blind-right') ? 400 : 0;
export function runGeometry(k: Kitchen) {
  let x = k.x,
    y = k.y;
  return k.runs.map((r, i) => {
    const angle = (k.angle * Math.PI) / 180 + (i * Math.PI) / 2,
      cos = Math.cos(angle),
      sin = Math.sin(angle);
    const origin = { x, y };
    const point = (u: number, v: number): Vec => ({
      x: origin.x + u * cos - v * sin,
      y: origin.y + u * sin + v * cos,
    });
    const start = i ? k.depth + extra(k.runs[i - 1].corner, false) : 0;
    const end = i < k.runs.length - 1 ? k.depth + extra(r.corner, true) : 0;
    let length = start;
    const bays = r.bays.map((b, j) => {
      const offset = length,
        support = k.slab && j < r.bays.length - 1 ? b.support : 0;
      length += b.width + support;
      return { b, offset, support };
    });
    length += end;
    ({ x, y } = point(length, 0));
    return { r, i, angle, origin, point, length, bays, start, end };
  });
}
export function outlines(k: Kitchen) {
  return runGeometry(k).map(({ point, length, i }) => {
    const x = i ? k.depth : 0;
    return [point(x, 0), point(length, 0), point(length, k.depth), point(x, k.depth)];
  });
}
export function shiftSupport(r: Run, index: number, position: number) {
  const a = r.bays[index],
    b = r.bays[index + 1];
  if (!a || !b || position < 100 || a.width + b.width - position < 100) return false;
  b.width += a.width - position;
  a.width = position;
  return true;
}
export function resizeRun(k: Kitchen, index: number, length: number) {
  const g = runGeometry(k)[index],
    last = g.r.bays.at(-1)!;
  const width = last.width + length - g.length;
  if (width < 100 || width > 3000) return false;
  last.width = width;
  return true;
}
// Changing a joint or a top must not silently change measured wall lengths.
export function preserveSpans(k: Kitchen, before: Kitchen) {
  const original = runGeometry(before);
  for (const g of runGeometry(k)) {
    let delta = original[g.i].length - g.length;
    for (const item of [...g.bays].reverse()) {
      const diff = Math.min(3000 - item.b.width, Math.max(100 - item.b.width, delta));
      item.b.width += diff;
      delta -= diff;
    }
    if (Math.abs(delta) > 0.01) return false;
  }
  return true;
}
export function validKitchen(raw: unknown): raw is Kitchen {
  const k = raw as Kitchen;
  const n = (v: number, min = 0, max = 10000) => Number.isFinite(v) && v >= min && v <= max;
  const id = (s: string) => typeof s === 'string' && /^[A-Za-z0-9_-]{1,48}$/.test(s);
  const ids = new Set<string>();
  const unique = (s: string) => id(s) && !ids.has(s) && !!ids.add(s);
  const dims = (a: number[]) => Array.isArray(a) && a.length === 3 && a.every((v) => n(v, 1, 5000));
  const opt = (v?: number) => v === undefined || n(v, 50, 2000);
  return (
    !!k &&
    id(k.id) &&
    n(k.x, -1000000, 1000000) &&
    n(k.y, -1000000, 1000000) &&
    n(k.angle, -360, 360) &&
    typeof k.slab === 'boolean' &&
    ['oak', 'cream', 'charcoal', 'blush', 'sage'].includes(k.finish) &&
    n(k.depth, 200, 2000) &&
    n(k.height, 300, 2000) &&
    n(k.thickness, 10, k.height - 160) &&
    n(k.service) &&
    n(k.projection) &&
    available(k) >= 100 &&
    opt(k.lower) &&
    [k.middle, k.loft, k.middleH, k.loftH].every((v) => n(v, 100, 2000)) &&
    n(k.gap, 0, 2400) &&
    Array.isArray(k.runs) &&
    k.runs.length > 0 &&
    k.runs.length <= 3 &&
    k.runs.every(
      (r) =>
        r &&
        unique(r.id) &&
        corners.includes(r.corner) &&
        Array.isArray(r.bays) &&
        r.bays.length > 0 &&
        r.bays.length <= 16 &&
        r.bays.every(
          (b) =>
            b &&
            unique(b.id) &&
            Object.hasOwn(uses, b.use) &&
            (b.lit === undefined || typeof b.lit === 'boolean') &&
            (b.openMiddle === undefined || typeof b.openMiddle === 'boolean') &&
            typeof b.use === 'string' &&
            n(b.width, 100, 3000) &&
            n(b.support, 0, 1000) &&
            opt(b.lower) &&
            opt(b.middle) &&
            opt(b.loft) &&
            [b.direct, b.hideMiddle, b.hideLoft, b.hood, b.right, b.glass, b.linked].every(
              (f) => typeof f === 'boolean',
            ) &&
            n(b.shelves, 0, 10) &&
            Number.isInteger(b.shelves) &&
            n(b.baskets, 1, 12) &&
            Number.isInteger(b.baskets) &&
            dims(b.product) &&
            dims(b.second) &&
            n(b.clearance, 0, 500) &&
            n(b.cutW, 1) &&
            n(b.cutD, 1) &&
            n(b.cutX, -3000, 3000) &&
            n(b.cutY, -3000, 3000) &&
            n(b.pitch, 60, 2000) &&
            n(b.travel, 1, 2000) &&
            n(b.required, 1, 3000),
        ),
    )
  );
}
