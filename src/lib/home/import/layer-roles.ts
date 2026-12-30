/** What each layer of a drawing holds. Known names are certain; similar names are only proposed, and the user can change them. Pure. */
import type { Label } from './drawing.ts';
import { namesRoom } from './room-names.ts';

export const ROLES = { wall: 'Walls', column: 'Columns', window: 'Windows', parapet: 'Parapets', door: 'Doors', open: 'Openings without a door', beam: 'Beams', void: 'Voids', stairs: 'Stairs', furniture: 'Furniture', builtin: 'Built-in furniture', room: 'Room names', note: 'Notes', unmeasured: 'Not measured', ignore: 'Not used' } as const;
export type Role = keyof typeof ROLES;
export type Roles = Record<string, Role>;

const KNOWN: Record<string, Role> = {
  'A-WALL': 'wall', 'S-COLS': 'column', 'A-GLAZ': 'window', 'A-WALL-PRHT': 'parapet', 'A-DOOR': 'door', 'A-DOOR-OPEN': 'open', 'S-BEAM': 'beam', 'A-FLOR-VOID': 'void', 'A-FLOR-STRS': 'stairs',
  'A-FURN': 'furniture', 'A-EQPM': 'furniture', 'P-FIXT': 'furniture', 'A-FLOR-CASE': 'builtin', 'A-ANNO-ROOM': 'room', 'A-ANNO-NOTE': 'note', 'A-FLOR-UNKN': 'unmeasured',
};
const LIKE: [RegExp, Role][] = [
  [/ha?t?ch|patt|dim|title|ttlb|border|grid|axis|defpoints|symb|elec|light/i, 'ignore'], [/parapet|railing|prht/i, 'parapet'], [/room.*(name|text|tag)|area.*text/i, 'room'], [/wall|brick/i, 'wall'], [/col(u?mn?)?s?\b|pillar/i, 'column'], [/glaz|glass|window|\bwin/i, 'window'],
  [/open/i, 'open'], [/door/i, 'door'], [/beam/i, 'beam'], [/void/i, 'void'], [/stair|strs/i, 'stairs'], [/cabinet|casework|built/i, 'builtin'], [/furn|\bfur\d*\b|sanit|fixt|plumb|eqpm|equip/i, 'furniture'], [/room/i, 'room'],
];
export type RoleGuess = { roles: Roles; /** Layers whose use was only guessed from a similar name. */ guessed: string[]; /** Layers with no known use. */ unknown: string[] };
/** With the texts, a layer without a known name that holds room names is found too. */
export function guessRoles(layers: string[], labels: Label[] = []): RoleGuess {
  const rooms = new Map<string, number>();
  for (const label of labels) if (namesRoom(label.text)) rooms.set(label.layer, (rooms.get(label.layer) ?? 0) + 1);
  const roles: Roles = {}, guessed: string[] = [], unknown: string[] = [];
  for (const layer of layers) {
    // A drawing used inside another one has names such as "plan|A-WALL" or "plan$0$A-WALL".
    const own = layer.replace(/^.*[|]/, '').replace(/^.*\$\d+\$/, '').toUpperCase();
    if (Object.hasOwn(KNOWN, own)) { roles[layer] = KNOWN[own]; continue; }
    const like = /^A-ANNO-/.test(own) || own === '0' ? 'ignore' : LIKE.find(([test]) => test.test(own))?.[1] ?? ((rooms.get(layer) ?? 0) >= 2 ? 'room' : undefined);
    roles[layer] = like ?? 'ignore';
    if (!like) unknown.push(layer); else if (like !== 'ignore') guessed.push(layer);
  }
  return { roles, guessed, unknown };
}
