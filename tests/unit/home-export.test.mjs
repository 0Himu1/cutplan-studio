import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { boundsMm, readDae, readGlb } from '../read-3d-files.ts';
import { buildExportModel, toCollada, toScene } from '../../src/lib/furniture/model-export.ts';
import { buildHomeModel } from '../../src/lib/home/export-model.ts';
import { elementLabel, homeData } from '../../src/lib/home/model.ts';
import { meshPlan } from '../../src/lib/home/mesh-plan.ts';
import { detectRooms } from '../../src/lib/home/rooms.ts';
import { read360 } from '../../src/lib/home/import/read-360.ts';
import { buildHome } from '../../src/lib/home/import/build-home.ts';

const none = { items: [], compatibility: [] };

const box = corners => [0, 1, 2].map(i => [Math.min(...corners.map(c => c[i])), Math.max(...corners.map(c => c[i]))]);
const size = corners => box(corners).map(([a, b]) => b - a);

function sample() {
  let n = 0;
  const draft = read360(JSON.parse(readFileSync('tests/fixtures/sample-flat-import.json', 'utf8'))), home = homeData(buildHome(draft, () => `id-${++n}`).home), rooms = detectRooms(home), key = name => rooms.find(r => r.name === name).key;
  home.roomMeta[key('LIVING')] = { name: 'LIVING', wall: '#88aa99', floor: 'marble' }; home.roomMeta[key('BATH')] = { name: 'BATH', wallFinish: 'tile', floor: 'tile' };
  return home;
}

test('the written home has every part once, at its real size and place', () => {
  const home = sample(), rooms = detectRooms(home), model = buildHomeModel(home, none, { name: 'Sample' }), { parts, unit } = readDae(toCollada(model));
  assert.equal(unit, 0.001);
  const cabinets = Object.values(home.elements).filter(e => e.kind === 'furniture' && e.cabinet); assert.ok(cabinets.length >= 2);
  const plain = meshPlan(home, rooms).filter(p => !cabinets.some(c => c.id === p.elementId)), boards = cabinets.reduce((n, c) => n + buildExportModel(c.cabinet, none, { name: 'x' }).parts.length, 0);
  assert.equal(parts.length, plain.length + boards);
  // Whole home: outer wall faces, in mm.
  const walls = parts.filter(p => p.groups[0] === 'Walls').flatMap(p => p.corners), all = parts.filter(p => p.groups[0] === 'Walls' || p.groups[0] === 'Columns and beams').flatMap(p => p.corners);
  const xs = plain.filter(p => p.material === 'wall').flatMap(p => p.polygon.map(q => q.x)), ys = plain.filter(p => p.material === 'wall').flatMap(p => p.polygon.map(q => q.y));
  const [w, h, d] = size(walls);
  assert.ok(Math.abs(w - (Math.max(...xs) - Math.min(...xs))) < 0.01 && Math.abs(d - (Math.max(...ys) - Math.min(...ys))) < 0.01 && Math.abs(h - home.level.height) < 0.01);
  assert.ok(box(all).every(([min]) => min > -1), 'the home starts at the origin');
  // Each cabinet stands inside its own footprint; handles may stand out a little.
  const [ox, , oz] = model.origin;
  for (const c of cabinets) {
    const own = parts.filter(p => p.groups[1] === elementLabel(c)), [[x0, x1], [y0, y1], [z0, z1]] = box(own.flatMap(p => p.corners)), turned = Math.round(c.rotation / 90) % 2 !== 0, [cw, cd] = turned ? [c.depth, c.width] : [c.width, c.depth];
    assert.ok(own.length > 4);
    for (const [found, real] of [[x1 - x0, cw], [y1 - y0, c.height], [z1 - z0, cd]]) assert.ok(found > real - 1 && found < real + 60, `${c.tag} ${found} ${real}`);
    assert.ok(Math.abs((x0 + x1) / 2 - (c.x - ox)) < 31 && Math.abs((z0 + z1) / 2 - (c.y - oz)) < 31);
  }
});

test('names, groups and materials are kept, and doors are closed', () => {
  const home = sample(), model = buildHomeModel(home, none, { name: 'Sample <1>' }), { parts } = readDae(toCollada(model)), tops = new Set(parts.map(p => p.groups[0]));
  assert.deepEqual([...tops].sort(), ['Columns and beams', 'Doors and windows', 'Floors', 'Furniture', 'Kitchens', 'Walls']);
  assert.ok(parts.some(p => p.groups[0] === 'Floors' && p.name.includes('LIVING')));
  const names = model.materials.map(m => m.name);
  assert.ok(names.includes('Wall paint #88aa99')); assert.equal(model.materials.find(m => m.name === 'Wall paint #88aa99').color, '#88aa99');
  assert.ok(model.materials.some(m => m.textureUrl?.startsWith('pattern:marble:'))); assert.ok(model.materials.some(m => m.textureUrl?.startsWith('pattern:wall-tile:')));
  assert.ok(model.materials.find(m => m.name === 'Glass').opacity < 1);
  // One group is one thing: two walls or two chairs never share a name.
  const walls = new Set(parts.filter(p => p.groups[0] === 'Walls').map(p => p.groups[1])); assert.equal(walls.size, Object.values(home.elements).filter(e => e.kind === 'wall').length);
});

test('ceilings are added only when asked', () => {
  const home = sample(), groups = model => new Set(readDae(toCollada(model)).parts.map(p => p.groups[0]));
  assert.ok(!groups(buildHomeModel(home, none, { name: 'x' })).has('Ceilings')); assert.ok(groups(buildHomeModel(home, none, { name: 'x', ceilings: true })).has('Ceilings'));
});

test('a cabinet file without groups is written as before', () => {
  const home = sample(), cabinet = Object.values(home.elements).find(e => e.cabinet).cabinet, model = buildExportModel(cabinet, none, { name: 'x' }), { parts } = readDae(toCollada(model));
  assert.equal(parts.length, model.parts.length); assert.ok(parts.every(p => p.groups.length === 0));
});

test('the .glb file has the same parts, names, materials and places as the .dae file', async () => {
  // Node has no FileReader. The file writer needs only this much of it.
  globalThis.FileReader ??= class { readAsArrayBuffer(blob) { void blob.arrayBuffer().then(result => { this.result = result; this.onloadend(); }); } };
  const model = buildHomeModel(sample(), none, { name: 'Sample', ceilings: true }), dae = readDae(toCollada(model)), { root, dispose } = toScene(model);
  const glb = readGlb(new Uint8Array(await new GLTFExporter().parseAsync(root, { binary: true }))); dispose();
  const key = p => [...p.groups, p.name].join('/'), other = new Map(glb.parts.map(p => [key(p), p]));
  assert.equal(new Set(dae.parts.map(key)).size, dae.parts.length); assert.equal(glb.parts.length, dae.parts.length);
  for (const part of dae.parts) {
    const same = other.get(key(part)); assert.ok(same, key(part)); assert.deepEqual([...same.materials].sort(), [...part.materials].sort());
    const a = boundsMm([part], dae.unit), b = boundsMm([same], glb.unit); a.forEach(([min, max], i) => assert.ok(Math.abs(min - b[i][0]) < 0.01 && Math.abs(max - b[i][1]) < 0.01, `${key(part)} ${a} ${b}`));
  }
});
