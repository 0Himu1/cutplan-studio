/** The whole home as named, grouped parts for a 3D file. It uses the same neutral model as the cabinet export. */
import * as THREE from 'three';
import { exportTextureUrls, buildExportModel, partFrom, type ExportMaterial, type ExportModel, type ExportPart, type TextureSize } from '../furniture/model-export.ts';
import type { MaterialCatalog } from '../furniture/materials.ts';
import { WALL_FINISH_COLOURS, WALL_FINISH_LABELS } from './finishes.ts';
import { openingModel } from './export-openings.ts';
import { floorSlab, planLines, wallSolid, type Facet } from './export-shell.ts';
import { FLOORS, HOME_PALETTES, SURFACE_SIZE, WALLS, type Surface } from './looks.ts';
import { meshPlan, type MeshMaterial, type Primitive, type Prism } from './mesh-plan.ts';
import { elementLabel, isOpening, type Furniture, type HomeData, type HomeElement } from './model.ts';
import { sidedPrism } from './prism-geometry.ts';
import { detectRooms, type Room } from './rooms.ts';

const NAMES: Partial<Record<MeshMaterial, string>> = {
  'floor-wood': 'Wood floor', 'floor-wood-dark': 'Dark wood floor', 'floor-tile': 'Tile floor', 'floor-tile-dark': 'Dark tile floor', 'floor-stone': 'Stone floor', 'floor-marble': 'Marble floor',
  'cab-body': 'Cabinet body', 'cab-front': 'Cabinet front', 'cab-back': 'Cabinet back', 'wood-dark': 'Dark wood',
};
const materialName = (material: MeshMaterial) => NAMES[material] ?? material[0].toUpperCase() + material.slice(1).replace(/-/g, ' ');
const TOP: Record<HomeElement['kind'], string> = { wall: 'Walls', door: 'Doors and windows', window: 'Doors and windows', column: 'Columns and beams', beam: 'Columns and beams', balcony: 'Balconies', furniture: 'Furniture' };
const ORDER = ['Floors', '2D plan', 'Walls', 'Columns and beams', 'Doors and windows', 'Balconies', 'Furniture', 'Kitchens', 'Ceilings'];

/** A drawn surface in one colour. The browser makes the picture for it; without one, the part keeps its colour. */
export const patternUrl = (surface: Surface, colour: string) => `pattern:${surface}:${colour}`;
export function readPattern(url: string): { surface: Surface; colour: string } | null {
  const [kind, surface, colour] = url.split(':');
  return kind === 'pattern' && surface in SURFACE_SIZE ? { surface: surface as Surface, colour } : null;
}

