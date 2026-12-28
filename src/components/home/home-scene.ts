import { movingBox } from '@/lib/furniture/presentation';
import * as THREE from 'three';
import type { MeshMaterial, Primitive } from '@/lib/home/mesh-plan';
import { LIGHT_COLOURS, roomLamps, WALL_FINISH_COLOURS } from '@/lib/home/finishes';
import { FLOORS, WALLS, type HomePalette } from '@/lib/home/looks';
import { sidedPrism } from '@/lib/home/prism-geometry';
import type { Room } from '@/lib/home/rooms';
import { plainTexture, surfaceTexture } from './home-textures';

/** A door leaf, sash or sliding panel; `pose(p)` moves it from closed (0) to fully open (1). */
export type Mover = { elementId: string; pose: (progress: number) => void };

/** Full daylight makes a surface brighter than its colour, so a chosen wall colour is taken down to look as picked. */
const PAINT_LEVEL = 0.62;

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
