/** Room names and written room sizes, as offices write them: "LIVING" with 13'-0"X14'-2" under it, or both in one text. Pure; mm. */
import { parseLength } from './drawing-scale.ts';
import type { Label } from './drawing.ts';

export type RoomLabel = { name: string; x: number; y: number; height: number; /** Width and depth written in the drawing; which is which is not known. */ written?: [number, number] };

const ROOM = /\b(living|dining|din|kitchen(ette)?|toilet|bath(room)?|w\.?c|bed(room)?|[mgc]\.?bed|bed-?\d|ver(andah?)?|balcony|terrace|store|lobby|foyer|family|drawing|dr[ae]ssing|study|library|garage|parking|car porch|porch|prayer|servant|maid|guest|pantry|laundry|utility|office|entry|entrance|passage|corridor|hall|lounge)\b/i;
/** Notes that stand in a plan but name no room. */
const NOT_ROOM = /^(up|dn|down|tv|ac|wm|dw|ref|r\.?\s?fr\.?|fridge|void\??|open to( sky)?|sky|cabinet|shelf|wardrobe|dinner wagon|enter?ance|entry|lift|stairs?|[^a-z]*[a-z]?[^a-z]*)$|\b(floor plan|lay\s?out|scale|drawing no|sheet|elevation|section)\b/i;
const SHORT: Record<string, string> = { VER: 'Verandah', GBED: 'Guest bed', 'G.BED': 'Guest bed', MBED: 'Master bed', 'M.BED': 'Master bed', CBED: 'Child bed', 'C.BED': 'Child bed', DRASSING: 'Dressing' };

/** Two lengths with an x between them, at the end of a text. */
function sizeIn(text: string): { size: [number, number]; name: string } | null {
  const parts = /^(.*?)((?:\d+\s*'[\s-]*(?:\d[\d\s/.]*"?)?|\d[\d.]*\s*(?:mm|m)?))\s*[x×*]\s*((?:\d+\s*'[\s-]*(?:\d[\d\s/.]*"?)?|\d[\d.]*\s*(?:mm|m)?))\s*$/i.exec(text.slice(0, 200));
  if (!parts) return null;
  const length = (s: string) => parseLength(s.trim()) ?? (/^\d{4,5}$/.test(s.trim()) ? Number(s) : null), a = length(parts[2]), b = length(parts[3]);
  return a && b && a >= 500 && b >= 500 && a <= 50_000 && b <= 50_000 ? { size: [a, b], name: parts[1].trim() } : null;
}
export const namesRoom = (text: string) => sizeIn(text) !== null || !NOT_ROOM.test(text.trim()) && ROOM.test(text);

const tidy = (text: string) => { const name = text.replace(/\s+/g, ' ').replace(/^[\s:;,-]+|[\s:;,-]+$/g, ''); return SHORT[name.toUpperCase()] ?? name; };

/** Names with their written size. The size may stand in the same text, or in a text of its own just under or over the name. */
export function roomLabels(labels: Label[]): RoomLabel[] {
  const sizes: { size: [number, number]; label: Label }[] = [], names: RoomLabel[] = [];
  for (const label of labels) {
    const found = sizeIn(label.text), name = tidy(found ? found.name : label.text);
    if (found && !name) { sizes.push({ size: found.size, label }); continue; }
    // A text that starts with a number is a size or a mark, not a name.
    if (!found && (/^\s*(x\s*)?\d/i.test(label.text) || NOT_ROOM.test(name) && !/^lift/i.test(name))) continue;
    names.push({ name, x: label.x, y: label.y, height: label.height, ...(found ? { written: found.size } : {}) });
  }
  const pairs = sizes.flatMap(s => names.filter(n => !n.written).map(n => ({ s, n, away: Math.hypot((n.x - s.label.x) / 2, n.y - s.label.y) })).filter(p => p.away <= 3.5 * Math.max(p.n.height, s.label.height))).sort((a, b) => a.away - b.away);
  const used = new Set<object>();
  for (const { s, n } of pairs) if (!used.has(s) && !n.written) { used.add(s); n.written = s.size; }
  return names;
}
