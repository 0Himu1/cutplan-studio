import { movingBox } from '@/lib/furniture/presentation';
import * as THREE from 'three';
import type { MeshMaterial, Primitive, Prism } from '@/lib/home/mesh-plan';
import { LIGHT_COLOURS, roomLamps, WALL_FINISH_COLOURS } from '@/lib/home/finishes';
import { signedArea } from '@/lib/home/geometry';
import type { WallFinish } from '@/lib/home/model';
import type { Room } from '@/lib/home/rooms';
import { plainTexture, surfaceTexture, type Surface } from './home-textures';

/** Dollhouse palettes: light walls with dark cut tops (light theme), charcoal shell (dark theme). */
export const HOME_PALETTES = {
  light: { background: '#eef0f3', ground: '#e3e6ea', selected: '#4f46e5', materials: {
    wall: '#f7f5f1', 'wall-cap': '#23262f', 'floor-wood': '#d8b27f', 'floor-wood-dark': '#8a6043', 'floor-tile': '#e4e6e9', 'floor-tile-dark': '#767c84', 'floor-stone': '#cbc4b8', 'floor-marble': '#f2f0ec', ceiling: '#fbfaf7', lamp: '#fff6e6', slab: '#d5d3cf',
    door: '#b98b5e', frame: '#fafafa', glass: '#9ccbe0', metal: '#3d4049', column: '#ecebe7', beam: '#dcd9d2', parapet: '#f0eee9',
    fabric: '#8b98a8', cushion: '#a7b3c2', wood: '#c49a6c', 'wood-dark': '#6f4e37', screen: '#16181d', mattress: '#f3f1ec', linen: '#ffffff', leaf: '#4f8a4b', pot: '#b56a46', rug: '#d8c8ad',
    blush:'#dfb5ad',sage:'#92b3a2',strip:'#ffe4a5','cab-body': '#e9e1d3', 'cab-front': '#b88a5e', 'cab-back': '#d9d1c3' } },
  dark: { background: '#11121b', ground: '#171925', selected: '#a5a0ff', materials: {
    wall: '#3a3e50', 'wall-cap': '#0b0c12', 'floor-wood': '#9c7a55', 'floor-wood-dark': '#5f432f', 'floor-tile': '#c9ccd2', 'floor-tile-dark': '#4d525a', 'floor-stone': '#8f897f', 'floor-marble': '#d3d1cd', ceiling: '#4a4e61', lamp: '#fff1da', slab: '#4a4d5c',
    door: '#8a6544', frame: '#d8d9de', glass: '#7fb3cc', metal: '#1c1e25', column: '#4a4e60', beam: '#565a6e', parapet: '#3a3e50',
    fabric: '#5d6878', cushion: '#738094', wood: '#a07a52', 'wood-dark': '#4a3426', screen: '#0b0c10', mattress: '#d9d6cf', linen: '#ecebe8', leaf: '#3f7a3c', pot: '#9a5638', rug: '#8f8068',
    blush:'#d8a8a1',sage:'#769887',strip:'#ffd08e','cab-body': '#b9b0a2', 'cab-front': '#8f6b49', 'cab-back': '#9d9588' } },
} as const;
export type HomePalette = (typeof HOME_PALETTES)[keyof typeof HOME_PALETTES];

/** A door leaf, sash or sliding panel; `pose(p)` moves it from closed (0) to fully open (1). */
export type Mover = { elementId: string; pose: (progress: number) => void };

/** Full daylight makes a surface brighter than its colour, so a chosen wall colour is taken down to look as picked. */
const PAINT_LEVEL = 0.62;

/** What each floor and wall finish is made of, and how much it shines. */
const FLOORS: Partial<Record<MeshMaterial, { surface: Surface; roughness: number }>> = {
  'floor-wood': { surface: 'wood', roughness: 0.6 }, 'floor-wood-dark': { surface: 'wood', roughness: 0.55 }, 'floor-tile': { surface: 'tile', roughness: 0.4 },
  'floor-tile-dark': { surface: 'tile', roughness: 0.4 }, 'floor-stone': { surface: 'stone', roughness: 0.65 }, 'floor-marble': { surface: 'marble', roughness: 0.3 },
};
const WALLS: Record<WallFinish, { surface: Surface; roughness: number }> = { tile: { surface: 'wall-tile', roughness: 0.35 }, wood: { surface: 'wood', roughness: 0.6 }, stone: { surface: 'stone', roughness: 0.7 } };

/**
 * Ceiling lamps light only the room they hang in. Every face carries the lamps of its room, so light never goes through a
 * wall, no shadow maps are needed, and the cost does not grow with the number of rooms.
 */
