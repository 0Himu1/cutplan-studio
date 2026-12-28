'use client';

import { useSyncExternalStore } from 'react';
import { MAX_HOMES, MAX_HOME_BYTES, emptyHome, homeData, parseHomes, validateHomeName, type HomeData, type HomeEnvelope, type HomeProject, type HomeState } from './model';
import { keepTraces } from './trace-store';

/** Browser-only home projects. No account copy or database schema until the model is finalised. */
export const HOME_STORAGE_KEY = 'cutplan.homes.v1';
const CHANGE_EVENT = 'cutplan:homes-changed';
const LOADING: HomeState = { status: 'loading', homes: [] };
const UNAVAILABLE: HomeState = { status: 'unavailable', homes: [] };
let cachedRaw: string | null | undefined;
let cachedState = LOADING;

function snapshot(): HomeState {
  try {
    const raw = window.localStorage.getItem(HOME_STORAGE_KEY);
    if (raw !== cachedRaw || cachedState.status === 'loading') { cachedRaw = raw; cachedState = parseHomes(raw); }
    return cachedState;
  } catch { return UNAVAILABLE; }
}

function subscribe(callback: () => void) {
  const changed = (event: StorageEvent) => { if (event.key === HOME_STORAGE_KEY || event.key === null) callback(); };
  window.addEventListener('storage', changed);
  window.addEventListener(CHANGE_EVENT, callback);
  return () => { window.removeEventListener('storage', changed); window.removeEventListener(CHANGE_EVENT, callback); };
}

export const useHomes = () => useSyncExternalStore(subscribe, snapshot, () => LOADING);
export function refreshHomes() { window.dispatchEvent(new Event(CHANGE_EVENT)); }

export type HomeResult = { ok: true; home?: HomeProject } | { ok: false; error: string };

async function withWriteLock(operation: () => HomeResult): Promise<HomeResult> {
  try {
    if (navigator.locks) return await navigator.locks.request(HOME_STORAGE_KEY, operation);
    return operation();
  } catch { return { ok: false, error: 'This browser could not save your change. Enable site storage or free some space, then try again.' }; }
}

function mutate(change: (homes: HomeProject[]) => HomeProject[] | string): HomeResult {
  const state = parseHomes(window.localStorage.getItem(HOME_STORAGE_KEY));
  if (state.status !== 'ready') return { ok: false, error: 'The saved home projects need recovery before you can change them.' };
  const next = change(state.homes);
  if (typeof next === 'string') return { ok: false, error: next };
  const envelope: HomeEnvelope = { schemaVersion: 1, homes: next };
  const text = JSON.stringify(envelope);
  // Reading refuses anything larger, which would hide every saved home.
  if (text.length > MAX_HOME_BYTES) return { ok: false, error: 'This browser has no room left for home projects. Remove one, then try again.' };
  window.localStorage.setItem(HOME_STORAGE_KEY, text);
  refreshHomes();
  return { ok: true };
}

const touch = (home: HomeProject) => new Date(Math.max(Date.now(), Date.parse(home.updatedAt))).toISOString();

export async function createHome(name: string, data: HomeData = emptyHome()): Promise<HomeResult> {
  const invalid = validateHomeName(name);
  if (invalid) return { ok: false, error: invalid };
  const clean = homeData(data);
  if (!clean) return { ok: false, error: 'This layout has invalid geometry and was not saved.' };
  return withWriteLock(() => {
    const now = new Date().toISOString();
    const home: HomeProject = { id: crypto.randomUUID(), name: name.trim(), createdAt: now, updatedAt: now, version: 1, ...clean };
    const result = mutate(homes => homes.length >= MAX_HOMES ? `This browser can hold up to ${MAX_HOMES} home projects. Remove one before creating another.` : [home, ...homes]);
    return result.ok ? { ok: true, home } : result;
  });
}

export async function renameHome(id: string, name: string, expectedVersion: number): Promise<HomeResult> {
  const invalid = validateHomeName(name);
  if (invalid) return { ok: false, error: invalid };
  return withWriteLock(() => mutate(homes => {
    const home = homes.find(item => item.id === id);
    if (!home) return 'This home was removed in another tab. Return to Projects.';
    if (home.version !== expectedVersion) return 'This home changed in another tab. Reopen it to use its latest version.';
    return homes.map(item => item.id === id ? { ...item, name: name.trim(), version: item.version + 1, updatedAt: touch(item) } : item);
  }));
}

/** Pictures live outside the home data, so they are removed with their home. One that fails goes with the next delete. */
async function dropOldPictures() {
  try { const state = parseHomes(window.localStorage.getItem(HOME_STORAGE_KEY)); if (state.status === 'ready') await keepTraces(state.homes.map(home => home.id)); } catch { /* Tried again at the next delete. */ }
}

export async function deleteHome(id: string, expectedVersion: number): Promise<HomeResult> {
  const result = await withWriteLock(() => mutate(homes => {
    const home = homes.find(item => item.id === id);
    if (!home) return 'This home was already removed.';
    if (home.version !== expectedVersion) return 'This home changed in another tab. Review it before deleting.';
    return homes.filter(item => item.id !== id);
  }));
  if (result.ok) await dropOldPictures();
  return result;
}

export async function saveHome(id: string, data: HomeData, expectedVersion: number): Promise<HomeResult> {
  const clean = homeData(data);
  if (!clean) return { ok: false, error: 'This layout has invalid geometry and was not saved.' };
  return withWriteLock(() => {
    let saved: HomeProject | undefined;
    const result = mutate(homes => {
      const home = homes.find(item => item.id === id);
      if (!home) return 'This home is unavailable. Return to Projects.';
      if (home.version !== expectedVersion) return 'This home changed in another tab. Your layout is preserved here; reload to see the latest version.';
      saved = { ...home, ...clean, version: home.version + 1, updatedAt: touch(home) };
      return homes.map(item => item.id === id ? saved! : item);
    });
    return result.ok ? { ok: true, home: saved } : result;
  });
}

export async function resetHomes(): Promise<HomeResult> {
  const result = await withWriteLock(() => { window.localStorage.removeItem(HOME_STORAGE_KEY); refreshHomes(); return { ok: true }; });
  if (result.ok) await dropOldPictures();
  return result;
}
