'use client';

import { useEffect, useImperativeHandle, useMemo, useRef, useState, type RefObject } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { useTheme } from 'next-themes';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from 'lucide-react';
import { homeBounds } from '@/lib/home/geometry';
import { meshPlan } from '@/lib/home/mesh-plan';
import type { HomeData, SavedView, Vec } from '@/lib/home/model';
import type { Room } from '@/lib/home/rooms';
import { BODY_RADIUS, EYE_HEIGHT, obstacles, resolveMove } from '@/lib/home/walk';
import { buildHomeGroup, disposeObject, type Mover } from './home-scene';
import { HOME_PALETTES } from '@/lib/home/looks';
import { advancePresentation } from '@/lib/furniture/presentation';
import { applyStudioLighting } from '@/components/three/studio-lighting';
import type { ViewCommand } from './home-plan';
import { plainTexture } from './home-textures';

const CUT_HEIGHT = 1200;
const WALK_SPEED = 1400; // mm/s
const PICTURE_WIDTH = 2560;

type Spot = Pick<SavedView, 'mode' | 'at' | 'to'>;
/** What the editor can ask of the open 3D view. */
export type ViewportHandle = { camera: () => Spot; picture: () => Promise<Blob | null> };

type Props = {
  inspection?: {bay:string;progress:number;drawer:number};
  home: HomeData; rooms: Room[]; mode: 'orbit' | 'walk'; cutaway: boolean; bright: boolean; openAll: boolean;
  selectedId: string | null; walkStart: Vec | null; viewCommand: ViewCommand;
  onSelect: (id: string | null) => void; onUnavailable: () => void;
  ceiling?: boolean; lights?: boolean; handle?: RefObject<ViewportHandle | null>;
  /** A saved camera to go to; a new serial goes there again. */
  goTo?: { view: Spot; serial: number } | null;
};

