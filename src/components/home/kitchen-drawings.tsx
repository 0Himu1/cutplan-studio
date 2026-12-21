import { outlines, runGeometry, type Kitchen } from '@/lib/home/kitchen';
import { buildKitchen, mm, type KitchenPart } from '@/lib/home/kitchen-parts';
import { boxCorners } from '@/lib/home/kitchen-review';
import { toWallLocal } from '@/lib/home/geometry';
import type { HomeData, Vec } from '@/lib/home/model';
import type { FaceGeometry } from '@/lib/home/elevation';

export const points = (list: Vec[]) => list.map((p) => p.x + ',' + p.y).join(' ');
const color = (p: KitchenPart) =>
  (
    ({
      blush: '#dfb5ad',
      sage: '#92b3a2',
      strip: '#ffe4a5',
      metal: '#58646b',
      screen: '#202d35',
      glass: '#9bbbc7',
      frame: '#f6f1e7',
      'cab-front': '#be8a5b',
      'wood-dark': '#40515a',
      column: '#aab3bd',
      'cab-body': '#e6d8c8',
      'cab-back': '#cfb599',
    }) as Record<string, string>
  )[p.material] ?? '#e1dcd5';

export function KitchenFootprint({
  k,
  active,
  select,
  fmt = String,
}: {
  k: Kitchen;
  active?: string;
  select?: (id: string) => void;
  fmt?: (v: number) => string;
}) {
  return (
    <g>
      {outlines(k).map((p, i) => (
        <polygon key={i} points={points(p)} stroke="#41595d" strokeWidth={8} fill="#c4d5d4" />
      ))}
      {runGeometry(k).map(({ r, angle, origin, bays, length, end }) => (
        <g
          key={r.id}
          transform={'translate(' + origin.x + ' ' + origin.y + ') rotate(' + (angle * 180) / Math.PI + ')'}
        >
          {bays.map(({ offset, b, support }) => (
            <g key={b.id} onClick={() => select?.(b.id)} style={{ cursor: select ? 'pointer' : undefined }}>
              <rect
                x={offset}
                width={b.width}
                height={k.depth}
                fill={active === b.id ? '#98dacc' : '#e6d5be'}
                stroke="#746b60"
                strokeWidth={5}
              />
              {support > 0 && <rect x={offset + b.width} width={support} height={k.depth} fill="#535e69" />}
              {(b.use === 'hob' || b.use === 'sink') && (
                <rect
                  x={offset + (b.width - b.cutW) / 2 + b.cutX}
                  y={(k.depth - b.cutD) / 2 + b.cutY}
                  width={b.cutW}
                  height={b.cutD}
                  rx={25}
                  fill={b.use === 'sink' ? '#a9c5ce' : '#596570'}
                />
              )}
              <text
                x={offset + b.width / 2}
                y={k.depth * 0.52}
                textAnchor="middle"
                fontWeight="bold"
                fill={b.use === 'hob' ? 'white' : '#263744'}
                fontSize={Math.min(78, b.width * 0.28)}
              >
                {b.id}
              </text>
              <text
                x={offset + b.width / 2}
                y={-54}
                textAnchor="middle"
                fontSize={Math.min(70, b.width * 0.15)}
                fill="currentColor"
              >
                {fmt(mm(b.width))}
              </text>
            </g>
          ))}
          {end > 0 && (
            <text x={length - k.depth / 2} y={k.depth * 0.54} fill="#254548" fontSize={65} textAnchor="middle">
              {r.corner}
            </text>
          )}
        </g>
      ))}
    </g>
  );
}

