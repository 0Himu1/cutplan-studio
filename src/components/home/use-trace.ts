'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Vec } from '@/lib/home/model';
import { newPlace, type TracePlace } from '@/lib/home/trace';
import { loadTrace, removeTrace, savePlace, saveTrace, type StoredPicture } from '@/lib/home/trace-store';
import type { TracePage } from '@/lib/home/import/open-trace';

/** What a click in the plan does while the panel is open. */
export type TraceMode = 'move' | 'scale' | 'check' | 'level' | 'crop';
/** The picture behind the plan, as the canvas needs it. */
export type PlanTrace = { url: string; picture: StoredPicture; place: TracePlace; /** Null when the panel is closed: the picture cannot be changed then. */ mode: TraceMode | null; points: Vec[]; thickness: boolean; onPoint: (point: Vec) => void; onPlace: (place: TracePlace, done: boolean) => void };

const NO_STORE = 'The picture could not be saved in this browser. Allow site storage or free some space, then try again.';
/** A new picture, placed with its top left corner at the start of the plan. */
export const firstPlace = (page: TracePage): TracePlace => newPlace(page.picture.width, page.picture.height, page.known);

/** The next thing to do with a picture: set its size, then check it. */
const firstMode = (place: TracePlace): TraceMode => place.locked || place.check ? 'move' : place.scale ? 'check' : 'scale';

/** Loads and saves the picture of one home. It is kept beside the home, not in it, so Undo does not change it. */
export function useTrace(homeId: string, onLoaded: (place: TracePlace) => void) {
  const [picture, setPicture] = useState<StoredPicture | null>(null), [place, setPlace] = useState<TracePlace | null>(null);
  const [mode, setMode] = useState<TraceMode>('move'), [points, setPoints] = useState<Vec[]>([]);
  const [message, setMessage] = useState(''), [thickness, setThickness] = useState(true);

  useEffect(() => {
    let cancelled = false;
    loadTrace(homeId).then(found => { if (cancelled || !found) return; setPicture(found.picture); setPlace(found.place); setMode(firstMode(found.place)); onLoaded(found.place); },
      () => { if (!cancelled) setMessage('The picture for tracing could not be opened. Your plan is not affected.'); });
    return () => { cancelled = true; };
    // The callback only matters once, when the picture arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [homeId]);

  const url = useMemo(() => picture ? URL.createObjectURL(picture.blob) : '', [picture]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  const change = useCallback((next: TracePlace, done = true) => { setPlace(next); if (done) savePlace(homeId, next).then(() => setMessage(''), () => setMessage(NO_STORE)); }, [homeId]);
  const choose = useCallback((next: TraceMode) => { setMode(next); setPoints([]); }, []);
  const add = useCallback(async (page: TracePage) => {
    const next = firstPlace(page);
    try { await saveTrace(homeId, { picture: page.picture, place: next }); } catch { setMessage(NO_STORE); return false; }
    setPicture(page.picture); setPlace(next); setPoints([]); setMode(firstMode(next)); setMessage(''); onLoaded(next);
    return true;
  }, [homeId, onLoaded]);
  const remove = useCallback(async () => { try { await removeTrace(homeId); setPicture(null); setPlace(null); setPoints([]); setMessage(''); } catch { setMessage(NO_STORE); } }, [homeId]);
  const onPoint = useCallback((point: Vec) => setPoints(list => list.length >= 2 ? [point] : [...list, point]), []);
  return { picture, place, url, mode, points, message, thickness, change, choose, add, remove, onPoint, setPoints, setThickness };
}
export type Trace = ReturnType<typeof useTrace>;
