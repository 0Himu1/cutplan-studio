import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emptyHome, homeData } from '../../src/lib/home/model.ts';
import { addWall, deleteElements, furnitureOutline, moveWall, walls, wallClearances } from '../../src/lib/home/geometry.ts';
import { CATALOG, catalogItem, reconcile, tvSize, validParams } from '../../src/lib/home/catalog.ts';
import { newFurniture, nextTag, resizeFromEdge, setWallDistance, snapFurniture } from '../../src/lib/home/placement.ts';
import { chairSpots, furniturePrimitives, planSymbol } from '../../src/lib/home/furniture-models.ts';
import { meshPlan } from '../../src/lib/home/mesh-plan.ts';
import { obstacles } from '../../src/lib/home/walk.ts';

let factory = 0;
const ids = () => { const prefix = `g${++factory}-`; let n = 0; return () => `${prefix}${++n}`; };
const EXT = { thickness: 200, height: 2800, role: 'exterior' };
function room(w = 4000, d = 3000) {
  let home = emptyHome(), previous = { point: { x: 0, y: 0 } };
  const newId = ids();
  for (const point of [{ x: w, y: 0 }, { x: w, y: d }, { x: 0, y: d }, { x: 0, y: 0 }]) { const r = addWall(home, previous, { point }, EXT, newId); home = r.home; previous = { point, nodeId: r.endNodeId }; }
  return home;
}
const add = (home, f) => ({ ...home, elements: { ...home.elements, [f.id]: f } });
const near = (a, b, tol = 1) => assert.ok(Math.abs(a - b) <= tol, `${a} ≉ ${b}`);

test('catalog items have sane defaults within their own limits and valid presets', () => {
  for (const item of CATALOG) {
    for (const key of ['width', 'depth', 'height']) assert.ok(item.defaults[key] >= item.limits[key].min && item.defaults[key] <= item.limits[key].max, `${item.id} ${key}`);
    assert.ok(validParams(item, item.defaults.params), `${item.id} default params`);
    for (const preset of item.presets) assert.ok(validParams(item, { ...item.defaults.params, ...preset.params, preset: preset.id }), `${item.id} preset ${preset.id}`);
  }
  assert.equal(validParams(catalogItem('sofa'), { seats: 9 }), null);
  assert.equal(validParams(catalogItem('sofa'), { colour: 'red' }), null);
  assert.deepEqual(tvSize(55), { width: 1238, height: 705, depth: 60 });
});

test('presets and parameters keep size and seats consistent', () => {
  const home = emptyHome(), sofa = catalogItem('sofa'), bed = catalogItem('bed'), tv = catalogItem('tv');
  const f = newFurniture(home, sofa, 's1', { x: 0, y: 0 }, '2');
  assert.equal(f.width, 1600);
  assert.equal(reconcile(sofa, { ...f, params: { ...f.params, seats: 4 } }, 'param').width, 4 * 620 + 360);
  assert.equal(reconcile(sofa, { ...f, width: 2900 }, 'size').params.seats, 4);
  const king = newFurniture(home, bed, 'b1', { x: 0, y: 0 }, 'king');
  assert.equal(king.width, 1900);
  assert.equal(reconcile(bed, { ...king, width: 1700 }, 'size').params.preset, 'custom', 'free resize marks the size custom');
  assert.equal(reconcile(bed, { ...king, width: 99_999 }, 'size').width, bed.limits.width.max);
  assert.equal(reconcile(tv, { ...newFurniture(home, tv, 't', { x: 0, y: 0 }), params: { diagonal: 65, mount: 'wall' } }, 'param').width, tvSize(65).width);
  assert.equal(nextTag(add(home, king), 'BD'), 'BD-02');
});

test('furniture parses strictly and rejects unknown products, bad params and dangling anchors', () => {
  const home = room(), wall = walls(home)[0];
  const bed = { ...newFurniture(home, catalogItem('bed'), 'b1', { x: 2000, y: 1500 }), anchor: { wallId: wall.id, side: 'left', offset: 2000, gap: 0 } };
  assert.ok(homeData(add(home, bed)));
  for (const bad of [{ product: 'spaceship' }, { params: { headboard: 'gold' } }, { width: 50 }, { anchor: { wallId: 'nope', side: 'left', offset: 0, gap: 0 } }, { tag: 'bad tag!' }])
    assert.equal(homeData(add(home, { ...bed, ...bad })), null, JSON.stringify(bad));
});

