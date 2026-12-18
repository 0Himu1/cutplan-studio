/**
 * Display/input units. Geometry is always stored in millimetres.
 * 'in' is the original inch + suta unit (kept as-is for saved preferences); 'inch' is decimal inches; 'ft' is feet + inches.
 */
export const MEASUREMENT_UNITS=['mm','cm','m','inch','ft','in'] as const;
export type MeasurementUnit=typeof MEASUREMENT_UNITS[number];
export const UNIT_LABELS:Record<MeasurementUnit,string>={mm:'Millimetres (mm)',cm:'Centimetres (cm)',m:'Metres (m)',inch:'Inches (in)',ft:'Feet + inches (ft-in)',in:'Inch + suta'};
export const UNIT_SHORT:Record<MeasurementUnit,string>={mm:'mm',cm:'cm',m:'m',inch:'in',ft:'ft-in',in:'inch/suta'};
export const isMeasurementUnit=(value:unknown):value is MeasurementUnit=>typeof value==='string'&&(MEASUREMENT_UNITS as readonly string[]).includes(value);
export const isImperial=(unit:MeasurementUnit)=>unit==='inch'||unit==='ft'||unit==='in';
/** Millimetres per unit for single-number units. */
const SCALE:Record<'mm'|'cm'|'m'|'inch',number>={mm:1,cm:10,m:1000,inch:25.4};
const trim=(value:number,digits:number)=>String(Number(value.toFixed(digits)));
export const MEASUREMENT_UNIT_KEY='cutplan.measurement-unit.v1';
export const MM_PER_INCH=25.4,SUTA_PER_INCH=8,MM_PER_SUTA=MM_PER_INCH/SUTA_PER_INCH;
/** Keep full precision here. Display rounding must never rewrite a saved measurement. */
export function inchSutaFromMm(mm:number):{inch:number;suta:number}|null{
 if(!Number.isFinite(mm)||mm<0)return null;
 const total=mm/MM_PER_INCH,inch=Math.floor(total),suta=(total-inch)*SUTA_PER_INCH;
 return {inch,suta};
}
export function mmFromInchSuta(inch:number,suta:number):number{
 if(!Number.isFinite(inch)||!Number.isFinite(suta)||inch<0||suta<0)return NaN;
 const value=(inch+suta/SUTA_PER_INCH)*MM_PER_INCH;return Number.isFinite(value)?Number(value.toFixed(12)):NaN;
}
export function measurementNumber(raw:string):number{
 const value=raw.trim().replace(',','.');return /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)&&Number.isFinite(Number(value))?Number(value):NaN;
}
export function inchSutaDisplay(mm:number):{inch:string;suta:string}{
 const parts=inchSutaFromMm(mm);if(!parts)return {inch:'',suta:''};
 const suta=Number(parts.suta.toFixed(2));return suta>=8?{inch:String(parts.inch+1),suta:'0'}:{inch:String(parts.inch),suta:String(suta)};
}
/** Display units never alter physical measurements. Panel thickness is always metric. */
export function formatMeasurement(mm:number,unit:MeasurementUnit):string{
 if(unit==='mm')return `${Number(mm.toFixed(2))} mm`;
 if(unit==='in'){const value=inchSutaDisplay(mm);return `${value.inch} in ${value.suta} suta`;}
 const sign=mm<0?'−':'',abs=Math.abs(mm);
 if(unit==='cm')return `${sign}${trim(abs/10,1)} cm`;
 if(unit==='m')return `${sign}${trim(abs/1000,3)} m`;
 if(unit==='inch')return `${sign}${trim(abs/25.4,2)} in`;
 return sign+feetInches(abs);
}

/** Feet and inches to the nearest 1/8 inch, e.g. 11′ 9½″. */
export function feetInches(mm:number):string{
 const eighths=Math.round(mm/25.4*8),feet=Math.floor(eighths/96),rest=eighths-feet*96,inches=Math.floor(rest/8),fraction=rest%8;
 const fractions=['','⅛','¼','⅜','½','⅝','¾','⅞'];
 return `${feet}′ ${inches}${fractions[fraction]}″`;
}

