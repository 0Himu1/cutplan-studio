/** Generic bounded undo/redo history shared by the furniture and home editors. */
export const HISTORY_LIMIT = 100;
export type HistoryOf<T> = { past: T[]; present: T; future: T[] };

export const historyOf = <T>(present: T): HistoryOf<T> => ({ past: [], present, future: [] });

/** Push `next` unless it is identical (by key) to the present value. */
export function pushHistory<T>(history: HistoryOf<T>, next: T, key: (value: T) => string, limit = HISTORY_LIMIT): HistoryOf<T> {
  if (key(next) === key(history.present)) return history;
  return { past: [...history.past, history.present].slice(-limit), present: next, future: [] };
}

export function undoHistory<T>(history: HistoryOf<T>, limit = HISTORY_LIMIT): HistoryOf<T> {
  if (!history.past.length) return history;
  return { past: history.past.slice(0, -1), present: history.past.at(-1)!, future: [history.present, ...history.future].slice(0, limit) };
}

export function redoHistory<T>(history: HistoryOf<T>, limit = HISTORY_LIMIT): HistoryOf<T> {
  if (!history.future.length) return history;
  return { past: [...history.past, history.present].slice(-limit), present: history.future[0], future: history.future.slice(1) };
}
