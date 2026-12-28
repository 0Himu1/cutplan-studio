'use client';

import './kitchen.css';
import { useEffect, useMemo, useState } from 'react';
import { EditorDialog } from '../furniture/editor-dialog';
import { UnitOptions } from '../measurement/unit-provider';
import { formatMeasurement, lengthText, parseLength, type MeasurementUnit } from '@/lib/measurement';
import { wallOutline, walls, fromWallLocal, wallLength } from '@/lib/home/geometry';
import { emptyHome, type HomeData, type Vec } from '@/lib/home/model';
import {
  appliances,
  available,
  corners,
  depthOf,
  kitchenTemplate,
  layouts,
  mechanisms,
  opening,
  preserveSpans,
  resizeRun,
  runGeometry,
  shiftSupport,
  fittingDefaults,
  uses,
  validKitchen,
  type Kitchen,
  type Mechanism,
  type Opening,
  type Use,
} from '@/lib/home/kitchen';
import { buildKitchen, mm } from '@/lib/home/kitchen-parts';
import { inspectKitchen, kitchenPlanPoints } from '@/lib/home/kitchen-review';
import { KitchenFootprint, KitchenFront, KitchenImage, points } from './kitchen-drawings';
import { HomeViewport } from './home-viewport';
import { studies, studioKitchen, refName } from '@/lib/home/kitchen-references';
import { Workshop } from './kitchen-workshop';