test('wall-friendly items attach to the nearest wall face, back to the wall, and follow it', () => {
  const home = room(), item = catalogItem('bed');
  const bed = newFurniture(home, item, 'b1', { x: 0, y: 0 });
  const placed = snapFurniture(home, bed, { x: 2000, y: 1200 }, false);
  assert.ok(placed.anchor, 'snapped to the top wall');
  near(placed.y, 100 + placed.depth / 2);               // back on the inner face (wall centre y=0, half thickness 100)
  near(wallClearances(home, placed).back.distance, 0);
  near(wallClearances(home, placed).front.distance, 3000 - 200 - placed.depth);
  const free = snapFurniture(home, bed, { x: 2000, y: 1200 }, true);
  assert.equal(free.anchor, undefined);
  // Moving the wall drags the attached bed with it.
  const withBed = add(home, placed), top = walls(withBed).find(w => withBed.nodes[w.startNode].y === 0 && withBed.nodes[w.endNode].y === 0);
  const moved = moveWall(withBed, top.id, { x: 0, y: -500 });
  near(moved.elements.b1.y, placed.y - 500);
  // Deleting the wall leaves the bed where it is, detached.
  const gone = deleteElements(withBed, [top.id]);
  assert.equal(gone.elements.b1.anchor, undefined);
  near(gone.elements.b1.y, placed.y);
  // Tables never attach.
  assert.equal(snapFurniture(home, newFurniture(home, catalogItem('dining-table'), 't', { x: 0, y: 0 }), { x: 2000, y: 600 }, false).anchor, undefined);
});

test('corner snap closes a small gap to the side wall', () => {
  const home = room(), sofa = newFurniture(home, catalogItem('sofa'), 's', { x: 0, y: 0 });
  const placed = snapFurniture(home, sofa, { x: 100 + sofa.width / 2 + 80, y: 900 }, false);
  assert.ok(placed.anchor);
  const sides = wallClearances(home, placed);
  assert.ok(Math.min(sides.left.distance, sides.right.distance) < 1, 'sofa touches the side wall');
});

test('typing an exact wall distance moves the item, and edge handles resize with the far edge fixed', () => {
  const home = room(), table = newFurniture(home, catalogItem('dining-table'), 't', { x: 2000, y: 1500 });
  const moved = setWallDistance(home, table, 'left', 800);
  near(wallClearances(home, moved).left.distance, 800);
  const before = furnitureOutline(moved), bigger = resizeFromEdge(home, moved, 'right', { x: moved.x + 1200, y: moved.y });
  near(bigger.width, 2100);
  near(furnitureOutline(bigger)[0].x, before[0].x); // left (back-left corner) unchanged
});

test('dining chairs follow the seat count and face the table; models and symbols are built for every item', () => {
  const base = { width: 1800, depth: 900, params: { seats: 6, shape: 'rect', chairs: 'yes' } };
  assert.equal(chairSpots(base).length, 6);
  assert.equal(chairSpots({ ...base, params: { ...base.params, chairs: 'no' } }).length, 0);
  assert.equal(chairSpots({ width: 1000, depth: 1000, params: { seats: 4, shape: 'round' } }).length, 4);
  const home = room();
  for (const item of CATALOG) {
    const f = newFurniture(home, item, `x-${item.id}`, { x: 2000, y: 1500 });
    const parts = furniturePrimitives(f);
    assert.ok(parts.length > 0 && parts.every(p => p.elementId === f.id), item.id);
    assert.ok(parts.every(p => p.type !== 'box' || (p.size.x > 0 && p.size.y > 0 && p.size.z > 0)), `${item.id} sizes`);
    assert.ok(planSymbol(f).length > 0, `${item.id} symbol`);
  }
  // Sofa cushions follow the seat count.
  const sofa = newFurniture(home, catalogItem('sofa'), 's', { x: 0, y: 0 }, '4');
  assert.equal(furniturePrimitives(sofa).filter(p => p.material === 'cushion').length, 8);
});

test('furniture appears in the 3D plan and blocks walking (rugs and high wall items do not)', () => {
  let home = room();
  const bed = snapFurniture(home, newFurniture(home, catalogItem('bed'), 'b1', { x: 0, y: 0 }), { x: 2000, y: 1200 }, false);
  const rug = newFurniture(home, catalogItem('rug'), 'r1', { x: 2000, y: 2000 });
  home = add(add(home, bed), rug);
  assert.ok(meshPlan(home, []).some(p => p.elementId === 'b1'));
  const solids = obstacles(home);
  assert.equal(solids.filter(o => o.r === 0).length, 4, 'only the bed footprint is an obstacle');
});

