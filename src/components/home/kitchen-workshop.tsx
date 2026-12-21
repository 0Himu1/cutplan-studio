import { buildKitchen, mm } from '@/lib/home/kitchen-parts';
import type { Kitchen } from '@/lib/home/kitchen';
import { boxCorners } from '@/lib/home/kitchen-review';
import { nestPanels } from '@/lib/furniture/nesting';
import { cabinetPreset } from '@/lib/furniture/presets';

function download(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
type Built = ReturnType<typeof buildKitchen>;
function obj(parts: Built['parts']) {
  const lines = ['# Closed kitchen in mm. Y up'];
  parts.forEach((p, n) => {
    lines.push('o ' + p.bay + '_' + n);
    for (const sign of [-1, 1])
      for (const { x, y } of boxCorners(p))
        lines.push('v ' + [x, p.center.z + (sign * p.size.z) / 2, y].map(mm).join(' '));
    for (const face of [
      [1, 2, 3, 4],
      [8, 7, 6, 5],
      [1, 5, 6, 2],
      [2, 6, 7, 3],
      [3, 7, 8, 4],
      [4, 8, 5, 1],
    ])
      lines.push('f ' + face.map((i) => i + n * 8).join(' '));
  });
  return lines.join('\n');
}
const size = (p: Built['panels'][number]) => [p.widthMm, p.heightMm, p.thicknessMm].join(' × ');
export function Workshop({
  k,
  prior,
  built,
  errors,
  confirmed,
  choose,
}: {
  k: Kitchen;
  prior?: Kitchen;
  built: Built;
  errors: string[];
  confirmed: boolean;
  choose: (id: string) => void;
}) {
  const before = prior ? buildKitchen(prior) : null;
  const bays = (v?: Kitchen) => v?.runs.flatMap((r) => r.bays) ?? [];
  const rows = [...new Set([...bays(prior), ...bays(k)].map((o) => o.id))];
  const plan = nestPanels(cabinetPreset('kitchen-base-doors'), built.panels);
  const lengths = built.panels.map((p) =>
    p.role === 'door'
      ? 2 * (p.heightMm + p.widthMm)
      : p.role === 'side'
        ? p.heightMm
        : p.role === 'back'
          ? 0
          : p.widthMm,
  );
  const ok = confirmed && !errors.length && !plan.unplaced.length && !plan.errors.length;
  const csv = [
    ['Part', 'Width mm', 'Height mm', 'Thickness mm', 'Exposed edge estimate mm', 'Slot'],
    ...built.panels.map((p, n) => [
      p.panelId,
      p.widthMm,
      p.heightMm,
      p.thicknessMm,
      lengths[n],
      p.materialSlot,
    ]),
  ]
    .map((row) => row.join(','))
    .join('\r\n');
  return (
    <>
      <h3>{confirmed ? 'Confirmed layout' : 'Confirmation preview'}</h3>
      <p>
        {before?.panels.length ?? 0} → {built.panels.length} board parts ·{' '}
        {mm(lengths.reduce((s, n) => s + n, 0) / 1000)} m estimated edging
      </p>
      {rows.map((id) => {
        const a = bays(prior).find((item) => item.id === id),
          b = bays(k).find((item) => item.id === id);
        const parts = (v: Built | null) => v?.panels.filter((p) => p.componentId === id).map(size) ?? [];
        const changed =
          JSON.stringify(parts(before)) !== JSON.stringify(parts(built)) ||
          JSON.stringify(a) !== JSON.stringify(b);
        if (!changed) return null;
        return (
          <button key={id} disabled={!b} onClick={() => choose(id)}>
            {id} · {a ? mm(a.width) : 'New'} → {b ? mm(b.width) + ' mm' : 'Removed'} · {parts(before).length} →{' '}
            {parts(built).length} parts
          </button>
        );
      })}
      {before && (
        <details>
          <summary>Previous part sizes</summary>
          {before.panels.map((p) => (
            <p key={p.panelId}>
              {p.label} · {size(p)}
            </p>
          ))}
        </details>
      )}
      <details>
        <summary>Proposed board list · mm</summary>
        {built.panels.map((p) => (
          <p key={p.panelId}>
            {p.label} · {size(p)}
          </p>
        ))}
      </details>
      {(
        [
          ['Hardware and appliances', built.purchases],
          ['Site work and cutouts', built.site],
        ] as const
      ).map(([label, items]) => (
        <details key={label}>
          <summary>
            {label} · {items.length}
          </summary>
          {items.map((a, i) => (
            <p key={i}>
              {a.bay} · {a.qty} × {a.item} · {a.spec}
            </p>
          ))}
        </details>
      ))}
      <h4>Sheet preview</h4>
      <p>
        1,219 × 2,438 mm · 4 mm kerf · {plan.sheets.length} sheets · {plan.unplaced.length} unplaced
      </p>
      {plan.errors.map((err) => (
        <p key={err}>{err}</p>
      ))}
      <p>
        {!confirmed
          ? 'Apply the layout and reopen Review for exports.'
          : !ok
            ? 'Resolve fit and stock issues before exporting.'
            : 'Review dimensions, finishes and edge allowances before cutting.'}
      </p>
      <div className="kt-bar">
        <button disabled={!ok} onClick={() => download('kitchen.csv', csv)}>
          Cut list CSV
        </button>
        <button disabled={!ok} onClick={() => download('kitchen.obj', obj(built.parts))}>
          Model OBJ
        </button>
        <button
          disabled={!ok}
          onClick={() =>
            download(
              'kitchen-schedule.json',
              JSON.stringify(
                { kitchen: k, hardware: built.purchases, site: built.site, nesting: plan },
                null,
                2,
              ),
            )
          }
        >
          Schedules + nesting
        </button>
      </div>
    </>
  );
}
