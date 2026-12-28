import * as THREE from 'three';

/** Drawn surfaces, close to white, so that the finish colour can tint them. No picture files are loaded. */
export type Surface = 'wood' | 'tile' | 'wall-tile' | 'stone' | 'marble';

const PIXELS = 512;
/** Real size of one drawing, in mm. */
const SIZE: Record<Surface, number> = { wood: 1200, tile: 1200, 'wall-tile': 600, stone: 1200, marble: 1600 };

/** The same numbers every time, so a plan looks the same after each reload. */
function numbers(seed: number) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }
const grey = (value: number, alpha = 1) => `rgba(${Math.round(value)},${Math.round(value)},${Math.round(value)},${alpha})`;

function wood(c: CanvasRenderingContext2D, next: () => number) {
  const rows = 8, height = PIXELS / rows;
  for (let row = 0; row < rows; row++) {
    const joint = Math.round(next() * PIXELS), shades = [225 + next() * 30, 225 + next() * 30], y = row * height;
    for (let x = 0; x < PIXELS; x++) { c.fillStyle = grey(shades[x < joint ? 0 : 1]); c.fillRect(x, y, 1, height); }
    for (let line = 0; line < 9; line++) { c.fillStyle = grey(120, 0.06 + next() * 0.09); c.fillRect(0, y + next() * height, PIXELS, 1 + next()); }
    c.fillStyle = grey(70, 0.55); c.fillRect(0, y, PIXELS, 1.5); c.fillRect(joint, y, 1.5, height); c.fillRect(0, y, 1.5, height);
  }
}

function clouds(c: CanvasRenderingContext2D, next: () => number, count: number, dark: number, alpha: number) {
  for (let i = 0; i < count; i++) {
    const x = next() * PIXELS, y = next() * PIXELS, r = 6 + next() * 60;
    // Drawn again on the other side, so the pattern has no seam.
    for (const dx of [-PIXELS, 0, PIXELS]) for (const dy of [-PIXELS, 0, PIXELS]) {
      if (x + dx + r < 0 || x + dx - r > PIXELS || y + dy + r < 0 || y + dy - r > PIXELS) continue;
      const g = c.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r); g.addColorStop(0, grey(dark, alpha)); g.addColorStop(1, grey(dark, 0)); c.fillStyle = g; c.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r);
    }
  }
}

function joints(c: CanvasRenderingContext2D, cells: number, width: number, shade: number) {
  c.fillStyle = grey(shade);
  for (let i = 0; i < cells; i++) { const at = i * PIXELS / cells; c.fillRect(at, 0, width, PIXELS); c.fillRect(0, at, PIXELS, width); }
}

function veins(c: CanvasRenderingContext2D, next: () => number) {
  for (let i = 0; i < 9; i++) {
    let x = next() * PIXELS, y = 0; const lean = next() * 6 - 1; c.strokeStyle = grey(110, 0.1 + next() * 0.22); c.lineWidth = 0.6 + next() * 1.8; c.beginPath(); c.moveTo(x, y);
    while (y < PIXELS) { x += lean + (next() - 0.5) * 26; y += 10 + next() * 16; c.lineTo(x, y); }
    c.stroke();
  }
}

const made = new Map<Surface, THREE.Texture>();

export function surfaceTexture(surface: Surface): THREE.Texture | null {
  const ready = made.get(surface);
  if (ready) return ready;
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = PIXELS;
  const c = canvas.getContext('2d');
  if (!c) return null;
  const next = numbers(surface.length * 7919);
  c.fillStyle = '#fff'; c.fillRect(0, 0, PIXELS, PIXELS);
  if (surface === 'wood') wood(c, next);
  else if (surface === 'stone') { clouds(c, next, 160, 150, 0.05); joints(c, 2, 2, 165); }
  else if (surface === 'marble') { clouds(c, next, 30, 150, 0.12); veins(c, next); joints(c, 2, 1.5, 185); }
  else { clouds(c, next, 14, 190, 0.1); joints(c, 2, 2.5, surface === 'tile' ? 165 : 185); }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace; texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.repeat.setScalar(1 / SIZE[surface]); texture.anisotropy = 4;
  made.set(surface, texture);
  return texture;
}

let white: THREE.DataTexture | null = null;
export function plainTexture(): THREE.Texture {
  if (!white) { white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.colorSpace = THREE.SRGBColorSpace; white.needsUpdate = true; }
  return white;
}