test('layout warnings: overlaps, walls, bed walking space, door swings and TV distance', async () => {
  const { layoutWarnings, polygonsOverlap, clearanceZones } = await import('../../src/lib/home/clearances.ts');
  const home = room(4000, 3600);
  const bed = snapFurniture(home, newFurniture(home, catalogItem('bed'), 'bed', { x: 0, y: 0 }, 'queen'), { x: 2000, y: 1200 }, false);
  assert.deepEqual(layoutWarnings(add(home, bed)), [], 'a centred queen bed in a 4 m room is fine');
  // A chair 300 mm beside the bed: too little walking space.
  const chair = { ...newFurniture(home, catalogItem('chair'), 'chair', { x: bed.x + bed.width / 2 + 300 + 225, y: bed.y }), rotation: 0 };
  const crowded = layoutWarnings(add(add(home, bed), chair));
  assert.ok(crowded.some(w => w.id === 'bed' && /only 300 mm at the (left|right)/.test(w.message)), JSON.stringify(crowded));
  // Overlap and wall clash.
  const clash = { ...chair, id: 'clash', x: bed.x, y: bed.y };
  assert.ok(layoutWarnings(add(add(home, bed), clash)).some(w => /overlaps/.test(w.message)));
  const inWall = { ...chair, id: 'inwall', x: 50, y: 1500 };
  assert.ok(layoutWarnings(add(home, inWall)).some(w => w.id === 'inwall' && /runs into a wall/.test(w.message)));
  assert.equal(polygonsOverlap([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }], [{ x: 1, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 1 }, { x: 1, y: 1 }]), false, 'touching is not overlapping');
  assert.equal(clearanceZones(bed).length, 3, 'bed: front and both sides (back is on the wall)');
  // TV too close to the sofa.
  const sofa = snapFurniture(home, newFurniture(home, catalogItem('sofa'), 'sofa', { x: 0, y: 0 }), { x: 2000, y: 3200 }, false);
  const tv = snapFurniture(home, newFurniture(home, catalogItem('tv'), 'tv', { x: 0, y: 0 }, '43'), { x: 2000, y: 200 }, false);
  const tvWarnings = layoutWarnings(add(add(home, sofa), tv));
  assert.ok(tvWarnings.some(w => w.id === 'tv' && /2.9 m from Sofa .* suits 1.3–1.8 m/.test(w.message)), JSON.stringify(tvWarnings));
});