function lampLight(rooms: Room[], height: number) {
  const at: THREE.Vector3[] = [], colour: THREE.Color[] = [], range = rooms.map(room => {
    const start = at.length;
    if (room.light !== 'off') for (const p of roomLamps(room.inner)) { at.push(new THREE.Vector3(p.x, height - 60, p.y)); colour.push(new THREE.Color(LIGHT_COLOURS[room.light ?? 'neutral'])); }
    return [start, at.length] as const;
  });
  const uniforms = { uLampAt: { value: at }, uLampColour: { value: colour } };
  const apply = (material: THREE.Material) => {
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aLamps;\nflat varying ivec2 vLamps;\nvarying vec3 vLampPoint;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvLamps = ivec2(aLamps + 0.5);\nvLampPoint = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec3 uLampAt[${at.length}];\nuniform vec3 uLampColour[${at.length}];\nflat varying ivec2 vLamps;\nvarying vec3 vLampPoint;`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          vec3 lampNormal = inverseTransformDirection(normal, viewMatrix);
          for (int i = vLamps.x; i < vLamps.y; i++) {
            vec3 toLamp = uLampAt[i] - vLampPoint; float away = length(toLamp);
            float direct = max(0.0, dot(lampNormal, toLamp / away)) / (1.0 + away * away / 5.0e6);
            float bounced = 0.3 / (1.0 + away * away / 1.2e7);
            reflectedLight.directDiffuse += diffuseColor.rgb * uLampColour[i] * (direct * 0.85 + bounced);
          }`);
    };
    material.customProgramCacheKey = () => `lamps-${at.length}`;
  };
  const mark = (geometry: THREE.BufferGeometry, room: number | undefined, count = geometry.getAttribute('position').count, start = 0) => {
    let lamps = geometry.getAttribute('aLamps') as THREE.BufferAttribute | undefined;
    if (!lamps) { lamps = new THREE.BufferAttribute(new Float32Array(geometry.getAttribute('position').count * 2), 2); geometry.setAttribute('aLamps', lamps); }
    const [from, to] = range[room ?? -1] ?? [0, 0];
    for (let i = start; i < start + count; i++) lamps.setXY(i, from, to);
  };
  return at.length ? { apply, mark } : null;
}

/** A solid whose sides can differ. Sizes in the texture coordinates are mm, so tiles and boards show at real size. */
function sidedPrism({ polygon, z0, z1, sides = [] }: Prism) {
  const points = signedArea(polygon) >= 0 ? polygon : [...polygon].reverse(), n = points.length;
  // Side i of a reversed outline is side n-2-i of the given one.
  const rooms = points.map((_, i) => points === polygon ? sides[i] : sides[(2 * n - 2 - i) % n]);
  const position: number[] = [], normal: number[] = [], uv: number[] = [], top = z1 - z0, ranges: { start: number; count: number; room: number | null }[] = [];
  const contour = points.map(p => new THREE.Vector2(p.x, p.y));
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(contour, [])) for (const [h, order] of [[top, [a, c, b]], [0, [a, b, c]]] as const) for (const i of order) {
    position.push(points[i].x, h, points[i].y); normal.push(0, h ? 1 : -1, 0); uv.push(points[i].x, points[i].y);
  }
  ranges.push({ start: 0, count: position.length / 3, room: null });
  points.forEach((a, i) => {
    const b = points[(i + 1) % n], length = Math.hypot(b.x - a.x, b.y - a.y) || 1, dx = (b.x - a.x) / length, dy = (b.y - a.y) / length;
    ranges.push({ start: position.length / 3, count: 6, room: rooms[i] ?? -1 });
    for (const [p, h] of [[a, 0], [a, top], [b, top], [a, 0], [b, top], [b, 0]] as const) { position.push(p.x, h, p.y); normal.push(dy, 0, -dx); uv.push(p.x * dx + p.y * dy, h + z0); }
  });
  const geometry = new THREE.BufferGeometry();
  for (const [name, values, size] of [['position', position, 3], ['normal', normal, 3], ['uv', uv, 2]] as const) geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
  return { geometry, ranges };
}

