/** Invented drawings the way other offices send them: several plans in one file, sheet frames, a table of blocks and no unit. Nothing here comes from a real plan. */
const rect = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d]];

/** One plan of 400 x 300 inches with its walls as closed outlines, four windows, columns between the wall ends and one door with a swing. */
export function officePlan(dx = 0, dy = 0, k = 1) {
  const out = [], at = ([x, y]) => [(dx + x) * k, (dy + y) * k], poly = (layer, points) => out.push({ type: 'poly', layer, points: points.map(at) });
  for (const wall of [rect(10, 0, 100, 5), rect(150, 0, 250, 5), rect(300, 0, 390, 5), rect(10, 295, 100, 300), rect(150, 295, 250, 300), rect(300, 295, 390, 300), rect(0, 10, 5, 290), rect(395, 10, 400, 290), rect(200, 5, 205, 100), rect(200, 136, 205, 295)]) poly('A-WALL', wall);
  for (const glass of [rect(100, 0, 150, 5), rect(250, 0, 300, 5), rect(100, 295, 150, 300), rect(250, 295, 300, 300)]) poly('A-GLAZ', glass);
  for (const [x, y] of [[-5, -5], [390, -5], [-5, 290], [390, 290]]) poly('S-COLS', rect(x, y, x + 15, y + 15));
  out.push({ type: 'arc', layer: 'A-DOOR', at: at([205, 100]), r: 36 * k, from: 0, to: 90 });
  return out;
}
export const frame = (box, layer = 'A-WALL') => ({ type: 'poly', layer, points: rect(...box) });
export const words = (text, x, y, height = 12, layer = 'TITLE') => ({ type: 'text', layer, text, at: [x, y], height });
export const stroke = (layer, a, b) => ({ type: 'line', layer, points: [a, b] });

/** `units` is $INSUNITS, `format` is $LUNITS (4 is feet and inches). */
export function officeDxf(items, { units = 1, format = null } = {}) {
  const out = [], put = (...codes) => { for (const [code, value] of codes) out.push(String(code), String(value)); };
  put([0, 'SECTION'], [2, 'HEADER'], ...(units === null ? [] : [[9, '$INSUNITS'], [70, units]]), ...(format === null ? [] : [[9, '$LUNITS'], [70, format]]), [0, 'ENDSEC'], [0, 'SECTION'], [2, 'ENTITIES']);
  for (const item of items) {
    if (item.type === 'poly') put([0, 'LWPOLYLINE'], [8, item.layer], [90, item.points.length], [70, 1], ...item.points.flatMap(([x, y]) => [[10, x], [20, y]]));
    if (item.type === 'line') put([0, 'LINE'], [8, item.layer], [10, item.points[0][0]], [20, item.points[0][1]], [11, item.points[1][0]], [21, item.points[1][1]]);
    if (item.type === 'arc') put([0, 'ARC'], [8, item.layer], [10, item.at[0]], [20, item.at[1]], [40, item.r], [50, item.from], [51, item.to]);
    if (item.type === 'text') put([0, 'MTEXT'], [8, item.layer], [10, item.at[0]], [20, item.at[1]], [40, item.height], [71, 5], [1, item.text]);
  }
  put([0, 'ENDSEC'], [0, 'EOF']);
  return new TextEncoder().encode(`${out.join('\n')}\n`);
}
/** Two floors in one sheet frame, a copy of the first floor outside it, a small table of blocks and a stray object far away. */
export const twoFloors = () => [
  ...officePlan(0, 0), words('{\\LGROUND FLOOR PLAN}', 200, -40), ...officePlan(700, 0), words('FIRST FLOOR PLAN', 900, -40),
  frame([-100, -100, 1200, 400]), frame([-92, -92, 1192, 392]), ...officePlan(3000, 2000), stroke('A-FURN', [900000, 0], [900040, 0]),
];
/**
 * A flat of 300 x 200 inches with all its walls as loose faces, 5 inches thick: a living room on the left, a bedroom and a kitchen on the right.
 * The faces run on behind both doors and behind one window; the kitchen has only a gap. One window is drawn on the wall layer.
 */
export function looseFlat() {
  const out = [], line = (layer, a, b, c, d) => out.push(stroke(layer, [a, b], [c, d]));
  const flat = (y, ...stops) => { for (let i = 0; i < stops.length; i += 2) { line('wall-line', stops[i], y, stops[i + 1], y); line('wall-line', stops[i], y + 5, stops[i + 1], y + 5); } };
  const tall = (x, ...stops) => { for (let i = 0; i < stops.length; i += 2) { line('wall-line', x, stops[i], x, stops[i + 1]); line('wall-line', x + 5, stops[i], x + 5, stops[i + 1]); } };
  flat(0, 0, 300); flat(195, 0, 200, 260, 300); tall(0, 5, 70, 130, 195); tall(295, 5, 195); tall(150, 5, 195); flat(90, 155, 200, 236, 295);
  // Glass in a gap, glass in a running wall, and two lines of the wall layer across a gap.
  for (const y of [197, 198]) line('Glass', 200, y, 260, y);
  for (const x of [297, 298]) line('Glass', x, 20, x, 70);
  for (const x of [2, 3]) line('wall-line', x, 70, x, 130);
  for (const [x, y] of [[-5, -5], [290, -5], [-5, 190], [290, 190]]) out.push({ type: 'poly', layer: 'COLUM', points: rect(x, y, x + 15, y + 15) });
  // A door with its leaf, and the entrance with two leaves that meet.
  out.push({ type: 'arc', layer: 'Doors', at: [155, 110], r: 36, from: 0, to: 90 }, { type: 'poly', layer: 'Doors', points: rect(155, 108, 191, 110) });
  out.push({ type: 'arc', layer: 'Doors', at: [50, 5], r: 24, from: 0, to: 90 }, { type: 'arc', layer: 'Doors', at: [98, 5], r: 24, from: 90, to: 180 });
  const room = (name, size, x, y) => out.push(words(name, x, y, 5, 'T E X T'), words(size, x, y - 9, 5, 'T E X T'));
  room('LIVING', `12'-1"X15'-10"`, 75, 60); room('GBED', `11'-8"X8'-4"`, 230, 160); room('KITCHEN', `8'-0"X9'-0"`, 230, 50);
  return out;
}