export function KitchenFront({
  k,
  index,
  parts,
  inside = false,
  active,
  select,
}: {
  k: Kitchen;
  index: number;
  parts: KitchenPart[];
  inside?: boolean;
  active?: string;
  select?: (v: string) => void;
}) {
  const g = runGeometry(k)[index];
  const c = Math.cos(g.angle),
    s = Math.sin(g.angle);
  const local = (p: KitchenPart) => ({
    u: (p.center.x - g.origin.x) * c + (p.center.y - g.origin.y) * s,
    v: (p.center.y - g.origin.y) * c - (p.center.x - g.origin.x) * s,
  });
  return (
    <g>
      {parts
        .filter((p) => p.run === g.r.id && !(inside && p.front))
        .sort((a, b) => local(a).v + a.size.y / 2 - local(b).v - b.size.y / 2)
        .map((p, i) => (
          <rect
            key={i}
            x={local(p).u - p.size.x / 2}
            y={-p.center.z - p.size.z / 2}
            width={p.size.x}
            height={p.size.z}
            fill={color(p)}
            stroke={active === p.bay ? '#067866' : '#334155'}
            strokeWidth={active === p.bay ? 6 : 2}
            onClick={() => select?.(p.bay)}
          >
            <title>{p.bay + ' · ' + p.label}</title>
          </rect>
        ))}
    </g>
  );
}
export function KitchenWall({ home, g }: { home: HomeData; g: FaceGeometry }) {
  const wall = home.elements[g.face.wallId];
  if (wall?.kind !== 'wall') return null;
  return (
    <g pointerEvents="none">
      {home.kitchens?.map((k) => {
        const parts = buildKitchen(k).parts;
        return runGeometry(k).map(({ i, origin, point }) => {
          const { u, v } = toWallLocal(home, wall, origin);
          if (
            Math.abs(v * (g.face.side === 'left' ? 1 : -1) - wall.thickness / 2) > 10 ||
            Math.abs(g.toX(toWallLocal(home, wall, point(100, 0)).u) - g.toX(u) - 100) > 1
          )
            return null;
          return (
            <g key={k.id + i} transform={'translate(' + g.toX(u) + ' 0)'}>
              <KitchenFront k={k} index={i} parts={parts} />
            </g>
          );
        });
      })}
    </g>
  );
}

// Project actual closed parts into a lightweight cabinet thumbnail (no WebGL per card).
export function KitchenImage({ k, inside = false }: { k: Kitchen; inside?: boolean }) {
  const faces: { d: number; polygon: Vec[]; fill: string; shade: number }[] = [];
  const parts = buildKitchen(k).parts;
  const angle = k.runs.length === 3 ? Math.PI / 2 + 0.17 : k.runs.length === 2 ? 0.72 : -0.38,
    c = Math.cos(angle),
    s = Math.sin(angle);
  for (const p of parts) {
    if (inside && p.front) continue;
    const footprint = boxCorners(p),
      vertices = [-1, 1].flatMap((sign) =>
        footprint.map(({ x, y }) => ({
          x: x * c + y * s,
          y: (y * c - x * s) * 0.34 - p.center.z - (sign * p.size.z) / 2,
          d: y * c - x * s + (p.center.z + (sign * p.size.z) / 2) * 0.34,
        })),
      );
    for (const [j, ids] of [
      [0, 1, 5, 4],
      [1, 2, 6, 5],
      [2, 3, 7, 6],
      [3, 0, 4, 7],
      [4, 5, 6, 7],
    ].entries()) {
      const polygon = ids.map((i) => vertices[i]);
      if (j < 4 && polygon[0].x < polygon[1].x) continue;
      faces.push({
        d: polygon.reduce((sum, p) => sum + p.d, 0) / 4,
        polygon,
        fill: color(p),
        shade: j === 4 ? 0.02 : j % 2 ? 0.21 : 0.07,
      });
    }
  }
  const vertices = faces.flatMap((f) => f.polygon),
    xs = vertices.map((p) => p.x),
    ys = vertices.map((p) => p.y),
    x = Math.min(...xs) - 90,
    y = Math.min(...ys) - 90;
  return (
    <svg aria-hidden="true" viewBox={[x, y, Math.max(...xs) - x + 90, Math.max(...ys) - y + 90].join(' ')}>
      {faces
        .sort((a, b) => a.d - b.d)
        .map((f, i) => (
          <g key={i}>
            <polygon points={points(f.polygon)} fill={f.fill} stroke="#434a4c" strokeWidth={4} />
            <polygon points={points(f.polygon)} fill="#101e28" opacity={f.shade} />
          </g>
        ))}
    </svg>
  );
}
