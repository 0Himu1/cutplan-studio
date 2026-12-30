export type OfficeItem = { type: string; layer: string };
export function officePlan(dx?: number, dy?: number, k?: number): OfficeItem[];
export function officeDxf(items: OfficeItem[], options?: object): Uint8Array;
export function twoFloors(): OfficeItem[];
export function looseFlat(): OfficeItem[];
