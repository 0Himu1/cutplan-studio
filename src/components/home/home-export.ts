import { loadTexture, packModel, type LoadedTexture, type ModelExport } from '@/components/furniture/model-export';
import { buildHomeModel, homeTextureUrls, readPattern, usesCatalog } from '@/lib/home/export-model';
import type { MaterialCatalog } from '@/lib/furniture/materials';
import type { HomeData } from '@/lib/home/model';
import { surfaceCanvas } from './home-textures';

export type HomeFormat = 'dae' | 'glb';

/** A drawn surface in its finish colour, as a picture file. */
async function patternTexture(url: string): Promise<LoadedTexture | null> {
  const pattern = readPattern(url), image = pattern && surfaceCanvas(pattern.surface), c = image?.getContext('2d');
  if (!pattern || !image || !c) return null;
  c.globalCompositeOperation = 'multiply'; c.fillStyle = pattern.colour; c.fillRect(0, 0, image.width, image.height);
  const blob = await new Promise<Blob | null>(resolve => image.toBlob(resolve, 'image/png'));
  return blob && { bytes: new Uint8Array(await blob.arrayBuffer()), type: blob.type, image, size: { width: image.width, height: image.height } };
}

/** Writes the whole home. `noCatalog` tells that the chosen boards and finishes could not be read. */
export async function exportHome(format: HomeFormat, home: HomeData, name: string, options: { base: boolean; ceilings: boolean; emptyOpenings: boolean }): Promise<ModelExport & { noCatalog: boolean }> {
  let catalog: MaterialCatalog = { items: [], compatibility: [] }, noCatalog = false;
  if (!options.base && usesCatalog(home)) try {
    const response = await fetch('/api/catalog', { cache: 'no-store' }); if (!response.ok) throw new Error(`Catalog ${response.status}`);
    catalog = await response.json() as MaterialCatalog;
  } catch { noCatalog = true; }
  const textures = new Map<string, LoadedTexture>(), urls = options.base ? [] : homeTextureUrls(home, catalog);
  await Promise.all(urls.map(async url => { try { textures.set(url, await loadTexture(url)); } catch { /* Counted below; the part keeps its colour. */ } }));
  const skipped = urls.length - textures.size;
  const model = buildHomeModel(home, catalog, { name, ...options, textureSizes: Object.fromEntries([...textures].map(([url, texture]) => [url, texture.size])) });
  for (const { textureUrl } of model.materials) if (textureUrl && !textures.has(textureUrl)) { const texture = await patternTexture(textureUrl); if (texture) textures.set(textureUrl, texture); }
  return { ...await packModel(format, model, textures, options.base ? `${name} designer base` : name, skipped), noCatalog };
}
