/** Saved 3D cameras and wall colours: strict checks. Pure. */
import type { SavedView } from './model.ts';

export const MAX_VIEWS = 24;

const HEX = /^#[\da-f]{6}$/i;
export const isColour = (value: unknown): value is string => typeof value === 'string' && HEX.test(value);

export function validViews(raw: unknown): raw is SavedView[] {
  const spot = (v: unknown) => Array.isArray(v) && v.length === 3 && v.every(n => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= 1_000_000);
  return Array.isArray(raw) && raw.length <= MAX_VIEWS && new Set(raw.map(v => v?.id)).size === raw.length && raw.every(v => v !== null && typeof v === 'object'
    && typeof v.id === 'string' && /^[\w-]{1,64}$/.test(v.id) && typeof v.name === 'string' && v.name.trim() !== '' && v.name.length <= 80 && !/[\u0000-\u001f\u007f]/.test(v.name)
    && (v.mode === 'orbit' || v.mode === 'walk') && spot(v.at) && spot(v.to));
}
