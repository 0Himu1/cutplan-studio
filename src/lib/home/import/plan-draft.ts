/** The neutral plan every reader fills in: real faces in mm, x right and y down. Pure. */
import type { Vec } from '../model.ts';
export type Box = { x0: number; y0: number; x1: number; y1: number };
export type PlanSide = 'left' | 'right' | 'up' | 'down';
export type DraftPart = { id: string; box: Box };
export type DraftOpening = DraftPart & { label: string; kind: 'swing' | 'double' | 'sliding' | 'open'; /** Plan side of the hinge jamb. */ hinge: PlanSide | null; swing: PlanSide | null };
export type DraftFurniture = { id: string; item: string | null; builtIn: boolean; name: string; front: PlanSide; mirror: boolean; x: number; y: number; width: number; depth: number; shape?: { x: number; y: number }[] };
export type DraftStairs = DraftPart & { treads: number; /** Plan side the flight climbs to, when the drawing says so. */ up?: PlanSide | null };
export type DraftRoom = { name: string; open: boolean; boxes: Box[]; /** Width and depth written in the drawing, in either order. */ written?: [number, number] };
/** Where the drawing sits on the PDF page, in PDF points from the bottom-left corner; plan units are inches, y up. */
export type DraftPage = { index: number; pointsPerUnit: number; origin: [number, number]; /** Degrees the plan is turned on the page. */ angle?: number };
export interface PlanDraft {
  name: string;
  /** Plan height above the source's y = 0, in mm: y = height - sourceY. */
  height: number;
  walls: DraftPart[]; parapets: DraftPart[]; columns: DraftPart[]; windows: DraftPart[]; openings: DraftOpening[];
  beams: DraftPart[]; voids: DraftPart[]; stairs: DraftStairs[]; rooms: DraftRoom[]; furniture: DraftFurniture[];
  unmeasured: { label: string; box: Box }[];
  page?: DraftPage;
  /** What a reader guessed or could not use. */
  notes?: { guessed: Note[]; leftOut: Note[] };
  /** The source drawing for the preview, when there is no exact page picture. */
  sketch?: { lines: Vec[][]; texts: { text: string; x: number; y: number; height: number }[] };
}
export type Note = { id?: string; text: string; box?: Box };

/** An import problem that is safe to show to the user as it is. */
export class ImportError extends Error { override name = 'ImportError'; }

/** Plain text for names out of a file: no control characters, one line, limited length. */
export const cleanText = (value: unknown, max = 80) => typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f-\u009f]+/g, ' ').trim().slice(0, max).trim() : '';
export const boxWidth = (b: Box) => b.x1 - b.x0;
export const boxHeight = (b: Box) => b.y1 - b.y0;
export const boxCenter = (b: Box) => ({ x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 });