/** 3D dollhouse (orbit) and first-person walk view of the home. */
export function HomeViewport({ inspection, home, rooms, mode, cutaway, bright, openAll, selectedId, walkStart, viewCommand, onSelect, onUnavailable, ceiling = false, lights = false, handle, goTo = null }: Props) {
  const manual=useRef(inspection);
  useEffect(()=>{manual.current=inspection;},[inspection]);
  const drawer=inspection?.drawer;
  const host = useRef<HTMLDivElement>(null);
  const { resolvedTheme } = useTheme();
  const palette = HOME_PALETTES[resolvedTheme === 'light' ? 'light' : 'dark'];
  const [failed, setFailed] = useState(false);
  const runtime = useRef<{
    renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera; controls: OrbitControls;
    sun: THREE.DirectionalLight; hemi: THREE.HemisphereLight; ground: THREE.Mesh; content: THREE.Group | null;
    keys: Set<string>; look: { yaw: number; pitch: number }; mode: 'orbit' | 'walk'; solids: ReturnType<typeof obstacles>;
    movers: Mover[]; progress: Map<string, number>; overrides: Map<string, boolean>; openAll: boolean; framed: string; shown: number;
  } | null>(null);
  const onSelectRef = useRef(onSelect), onUnavailableRef = useRef(onUnavailable);
  useEffect(() => { onSelectRef.current = onSelect; onUnavailableRef.current = onUnavailable; }, [onSelect, onUnavailable]);

  const primitives = useMemo(() => meshPlan(home, rooms, { drawer, cut: mode === 'orbit' && cutaway ? CUT_HEIGHT : undefined, ceiling: mode === 'walk' && ceiling, lit: lights }), [home, rooms, mode, cutaway, drawer, ceiling, lights]);
  const bounds = useMemo(() => homeBounds(home), [home]);

  // Renderer, camera, controls and the animation loop live for the component's lifetime.
  useEffect(() => {
    const element = host.current;
    if (!element || failed) return;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false }); }
    catch { window.setTimeout(() => { setFailed(true); onUnavailableRef.current(); }); return; }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // Shadows are drawn again only when something moves or changes, not in every frame.
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    element.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const disposeLighting = applyStudioLighting(renderer, scene, 0.5);
    const camera = new THREE.PerspectiveCamera(40, 1, 10, 400_000);
    camera.position.set(9000, 11000, 14000);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.maxPolarAngle = Math.PI / 2 - 0.05;
    controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    const hemi = new THREE.HemisphereLight(0xffffff, 0x8a8f99, 1.6);
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0005;
    scene.add(hemi, sun, sun.target, new THREE.AmbientLight(0xffffff, 0.25));
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ roughness: 1, map: plainTexture(), blending: THREE.NoBlending }));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);
    const state = { renderer, scene, camera, controls, sun, hemi, ground, content: null as THREE.Group | null, keys: new Set<string>(), look: { yaw: 0, pitch: 0 }, mode: 'orbit' as 'orbit' | 'walk', solids: [] as ReturnType<typeof obstacles>, movers: [] as Mover[], progress: new Map<string, number>(), overrides: new Map<string, boolean>(), openAll: false, framed: '', shown: -1 };
    runtime.current = state;

    const resize = () => {
      const { width, height } = element.getBoundingClientRect();
      renderer.setSize(Math.max(1, width), Math.max(1, height), false);
      camera.aspect = Math.max(1, width) / Math.max(1, height);
      camera.updateProjectionMatrix();
      // A new size clears the canvas, so draw at once instead of showing an empty frame.
      renderer.render(scene, camera);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    resize();

    renderer.domElement.addEventListener('webglcontextlost', () => { setFailed(true); onUnavailableRef.current(); });

    // Picking (orbit) and drag-to-look (walk).
    let down: { x: number; y: number; yaw: number; pitch: number } | null = null;
    const pointerDown = (event: PointerEvent) => { down = { x: event.clientX, y: event.clientY, yaw: state.look.yaw, pitch: state.look.pitch }; if (state.mode === 'walk') renderer.domElement.setPointerCapture(event.pointerId); };
    const pointerMove = (event: PointerEvent) => {
      if (state.mode !== 'walk' || !down || !(event.buttons & 1)) return;
      state.look.yaw = down.yaw - (event.clientX - down.x) * 0.004;
      state.look.pitch = Math.max(-1.2, Math.min(1.2, down.pitch - (event.clientY - down.y) * 0.004));
    };
    const pick = (event: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1), camera);
      // Recursive: door leaves and sashes sit inside animation holders.
      return state.content ? ray.intersectObjects(state.content.children, true)[0]?.object.userData.elementId as string | undefined : undefined;
    };
    /** Open or close one door/window, independently of the global toggle. */
    const toggleOpening = (id: string | undefined) => {
      if (!id || !state.movers.some(mover => mover.elementId === id)) return false;
      state.overrides.set(id, !(state.overrides.get(id) ?? state.openAll));
      return true;
    };
    const pointerUp = (event: PointerEvent) => {
      const start = down;
      down = null;
      if (!start || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 5 || event.button !== 0) return;
      const id = pick(event);
      if (state.mode === 'walk') { toggleOpening(id); return; }
      onSelectRef.current(id ?? null);
    };
    const doubleClick = (event: MouseEvent) => { if (state.mode === 'orbit') toggleOpening(pick(event)); };
    renderer.domElement.addEventListener('pointerdown', pointerDown);
    renderer.domElement.addEventListener('pointermove', pointerMove);
    renderer.domElement.addEventListener('pointerup', pointerUp);
    renderer.domElement.addEventListener('dblclick', doubleClick);
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    const keyDown = (event: KeyboardEvent) => {
      if (state.mode !== 'walk' || (event.target as HTMLElement)?.closest?.('input,select,textarea')) return;
      const key = event.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(key)) { state.keys.add(key); if (key.startsWith('arrow')) event.preventDefault(); }
    };
    const keyUp = (event: KeyboardEvent) => state.keys.delete(event.key.toLowerCase());
    const blur = () => state.keys.clear();
    window.addEventListener('keydown', keyDown);
    window.addEventListener('keyup', keyUp);
    window.addEventListener('blur', blur);

    const clock = new THREE.Clock();
    renderer.setAnimationLoop(() => {
      const dt = Math.min(0.05, clock.getDelta());
      if (state.mode === 'walk') {
        const k = state.keys, forward = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0);
        const strafe = (k.has('d') ? 1 : 0) - (k.has('a') ? 1 : 0), turn = (k.has('arrowleft') ? 1 : 0) - (k.has('arrowright') ? 1 : 0);
        state.look.yaw += turn * dt * 1.6;
        if (forward || strafe) {
          const speed = WALK_SPEED * (k.has('shift') ? 2 : 1) * dt, yaw = state.look.yaw;
          // Camera looks along -z at yaw 0; plan y maps to world z.
          const dx = (-Math.sin(yaw) * forward + Math.cos(yaw) * strafe) * speed, dz = (-Math.cos(yaw) * forward - Math.sin(yaw) * strafe) * speed;
          const next = resolveMove({ x: camera.position.x, y: camera.position.z }, { x: dx, y: dz }, state.solids, BODY_RADIUS);
          camera.position.x = next.x; camera.position.z = next.y;
        }
        camera.position.y = EYE_HEIGHT;
        camera.rotation.set(state.look.pitch, state.look.yaw, 0, 'YXZ');
      } else controls.update();
      // Ease every door/window towards its target; reduced motion snaps straight there.
      let open = 0;
      for (const id of new Set(state.movers.map(mover => mover.elementId))) {
        const target = (state.overrides.get(id) ?? state.openAll) ? 1 : 0, current = state.progress.get(id) ?? target;
        const next = manual.current&&id.startsWith('kitchen:')?(manual.current.bay===id?manual.current.progress:0):advancePresentation(current, target, dt * 0.6, reducedMotion.matches);
        if (next !== state.progress.get(id)) renderer.shadowMap.needsUpdate = true;
        state.progress.set(id, next);
        if (next > 0.5) open++;
      }
      for (const mover of state.movers) mover.pose(state.progress.get(mover.elementId) ?? 0);
      if (element.dataset.openCount !== String(open)) element.dataset.openCount = String(open);
      renderer.render(scene, camera);
    });

    return () => {
      renderer.setAnimationLoop(null);
      observer.disconnect();
      renderer.domElement.removeEventListener('pointerdown', pointerDown);
      renderer.domElement.removeEventListener('pointermove', pointerMove);
      renderer.domElement.removeEventListener('pointerup', pointerUp);
      renderer.domElement.removeEventListener('dblclick', doubleClick);
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
      window.removeEventListener('blur', blur);
      controls.dispose();
      disposeObject(scene);
      disposeLighting();
      renderer.dispose();
      renderer.domElement.remove();
      runtime.current = null;
    };
  }, [failed]);

  // Rebuild the model whenever the plan, theme or selection changes.
  useEffect(() => {
    const state = runtime.current;
    if (!state) return;
    if (state.content) { state.scene.remove(state.content); disposeObject(state.content); }
    const built = buildHomeGroup(primitives, palette, selectedId, rooms, lights ? home.level.height : null);
    state.content = built.group;
    state.movers = built.movers;
    // Keep progress for existing openings so rebuilds do not restart animations; pose immediately.
    for (const mover of built.movers) mover.pose(state.progress.get(mover.elementId) ?? ((state.overrides.get(mover.elementId) ?? state.openAll) ? 1 : 0));
    state.scene.add(state.content);
    state.scene.background = new THREE.Color(palette.background);
    (state.ground.material as THREE.MeshStandardMaterial).color.set(palette.ground);
    // Lamps are seen best when the daylight is lower.
    const day = lights ? 0.45 : 1;
    state.hemi.intensity = (bright ? 1.3 : 0.8) * day;
    state.sun.intensity = (bright ? 2.4 : 1.4) * day;
    state.solids = obstacles(home);
    const span = bounds ? Math.max(bounds.max.x - bounds.min.x, bounds.max.y - bounds.min.y, 6000) : 12_000;
    const cx = bounds ? (bounds.min.x + bounds.max.x) / 2 : 5000, cz = bounds ? (bounds.min.y + bounds.max.y) / 2 : 4000;
    state.ground.scale.set(span * 6, span * 6, 1);
    state.ground.position.set(cx, -Math.max(20, home.level.slabThickness), cz);
    state.sun.position.set(cx - span * 0.6, span * 1.4, cz + span * 0.8);
    state.sun.target.position.set(cx, 0, cz);
    Object.assign(state.sun.shadow.camera, { left: -span, right: span, top: span, bottom: -span, near: 100, far: span * 5 });
    state.sun.shadow.camera.updateProjectionMatrix();
    state.renderer.shadowMap.needsUpdate = true;
  }, [primitives, palette, selectedId, home, rooms, bounds, bright, lights]);

  // The rail toggle opens or closes everything and clears per-opening choices.
  useEffect(() => {
    const state = runtime.current;
    if (!state) return;
    state.openAll = openAll;
    state.overrides.clear();
  }, [openAll, failed]);

  // Camera framing: on mode change and on Fit / zoom commands.
  const lastCommand = useRef(-1);
  useEffect(() => {
    const state = runtime.current;
    if (!state) return;
    // A new colour or a saved view must not move the camera; only a new size, view mode or command does.
    const framed = JSON.stringify([mode, viewCommand.serial, walkStart, bounds, goTo?.serial]);
    if (state.framed === framed && !manual.current) return;
    const command = lastCommand.current !== viewCommand.serial ? viewCommand.kind : 'fit', saved = goTo && state.shown !== goTo.serial && goTo.view.mode === mode ? goTo : null;
    state.framed = framed;
    lastCommand.current = viewCommand.serial;
    state.mode = mode;
    state.keys.clear();
    state.controls.enabled = mode === 'orbit';
    const span = bounds ? Math.max(bounds.max.x - bounds.min.x, bounds.max.y - bounds.min.y, 6000) : 12_000;
    const center = new THREE.Vector3(bounds ? (bounds.min.x + bounds.max.x) / 2 : 5000, 0, bounds ? (bounds.min.y + bounds.max.y) / 2 : 4000);
    if (mode === 'walk') {
      const start = walkStart ?? { x: center.x, y: center.z };
      state.camera.position.set(start.x, EYE_HEIGHT, start.y);
      state.look = { yaw: Math.PI / 4, pitch: -0.05 };
      if (saved) {
        const [x, height, z] = saved.view.at, [tx, th, tz] = saved.view.to;
        state.camera.position.set(x, height, z);
        state.look = { yaw: Math.atan2(x - tx, z - tz), pitch: Math.max(-1.2, Math.min(1.2, Math.atan2(th - height, Math.hypot(tx - x, tz - z)))) };
        state.shown = saved.serial;
      }
      state.camera.fov = 70;
      state.camera.updateProjectionMatrix();
      return;
    }
    state.camera.fov = 40;
    state.camera.updateProjectionMatrix();
    if (saved) {
      // Stop any glide left from the last drag, so that the camera lands exactly on the saved place.
      state.controls.enableDamping = false; state.controls.update(); state.controls.enableDamping = true;
      state.camera.position.set(...saved.view.at);
      state.controls.target.set(...saved.view.to);
      state.shown = saved.serial;
    } else if (command === 'fit') {
      const kitchen = manual.current && home.kitchens?.at(-1);
      if (kitchen && bounds) {
        // Look into the aisle. Fit all eight corners to the perspective frustum,
        // including narrow screens and the front end of a long return.
        const yaw = kitchen.angle * Math.PI / 180 + [0, -0.33, 0.68, Math.PI / 2 + 0.07][kitchen.runs.length];
        const eye = new THREE.Vector3(-Math.sin(yaw), 0.32, Math.cos(yaw)).normalize();
        const right = new THREE.Vector3(Math.cos(yaw), 0, Math.sin(yaw));
        const up = eye.clone().cross(right);
        const halfHeight = (kitchen.height + kitchen.gap + kitchen.middleH + kitchen.loftH) / 2;
        center.y = halfHeight;
        const slope = Math.tan(state.camera.fov * Math.PI / 360) / 1.08;
        let distance = 0;
        for (const x of [bounds.min.x, bounds.max.x]) for (const z of [bounds.min.y, bounds.max.y]) {
          for (const y of [-halfHeight, halfHeight]) {
            const delta = new THREE.Vector3(x - center.x, y, z - center.z);
            const projected = Math.max(Math.abs(delta.dot(up)), Math.abs(delta.dot(right)) / state.camera.aspect);
            distance = Math.max(distance, delta.dot(eye) + projected / slope);
          }
        }
        state.camera.position.copy(center).addScaledVector(eye, distance);
      } else state.camera.position.set(center.x + span * 0.75, span * 1.05, center.z + span * 1.05);
      state.controls.target.copy(center);
    } else {
      const offset = state.camera.position.clone().sub(state.controls.target).multiplyScalar(command === 'in' ? 0.8 : 1.25);
      state.camera.position.copy(state.controls.target).add(offset);
    }
    state.controls.update();
  }, [mode, viewCommand, walkStart, bounds, home, goTo]);

  useImperativeHandle(handle, () => ({
      camera: () => {
        const { camera, controls, mode: now } = runtime.current!, ahead = camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(1000).add(camera.position);
        const spot = (v: THREE.Vector3) => v.toArray().map(n => Math.round(n * 10) / 10) as [number, number, number];
        return { mode: now, at: spot(camera.position), to: spot(now === 'walk' ? ahead : controls.target) };
      },
      picture: () => new Promise(done => {
        const { renderer, scene, camera } = runtime.current!, size = renderer.getSize(new THREE.Vector2()), ratio = renderer.getPixelRatio();
        const limit = renderer.capabilities.maxTextureSize / Math.max(size.x, size.y);
        renderer.setPixelRatio(Math.min(limit, Math.max(ratio, PICTURE_WIDTH / size.x))); renderer.setSize(size.x, size.y, false);
        renderer.render(scene, camera);
        // The canvas is copied now, before the next frame clears it.
        renderer.domElement.toBlob(done, 'image/png');
        renderer.setPixelRatio(ratio); renderer.setSize(size.x, size.y, false); renderer.render(scene, camera);
      }),
  }), []);

  const press = (key: string, on: boolean) => { const keys = runtime.current?.keys; if (keys) { if (on) keys.add(key); else keys.delete(key); } };
  const pad = (key: string, label: string, Icon: typeof ArrowUp) => <button type="button" aria-label={label} onPointerDown={() => press(key, true)} onPointerUp={() => press(key, false)} onPointerLeave={() => press(key, false)} onPointerCancel={() => press(key, false)}><Icon size={18} aria-hidden="true" /></button>;

  if (failed) return <p className="cad-center" role="status">3D is unavailable on this device. The measured plan remains available.</p>;
  return <>
    <div ref={host} className="home-webgl" data-mode={mode} aria-label={mode === 'walk' ? 'Walk-through view. Drag to look around; use W A S D or the arrow keys to move.' : '3D view. Drag to orbit, right-drag to pan, scroll to zoom. Click an element to select it.'} role="img" />
    {mode === 'walk' && <div className="home-walk-pad" role="group" aria-label="Walk controls">
      <span />{pad('arrowup', 'Walk forward', ArrowUp)}<span />
      {pad('arrowleft', 'Turn left', ArrowLeft)}{pad('arrowdown', 'Walk back', ArrowDown)}{pad('arrowright', 'Turn right', ArrowRight)}
    </div>}
  </>;
}
