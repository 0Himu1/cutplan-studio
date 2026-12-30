/** A drawing that still needs its size and layers settled, and the step from there to a plan. Pure. */
import { mapDrawing, type Drawing } from './drawing.ts';
import type { FoundScale } from './drawing-scale.ts';
import type { RoleGuess, Roles } from './layer-roles.ts';
import type { LikelyUnit } from './likely-unit.ts';
import type { DraftFurniture, DraftOpening, PlanDraft } from './plan-draft.ts';
import { readLayers } from './read-layers.ts';

export type DrawingFile = {
  source: 'pdf' | 'dxf' | 'dwg'; name: string; drawing: Drawing; guess: RoleGuess;
  /** mm for one drawing unit, or null when the file does not say. Then the user must. */
  scale: number | null; /** A unit to propose when the file gives none. */ likely?: LikelyUnit; found?: FoundScale; page?: { index: number; count: number };
  /** Things in the file that could not be read. */ lost?: string[];
};
export const UNIT_CHOICES = [{ label: 'Inches', scale: 25.4 }, { label: 'Feet', scale: 304.8 }, { label: 'Millimetres', scale: 1 }, { label: 'Centimetres', scale: 10 }, { label: 'Metres', scale: 1000 }];

export function draftFromDrawing(file: DrawingFile, roles: Roles, scale: number): PlanDraft {
  const draft = readLayers({ drawing: mapDrawing(file.drawing, [scale, 0, 0, scale, 0, 0]), roles, name: file.name, ...(file.page ? { page: { index: file.page.index, scale } } : {}) });
  draft.notes!.leftOut.push(...(file.lost ?? []).map(text => ({ text })));
  if (file.source === 'pdf') draft.notes!.guessed.push({ text: 'Sizes come from the lines in the PDF. Plotting can round a line by about 2 mm.' });
  if (file.page && file.page.count > 1) draft.notes!.guessed.push({ text: `This PDF has ${file.page.count} pages. Page ${file.page.index + 1} has the most walls, so it is used.` });
  return draft;
}

export type Fixes = { openings: Record<string, Pick<DraftOpening, 'kind' | 'hinge' | 'swing'>>; furniture: Record<string, { front?: DraftFurniture['front']; name?: string; leaveOut?: boolean }> };
export const NO_FIXES: Fixes = { openings: {}, furniture: {} };
/** The plan with the user's corrections. A quarter turn swaps width and depth, so the item still covers the same space. */
export function applyFixes(draft: PlanDraft, fixes: Fixes): PlanDraft {
  const lies = (front: DraftFurniture['front']) => front === 'up' || front === 'down', leftOut = [...draft.notes?.leftOut ?? []];
  const furniture = draft.furniture.flatMap((item): DraftFurniture[] => {
    const fix = fixes.furniture[item.id];
    if (!fix) return [item];
    if (fix.leaveOut) { leftOut.push({ text: `${item.name}: left out by you.` }); return []; }
    const front = fix.front ?? item.front, swap = lies(front) !== lies(item.front);
    return [{ ...item, front, name: fix.name?.trim().slice(0, 80) || item.name, ...(swap ? { width: item.depth, depth: item.width } : {}) }];
  });
  // The note stays, so the choice can be changed again.
  const guessed = (draft.notes?.guessed ?? []).map(note => note.id && fixes.openings[note.id] ? { ...note, text: 'This opening is set by you.' } : note);
  return { ...draft, furniture, openings: draft.openings.map(o => fixes.openings[o.id] ? { ...o, ...fixes.openings[o.id] } : o), notes: { guessed, leftOut } };
}