test('cabinetry: every product places as a valid, manufacturable cabinet that follows its footprint', async () => {
  const { buildCabinet, cabinetBoxes, syncCabinet } = await import('../../src/lib/home/cabinetry.ts');
  const { calculateFurniture } = await import('../../src/lib/furniture/families.ts');
  const home = room(5000, 4000);
  for (const item of CATALOG.filter(i => i.cabinet)) {
    const f = newFurniture(home, item, 'c', { x: 2500, y: 2000 });
    assert.ok(f.cabinet, item.id);
    assert.equal(calculateFurniture(f.cabinet).blockingErrors.length, 0, item.id);
    assert.ok(homeData(add(home, f)), `${item.id} persists`);
    assert.ok(cabinetBoxes(f).length > 3, `${item.id} boxes`);
    assert.ok(furniturePrimitives(f).some(p => p.material === 'cab-body'), `${item.id} renders panels`);
  }
  // Resizing rebuilds the preset at the new size.
  const wardrobe = newFurniture(home, catalogItem('cabinet:wardrobe-3-door'), 'w', { x: 0, y: 0 });
  const wider = reconcile(catalogItem('cabinet:wardrobe-3-door'), { ...wardrobe, width: 1700 }, 'size');
  assert.equal(wider.cabinet.widthMm, 1700);
  assert.equal(reconcile(catalogItem('cabinet:wardrobe-3-door'), { ...wardrobe, width: 99999 }, 'size').cabinet.widthMm, 1800, 'clamped to the preset range');
  // Glass doors become bought-in items; sliding needs a two-door bay.
  const glass = buildCabinet('cabinet:wardrobe-2-door', wardrobe, { doors: 'glass-alu' });
  assert.deepEqual(glass.errors, []);
  assert.ok((calculateFurniture(glass.input).purchased ?? []).some(p => p.category === 'glass'));
  assert.match(buildCabinet('cabinet:wardrobe-2-door', wardrobe, { doorKind: 'sliding' }).errors.join(), /two doors/, 'single-door bays cannot slide');
  assert.deepEqual(buildCabinet('cabinet:wardrobe-2-door-sliding', { ...wardrobe, width: 1200 }, { doorKind: 'sliding', doors: 'glass-alu' }).errors, []);
  assert.ok(buildCabinet('cabinet:open-shelf', { width: 1200, height: 400, depth: 250, elevation: 1500 }, { doorKind: 'sliding' }).errors.length > 0);
  // Wall units carry their height above the floor into the cabinet.
  const tv = newFurniture(home, catalogItem('cabinet:tv-unit'), 't', { x: 0, y: 0 });
  assert.equal(tv.cabinet.elevationMm, 250);
  assert.equal(reconcile(catalogItem('cabinet:tv-unit'), { ...tv, elevation: 300 }, 'size').cabinet.elevationMm, 300);
  // A custom layout keeps its tree when resized.
  const custom = { ...wardrobe, params: { ...wardrobe.params, custom: 'yes' }, cabinet: { ...wardrobe.cabinet, compartments: wardrobe.cabinet.compartments.slice() } };
  const synced = syncCabinet({ ...custom, height: 2200 });
  assert.equal(synced.item.cabinet.heightMm, 2200);
  // A cabinet must match its footprint to load.
  assert.equal(homeData(add(home, { ...wardrobe, width: 1600 })), null);
});

test('elevation: faces, mirrored view x, free spans and Fill this wall', async () => {
  const { roomFaces, faceGeometry, freeSpans, moduleWidths, fillSpan, placeOnFace } = await import('../../src/lib/home/elevation.ts');
  const { detectRooms } = await import('../../src/lib/home/rooms.ts');
  let home = room(5000, 4000);
  const rooms = detectRooms(home);
  const faces = roomFaces(home, rooms);
  assert.equal(faces.length, 4);
  const top = faces.find(face => { const w = home.elements[face.wallId]; return home.nodes[w.startNode].y === 0 && home.nodes[w.endNode].y === 0; });
  assert.equal(top.side, 'left', 'room is on the +y side of the top wall');
  const g = faceGeometry(home, top);
  assert.deepEqual(g.clear.map(Math.round), [100, 4900], 'clear face between the side walls');
  // A door 1000–1900 on the top wall blocks floor units.
  const wall = home.elements[top.wallId];
  home = { ...home, elements: { ...home.elements, d: { id: 'd', kind: 'door', parentId: wall.id, offset: 1450, width: 900, height: 2100, depth: 200, subtype: 'swing', hinge: 'left', swing: 'left' } } };
  const spans = freeSpans(faceGeometry(home, top), 0, 2100);
  assert.deepEqual(spans.map(([a, b]) => [Math.round(a), Math.round(b)]), [[100, 1000], [1900, 4900]]);
  assert.deepEqual(moduleWidths(3000, 900, catalogItem('cabinet:wardrobe-2-door')), [1000, 1000, 1000], 'raised to the product minimum');
  assert.match(moduleWidths(500, 900, catalogItem('cabinet:wardrobe-2-door')), /at least 900/);
  const filled = fillSpan(home, top, [1900, 4900], catalogItem('cabinet:wardrobe-2-door'), 1000, ids());
  assert.equal(filled.ids.length, 3);
  const after = faceGeometry(filled.home, top);
  assert.equal(after.items.length, 3);
  assert.ok(Math.abs(after.items[0].x0 - 1900) < 1 && Math.abs(after.items.at(-1).x1 - 4900) < 1, 'modules fill the span edge to edge');
  assert.deepEqual(filled.ids.map(id => filled.home.elements[id].tag), ['WR-01', 'WR-02', 'WR-03']);
  // Move the first module 100 mm right and lift is ignored for floor units.
  const first = filled.home.elements[filled.ids[0]];
  const moved = placeOnFace(filled.home, after, first, { x0: 2000, elevation: 500 });
  assert.ok(Math.abs(faceGeometry({ ...filled.home, elements: { ...filled.home.elements, [first.id]: moved } }, top).items.find(i => i.id === first.id).x0 - 2000) < 1);
  assert.equal(moved.elevation, 0);
});