/** Editable text for a length in the chosen unit (no unit suffix), the inverse of parseLength. */
export function lengthText(mm:number,unit:MeasurementUnit):string{
 if(!Number.isFinite(mm))return '';
 if(unit==='mm'||unit==='cm'||unit==='m'||unit==='inch')return trim(mm/SCALE[unit],unit==='m'?4:unit==='mm'?2:3);
 const sign=mm<0?'-':'',abs=Math.abs(mm);
 if(unit==='in'){const value=inchSutaDisplay(abs);return `${sign}${value.inch} ${value.suta}`;}
 // Nearest 1/8 inch, carrying 12″ into the next foot.
 const eighths=Math.round(abs/25.4*8),feet=Math.floor(eighths/96),inches=(eighths-feet*96)/8;
 return `${sign}${feet}' ${trim(inches,3)}"`;
}

const SUFFIX:Record<string,number>={mm:1,cm:10,m:1000,in:25.4,inch:25.4,inches:25.4,'"':25.4,'″':25.4,ft:304.8,feet:304.8,"'":304.8,'′':304.8};
/**
 * Parse typed length text into millimetres. A bare number uses `unit`; an explicit suffix wins
 * (e.g. "2.4m", "90cm", "11' 6\"", "3ft 2in"). Feet + inches and inch + suta accept two numbers ("11 6").
 * Returns NaN for anything unparseable; negatives only when `signed`.
 */
export function parseLength(raw:string,unit:MeasurementUnit,signed=false):number{
 const value=parseLengthRaw(raw,unit,signed);return Number.isFinite(value)?Number(value.toFixed(6)):NaN;
}
function parseLengthRaw(raw:string,unit:MeasurementUnit,signed:boolean):number{
 let text=raw.trim().replace(/,/g,'.').toLowerCase();
 let sign=1;
 if(text.startsWith('-')||text.startsWith('−')){if(!signed)return NaN;sign=-1;text=text.slice(1).trim();}
 if(!text)return NaN;
 const number='(\\d+(?:\\.\\d*)?|\\.\\d+)';
 // Two-part forms with explicit suffixes: 11' 6", 3ft 2in.
 const compound=new RegExp(`^${number}\\s*(?:ft|feet|'|′)\\s*${number}\\s*(?:in|inch|inches|"|″)?$`).exec(text);
 if(compound)return sign*(Number(compound[1])*304.8+Number(compound[2])*25.4);
 const suffixed=new RegExp(`^${number}\\s*(mm|cm|m|inches|inch|in|"|″|ft|feet|'|′)$`).exec(text);
 if(suffixed)return sign*Number(suffixed[1])*SUFFIX[suffixed[2]];
 const pair=new RegExp(`^${number}\\s+${number}$`).exec(text);
 if(pair&&(unit==='ft'||unit==='in')){const a=Number(pair[1]),b=Number(pair[2]);return sign*(unit==='ft'?a*304.8+b*25.4:mmFromInchSuta(a,b));}
 const plain=new RegExp(`^${number}$`).exec(text);
 if(!plain)return NaN;
 const value=Number(plain[1]);
 if(unit==='ft')return sign*value*304.8;
 if(unit==='in')return sign*value*25.4;
 return sign*value*SCALE[unit];
}

/** Areas: m² for metric units, ft² for imperial ones. */
export function formatArea(m2:number,unit:MeasurementUnit):string{
 return isImperial(unit)?`${Math.round(m2*10.7639)} ft²`:`${trim(m2,2)} m²`;
}

/** Plan grid/snap steps (mm) that land on round values in the chosen unit, from fine to coarse. */
export function gridSteps(unit:MeasurementUnit):number[]{
 return isImperial(unit)?[25.4,152.4,304.8,1524,3048]:[10,50,100,500,1000,5000];
}
export function panelDimensionText(panel:{widthMm:number;heightMm:number},unit:MeasurementUnit){return `W ${formatMeasurement(panel.widthMm,unit)} · H ${formatMeasurement(panel.heightMm,unit)}`;}
