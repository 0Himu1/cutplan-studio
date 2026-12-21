/** Generate a local comparison sheet. No source render leaves the reference directory. */
import { readFileSync, writeFileSync } from 'node:fs';
import { studioKitchen, studies, refName } from '../src/lib/home/kitchen-references.ts';
import { buildKitchen } from '../src/lib/home/kitchen-parts.ts';
import { boxCorners } from '../src/lib/home/kitchen-review.ts';
import { runGeometry } from '../src/lib/home/kitchen.ts';

const tracker = readFileSync('docs/reference-study/tracker.md', 'utf8');
const colors = {
  metal: '#505966',
  glass: '#90abb8',
  frame: '#f2f0e8',
  screen: '#181a1e',
  sage: '#94b9ae',
  blush: '#d9afa9',
  'cab-front': '#b68962',
  'cab-body': '#ebdfce',
  'cab-back': '#bead94',
  strip: '#ffd86b',
};
function render(k, parts) {
  const faces = [];
  const mid = runGeometry(k)[k.runs.length === 3 ? 1 : 0].angle;
  const a = mid + (k.runs.length === 2 ? 0.65 : 0.12);
  for (const p of parts) {
    const vertices = [-1, 1].flatMap((sign) =>
      boxCorners(p).map((v) => {
        const x = v.x * Math.cos(a) + v.y * Math.sin(a),
          y = v.y * Math.cos(a) - v.x * Math.sin(a),
          z = p.center.z + (sign * p.size.z) / 2;
        return { x, y: y * 0.24 - z * 0.97, d: y * 0.97 + z * 0.24 };
      }),
    );
    for (const [n, idx] of [
      [0, 1, 5, 4],
      [1, 2, 6, 5],
      [2, 3, 7, 6],
      [3, 0, 4, 7],
      [4, 5, 6, 7],
    ].entries()) {
      const f = idx.map((i) => vertices[i]);
      if (n < 4 && f[0].x <= f[1].x) continue;
      faces.push({
        d: f.reduce((sum, v) => sum + v.d, 0) / 4,
        pts: f.map((v) => Math.round(v.x) + ',' + Math.round(v.y)).join(' '),
        fill: colors[p.material] ?? '#bbb',
        vertices: f,
      });
    }
  }
  const xs = faces.flatMap((f) => f.vertices.map((v) => v.x)),
    ys = faces.flatMap((f) => f.vertices.map((v) => v.y)),
    x = Math.min(...xs) - 80,
    y = Math.min(...ys) - 80;
  return (
    '<svg viewBox="' +
    [x, y, Math.max(...xs) - x + 80, Math.max(...ys) - y + 80].join(' ') +
    '">' +
    faces
      .sort((a, b) => a.d - b.d)
      .map((f) => '<polygon points="' + f.pts + '" fill="' + f.fill + '" stroke="#47515b" stroke-width="4"/>')
      .join('') +
    '</svg>'
  );
}
const cards = studies.map(([n, , title]) => {
  const ref = refName(n);
  const row = tracker
    .split(/\r?\n/)
    .find((r) => r.startsWith('| ' + ref + ' |'))
    .split('|')
    .map((c) => c.trim());
  const src = '../../Referances/Cabinets/Our%203D%20Designs/Kitchen%20cabinets/' + encodeURIComponent(row[2]);
  const k = studioKitchen(n),
    v = buildKitchen(k);
  return (
    '<article id="' +
    ref +
    '"><b>' +
    ref +
    ' · ' +
    title +
    '</b><div><img loading="lazy" alt="' +
    ref +
    '" src="' +
    src +
    '">' +
    render(k, v.parts) +
    '</div><small>' +
    v.panels.length +
    ' board parts · ' +
    k.runs.length +
    ' wall runs</small></article>'
  );
});
const page =
  '<!doctype html><meta charset="utf-8"><title>Kitchen reference studies</title><style>body{background:#eff2f4;color:#27333f;font:14px system-ui;margin:18px}h1{font-size:21px}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,440px),1fr));gap:12px}article{border-radius:9px;background:white;padding:10px;break-inside:avoid}article:target{outline:2px solid teal}div{display:flex;gap:4px;margin:8px 0}img,svg{width:49%;height:170px;object-fit:contain;background:#e8eaed}small{color:#4b5760}</style><h1>CutPlan Studio · Kitchen reference studies</h1><p>Original render at left. The study at right uses estimated sizes. Open its reference number in Home → Kitchen → Templates to edit it.</p><main>' +
  cards.join('') +
  '</main>';
writeFileSync('docs/reference-study/kitchen-review.html', page);