const fit = { kind: 'fit' as const, serial: 1 };
const blankRooms: never[] = [];
const tabs = ['Layout', 'Openings', 'Levels', 'Templates', 'Review'] as const;
type Tab = (typeof tabs)[number];
const views = ['Plan', 'Elevation', '3D'] as const;
type View = (typeof views)[number];
function Field({
  label,
  value,
  change,
  unit,
}: {
  label: string;
  value: number;
  change: (v: number) => void;
  unit?: MeasurementUnit;
}) {
  const text = unit ? lengthText(value, unit) : String(mm(value));
  const [raw, setRaw] = useState<string | null>(null);
  return (
    <label>
      {label}
      <input
        value={raw ?? text}
        inputMode="decimal"
        aria-label={label}
        onChange={(e) => setRaw(e.target.value)}
        onFocus={(e) => e.target.select()}
        onBlur={() => {
          if (raw !== null && raw !== text) {
            const n = unit ? parseLength(raw, unit, true) : Number(raw);
            change(raw.trim() ? n : NaN);
          }
          setRaw(null);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
      />
    </label>
  );
}

export function KitchenEditor({
  home,
  initialId,
  initialBay,
  onSwitch,
  onApply,
  onClose,
  standalone = false,
}: {
  home: HomeData;
  initialId?: string;
  initialBay?: string;
  onSwitch: (id?: string) => void;
  onApply: (k: Kitchen[]) => void;
  onClose: () => void;
  standalone?: boolean;
}) {
  const kitchens = useMemo(() => home.kitchens ?? [], [home]),
    prior = kitchens.find((item) => item.id === initialId);
  const [k, set] = useState(() => prior ?? kitchenTemplate(0, 'k' + Date.now()));
  const [active, select] = useState(initialBay ?? k.runs[0].bays[0].id);
  const [tab, setTab] = useState<Tab>(initialBay ? 'Openings' : 'Layout'),
    [view, setView] = useState<View>('Plan');
  const [inside, setInside] = useState(false),
    [message, warn] = useState(''),
    [filter, search] = useState('');
  const [unit, setUnit] = useState<MeasurementUnit>('mm');
  const [progress, seek] = useState(0),
    [direction, play] = useState(0),
    [drawer, setDrawer] = useState(0);
  const [trace, draw] = useState<Vec[] | null>(null),
    [remove, askRemove] = useState(false);
  const [context, setContext] = useState(false);
  const [history, setHistory] = useState<Kitchen[]>([]);
  const fmt = (n: number) => formatMeasurement(mm(n), unit);
  const geom = runGeometry(k),
    g =
      geom.find((a) => a.r.id + '-corner' === active || a.bays.some((item) => item.b.id === active)) ?? geom[0];
  const j = Math.max(
      0,
      g.bays.findIndex((item) => item.b.id === active),
    ),
    b = g.bays[j].b,
    i = g.i;
  const built = useMemo(() => buildKitchen(k, drawer), [k, drawer]);
  const scene = useMemo(
    () => ({
      ...(context ? home : emptyHome()),
      kitchens: [...(context ? kitchens.filter((item) => item.id !== k.id) : []), k],
    }),
    [k, context, home, kitchens],
  );
  const warnings = useMemo(() => inspectKitchen(k, built.parts, home), [k, home, built]);
  const box = kitchenPlanPoints(k, home),
    height = k.height + k.gap + k.middleH + k.loftH;
  const dirty = JSON.stringify(prior) !== JSON.stringify(k);
  const errors = [...built.errors, ...warnings];
  const choose = (id: string) => {
    select(id);
    seek(0);
    play(0);
    setDrawer(0);
  };
  function update(fn: (next: Kitchen, bay: Opening) => void | boolean, fixed = false) {
    const next = structuredClone(k);
    if (
      fn(next, next.runs[i].bays[j]) === false ||
      !validKitchen(next) ||
      (fixed && !preserveSpans(next, k)) ||
      !validKitchen(next)
    ) {
      warn('That size or arrangement does not fit. Check the adjacent widths and available depth.');
      return false;
    }
    setHistory([...history.slice(-39), k]);
    set(next);
    warn('');
    return true;
  }
  const patch = (diff: Partial<Opening>) =>
    update((_, bay) => {
      Object.assign(bay, diff);
    });
  const field = (label: string, value: number, change: (v: number) => void, number = false) => (
    <Field key={label} label={label} value={value} change={change} unit={number ? undefined : unit} />
  );
  const global = (
    name:
      | 'height'
      | 'thickness'
      | 'depth'
      | 'service'
      | 'projection'
      | 'gap'
      | 'middleH'
      | 'loftH'
      | 'middle'
      | 'loft'
      | 'x'
      | 'y'
      | 'angle',
    label: string,
  ) =>
    field(
      label,
      k[name],
      (v) =>
        update((next) => {
          next[name] = v;
        }, name === 'depth'),
      name === 'angle',
    );
  const check = (label: string, on: boolean, change: (v: boolean) => void) => (
    <label className="kt-check">
      <input type="checkbox" checked={on} onChange={(e) => change(e.target.checked)} />
      {label}
    </label>
  );
  const addRun = () => {
    const id = 'ABC'[geom.length];
    if (
      update((next) => {
        next.runs.push({ id, corner: 'closed', bays: [opening(id + '1', 800), opening(id + '2', 800)] });
      })
    )
      choose(id + '1');
  };
  const use = (u: Use) => {
    patch({ ...fittingDefaults(u), hood: false, direct: false });
    seek(0);
    setDrawer(0);
  };
  const dims = (name: 'product' | 'second', label: string) => (
    <>
      <h4>{label}</h4>
      <div className="kt-grid">
        {['Width', 'Height', 'Depth'].map((s, n) =>
          field(label + ' ' + s.toLowerCase(), b[name][n], (v) =>
            update((_, o) => {
              o[name][n] = v;
            }),
          ),
        )}
      </div>
    </>
  );
  const selectBay = (name: string) => {
    choose(name);
    setTab(name.endsWith('-corner') ? 'Layout' : 'Openings');
  };
  useEffect(() => {
    if (!direction) return;
    let frame = 0;
    const start = performance.now(),
      from = progress;
    const tick = (time: number) => {
      const p = Math.min(1, Math.max(0, from + (direction * Math.max(0, time - start)) / 1500));
      seek(p);
      if (direction > 0 ? p >= 1 : p <= 0) play(0);
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // A playback starts from the frame visible when the user presses play.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [direction]);
  function animate(dir: number) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      seek(dir > 0 ? 1 : 0);
      play(0);
    } else play(dir);
  }
  const animation = (
    <div className="kt-motion">
      <strong>{active}</strong>
      <button onClick={() => animate(-1)}>Close</button>
      <button onClick={() => play(0)}>Pause</button>
      <button onClick={() => animate(1)}>Open</button>
      <input
        type="range"
        min={0}
        max={100}
        value={progress * 100}
        aria-label="Opening progress"
        onChange={(e) => {
          play(0);
          seek(+e.target.value / 100);
        }}
      />
      {b.use === 'drawers' && (
        <select
          aria-label="Inner drawer"
          value={drawer}
          onChange={(e) => {
            play(0);
            seek(Math.min(0.5, progress));
            setDrawer(+e.target.value);
          }}
        >
          {Array.from({ length: b.baskets }, (_, n) => (
            <option key={n} value={n}>
              Drawer {n + 1}
            </option>
          ))}
        </select>
      )}
      {check('In room', context, setContext)}
    </div>
  );
  function tracePoint(p: Vec) {
    if (!trace) return;
    if (!trace.length) {
      draw([p]);
      return;
    }
    const a = trace.at(-1)!,
      first = trace[0],
      angle =
        trace.length === 1
          ? Math.round((Math.atan2(p.y - a.y, p.x - a.x) * 2) / Math.PI) * 90
          : k.angle + (trace.length - 1) * 90;
    const c = Math.cos((angle * Math.PI) / 180),
      s = Math.sin((angle * Math.PI) / 180),
      dist = Math.round(((p.x - a.x) * c + (p.y - a.y) * s) / 10) * 10;
    if (dist < 500) {
      warn('Trace clockwise. Pick a point at least 500 mm along the next wall.');
      return;
    }
    const index = trace.length - 1,
      id = 'ABC'[index];
    if (
      update((next) => {
        if (!index) {
          next.angle = angle;
          next.x = first.x;
          next.y = first.y;
          next.runs = [];
        } else if (!resizeRunForTurn(next, index - 1)) return false;
        const clear = dist - (index ? k.depth : 0);
        if (clear < 100) return false;
        const count = Math.ceil(clear / 1000);
        next.runs.push({
          id,
          corner: 'closed',
          bays: Array.from({ length: count }, (_, n) => ({
            ...opening(id + (n + 1), clear / count),
            support: 0,
          })),
        });
      })
    ) {
      draw(index === 2 ? null : [...trace, { x: a.x + c * dist, y: a.y + s * dist }]);
      choose(id + '1');
    }
  }
  function resizeRunForTurn(next: Kitchen, index: number) {
    const prev = next.runs[index].bays;
    let diff = next.depth;
    for (const o of [...prev].reverse()) {
      const trim = Math.min(diff, o.width - 100);
      o.width -= trim;
      diff -= trim;
    }
    return diff < 0.01;
  }
  const preview = (
    <div className="kt-preview">
      <div className="kt-bar">
        {views.map((name) => (
          <button
            key={name}
            aria-pressed={view === name}
            onClick={() => {
              setView(name);
              draw(null);
            }}
          >
            {name}
          </button>
        ))}
        {view === 'Elevation' && check('Inside', inside, setInside)}
        {view === 'Plan' && (
          <button onClick={() => draw(trace ? null : [])}>{trace ? 'End trace' : 'Trace walls'}</button>
        )}
      </div>
      <div className="kt-scene">
        {view === 'Plan' ? (
          <svg
            viewBox={box.join(' ')}
            aria-label="Kitchen plan"
            style={{ cursor: trace ? 'crosshair' : undefined }}
            onClick={(e) => {
              if (!trace) return;
              const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(
                e.currentTarget.getScreenCTM()!.inverse(),
              );
              tracePoint({ x: Math.round(pt.x / 10) * 10, y: Math.round(pt.y / 10) * 10 });
            }}
          >
            {walls(home).map((w) => (
              <polygon key={w.id} points={points(wallOutline(home, w))} fill="#798792" />
            ))}
            <KitchenFootprint k={k} active={active} fmt={fmt} select={trace ? undefined : selectBay} />
            {trace?.map((v, n) => (
              <circle key={n} cx={v.x} cy={v.y} r={40} fill="#4f46e5" />
            ))}
          </svg>
        ) : view === 'Elevation' ? (
          <svg
            aria-label="Kitchen elevation"
            viewBox={[-90, -height - 100, g.length + 180, height + 200].join(' ')}
          >
            <KitchenFront
              k={k}
              index={i}
              parts={built.parts}
              inside={inside}
              active={active}
              select={selectBay}
            />
          </svg>
        ) : (
          <HomeViewport
            home={scene}
            rooms={blankRooms}
            mode="orbit"
            cutaway
            bright
            openAll={false}
            selectedId={null}
            walkStart={null}
            viewCommand={fit}
            inspection={{ bay: 'kitchen:' + k.id + ':' + active, progress, drawer }}
            onSelect={(id) => {
              if (id?.startsWith('kitchen:' + k.id + ':')) selectBay(id.split(':')[2]);
            }}
            onUnavailable={() => {
              warn('3D unavailable. Use Plan and Elevation.');
              setView('Elevation');
            }}
          />
        )}
      </div>
      {trace && (
        <p>
          {trace.length
            ? 'Click the next endpoint clockwise. Finish after one, two or three walls.'
            : 'Click a starting point, then the end of the first wall. This replaces the draft runs.'}
        </p>
      )}
      {view === '3D' && animation}
      <div className="kt-picks">
        <div className="kt-bar">
          {geom.map((a) => (
            <button key={a.r.id} aria-pressed={i === a.i} onClick={() => choose(a.bays[0].b.id)}>
              {a.r.id} · {fmt(a.length)}
            </button>
          ))}
        </div>
        <div className="kt-bar">
          {g.bays.map(({ b: o }) => (
            <button key={o.id} aria-pressed={active === o.id} onClick={() => selectBay(o.id)}>
              {o.id} · {uses[o.use]}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
  const layout = (
    <>
      <h3>Construction</h3>
      <div className="kt-bar">
        {['Slab', 'Modular'].map((label, n) => (
          <button
            key={label}
            aria-pressed={k.slab === (n === 0)}
            onClick={() =>
              update((next) => {
                next.slab = n === 0;
                next.thickness = n ? 38 : 80;
              }, true)
            }
          >
            {label}
          </button>
        ))}
      </div>
      <div className="kt-grid">
        {global('depth', 'Finished depth')}
        {global('height', 'Finished height')}
        {global('thickness', 'Top thickness')}
        {global('service', 'Service gap')}
        {global('projection', 'Front projection')}
        <label>
          Finish
          <select
            value={k.finish}
            onChange={(e) =>
              update((next) => {
                next.finish = e.target.value as Kitchen['finish'];
              })
            }
          >
            {['oak', 'cream', 'charcoal', 'blush', 'sage'].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
      </div>
      <p>
        Available box depth <b>{fmt(available(k))}</b>. The finished depth includes projection and service
        space.
      </p>
      <h3>Wall {g.r.id}</h3>
      <div className="kt-grid">
        {field('Wall length', g.length, (v) => update((next) => resizeRun(next, i, v)))}
        {g.end > 0 && (
          <label>
            Corner to {geom[i + 1].r.id}
            <select
              aria-label="Corner type"
              value={g.r.corner}
              onChange={(e) =>
                update((next) => {
                  next.runs[i].corner = corners[e.target.selectedIndex];
                }, true)
              }
            >
              {['Closed void', 'Blind · first wall', 'Blind · return', 'Connected doors'].map((v, n) => (
                <option key={v} value={corners[n]}>
                  {v}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {g.end > 0 && (
        <div className="kt-bar">
          <span>
            Reserves {fmt(g.end)} + {fmt(geom[i + 1].start)}
          </span>
          <button
            onClick={() => {
              choose(g.r.id + '-corner');
              setView('3D');
            }}
          >
            Test corner
          </button>
        </div>
      )}
      <div className="kt-bar">
        {geom.length < 3 && <button onClick={addRun}>+ Return</button>}
        {geom.length > 1 && (
          <button
            onClick={() => {
              update((next) => {
                next.runs.pop();
              });
              choose(k.runs[0].bays[0].id);
            }}
          >
            Remove last wall
          </button>
        )}
      </div>
      <h3>Position in Home</h3>
      {!standalone && (
        <select
          aria-label="Place on wall"
          value=""
          onChange={(e) => {
            const [id, side] = e.target.value.split('|'),
              wall = home.elements[id];
            if (wall?.kind !== 'wall') return;
            const p = fromWallLocal(
              home,
              wall,
              side === 'left' ? 100 : wallLength(home, wall) - 100,
              ((side === 'left' ? 1 : -1) * wall.thickness) / 2,
            );
            const a = home.nodes[wall.startNode],
              b = home.nodes[wall.endNode];
            update((next) => {
              next.x = p.x;
              next.y = p.y;
              next.angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI + (side === 'left' ? 0 : 180);
            });
          }}
        >
          <option value="">Align first run to a wall…</option>
          {walls(home).flatMap((wall, n) =>
            ['left', 'right'].map((s) => (
              <option key={wall.id + s} value={wall.id + '|' + s}>
                Wall {n + 1} · {s} · {fmt(wallLength(home, wall))}
              </option>
            )),
          )}
        </select>
      )}
      <div className="kt-grid">
        {global('x', 'Start X')}
        {global('y', 'Start Y')}
        {global('angle', 'Rotation °')}
      </div>
    </>
  );
  const levels = (
    <>
      <h3>Kitchen defaults</h3>
      <div className="kt-grid">
        {field('Lower depth', k.lower ?? available(k), (v) =>
          update((next) => {
            next.lower = v;
          }),
        )}
        <button
          onClick={() =>
            update((next) => {
              delete next.lower;
            })
          }
        >
          Fit counter depth
        </button>
        {global('middle', 'Middle depth')}
        {global('loft', 'Loft depth')}
        {global('gap', 'Work gap')}
        {global('middleH', 'Middle height')}
        {global('loftH', 'Loft height')}
      </div>
      <p>
        Middle starts at {fmt(k.height + k.gap)} · top at {fmt(height)}
      </p>
      <h3>{b.id} · Individual depths</h3>
      {(['lower', 'middle', 'loft'] as const).map((t) => (
        <div className="kt-grid" key={t}>
          {field(b.id + ' ' + t, depthOf(k, b, t), (v) => patch({ [t]: v }))}
          <button
            disabled={b[t] === undefined}
            onClick={() =>
              update((_, o) => {
                delete o[t];
              })
            }
          >
            {b[t] === undefined ? 'Inherited' : 'Use kitchen default'}
          </button>
        </div>
      ))}
      {check('Omit middle row', b.hideMiddle, (v) => patch({ hideMiddle: v }))}
      {check('Omit loft', b.hideLoft, (v) => patch({ hideLoft: v }))}
      {check('Glass middle fronts', b.glass, (v) => patch({ glass: v, openMiddle: false }))}
      {check('Open middle shelves', !!b.openMiddle, (v) => patch({ openMiddle: v, glass: false }))}
      {check('Under-cabinet light', !!b.lit, (v) => patch({ lit: v }))}
    </>
  );
  const pantry = mechanisms.includes(b.use as Mechanism);
  const openings = (
    <>
      <h3>
        {b.id} · {fmt(b.width)} clear
      </h3>
      <div className="kt-grid">
        {field('Opening width', b.width, (v) => patch({ width: v }))}
        {k.slab &&
          j < g.bays.length - 1 &&
          field('Support width', b.support, (v) =>
            update((next) => {
              next.runs[i].bays[j].support = v;
            }, true),
          )}
        {k.slab &&
          j < g.bays.length - 1 &&
          field('Support position', g.bays[j].offset + b.width, (v) =>
            update((next) => shiftSupport(next.runs[i], j, v - g.bays[j].offset)),
          )}
        {field('Lower shelves', b.shelves, (v) => patch({ shelves: v }), true)}
      </div>
      {k.slab &&
        ['storage', 'sink', 'hob', 'cooker', 'bottle', 'hood'].includes(b.use) &&
        check('Fit shutters directly to supports', b.direct, (v) => patch({ direct: v }))}
      <div className="kt-bar">
        <button
          disabled={g.bays.length >= 16}
          onClick={() => {
            let n = 1;
            while (g.bays.some((o) => o.b.id === g.r.id + n)) n++;
            const id = g.r.id + n;
            if (
              update((next) => {
                next.runs[i].bays.splice(j + 1, 0, opening(id));
              })
            )
              choose(id);
          }}
        >
          + Opening
        </button>
        <button
          disabled={g.bays.length === 1}
          onClick={() => {
            update((next) => {
              next.runs[i].bays.splice(j, 1);
            });
            choose(g.bays[j ? 0 : 1].b.id);
          }}
        >
          Remove opening
        </button>
      </div>
      <label>
        Fitting or appliance
        <select aria-label="Fitting or appliance" value={b.use} onChange={(e) => use(e.target.value as Use)}>
          {Object.entries(uses).map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      {check('Right hinge', b.right, (v) => patch({ right: v }))}
      {pantry && (
        <>
          <h4>Pantry fittings</h4>
          <div className="kt-grid">
            {field(
              'Basket count',
              b.baskets,
              (v) => {
                patch({ baskets: v });
                setDrawer(0);
              },
              true,
            )}
            {field('Basket spacing', b.pitch, (v) => patch({ pitch: v }))}
            {field('Travel', b.travel, (v) => patch({ travel: v }))}
            {field('Required clear width', b.required, (v) => patch({ required: v }))}
          </div>
          {b.use === 'hinged' && check('Linked rear rack', b.linked, (v) => patch({ linked: v }))}
          <button
            onClick={() => {
              setView('3D');
              animate(1);
            }}
          >
            Preview opening
          </button>
        </>
      )}
      {Object.hasOwn(appliances, b.use) && (
        <>
          <p>Example dimensions. Check the selected product’s installation drawing.</p>
          {dims('product', b.use === 'stack' ? 'Oven' : uses[b.use])}
          {b.use === 'stack' && dims('second', 'Microwave')}
          {field('Installation gap', b.clearance, (v) => patch({ clearance: v }))}
          {['sink', 'hob'].includes(b.use) && (
            <div className="kt-grid">
              {field('Cutout width', b.cutW, (v) => patch({ cutW: v }))}
              {field('Cutout depth', b.cutD, (v) => patch({ cutD: v }))}
              {field('Across offset', b.cutX, (v) => patch({ cutX: v }))}
              {field('Depth offset', b.cutY, (v) => patch({ cutY: v }))}
            </div>
          )}
        </>
      )}
      {['storage', 'hob', 'cooker'].includes(b.use) &&
        check('Hood in middle row', b.hood, (v) => patch({ hood: v, second: [...appliances.hood] }))}
      {b.hood && dims('second', 'Hood')}
      <details>
        <summary>Browse 3D appliances</summary>
        <div className="kt-cards">
          {Object.keys(appliances).map((name) => {
            const example = kitchenTemplate(1);
            example.runs = [{ id: 'A', corner: 'closed', bays: [opening('A1', 840, name as Use)] }];
            return (
              <button
                key={name}
                onClick={() => {
                  use(name as Use);
                  setView('3D');
                }}
              >
                <KitchenImage k={example} />
                {uses[name as Use]}
              </button>
            );
          })}
        </div>
      </details>
    </>
  );
  const [drafts, readDrafts] = useState<Kitchen[]>([]);
  const templates = (
    <>
      {!standalone && (
        <button
          onClick={() => {
            try {
              const list = JSON.parse(localStorage.getItem('cutplan.kitchen-drafts.v1') ?? '[]');
              if (!Array.isArray(list) || !list.every(validKitchen)) throw Error();
              readDrafts(list);
              warn(list.length ? '' : 'No saved kitchen drafts on this browser.');
            } catch {
              warn('Cannot read kitchen drafts.');
            }
          }}
        >
          Load cabinet editor drafts
        </button>
      )}
      {drafts.map((a, n) => (
        <button
          key={a.id}
          onClick={() => {
            update((next) => {
              Object.assign(next, structuredClone(a), { id: k.id, x: k.x, y: k.y, angle: k.angle });
            });
            choose(a.runs[0].bays[0].id);
            setTab('Layout');
          }}
        >
          Draft {n + 1} · {a.slab ? 'Slab' : 'Modular'} · {a.runs.length} walls
        </button>
      ))}
      <input
        type="search"
        aria-label="Find kitchen layout"
        placeholder="Search layout, fitting or construction"
        value={filter}
        onChange={(e) => search(e.target.value)}
      />
      {check('Inside view', inside, setInside)}
      <label>
        Studio references
        <select
          value=""
          aria-label="Studio reference"
          onChange={(e) => {
            if (!e.target.value) return;
            const example = studioKitchen(Number(e.target.value), k.id);
            update((next) => {
              Object.assign(next, example, { x: k.x, y: k.y, angle: k.angle });
            });
            choose(example.runs[0].bays[0].id);
            setTab('Layout');
            setView('Plan');
          }}
        >
          <option value="">Explore 61 study layouts…</option>
          {studies.map(([id, , title]) => (
            <option key={id} value={id}>
              {refName(id)} · {title}
            </option>
          ))}
        </select>
      </label>
      <small>Studio layouts approximate visible features. Check each measurement on site.</small>
      <p>
        Choosing a layout replaces the draft runs. Room position stays in place. Review the new dimensions
        before applying.
      </p>
      <div className="kt-cards">
        {layouts.map((name, n) => {
          const example = kitchenTemplate(n, k.id);
          if (
            ![
              name,
              example.slab ? 'slab' : 'modular',
              ...example.runs.flatMap((r) => r.bays.map((a) => uses[a.use])),
            ]
              .join(' ')
              .toLowerCase()
              .includes(filter.toLowerCase())
          )
            return null;
          return (
            <button
              key={name}
              onClick={() => {
                update((next) => {
                  Object.assign(next, example, {
                    x: k.x,
                    y: k.y,
                    angle: k.angle,
                    finish: prior || k.finish !== 'oak' ? k.finish : example.finish,
                  });
                });
                choose('A1');
                setTab('Layout');
                setView('Plan');
              }}
            >
              <KitchenImage k={example} inside={inside} />
              <b>{name}</b>
              <small>
                {runGeometry(example)
                  .map((item) => fmt(item.length))
                  .join(' × ')}
              </small>
            </button>
          );
        })}
      </div>
    </>
  );
  return (
    <EditorDialog title="Kitchen studio" onClose={onClose}>
      <section className="kt">
        <div className="kt-tools">
          {kitchens.length > 0 && (
            <select
              aria-label="Kitchen"
              value={prior?.id ?? ''}
              onChange={(e) => {
                if (
                  !dirty ||
                  !history.length ||
                  window.confirm('Discard the current preview and switch kitchens?')
                )
                  onSwitch(e.target.value || undefined);
              }}
            >
              {kitchens.map((k, n) => (
                <option value={k.id} key={k.id}>
                  Kitchen {n + 1}
                </option>
              ))}
              {kitchens.length < 12 && <option value="">+ New kitchen</option>}
            </select>
          )}
          <select
            value={unit}
            onChange={(e) => setUnit(e.target.value as MeasurementUnit)}
            aria-label="Kitchen units"
          >
            <UnitOptions />
          </select>
          <button
            disabled={!history.length}
            onClick={() => {
              const prev = history.at(-1);
              setHistory(history.slice(0, -1));
              if (prev) {
                set(prev);
                choose(prev.runs[0].bays[0].id);
                warn('');
              }
            }}
          >
            Undo edit
          </button>
          {prior && (
            <button onClick={() => askRemove(!remove)}>{remove ? 'Keep kitchen' : 'Remove kitchen'}</button>
          )}
          {remove && (
            <button className="btn btn-danger" onClick={() => onApply(kitchens.filter((a) => a.id !== k.id))}>
              Confirm removal
            </button>
          )}
        </div>
        <div className="kt-body">
          {preview}
          <div className="kt-side">
            <nav>
              {tabs.map((name) => (
                <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}>
                  {name}
                </button>
              ))}
            </nav>
            <div key={tab + b.id} className="kt-fields">
              {tab === 'Layout' ? (
                layout
              ) : tab === 'Openings' ? (
                openings
              ) : tab === 'Levels' ? (
                levels
              ) : tab === 'Templates' ? (
                templates
              ) : (
                <Workshop
                  k={k}
                  prior={prior}
                  built={built}
                  errors={errors}
                  confirmed={!dirty}
                  choose={selectBay}
                />
              )}
              {errors.length > 0 && (
                <div className="kt-alert">
                  {errors.map((err) => (
                    <p key={err}>{err}</p>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
        <footer>
          <span role="status">
            {message || built.panels.length + ' board parts · ' + errors.length + ' checks to review'}
          </span>
          <button onClick={onClose}>Cancel</button>
          {tab !== 'Review' ? (
            <button className="btn btn-main" onClick={() => setTab('Review')}>
              Preview changes
            </button>
          ) : (
            <button
              className="btn btn-main"
              onClick={() => onApply(prior ? kitchens.map((a) => (a.id === k.id ? k : a)) : [...kitchens, k])}
            >
              {standalone ? 'Save kitchen draft' : 'Apply to Home'}
            </button>
          )}
        </footer>
      </section>
    </EditorDialog>
  );
}
