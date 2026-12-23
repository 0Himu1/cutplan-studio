import { parseOverrides } from './materials.ts';
import { calculateCabinet, type CabinetInput, type Panel } from './cabinet.ts';
import { furnitureInput, type FurnitureInput } from './families.ts';
import { CABINET_FIXTURES } from './cabinet-fixtures.ts';
import {cabinetExtras} from './compartments.ts';
import { historyOf, pushHistory, redoHistory, undoHistory, type HistoryOf } from '../history.ts';

export const DEFAULT_CABINET: CabinetInput = { ...CABINET_FIXTURES[0].input };
export type Unit = 'mm' | 'in';
export const toDisplay = (mm: number, unit: Unit) => unit === 'in' ? mm / 25.4 : mm;
export const toMm = (value: number, unit: Unit) => unit === 'in' ? value * 25.4 : value;

/** Reconstruct in canonical key order; never persist unknown fields or UI units. */
export function cabinetInput(value: unknown): CabinetInput | null {
  if (calculateCabinet(value).blockingErrors.length) return null;
  const record = value as CabinetInput;
  return {...Object.fromEntries(Object.keys(DEFAULT_CABINET).map(key => [key, record[key as keyof CabinetInput]])),...cabinetExtras(record),...(record.panelOverrides?{panelOverrides:parseOverrides(record.panelOverrides)!}:{})} as CabinetInput;
}
export const configurationKey = (input: FurnitureInput) => JSON.stringify(furnitureInput(input));
/** Identifies the boards to cut. Section cuts and example contents only change how a design is shown. */
export function partsKey(input: FurnitureInput): string {
  const valid = furnitureInput(input);
  return JSON.stringify(valid, (key, value) => key === 'drawings' || key === 'contents' ? undefined : value);
}
export type History = HistoryOf<FurnitureInput>;
export const initialHistory = (input: FurnitureInput): History => historyOf({ ...input });
export function edit(history: History, input: FurnitureInput): History {
  const valid = furnitureInput(input);
  if (!valid) return history;
  return pushHistory(history, valid, configurationKey);
}
export const undo = (history: History): History => undoHistory(history);
export const redo = (history: History): History => redoHistory(history);

/** Project all eight transformed vertices; front/floor and future 3D share physical poses. */
export function panelBounds(panel: Panel): { min: [number,number,number]; max: [number,number,number] } {
  const [rx,ry,rz]=panel.pose.rotationRad;
  const points: number[][]=[];
  for(const x of [-panel.widthMm/2,panel.widthMm/2]) for(const y of [-panel.heightMm/2,panel.heightMm/2]) for(const z of [-panel.thicknessMm/2,panel.thicknessMm/2]) {
    // Three.js intrinsic XYZ uses Rx * Ry * Rz. A corner return has more than one nonzero axis.
    const x1=x*Math.cos(rz)-y*Math.sin(rz), y1=x*Math.sin(rz)+y*Math.cos(rz);
    const x2=x1*Math.cos(ry)+z*Math.sin(ry), z2=-x1*Math.sin(ry)+z*Math.cos(ry);
    points.push([x2,y1*Math.cos(rx)-z2*Math.sin(rx),y1*Math.sin(rx)+z2*Math.cos(rx)].map((v,i)=>v+panel.pose.positionMm[i]));
  }
  return { min: [0,1,2].map(i=>Math.min(...points.map(p=>p[i]))) as [number,number,number], max: [0,1,2].map(i=>Math.max(...points.map(p=>p[i]))) as [number,number,number] };
}

export type Recovery = { schemaVersion: 1; baseVersion: number; input: FurnitureInput };
export function parseRecovery(raw: string | null): Recovery | null {
  if (!raw) return null;
  try {
    if (raw.length > 100_000) return null;
    const value=JSON.parse(raw);
    if (!value || value.schemaVersion!==1 || !Number.isSafeInteger(value.baseVersion) || value.baseVersion<1) return null;
    const input=furnitureInput(value.input);
    return input ? { schemaVersion:1, baseVersion:value.baseVersion, input } : null;
  } catch { return null; }
}