const placedCabinets = (home: HomeData) => Object.values(home.elements).filter((e): e is Furniture => e.kind === 'furniture' && Boolean(e.cabinet));
export const homeTextureUrls = (home: HomeData, catalog: MaterialCatalog) => [...new Set(placedCabinets(home).flatMap(f => exportTextureUrls(f.cabinet!, catalog)))];
/** True when a cabinet uses a board or finish of the catalog, so that its names and colours are needed. */
export const usesCatalog = (home: HomeData) => placedCabinets(home).some(f => /"(boardId|frontFinishId|backFinishId)":"/.test(JSON.stringify(f.cabinet)));

export type HomeModel = ExportModel & { /** Place of the file's zero point in the home: [x, height, y] in mm. */ origin: [number, number, number] };

export function buildHomeModel(home: HomeData, catalog: MaterialCatalog, options: { name: string; /** Only the building and the plan on the floor, for a designer who brings the furniture. */ base?: boolean; ceilings?: boolean; /** Leaves the openings empty, for doors and windows of the designer's own. */ emptyOpenings?: boolean; textureSizes?: Record<string, TextureSize> }): HomeModel {
  const rooms = detectRooms(home), palette = HOME_PALETTES.light.materials, materials: ExportMaterial[] = [], index = new Map<string, number>();
  const slot = (key: string, make: () => Omit<ExportMaterial, 'id'>) => { let found = index.get(key); if (found === undefined) { found = materials.length; materials.push({ id: `material-${found}`, ...make() }); index.set(key, found); } return found; };
  const surfaces = new Map<number, Surface>();
  const material = (name: MeshMaterial, room?: Room) => {
    const painted = room && (room.wall || room.wallFinish) ? room : null, look = painted ? painted.wallFinish && WALLS[painted.wallFinish] : FLOORS[name];
    const colour = painted ? painted.wall ?? WALL_FINISH_COLOURS[painted.wallFinish!] : palette[name];
    const label = painted ? `Wall ${WALL_FINISH_LABELS[painted.wallFinish ?? 'paint'].toLowerCase()} ${colour}` : materialName(name);
    const found = slot(label, () => ({ name: label, color: colour, ...(look ? { textureUrl: patternUrl(look.surface, colour), roughness: look.roughness } : {}), ...(name === 'glass' ? { opacity: 0.38 } : {}), ...(name === 'metal' ? { metal: true } : {}), ...(name === 'strip' || name === 'lamp' ? { emissive: '#ffe4a5' } : {}) }));
    if (look) surfaces.set(found, look.surface);
    return found;
  };

  // Every thing gets its own name, so that it is one group in the file.
  const taken = new Map<string, number>(), names = new Map<string, string>();
  const nameOf = (id: string, label: string) => {
    let name = names.get(id);
    if (!name) { const n = (taken.get(label) ?? 0) + 1; taken.set(label, n); name = n > 1 ? `${label} ${n}` : label; names.set(id, name); }
    return name;
  };

  const parts: ExportPart[] = [], cabinets = new Set(placedCabinets(home).map(f => f.id)), count = new Map<string, number>();
  const partName = (groups: string[], name: string) => { const key = [...groups, name].join('/'), n = (count.get(key) ?? 0) + 1; count.set(key, n); return n > 1 ? `${name} (${n})` : name; };
  const add = (geometry: THREE.BufferGeometry, slots: number[], groups: string[], name: string, matrix: THREE.Matrix4) => {
    parts.push(partFrom(geometry, { id: `part-${parts.length}`, name: partName(groups, name), role: 'hardware', groups, matrix: matrix.elements.slice() }, slots));
    geometry.dispose();
  };

  // A ceiling view has no dark cut tops on the walls.
  const drawn = meshPlan(home, rooms, { ceiling: true }), isWall = (part: Primitive): part is Prism => part.type === 'prism' && home.elements[part.elementId]?.kind === 'wall', isFloor = (part: Primitive) => part.type === 'prism' && part.elementId.startsWith('room:') && part.material !== 'ceiling';
  const shell = (groups: string[], name: string, facets: Facet[], look: (room: number) => number, place = new THREE.Matrix4().elements.slice()) => {
    const positions: number[] = [], normals: number[] = [], uvs: number[] = [], triangles = new Map<number, number[]>();
    for (const { corners, normal, uv, room } of facets) {
      const own = look(room), size = SURFACE_SIZE[surfaces.get(own)!] ?? 1000, list = triangles.get(own) ?? []; triangles.set(own, list);
      corners.forEach((p, i) => { list.push(positions.length / 3); positions.push(...p); normals.push(...normal); uvs.push(uv[i][0] / size, uv[i][1] / size); });
    }
    if (positions.length) parts.push({ id: `part-${parts.length}`, name, role: 'hardware', groups, matrix: place.slice(), positions, normals, uvs, triangles: [...triangles].map(([own, indices]) => ({ material: own, indices })) });
  };
  shell(['Floors'], 'Floor slab', floorSlab(home, rooms), room => material(room < 0 ? 'slab' : `floor-${rooms[room].floor}` as MeshMaterial));
  shell(['Walls'], 'Walls', wallSolid(home, rooms, drawn.filter(isWall)), room => material('wall', rooms[room]));
  for (const { name, lines } of planLines(home, rooms, drawn)) parts.push({ id: `part-${parts.length}`, name, role: 'hardware', groups: ['2D plan'], matrix: new THREE.Matrix4().elements.slice(), positions: lines.flat().flatMap(p => [p.x, 0, p.y]), normals: [], uvs: [], triangles: [], lines: lines.flat().map((_, i) => i) });
  const places = new Map<string, number[]>();
  for (const opening of options.emptyOpenings ? [] : Object.values(home.elements).filter(isOpening)) {
    const wall = home.elements[opening.parentId], model = wall?.kind === 'wall' && openingModel(home, wall, opening, rooms); if (!model) continue;
    const groups = [TOP[opening.kind], nameOf(opening.id, elementLabel(opening))]; places.set(JSON.stringify(groups), model.place);
    for (const { inside, name, material: look, facets } of model.parts) { const own = inside ? [...groups, inside] : groups; shell(own, partName(own, name), facets, () => material(look), model.place); }
  }
  for (const part of drawn) {
    const owner = home.elements[part.elementId]; if (cabinets.has(part.elementId) || isWall(part) || isFloor(part) || (owner && isOpening(owner)) || (options.base && (owner?.kind === 'furniture' || part.elementId.startsWith('kitchen:')))) continue;
    const overhead = part.material === 'ceiling' || part.material === 'lamp';
    if (overhead && !options.ceilings) continue;
    const room = rooms.find(r => part.elementId === `room:${r.key}`), element = home.elements[part.elementId], [, kitchenId, bay] = part.elementId.startsWith('kitchen:') ? part.elementId.split(':') : [];
    const label = 'label' in part && typeof part.label === 'string' ? part.label : materialName(part.material);
    const groups = kitchenId ? ['Kitchens', nameOf(kitchenId, `Kitchen ${(home.kitchens ?? []).findIndex(k => k.id === kitchenId) + 1}`), bay] : room ? ['Ceilings'] : [TOP[element.kind], nameOf(element.id, elementLabel(element))];
    const { geometry, slots, matrix } = solid(part, rooms, material, surfaces);
    add(geometry, slots, groups, room ? `${room.name} ${label.toLowerCase()}` : label, matrix);
  }

  for (const f of options.base ? [] : placedCabinets(home)) {
    const model = buildExportModel(f.cabinet!, catalog, { name: f.tag, textureSizes: options.textureSizes });
    // The cabinet model starts at its left back corner; a placed cabinet turns around its middle.
    const place = new THREE.Matrix4().makeTranslation(f.x, f.elevation, f.y).multiply(new THREE.Matrix4().makeRotationY(-f.rotation * Math.PI / 180)).multiply(new THREE.Matrix4().makeTranslation(-f.width / 2, 0, -f.depth / 2));
    const groups = [TOP.furniture, nameOf(f.id, elementLabel(f))];
    for (const part of model.parts) {
      const triangles = part.triangles.map(t => {
        const { id: _id, ...own } = model.materials[t.material]; void _id;
        // A board without a chosen material has the colour that the home shows.
        return { ...t, material: own.name === 'Board' ? material(part.role === 'door' || part.role === 'plinth' || part.id.endsWith('/face') ? 'cab-front' : part.role === 'back' ? 'cab-back' : 'cab-body') : slot(JSON.stringify(own), () => own) };
      });
      parts.push({ ...part, id: `${f.id}/${part.id}`, name: partName(groups, part.name), groups, triangles, matrix: place.clone().multiply(new THREE.Matrix4().fromArray(part.matrix)).elements.slice() });
    }
  }

  parts.sort((a, b) => ORDER.indexOf(a.groups![0]) - ORDER.indexOf(b.groups![0]));
  // SketchUp works best near its own zero point, so the home starts there.
  const least = [Infinity, 0, Infinity], point = new THREE.Vector3(), matrix = new THREE.Matrix4();
  // The plan may reach further, where the main door opens outward.
  for (const part of parts) { if (!part.triangles.length) continue; matrix.fromArray(part.matrix); for (let i = 0; i < part.positions.length; i += 3) { point.fromArray(part.positions, i).applyMatrix4(matrix); least[0] = Math.min(least[0], point.x); least[2] = Math.min(least[2], point.z); } }
  const origin: [number, number, number] = parts.length ? [least[0], 0, least[2]] : [0, 0, 0];
  for (const matrix of [...parts.map(p => p.matrix), ...places.values()]) { matrix[12] -= origin[0]; matrix[14] -= origin[2]; }
  return { name: options.name, materials, parts, places, origin };
}

/** Real geometry of one drawn part, built closed, with texture places in repeats of the drawn surface. */
function solid(part: Primitive, rooms: Room[], material: (name: MeshMaterial, room?: Room) => number, surfaces: Map<number, Surface>) {
  const matrix = new THREE.Matrix4();
  if (part.type === 'box') return { geometry: new THREE.BoxGeometry(part.size.x, part.size.z, part.size.y), slots: Array(6).fill(material(part.material)) as number[], matrix: matrix.makeRotationY(-part.angle).setPosition(part.center.x, part.center.z, part.center.y) };
  if (part.type === 'cylinder') return { geometry: new THREE.CylinderGeometry(part.radius, part.radius, part.height, 28), slots: Array(3).fill(material(part.material)) as number[], matrix: matrix.setPosition(part.center.x, part.center.z, part.center.y) };
  const { geometry, ranges } = sidedPrism(part), slots: number[] = [], uv = geometry.getAttribute('uv');
  for (const { start, count, room } of ranges) {
    const own = room === null ? material(part.cap ?? part.material) : material(part.material, rooms[room]), size = SURFACE_SIZE[surfaces.get(own)!] ?? 1000;
    geometry.addGroup(start, count, slots.length); slots.push(own);
    for (let i = start; i < start + count; i++) uv.setXY(i, uv.getX(i) / size, uv.getY(i) / size);
  }
  return { geometry, slots, matrix: matrix.setPosition(0, part.z0, 0) };
}