test('no overlap warning for a chair under a table or a table in the corner of a sofa; real clashes still warn', async () => {
  const { layoutWarnings } = await import('../../src/lib/home/clearances.ts');
  const make = (product, id, x, y, more = {}) => ({ ...newFurniture(emptyHome(), catalogItem(product), id, { x, y }), ...more }), overlaps = (...list) => layoutWarnings(list.reduce(add, emptyHome())).filter(w => /overlaps/.test(w.message)).length;
  const desk = make('cabinet:study-unit', 'desk', 0, 0), table = make('table', 'table', 0, 0), dining = make('dining-table', 'dining', 0, 0);
  for (const top of [desk, table, dining]) for (const seat of ['chair', 'office-chair', 'bar-stool']) assert.equal(overlaps(top, make(seat, 'seat', 0, top.depth / 2 + 50, { rotation: 180 })), 0, `${seat} at ${top.product}`);
  assert.equal(layoutWarnings(add(add(emptyHome(), desk), make('chair', 'c', 0, desk.depth / 2 + 100))).filter(w => w.id === 'desk').length, 0, 'the chair of a desk does not block it');
  assert.equal(overlaps(make('chair', 'a', 0, 0), make('chair', 'b', 100, 0)), 2);
  for (const [shape, side] of [['l-right', -1], ['l-left', 1]]) {
    const sofa = make('sofa', 'sofa', 0, 0, { width: 2800, depth: 2200, params: { seats: 3, shape } });
    assert.equal(overlaps(sofa, make('coffee-table', 'ct', side * 700, 600)), 0, shape); assert.equal(overlaps(sofa, make('coffee-table', 'ct', -side * 900, 600)), 2, 'on the chaise');
  }
});

test('new objects are in the catalog, can be saved, and stay inside their own size', () => {
  for (const id of ['wc', 'squat-pan', 'basin', 'shower', 'shower-head', 'bathtub', 'bar-stool', 'side-table', 'table', 'office-chair', 'washing-machine', 'fridge', 'sink', 'hob', 'stairs', 'void', 'lift', 'counter', 'built-in']) {
    const item = catalogItem(id); assert.ok(item, id);
    for (const size of [{}, { width: item.limits.width.min, depth: item.limits.depth.min }, { width: item.limits.width.max, depth: item.limits.depth.max }]) {
      const f = { ...newFurniture(emptyHome(), item, 'f1', { x: 0, y: 0 }), ...size }; assert.ok(homeData(add(emptyHome(), f)), id);
      for (const p of furniturePrimitives(f)) {
        const [x, y] = p.type === 'prism' ? [Math.max(...p.polygon.map(q => Math.abs(q.x))), Math.max(...p.polygon.map(q => Math.abs(q.y)))] : p.type === 'cylinder' ? [Math.abs(p.center.x) + p.radius, Math.abs(p.center.y) + p.radius] : [Math.abs(p.center.x) + p.size.x / 2, Math.abs(p.center.y) + p.size.y / 2];
        const [z0, z1] = p.type === 'prism' ? [p.z0, p.z1] : [p.center.z - (p.height ?? p.size.z) / 2, p.center.z + (p.height ?? p.size.z) / 2];
        assert.ok(x <= f.width / 2 + 0.01 && y <= f.depth / 2 + 0.01, `${id} is wider than ${f.width} x ${f.depth}`); assert.ok(z0 >= f.elevation - 0.01 && z1 <= f.elevation + f.height + 0.01, `${id} height ${z0} to ${z1}`);
      }
    }
  }
});

test('a home saved with the old floor marks and plain shapes still opens unchanged', () => {
  const old = { ...emptyHome(), elements: { a: { id: 'a', kind: 'furniture', name: 'Stairs', product: 'floor-mark', tag: 'IM-1', x: 0, y: 0, rotation: 0, width: 1210, depth: 1562, height: 10, elevation: 0, params: { mark: 'stairs', treads: 7 } }, b: { id: 'b', kind: 'furniture', name: 'Counter', product: 'shape', tag: 'IM-2', x: 0, y: 0, rotation: 0, width: 600, depth: 600, height: 870, elevation: 0, params: {}, outline: [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5]] } } };
  assert.deepEqual(homeData(structuredClone(old)), old);
});
