import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  appliances,
  available,
  corners,
  depthOf,
  kitchenTemplate,
  layouts,
  runGeometry,
  shiftSupport,
  validKitchen,
  preserveSpans,
} from '../../src/lib/home/kitchen.ts';
import { buildKitchen } from '../../src/lib/home/kitchen-parts.ts';
import { inspectKitchen, boxCorners } from '../../src/lib/home/kitchen-review.ts';
import { emptyHome, homeData } from '../../src/lib/home/model.ts';
import { meshPlan } from '../../src/lib/home/mesh-plan.ts';
import { nestPanels } from '../../src/lib/furniture/nesting.ts';
import { cabinetPreset } from '../../src/lib/furniture/presets.ts';
import { calculateCabinet } from '../../src/lib/furniture/cabinet.ts';
import { movingBox } from '../../src/lib/furniture/presentation.ts';
import { polygonsOverlap } from '../../src/lib/home/clearances.ts';
import { obstacles } from '../../src/lib/home/walk.ts';

test('legacy stepped kitchens only split the loft on explicit depth selection', () => {
  const c = cabinetPreset('kitchen-stepped');
  assert.ok(c.builtIn.upper.loftDepthMm);
  const calc = calculateCabinet(c);
  assert.deepEqual(calc.blockingErrors, []);
  assert.ok(calc.panels.some((p) => p.panelId.startsWith('cabinet/loft-') && p.widthMm === 550));
  delete c.builtIn.upper.loftDepthMm;
  const old = calculateCabinet(c);
  assert.ok(old.panels.some((p) => p.panelId.includes('/loft/door-')));
  assert.ok(!old.panels.some((p) => p.panelId.startsWith('cabinet/loft-')));
});
test('two clear openings, direct and boxed, shift together without touching the original', () => {
  const k = kitchenTemplate(),
    next = structuredClone(k),
    r = next.runs[0];
  assert.equal(runGeometry(k)[0].length, 1475);
  assert.equal(shiftSupport(r, 0, 550), true);
  assert.deepEqual(
    r.bays.map((b) => b.width),
    [550, 800],
  );
  assert.equal(shiftSupport(r, 0, 1450), false);
  assert.equal(runGeometry(next)[0].length, 1475);
  assert.equal(k.runs[0].bays[0].width, 600);
  const v = buildKitchen(next);
  assert.equal(v.site.filter((x) => x.item === 'Support').length, 1);
  assert.equal(v.parts.filter((p) => p.label === 'side' && p.bay === 'A1' && p.center.z < 900).length, 0);
  assert.equal(v.parts.filter((p) => p.label === 'side' && p.bay === 'A2' && p.center.z < 900).length, 2);
  assert.equal(v.site.filter((x) => x.item === 'Concrete slab').length, 1);
});
test('overrides survive storage and malformed measurements fail closed', () => {
  const k = kitchenTemplate();
  k.service = 30;
  assert.equal(available(k), 555.6);
  k.runs[0].bays[1].middle = 410;
  k.middle = 300;
  const raw = { ...emptyHome(), kitchens: [k] };
  const h = homeData(JSON.parse(JSON.stringify(raw)));
  assert.deepEqual(h, raw);
  const saved = h.kitchens[0];
  assert.deepEqual(
    saved.runs[0].bays.map((b) => depthOf(saved, b, 'middle')),
    [300, 410],
  );
  k.runs[0].bays[0].product = [Infinity, 20, 30];
  assert.equal(homeData(raw), null);
  assert.deepEqual(homeData(emptyHome()), emptyHome());
});
test('all corner combinations reserve both wall faces once and leave an open aisle', () => {
  for (const a of corners)
    for (const b of corners) {
      const ref = kitchenTemplate(2),
        k = structuredClone(ref);
      k.runs[0].corner = a;
      k.runs[1].corner = b;
      assert.ok(preserveSpans(k, ref));
      assert.deepEqual(
        runGeometry(k).map((g) => Math.round(g.length)),
        runGeometry(ref).map((g) => Math.round(g.length)),
      );
      const result = buildKitchen(k);
      assert.equal(result.site.filter((s) => s.item === 'Corner').length, 2);
      assert.equal(result.site.filter((s) => s.item === 'Worktop').length, 3);
      assert.equal(obstacles({ ...emptyHome(), kitchens: [k] }).length, 12);
      const doors = result.parts.filter((p) => p.bay === 'A-corner' && p.motion);
      assert.equal(doors.length, a === 'connected' ? 2 : a === 'closed' ? 0 : 1);
      if (a === 'connected') {
        assert.deepEqual(movingBox(doors[0], 0), movingBox(doors[0], 0.35));
        assert.notDeepEqual(movingBox(doors[1], 0), movingBox(doors[1], 0.35));
      }
    }
});
test('all kitchen templates conserve board parts, site items and Home meshes', () => {
  for (const [i, name] of layouts.entries()) {
    const k = kitchenTemplate(i),
      result = buildKitchen(k);
    assert.ok(validKitchen(k), name);
    assert.deepEqual(result.errors, [], name);
    assert.deepEqual(inspectKitchen(k, result.parts, emptyHome()), [], name);
    assert.equal(meshPlan({ ...emptyHome(), kitchens: [k] }, []).length, result.parts.length);
    assert.equal(result.parts.filter((p) => p.board).length, result.panels.length);
    const nesting = nestPanels(cabinetPreset('kitchen-base-doors'), result.panels);
    assert.deepEqual(nesting.errors, [], name);
    assert.deepEqual(nesting.unplaced, [], name);
    assert.equal(nesting.sheets.flatMap((s) => s.placements).length, result.panels.length);
  }
});
test('S103 uses four opening types with independent dimensions and cutouts', () => {
  const k = kitchenTemplate(8),
    v = buildKitchen(k);
  for (const label of [
    'Microwave',
    'Oven',
    'Extractor hood',
    'Washing machine',
    'Refrigerator',
    'Sink',
    'Built-in hob',
  ])
    assert.ok(
      v.purchases.some((row) => row.item === label),
      label,
    );
  const hob = k.runs[0].bays[2];
  assert.ok(v.site.some((item) => item.item === 'Built-in hob opening'));
  assert.ok(
    !v.parts.some((p) => p.bay === hob.id && p.label === 'side' && p.center.z > 1500 && p.center.z < 2200),
  );
  assert.ok(v.parts.some((p) => p.bay === hob.id && p.label === 'side' && p.center.z > 2200));
  hob.cutX = 600;
  k.runs[1].bays[0].width = 540;
  assert.deepEqual(k.runs[1].bays[0].product, appliances.washer);
  assert.match(buildKitchen(k).errors.join(' '), /cutout.*Washing machine/);
});
test('pantries move only intended components, with no change to the cut list', () => {
  for (let i = 4; i <= 7; i++) {
    const k = kitchenTemplate(i),
      v = buildKitchen(k, 1),
      trays = v.parts.filter((p) => p.label === 'Tray');
    assert.ok(trays.length >= 2);
    if (i === 4)
      assert.deepEqual(
        trays.slice(0, 2).map((p) => p.motion.kind),
        ['swing', 'slide'],
      );
    if (i === 6) {
      assert.equal(trays.filter((t) => t.motion).length, 1);
      assert.deepEqual(movingBox(trays[1], 0.4), movingBox(trays[1], 0));
    }
    if (i === 5 || i === 7) assert.ok(trays.every((t) => t.motion.offset.y === 450));
    assert.deepEqual(v.panels, buildKitchen(k).panels);
  }
});
test('a post clear at both endpoints is detected midway through the swing', () => {
  const k = kitchenTemplate(4),
    door = buildKitchen(k).parts.find((p) => p.bay === 'A1' && p.front && p.center.z < 2000);
  const p = movingBox(door, 0.5);
  const col = {
    kind: 'column',
    id: 'post',
    rotation: 0,
    x: p.x,
    y: p.y,
    height: 1800,
    width: 50,
    depth: 50,
    shape: 'rect',
  };
  const footprint = [
    [-25, -25],
    [25, -25],
    [25, 25],
    [-25, 25],
  ].map(([x, y]) => ({ x: p.x + x, y: p.y + y }));
  for (const t of [0, 1]) assert.ok(!polygonsOverlap(boxCorners(door, t), footprint));
  assert.match(
    inspectKitchen(k, [door], { ...emptyHome(), elements: { post: col } }).join(),
    /post at .*% travel/,
  );
});
