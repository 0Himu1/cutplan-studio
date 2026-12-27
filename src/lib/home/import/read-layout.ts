/** Reads the app's own "Download layout" file. The home parser checks everything in it. Pure. */
import { homeData, type HomeData } from '../model.ts';
import { ImportError, cleanText } from './plan-draft.ts';

export const isLayout = (raw: unknown): raw is Record<string, unknown> => raw !== null && typeof raw === 'object' && 'level' in raw && 'nodes' in raw && 'elements' in raw;

export function readLayout(raw: unknown): { name: string; home: HomeData } {
  const home = homeData(raw);
  if (!home) throw new ImportError('This layout file is damaged, or was made by a newer version of the app.');
  return { name: cleanText((raw as Record<string, unknown>).name, 120) || 'Imported home', home };
}
