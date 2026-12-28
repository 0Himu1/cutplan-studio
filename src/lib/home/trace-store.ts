'use client';

/** Keeps the pictures for tracing in IndexedDB, one for each home. They never leave this browser and are not part of the home data. */
import { validPlace, type TracePlace } from './trace.ts';

export type StoredPicture = { name: string; source: 'picture' | 'pdf' | 'dxf' | 'dwg'; width: number; height: number; /** Pixels for one PDF point, to choose a plot scale. */ paper?: number; /** x1, y1, x2, y2 in pixels. */ lines: Float32Array; blob: Blob };
export type StoredTrace = { picture: StoredPicture; place: TracePlace };
export const TRACE_DB = 'cutplan.trace.v1';
const PICTURES = 'pictures', PLACES = 'places';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(TRACE_DB, 1);
    request.onupgradeneeded = () => { request.result.createObjectStore(PICTURES); request.result.createObjectStore(PLACES); };
    request.onsuccess = () => { request.result.onversionchange = () => request.result.close(); resolve(request.result); };
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error('blocked'));
  });
}
async function run<T>(mode: IDBTransactionMode, work: (pictures: IDBObjectStore, places: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await open();
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const transaction = db.transaction([PICTURES, PLACES], mode), request = work(transaction.objectStore(PICTURES), transaction.objectStore(PLACES));
      transaction.oncomplete = () => resolve(request?.result);
      transaction.onerror = transaction.onabort = () => reject(transaction.error);
    });
  } finally { db.close(); }
}

export async function saveTrace(homeId: string, trace: StoredTrace): Promise<void> {
  await run('readwrite', (pictures, places) => { pictures.put(trace.picture, homeId); places.put(trace.place, homeId); });
}
export async function savePlace(homeId: string, place: TracePlace): Promise<void> {
  await run('readwrite', (_, places) => { places.put(place, homeId); });
}
export async function removeTrace(homeId: string): Promise<void> {
  await run('readwrite', (pictures, places) => { pictures.delete(homeId); places.delete(homeId); });
}
export async function loadTrace(homeId: string): Promise<StoredTrace | null> {
  const place = await run<unknown>('readonly', (_, places) => places.get(homeId));
  if (place === undefined) return null;
  const picture = await run<StoredPicture | undefined>('readonly', pictures => pictures.get(homeId)), clean = picture && validPlace(place, picture.width, picture.height);
  if (!picture || !clean || !(picture.blob instanceof Blob) || !(picture.lines instanceof Float32Array)) throw new Error('damaged');
  return { picture, place: clean };
}
/** Removes the pictures of homes that no longer exist, including any that an earlier delete could not remove. */
export async function keepTraces(homeIds: string[]): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  const keep = new Set(homeIds), keys = await run<IDBValidKey[]>('readonly', (_, places) => places.getAllKeys()) ?? [];
  for (const key of keys) if (typeof key === 'string' && !keep.has(key)) await removeTrace(key);
}
