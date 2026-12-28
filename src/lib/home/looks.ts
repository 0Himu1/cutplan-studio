/** Colours and surfaces of a home, shared by the 3D view and the 3D file export. */
import type { MeshMaterial } from './mesh-plan.ts';
import type { WallFinish } from './model.ts';

/** Drawn surfaces, close to white, so that the finish colour can tint them. */
export type Surface = 'wood' | 'tile' | 'wall-tile' | 'stone' | 'marble';
/** Real size of one drawing, in mm. */
export const SURFACE_SIZE: Record<Surface, number> = { wood: 1200, tile: 1200, 'wall-tile': 600, stone: 1200, marble: 1600 };

/** What each floor and wall finish is made of, and how much it shines. */
export const FLOORS: Partial<Record<MeshMaterial, { surface: Surface; roughness: number }>> = {
  'floor-wood': { surface: 'wood', roughness: 0.6 }, 'floor-wood-dark': { surface: 'wood', roughness: 0.55 }, 'floor-tile': { surface: 'tile', roughness: 0.4 },
  'floor-tile-dark': { surface: 'tile', roughness: 0.4 }, 'floor-stone': { surface: 'stone', roughness: 0.65 }, 'floor-marble': { surface: 'marble', roughness: 0.3 },
};
export const WALLS: Record<WallFinish, { surface: Surface; roughness: number }> = { tile: { surface: 'wall-tile', roughness: 0.35 }, wood: { surface: 'wood', roughness: 0.6 }, stone: { surface: 'stone', roughness: 0.7 } };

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
