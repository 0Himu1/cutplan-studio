import { movingBox } from '@/lib/furniture/presentation';
import * as THREE from 'three';
import type { MeshMaterial, Primitive } from '@/lib/home/mesh-plan';

/** Dollhouse palettes: light walls with dark cut tops (light theme), charcoal shell (dark theme). */
export const HOME_PALETTES = {
  light: { background: '#eef0f3', ground: '#e3e6ea', selected: '#4f46e5', materials: {
    wall: '#f7f5f1', 'wall-cap': '#23262f', 'floor-wood': '#d8b27f', 'floor-tile': '#e4e6e9', 'floor-stone': '#cbc4b8', slab: '#d5d3cf',
    door: '#b98b5e', frame: '#fafafa', glass: '#9ccbe0', metal: '#3d4049', column: '#ecebe7', beam: '#dcd9d2', parapet: '#f0eee9',
    fabric: '#8b98a8', cushion: '#a7b3c2', wood: '#c49a6c', 'wood-dark': '#6f4e37', screen: '#16181d', mattress: '#f3f1ec', linen: '#ffffff', leaf: '#4f8a4b', pot: '#b56a46', rug: '#d8c8ad',
    blush:'#dfb5ad',sage:'#92b3a2',strip:'#ffe4a5','cab-body': '#e9e1d3', 'cab-front': '#b88a5e', 'cab-back': '#d9d1c3' } },
  dark: { background: '#11121b', ground: '#171925', selected: '#a5a0ff', materials: {
    wall: '#3a3e50', 'wall-cap': '#0b0c12', 'floor-wood': '#9c7a55', 'floor-tile': '#c9ccd2', 'floor-stone': '#8f897f', slab: '#4a4d5c',
    door: '#8a6544', frame: '#d8d9de', glass: '#7fb3cc', metal: '#1c1e25', column: '#4a4e60', beam: '#565a6e', parapet: '#3a3e50',
    fabric: '#5d6878', cushion: '#738094', wood: '#a07a52', 'wood-dark': '#4a3426', screen: '#0b0c10', mattress: '#d9d6cf', linen: '#ecebe8', leaf: '#3f7a3c', pot: '#9a5638', rug: '#8f8068',
    blush:'#d8a8a1',sage:'#769887',strip:'#ffd08e','cab-body': '#b9b0a2', 'cab-front': '#8f6b49', 'cab-back': '#9d9588' } },
} as const;
export type HomePalette = (typeof HOME_PALETTES)[keyof typeof HOME_PALETTES];

/** A door leaf, sash or sliding panel; `pose(p)` moves it from closed (0) to fully open (1). */
export type Mover = { elementId: string; pose: (progress: number) => void };

/** Build meshes for primitives. Plan (x, y) → world (x, z); height → world y. */
export function buildHomeGroup(primitives: Primitive[], palette: HomePalette, selectedId: string | null): { group: THREE.Group; movers: Mover[] } {
  const group = new THREE.Group(), movers: Mover[] = [];
  const cache = new Map<string, THREE.Material>();
  const material = (name: MeshMaterial, selected: boolean) => {
    const key = `${name}:${selected}`;
    let found = cache.get(key);
    if (!found) {
      const glass = name === 'glass';
      found = new THREE.MeshStandardMaterial({
        color: palette.materials[name], roughness: name === 'metal' ? 0.35 : glass ? 0.05 : 0.85, metalness: name === 'metal' ? 0.6 : 0,
        transparent: glass, opacity: glass ? 0.38 : 1, depthWrite: !glass,
        emissive: selected ? new THREE.Color(palette.selected) : new THREE.Color(0), emissiveIntensity: selected ? 0.45 : 0,
        // A beam often shares a face with the wall or column under it; this keeps the two from flickering.
        ...(name === 'beam' ? { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 } : {}),
        ...(name==='strip'?{emissive:new THREE.Color('#ffc368'),emissiveIntensity:1.4}:{}),
      });
      cache.set(key, found);
    }
    return found;
  };

  for (const primitive of primitives) {
    const selected = primitive.elementId === selectedId;
    let mesh: THREE.Mesh;
    if (primitive.type === 'prism') {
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
    mesh.castShadow = primitive.material !== 'glass' && !primitive.material.startsWith('floor');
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
