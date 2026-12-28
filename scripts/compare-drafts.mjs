/** Compares a plan read from drawing lines with the exact plan. */
import { wrongSize } from '../src/lib/home/import/check-home.ts';

const width = b => b.x1 - b.x0, height = b => b.y1 - b.y0;
const off = (a, b) => Math.max(Math.abs(a.x0 - b.x0), Math.abs(a.y0 - b.y0), Math.abs(a.x1 - b.x1), Math.abs(a.y1 - b.y1));

/** For each expected box: how far the faces of the found boxes are from it, taking all boxes of a kind together. Places in `other` are checked as their own kind. */
function regionErrors(kind, expected, found, other) {
  const all = [...expected, ...found, ...other].map(p => p.box), cuts = (a, b) => [...new Set(all.flatMap(box => [box[a], box[b]]))].sort((p, q) => p - q), xs = cuts('x0', 'x1'), ys = cuts('y0', 'y1'), nx = xs.length - 1, ny = ys.length - 1;
  const fill = list => { const cells = new Uint8Array(nx * ny); for (const { box } of list) for (let j = 0; j < ny; j++) if (ys[j] >= box.y0 && ys[j + 1] <= box.y1) for (let i = 0; i < nx; i++) if (xs[i] >= box.x0 && xs[i + 1] <= box.x1) cells[j * nx + i] = 1; return cells; };
  const want = fill(expected), have = fill(found), skip = fill(other), wrong = (i, j) => i >= 0 && j >= 0 && i < nx && j < ny && !skip[j * nx + i] && want[j * nx + i] !== have[j * nx + i], errors = new Map(expected.map(p => [p.id, 0]));
  let extra = 0;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (wrong(i, j)) {
    const error = wrongSize(wrong, xs, ys, i, j), near = expected.filter(({ box }) => box.x0 <= xs[i + 1] + 0.01 && box.x1 >= xs[i] - 0.01 && box.y0 <= ys[j + 1] + 0.01 && box.y1 >= ys[j] - 0.01);
    for (const p of near) errors.set(p.id, Math.max(errors.get(p.id), error));
    if (!near.length) extra = Math.max(extra, error);
  }
  return [...[...errors].map(([id, error]) => ({ kind, id, error })), ...(extra ? [{ kind: `extra ${kind}`, id: '-', error: extra }] : [])];
}
const itemBox = f => { const turned = f.front === 'left' || f.front === 'right', w = (turned ? f.depth : f.width) / 2, d = (turned ? f.width : f.depth) / 2; return { x0: f.x - w, y0: f.y - d, x1: f.x + w, y1: f.y + d }; };

export function compareDrafts(expected, found) {
  const errors = [], wrong = [];
  for (const [kind, key] of [['wall', 'walls'], ['column', 'columns'], ['parapet', 'parapets']]) errors.push(...regionErrors(kind, expected[key], found[key], kind === 'wall' ? [...expected.columns, ...expected.windows, ...expected.openings] : []));
  const pair = (kind, want, have, check) => {
    const rest = [...have];
    for (const part of want) {
      const best = rest.map(p => ({ p, error: off(part.box, p.box) })).sort((a, b) => a.error - b.error || Number(b.p.name === part.name) - Number(a.p.name === part.name))[0];
      if (!best || best.error > 100) { errors.push({ kind, id: part.id, error: Math.max(width(part.box), height(part.box)) }); wrong.push(`${kind} ${part.id} ${part.name ?? ''} is missing`); continue; }
      rest.splice(rest.indexOf(best.p), 1); errors.push({ kind, id: part.id, error: best.error });
      if (check) wrong.push(...check(part, best.p));
    }
    for (const p of rest) wrong.push(`${kind} ${p.id} ${p.name ?? ''} is not in the plan (${Math.round(width(p.box))} x ${Math.round(height(p.box))})`);
  };
  pair('window', expected.windows, found.windows);
  pair('opening', expected.openings, found.openings, (a, b) => ['kind', 'hinge', 'swing'].filter(k => a[k] !== b[k]).map(k => `opening ${a.id} ${k}: ${b[k]}, not ${a[k]}`));
  pair('beam', expected.beams, found.beams); pair('void', expected.voids, found.voids);
  pair('stairs', expected.stairs, found.stairs, (a, b) => a.treads === b.treads ? [] : [`stairs ${a.id} treads: ${b.treads}, not ${a.treads}`]);
  pair('unmeasured', expected.unmeasured, found.unmeasured, (a, b) => a.label === b.label ? [] : [`unmeasured: ${b.label}, not ${a.label}`]);
  const boxed = list => list.map(f => ({ ...f, box: itemBox(f) }));
  pair('furniture', boxed(expected.furniture), boxed(found.furniture), (a, b) => ['item', 'name', 'front', 'mirror'].filter(k => a[k] !== b[k]).map(k => `furniture ${a.id} ${a.name} ${k}: ${b[k]}, not ${a[k]}`));
  const names = list => list.map(r => r.name).sort().join(' | ');
  if (names(expected.rooms) !== names(found.rooms)) wrong.push(`rooms: ${names(found.rooms)}, not ${names(expected.rooms)}`);
  errors.sort((a, b) => b.error - a.error);
  return { errors, largest: errors[0]?.error ?? 0, wrong };
}
