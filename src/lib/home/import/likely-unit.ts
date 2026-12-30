/** Proposes the unit of a drawing that does not give one. It is only a proposal: the user must confirm it. Pure. */
import type { Drawing } from './drawing.ts';
import type { Roles } from './layer-roles.ts';
import { circleOf } from './read-doors.ts';

export type LikelyUnit = { /** mm for one drawing unit. */ scale: number; why: string };
/** A door leaf is 550 to 1250 mm wide. These ranges never overlap, so a swing fits one unit only. */
const LEAF = [550, 1250], UNITS = [1, 10, 25.4, 304.8, 1000];

/** `feetInches`: lengths in the file are written as feet and inches, and there one unit is always one inch. */
export function likelyUnit(drawing: Drawing, roles: Roles, feetInches: boolean): LikelyUnit | undefined {
  const votes = new Map<number, number>();
  let swings = 0;
  for (const ink of drawing.inks) {
    if (roles[ink.layer] !== 'door' || !ink.curve || ink.closed) continue;
    const radius = circleOf(ink.points)?.radius, unit = radius && UNITS.find(u => radius * u >= LEAF[0] && radius * u <= LEAF[1]);
    if (!unit) continue;
    swings++; votes.set(unit, (votes.get(unit) ?? 0) + 1);
  }
  const [best] = [...votes].sort((a, b) => b[1] - a[1]), doors = best && best[1] >= 2 && best[1] >= swings * 0.7 ? best : null;
  if (feetInches) return doors && doors[0] !== 25.4 ? undefined : { scale: 25.4, why: `The file writes its lengths in feet and inches${doors ? `, and ${doors[1]} door swings fit that size` : ''}.` };
  return doors ? { scale: doors[0], why: `${doors[1]} door swings have the size of a normal door in this unit.` } : undefined;
}
