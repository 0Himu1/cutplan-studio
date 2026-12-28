/** Writes the invented sample flat as a layered DXF, drawn the way a CAD program does: joined wall outlines, door frames, blocks and a legend. */
import { LIBRARY_ITEMS } from '../../src/lib/home/import/library-match.ts';

const WALLS = [
  [[12, 0], [12, 5], [60, 5], [60, 0]], [[120, 0], [120, 5], [200, 5], [200, 0]], [[5, 100], [5, 12], [0, 12], [0, 238], [5, 238], [5, 105], [45, 105], [45, 100]],
  [[90, 245], [90, 250], [155, 250], [155, 245], [135, 245], [135, 105], [150, 105], [150, 100], [85, 100], [85, 105], [130, 105], [130, 245]],
  [[180, 100], [180, 105], [200, 105], [200, 100]], [[12, 245], [12, 250], [40, 250], [40, 245]], [[242, 0], [242, 5], [348, 5], [348, 0]], [[355, 12], [355, 25], [360, 25], [360, 12]],
  [[215, 100], [215, 105], [300, 105], [300, 100]], [[360, 238], [360, 85], [355, 85], [355, 100], [336, 100], [336, 105], [355, 105], [355, 238]],
  [[175, 250], [250, 250], [250, 245], [215, 245], [215, 110], [205, 110], [205, 245], [175, 245]], [[310, 250], [348, 250], [348, 245], [310, 245]],
];
const DOORS = [{ box: [200, 0, 242, 5], hinge: 240, tip: 202 }, { box: [150, 100, 180, 105], hinge: 152, tip: 178 }, { box: [300, 100, 336, 105], hinge: 334, tip: 302 }];
const corners = ([a, b, c, d]) => [[a, b], [c, b], [c, d], [a, d]];
const ANGLE = { up: 0, left: 90, down: 180, right: 270 };

/** `place` moves and turns the whole drawing; `unit` is the size of a drawing unit in mm. */
export function sampleDxf(plan, { units = 1, unit = 25.4, angle = 0, dx = 0, dy = 0, legend = true, rename = {} } = {}) {
  const k = 25.4 / unit, t = angle * Math.PI / 180, out = [], put = (...codes) => { for (const [code, value] of codes) out.push(String(code), String(value)); };
  const at = ([x, y]) => [dx + (x * Math.cos(t) - y * Math.sin(t)) * k, dy + (x * Math.sin(t) + y * Math.cos(t)) * k], name = layer => rename[layer] ?? layer;
  const poly = (layer, points, closed = 1) => put([0, 'LWPOLYLINE'], [8, name(layer)], [90, points.length], [70, closed], ...points.map(at).flatMap(([x, y]) => [[10, x], [20, y]]));
  const line = (layer, a, b) => { const [p, q] = [at(a), at(b)]; put([0, 'LINE'], [8, name(layer)], [10, p[0]], [20, p[1]], [11, q[0]], [21, q[1]]); };
  const text = (layer, value, point, height = 6) => { const p = at(point); put([0, 'TEXT'], [8, name(layer)], [10, p[0]], [20, p[1]], [40, height * k], [1, value], [50, angle], [72, 1], [11, p[0]], [21, p[1]], [73, 2]); };
  const pane = box => { poly('A-GLAZ', corners(box)); if (box[2] - box[0] > box[3] - box[1]) for (const y of [2, 3]) line('A-GLAZ', [box[0], box[1] + y], [box[2], box[1] + y]); };

  put([0, 'SECTION'], [2, 'HEADER'], ...(units === null ? [] : [[9, '$INSUNITS'], [70, units]]), [0, 'ENDSEC'], [0, 'SECTION'], [2, 'BLOCKS']);
  const items = plan.furniture.filter(f => f.item).map(f => ({ ...f, entry: LIBRARY_ITEMS.find(e => e.item === f.item) }));
  for (const { entry } of new Map(items.map(i => [i.item, i])).values()) {
    put([0, 'BLOCK'], [8, '0'], [2, `F-${entry.item.replaceAll('_', '-').toUpperCase()}`], [10, 0], [20, 0], [0, 'LWPOLYLINE'], [8, '0'], [90, 4], [70, 1], ...corners([-entry.width / 2, 0, entry.width / 2, entry.depth]).flatMap(([x, y]) => [[10, x * k], [20, y * k]]), [0, 'ENDBLK'], [8, '0']);
  }
  put([0, 'ENDSEC'], [0, 'SECTION'], [2, 'ENTITIES']);
  for (const wall of WALLS) poly('A-WALL', wall);
  for (const { box } of plan.columns) poly('S-COLS', corners(box));
  for (const { box } of plan.windows) pane(box);
  for (const { box: [a, b, c, d], hinge, tip } of DOORS) {
    poly('A-DOOR', [[a, d], [a + 2, d], [a + 2, d - 2], [a + 3, d - 2], [a + 3, b], [a, b]]); poly('A-DOOR', [[c, d], [c - 2, d], [c - 2, d - 2], [c - 3, d - 2], [c - 3, b], [c, b]]);
    const r = Math.abs(tip - hinge), side = Math.sign(tip - hinge), p = at([hinge, d]);
    poly('A-DOOR', [[hinge, d], [hinge + 2 * side, d], [hinge + 2 * side, d + r], [hinge, d + r]]);
    put([0, 'ARC'], [8, name('A-DOOR')], [10, p[0]], [20, p[1]], [40, r * k], [50, (side > 0 ? 0 : 90) + angle], [51, (side > 0 ? 90 : 180) + angle]);
  }
  for (const y of [100, 105]) line('A-DOOR-OPEN', [45, y], [85, y]);
  poly('A-DOOR', [[355, 25], [357.5, 25], [357.5, 58], [355, 58]]); poly('A-DOOR', [[357.5, 52], [360, 52], [360, 85], [357.5, 85]]);
  poly('S-BEAM', [[348, 97], [348, 107], [12, 107], [12, 97], [348, 97]], 0);
  for (const f of items) {
    const back = { up: [f.center[0], f.bounds[1]], down: [f.center[0], f.bounds[3]], left: [f.bounds[2], f.center[1]], right: [f.bounds[0], f.center[1]] }[f.front], p = at(back);
    put([0, 'INSERT'], [8, name({ Kitchen: 'A-EQPM', Bath: 'P-FIXT' }[f.group] ?? 'A-FURN')], [2, `F-${f.item.replaceAll('_', '-').toUpperCase()}`], [10, p[0]], [20, p[1]], [50, ANGLE[f.front] + angle]);
  }
  for (const f of plan.furniture.filter(f => !f.item)) { poly('A-FLOR-CASE', corners(f.bounds)); text('A-ANNO-NOTE', f.name.toUpperCase(), f.center, 4); }
  for (const room of plan.rooms) { const [a, b, c, d] = room.boxes[0]; text('A-ANNO-ROOM', room.name, [(a + c) / 2, (b + d) / 2]); text('A-ANNO-ROOM', `10'-5" x 11'-8"`, [(a + c) / 2, (b + d) / 2 - 9], 4.8); }
  if (legend) { poly('A-WALL', corners([639, -3, 663, 2])); poly('S-COLS', corners([639, -13, 663, -8])); pane([639, -23, 663, -18]); for (const y of [-33, -28]) line('A-DOOR-OPEN', [639, y], [663, y]); }
  put([0, 'ENDSEC'], [0, 'EOF']);
  return new TextEncoder().encode(`${out.join('\n')}\n`);
}