/** Build meshes for primitives. Plan (x, y) → world (x, z); height → world y. */
export function buildHomeGroup(primitives: Primitive[], palette: HomePalette, selectedId: string | null, rooms: Room[] = [], lampHeight: number | null = null): { group: THREE.Group; movers: Mover[] } {
  const group = new THREE.Group(), movers: Mover[] = [];
  const cache = new Map<string, THREE.Material>(), lamps = lampHeight === null ? null : lampLight(rooms, lampHeight);
  const material = (name: MeshMaterial, selected: boolean, room?: Room) => {
    const paint = room && (room.wall || room.wallFinish) ? room : null, finish = paint?.wallFinish ? WALLS[paint.wallFinish] : FLOORS[name];
    const color = paint ? paint.wall ?? WALL_FINISH_COLOURS[paint.wallFinish!] : palette.materials[name], key = `${name}:${selected}:${paint ? `${color}:${paint.wallFinish}` : ''}`;
    let found = cache.get(key);
    if (!found) {
      const glass = name === 'glass';
      found = new THREE.MeshStandardMaterial({
        color, 
        // Plain parts get a white texture: the graphics card then prepares one program for all parts, which opens faster.
        map: finish ? surfaceTexture(finish.surface) : plainTexture(), roughness: finish ? finish.roughness : name === 'metal' ? 0.35 : glass ? 0.05 : 0.85, metalness: name === 'metal' ? 0.6 : 0,
        transparent: glass, opacity: glass ? 0.38 : 1, depthWrite: !glass,
        // Solid parts replace what is behind them. Saying so lets them share one graphics program with the glass.
        blending: glass ? THREE.NormalBlending : THREE.NoBlending,
        emissive: selected ? new THREE.Color(palette.selected) : new THREE.Color(0), emissiveIntensity: selected ? 0.45 : 0,
        // A beam often shares a face with the wall or column under it; this keeps the two from flickering.
        ...(name === 'beam' ? { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 } : {}),
        ...(name === 'lamp' ? { emissive: new THREE.Color('#fff0d8'), emissiveIntensity: lamps ? 1.2 : 0 } : {}),
        ...(name==='strip'?{emissive:new THREE.Color('#ffc368'),emissiveIntensity:1.4}:{}),
      });
      if (paint) (found as THREE.MeshStandardMaterial).color.multiplyScalar(PAINT_LEVEL);
      lamps?.apply(found);
      cache.set(key, found);
    }
    return found;
  };

  for (const primitive of primitives) {
    const selected = primitive.elementId === selectedId;
    let mesh: THREE.Mesh;
    if (primitive.type === 'prism' && primitive.sides) {
      const { geometry, ranges } = sidedPrism(primitive), materials: THREE.Material[] = [];
      for (const { start, count, room } of ranges) {
        const own = room === null ? material(primitive.cap ?? primitive.material, selected) : material(primitive.material, selected, rooms[room]);
        if (!materials.includes(own)) materials.push(own);
        const index = materials.indexOf(own), last = geometry.groups.at(-1);
        if (last?.materialIndex === index) last.count += count; else geometry.addGroup(start, count, index);
        lamps?.mark(geometry, room ?? undefined, count, start);
      }
      mesh = new THREE.Mesh(geometry, materials);
      mesh.position.y = primitive.z0;
    } else if (primitive.type === 'prism') {
      const shape = new THREE.Shape(primitive.polygon.map(p => new THREE.Vector2(p.x, -p.y)));
      const geometry = new THREE.ExtrudeGeometry(shape, { depth: primitive.z1 - primitive.z0, bevelEnabled: false });
      geometry.rotateX(-Math.PI / 2);
      // ExtrudeGeometry groups: 0 = caps, 1 = sides.
      mesh = new THREE.Mesh(geometry, [material(primitive.cap ?? primitive.material, selected), material(primitive.material, selected)]);
      mesh.position.y = primitive.z0;
    } else if (primitive.type === 'box') {
      mesh = new THREE.Mesh(new THREE.BoxGeometry(primitive.size.x, primitive.size.z, primitive.size.y), material(primitive.material, selected));
      mesh.position.set(primitive.center.x, primitive.center.z, primitive.center.y);
      mesh.rotation.y = -primitive.angle;
    } else {
      mesh = new THREE.Mesh(new THREE.CylinderGeometry(primitive.radius, primitive.radius, primitive.height, 28), material(primitive.material, selected));
      mesh.position.set(primitive.center.x, primitive.center.z, primitive.center.y);
    }
    if (lamps && !(primitive.type === 'prism' && primitive.sides)) lamps.mark(mesh.geometry, primitive.room);
    mesh.castShadow = primitive.material !== 'lamp' && primitive.material !== 'glass' && !primitive.material.startsWith('floor');
    mesh.receiveShadow = true;
    mesh.userData.elementId = primitive.elementId;
    const motion = primitive.type === 'box' ? primitive.motion : undefined;
    if (!motion) { group.add(mesh); continue; }
    if(primitive.type==='box'&&primitive.elementId.startsWith('kitchen:')){
      group.add(mesh);
      movers.push({elementId:primitive.elementId,pose:progress=>{
        const pose=movingBox(primitive,progress);
        mesh.position.set(pose.x,primitive.center.z,pose.y);
        mesh.rotation.y=-pose.angle;
      }});
      continue;
    }
    // Wrap the closed part in a holder so the animation only touches the holder's transform.
    const holder = new THREE.Group();
    if (motion.kind === 'swing') {
      holder.position.set(motion.pivot.x, 0, motion.pivot.y);
      mesh.position.x -= motion.pivot.x;
      mesh.position.z -= motion.pivot.y;
      // Plan angles grow from +x towards +y (world +z), which is a negative rotation about world y.
      movers.push({ elementId: primitive.elementId, pose: progress => { holder.rotation.y = -motion.angle * progress; } });
    } else movers.push({ elementId: primitive.elementId, pose: progress => { holder.position.set(motion.offset.x * progress, 0, motion.offset.y * progress); } });
    holder.add(mesh);
    group.add(holder);
  }
  return { group, movers };
}

export function disposeObject(object: THREE.Object3D) {
  object.traverse(child => {
    if (!(child instanceof THREE.Mesh)) return;
    child.geometry.dispose();
    for (const material of Array.isArray(child.material) ? child.material : [child.material]) material.dispose();
  });
}
