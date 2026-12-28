import type { Box, MeshMaterial, Motion } from './mesh-plan.ts';
import type { Panel } from '../furniture/cabinet.ts';
import { available, depthOf, mechanisms, runGeometry, uses, type Kitchen, type Mechanism } from './kitchen.ts';

export type KitchenPart = Box & { run: string; bay: string; label: string; front?: boolean; board?: Panel };
export type Schedule = { bay: string; item: string; qty: number; spec: string };
export const mm = (v: number) => Math.round(v * 1000) / 1000;
export function buildKitchen(k: Kitchen, drawer = 0) {
  const parts: KitchenPart[] = [],
    panels: Panel[] = [],
    purchases: Schedule[] = [],
    site: Schedule[] = [],
    errors: string[] = [];
  const base = k.height - k.thickness,
    mid = k.height + k.gap,
    loft = mid + k.middleH,
    top = loft + k.loftH;
  const d = k.depth,
    t = 18,
    finish: MeshMaterial =
      k.finish === 'oak'
        ? 'cab-front'
        : k.finish === 'cream'
          ? 'frame'
          : k.finish === 'charcoal'
            ? 'wood-dark'
            : k.finish;
  const runs = runGeometry(k),
    counts = new Map<string, number>();
  if (runs.length === 3 && runs[1].length <= 2 * d)
    errors.push('The returns overlap. Increase the middle wall length.');
  for (const { r, i, bays, point, angle, length, start, end } of runs) {
    let bay = r.id;
    const issue = (s: string) => errors.push(bay + ' · ' + s);
    const buy = (item: string, qty = 1, spec = '') => purchases.push({ bay, item, qty, spec });
    const record = (item: string, spec: string) => site.push({ bay, item, qty: 1, spec });
    const box = (
      label: string,
      x: number,
      y: number,
      z: number,
      w: number,
      depth: number,
      h: number,
      material: MeshMaterial,
      motion?: Motion,
    ): KitchenPart | undefined => {
      if (Math.min(w, h, depth) <= 0) {
        issue('Invalid size for ' + label);
        return;
      }
      const part: KitchenPart = {
        type: 'box',
        elementId: 'kitchen:' + k.id + ':' + bay,
        run: r.id,
        bay,
        label,
        center: { ...point(x + w / 2, y + depth / 2), z: z + h / 2 },
        size: { x: w, y: depth, z: h },
        angle,
        material,
        ...(motion ? { motion } : {}),
      };
      parts.push(part);
      return part;
    };
    const board = (
      role: Panel['role'],
      x: number,
      y: number,
      z: number,
      w: number,
      dep: number,
      h: number,
      motion?: Motion,
      glass = false,
    ) => {
      const front = role === 'door',
        back = role === 'back';
      const part = box(
        role,
        x,
        y,
        z,
        w,
        dep,
        h,
        glass ? 'glass' : front ? finish : back ? 'cab-back' : 'cab-body',
        motion,
      );
      if (!part) return;
      part.front = front;
      const side = role === 'side' || (front && w === t),
        flat = ['top', 'bottom', 'shelf'].includes(role);
      const widthMm = mm(side ? dep : w),
        heightMm = mm(flat ? dep : h);
      if (glass) {
        buy('Glass shutter', 1, widthMm + ' × ' + heightMm);
        return;
      }
      const prefix = 'kitchen/' + k.id + '/' + bay + '/' + role;
      const count = 1 + (counts.get(prefix) ?? 0);
      counts.set(prefix, count);
      const panelId = prefix + '-' + count;
      part.board = {
        panelId,
        componentId: bay,
        label: bay + ' ' + role,
        role,
        materialSlot: front ? 'front' : back ? 'back' : 'body',
        widthMm,
        heightMm,
        thicknessMm: back ? 6 : 18,
        grainAxis: 'none',
        allowedRotationsDeg: [0, 90],
        pose: {
          positionMm: [part.center.x, part.center.z, part.center.y],
          rotationRad: [flat ? -Math.PI / 2 : 0, -angle + (side ? Math.PI / 2 : 0), 0],
        },
      };
      panels.push(part.board);
    };
    const slide = (dist: number, delay = 0, n?: number): Motion => ({
      kind: 'slide',
      offset: { x: -Math.sin(angle) * dist, y: Math.cos(angle) * dist },
      start: delay,
      drawer: n,
    });
    const swing = (x: number, y: number, right: boolean, stop = 1): Motion => ({
      kind: 'swing',
      pivot: point(x, y),
      angle: ((right ? -1 : 1) * Math.PI) / 2,
      end: stop,
    });
    function carcass(
      x: number,
      z: number,
      w: number,
      h: number,
      dep: number,
      shelves: number,
      rear = 0,
      openBack = false,
    ) {
      for (const a of [x, x + w - t]) board('side', a, rear, z, t, dep, h);
      const inner = w - 2 * t;
      board('bottom', x + t, rear, z, inner, dep, t);
      if (openBack) {
        for (const y of [rear, rear + dep - 50]) board('top', x + t, y, z + h - t, inner, 50, t);
      } else {
        board('top', x + t, rear, z + h - t, inner, dep, t);
        board('back', x + t, rear, z + t, inner, 6, h - 2 * t);
      }
      for (let n = 1; n <= shelves; n++)
        board('shelf', x + t, rear + 8, z + (h * n) / (shelves + 1) - 9, inner, dep - 12, t);
    }
    function fronts(x: number, y: number, z: number, w: number, h: number, glass = false, right = false) {
      const count = Math.ceil(w / 600);
      for (let j = 0; j < count; j++) {
        const a = x + (j * w) / count + 2,
          size = w / count - 4,
          flip = count === 1 ? right : j % 2 === 1;
        const motion = swing(flip ? a + size : a, y + t, flip);
        if (glass) {
          board('door', a + 18, y, z + 20, size - 36, t, h - 40, motion, true);
          for (const x0 of [a, a + size - 18]) box('Frame', x0, y, z + 2, 18, t, h - 4, 'metal', motion);
          for (const z0 of [z + 2, z + h - 20]) box('Frame', a + 18, y, z0, size - 36, t, 18, 'metal', motion);
          buy('Aluminium frame', 1, size + ' × ' + mm(h - 4));
        } else board('door', a, y, z + 2, size, t, h - 4, motion);
        buy('Hinge', h > 1400 ? 4 : 2, flip ? 'Right' : 'Left');
      }
    }
    // A top spans a complete run except at full-height products. Partition only its
    // display mesh around through-holes. Site work keeps one item per uninterrupted span.
    let span = i ? d : 0;
    const holes: { x: number; y: number; w: number; dep: number }[] = [];
    function surface(until: number) {
      if (until <= span) return;
      record(k.slab ? 'Concrete slab' : 'Worktop', mm(until - span) + ' × ' + d + ' × ' + k.thickness + ' mm');
      const piece = (a: number, y: number, w: number, dep: number) => {
        if (w > 0.001 && dep > 0.001) box('Counter', a, y, base, w, dep, k.thickness, 'metal');
      };
      let pos = span;
      for (const hole of holes.splice(0)) {
        piece(pos, 0, hole.x - pos, d);
        piece(hole.x, 0, hole.w, hole.y);
        piece(hole.x, hole.y + hole.dep, hole.w, d - hole.y - hole.dep);
        pos = hole.x + hole.w;
      }
      piece(pos, 0, until - pos, d);
      span = until;
    }
    for (const { b, offset: x, support } of bays) {
      bay = b.id;
      const w = b.width,
        u = b.use,
        dep = depthOf(k, b, 'lower'),
        rear = k.service,
        y = rear + dep;
      const [pw, ph, pd] = b.product,
        clear = b.clearance;
      const mech = mechanisms.includes(u as Mechanism),
        tall = (mech && u !== 'bottle') || u === 'fridge' || u === 'stack';
      const direct = k.slab && b.direct && !tall;
      if (dep > available(k) + 0.001)
        issue('Case exceeds available depth by ' + mm(dep - available(k)) + ' mm.');
      if (support) {
        box('Support', x + w, 0, 0, support, d - k.projection, base, 'column');
        record('Support', 'Offset ' + mm(x + w) + ' · width ' + support + ' · height ' + base);
      }
      if (tall) {
        surface(x);
        span = x + w;
      }
      if (!tall || !b.hideLoft) {
        for (const tier of ['middle', 'loft'] as const) {
          if (tier === 'middle' ? tall || b.hideMiddle || b.hood || u === 'hood' : b.hideLoft) continue;
          const depth = depthOf(k, b, tier),
            z = tier === 'middle' ? mid : loft,
            h = tier === 'middle' ? k.middleH : k.loftH;
          carcass(x, z, w, h, depth, tier === 'middle' ? 1 : 0);
          if (tier !== 'middle' || !b.openMiddle)
            fronts(x, depth, z, w, h, b.glass && tier === 'middle', b.right);
          if (b.lit && tier === 'middle') {
            box('Strip light', x + 10, depth - 35, z - 7, w - 20, 12, 7, 'strip');
            buy('LED profile', 1, mm(w - 20) + ' mm');
          }
        }
        if (b.hood || u === 'hood') {
          const [hw, hh, hd] = u === 'hood' ? b.product : b.second;
          if (hw > w || hh > k.middleH || hd > d) issue('Hood exceeds its middle opening.');
          box('Hood', x + (w - hw) / 2, 0, mid, hw, hd, Math.min(hh, 75), 'screen');
          if (hh > 75)
            box('Duct', x + w * 0.5 - hw * 0.18, 0, mid + 75, hw * 0.36, hd * 0.65, hh - 75, 'metal');
          buy('Extractor hood', 1, [hw, hh, hd].join(' × '));
        }
      }
      if (u === 'empty') continue;
      const product = (name: string, z: number, size: number[], maxH: number, inside = false) => {
        const [aw, ah, ad] = size,
          space = w - (inside ? 2 * t : 0),
          ax = x + (w - aw) / 2,
          front = inside ? y : Math.max(d, ad);
        if (
          aw + 2 * clear > space + 0.001 ||
          ah + clear > maxH + 0.001 ||
          ad + clear > (inside ? dep - 6 : u === 'fridge' ? d + 200 : d) + 0.001
        )
          issue(
            name +
              ' needs ' +
              [aw + 2 * clear, ah + clear, ad + clear].join(' × ') +
              ' mm including clearance.',
          );
        buy(name, 1, size.join(' × '));
        box(name, ax, front - ad, z, aw, ad, ah, 'frame');
        if (name === 'Refrigerator') {
          box('Freezer', ax, front, z + ah * 0.65, aw, 10, ah * 0.35, 'cab-back');
          box('Handle', ax + 25, front + 10, z + ah * 0.4, 15, 18, ah * 0.4, 'metal');
        } else {
          box('Controls', ax, front, z + ah * 0.83, aw, 9, ah * 0.17, 'metal');
          if (name === 'Washing machine') {
            for (let n = 0; n < 18; n++) {
              const v = (n + 0.5) / 9 - 1,
                half = Math.sqrt(1 - v * v) * aw * 0.32;
              box(
                'Drum',
                ax + aw / 2 - half,
                front,
                z + ah * 0.19 + n * ah * 0.03,
                2 * half,
                9,
                ah * 0.03,
                'screen',
              );
            }
          } else if (name !== 'Dishwasher')
            box('Appliance glass', ax + aw * 0.07, front, z + ah * 0.09, aw * 0.86, 10, ah * 0.64, 'screen');
          box('Pull', ax + aw * 0.16, front + 10, z + ah * 0.77, aw * 0.68, 22, 16, 'metal');
        }
      };
      if (u === 'washer' || u === 'fridge' || u === 'dishwasher') {
        product(uses[u], 0, b.product, tall ? (b.hideLoft ? top : loft) : base);
        continue;
      }
      const tallHeight = b.hideLoft ? top : loft;
      const z = direct ? 0 : 80,
        h = (tall ? tallHeight : base) - z,
        inner = direct ? w : w - 2 * t;
      if (!direct) board('plinth', x, y - 65, 0, w, t, z);
      if (u === 'stack' || u === 'microwave' || u === 'oven') {
        const zh = tall ? 740 : z + t;
        carcass(x, z, w, h, dep, 0, rear);
        if (tall) {
          board('shelf', x + t, rear + 6, zh - t, inner, dep - 6, t);
          fronts(x, y, z, w, zh - z);
        }
        product(u === 'microwave' ? 'Microwave' : 'Oven', zh, b.product, z + h - t - zh, true);
        let cursor = zh + ph + clear;
        if (tall) {
          board('shelf', x + t, rear + 6, cursor, inner, dep - 6, t);
          cursor += t;
          product('Microwave', cursor, b.second, tallHeight - t - cursor, true);
          cursor += b.second[1] + clear;
        }
        if (cursor + t + 60 < z + h - t) {
          board('shelf', x + t, rear + 6, cursor, inner, dep - 6, t);
          fronts(x, y, cursor + t, w, z + h - cursor - t);
        }
        continue;
      }
      const cut = u === 'sink' || u === 'hob';
      if (cut || u === 'cooker') {
        const cx = x + (w - b.cutW) / 2 + b.cutX,
          cy = (d - b.cutD) / 2 + b.cutY;
        if (cut) {
          if (
            cx < x + t + clear ||
            cx + b.cutW > x + w - t - clear ||
            cy < 50 ||
            cy + b.cutD > d - 50 ||
            b.cutW >= pw ||
            b.cutD >= pd ||
            ph > base - z - t
          )
            issue('Check cutout, product rim, edge, rails and supports.');
          else holes.push({ x: cx, y: cy, w: b.cutW, dep: b.cutD });
          record(
            uses[u] + ' opening',
            b.cutW + ' × ' + b.cutD + ' at ' + mm(cx) + ', ' + mm(cy) + (k.slab ? ' · site review' : ''),
          );
        }
        if (pw + 2 * Math.abs(b.cutX) > w + 0.001 || pd + 2 * Math.abs(b.cutY) > d + 0.001)
          issue('Product extends outside the bay.');
        const ax = x + (w - pw) / 2 + b.cutX,
          ay = (d - pd) / 2 + b.cutY;
        box(uses[u], ax, ay, k.height, pw, pd, u === 'cooker' ? ph : 8, u === 'sink' ? 'frame' : 'screen');
        if (cut) box('Inset', cx, cy, k.height - ph, b.cutW, b.cutD, ph, 'metal');
        if (u === 'sink') box('Basin', cx, cy, k.height + 8, b.cutW, b.cutD, 2, 'cab-back');
        else
          for (const centre of [0.25, 0.75])
            box(
              'Burner',
              ax + pw * centre - pw * 0.14,
              ay + pd * 0.3,
              k.height + (cut ? 8 : ph),
              pw * 0.28,
              pd * 0.4,
              6,
              'metal',
            );
        buy(uses[u], 1, b.product.join(' × '));
      }
      const shelves = mech || cut || u === 'drawerBank' ? 0 : b.shelves;
      if (shelves && h / (shelves + 1) < 80) issue('Reduce the shelf count.');
      if (!direct) carcass(x, z, w, h, dep, shelves, rear, cut);
      else
        for (let n = 1; n <= shelves; n++)
          board('shelf', x + 2, rear, z + (h * n) / (shelves + 1) - 9, w - 4, dep - 8, t);
      if (u === 'drawerBank') {
        const dh = h / 3,
          travel = Math.min(450, dep - 60);
        buy('Drawer slide pair', 3, mm(travel) + ' mm');
        if (dh < 110 || dep < 200) issue('Drawer bank needs more height or depth.');
        for (let n = 0; n < 3; n++) {
          const z0 = z + n * dh,
            move = slide(travel);
          board('door', x + 2, y, z0 + 2, w - 4, t, dh - 4, move);
          board('bottom', x + 38, rear + 30, z0 + 26, w - 76, dep - 30, t, move);
          for (const a of [x + 38, x + w - 56])
            board('side', a, rear + 30, z0 + 44, t, dep - 30, dh - 82, move);
          board('drawer', x + 56, rear + 30, z0 + 44, w - 112, t, dh - 82, move);
          box('Pull', x + w / 2 - 78, y + t, z0 + dh - 38, 156, 22, 9, 'metal', move);
        }
        continue;
      }
      if (!mech) {
        fronts(x, y, z, w, h, false, b.right);
        continue;
      }

      const hinge = u === 'hinged' || u === 'drawers',
        door = hinge
          ? swing(b.right ? x + w - 2 : x + 2, y + t, b.right, u === 'drawers' ? 0.45 : 1)
          : slide(b.travel);
      board('door', x + 2, y, z + 2, w - 4, t, h - 4, door);
      box('Pull', x + (b.right ? 24 : w - 40), y + t, z + h * 0.54, 16, 25, 135, 'metal', door);
      if (inner < b.required || dep < Math.max(b.travel, 250) || b.pitch * (b.baskets - 1) + 170 > h)
        issue(
          'Fitting needs ' +
            b.required +
            ' mm clear width, ' +
            b.travel +
            ' mm travel and ' +
            (b.pitch * (b.baskets - 1) + 170) +
            ' mm height.',
        );
      buy(uses[u], 1, b.travel + ' mm travel · ' + (b.right ? 'right' : 'left'));
      buy('Wire basket', b.baskets * (u === 'hinged' ? 2 : 1));
      const basket = (a: number, v: number, level: number, bw: number, bd: number, motion?: Motion) => {
        box('Tray', a, v, level, bw, bd, 8, 'metal', motion);
        for (const side of [a, a + bw - 6]) {
          box('Side rail', side, v, level + 70, 6, bd, 6, 'metal', motion);
          for (const p of [v, v + bd - 6]) box('Post', side, p, level + 8, 6, 6, 62, 'metal', motion);
        }
        for (const p of [v, v + bd - 6]) box('Rail', a, p, level + 70, bw, 6, 6, 'metal', motion);
      };
      const rack = u === 'hinged' ? (b.linked ? slide(Math.min(100, b.travel), 0.3) : undefined) : door;
      for (let n = 0; n < b.baskets; n++) {
        const level = z + 52 + n * b.pitch,
          draw = u === 'drawers';
        if (u === 'hinged') basket(x + 45, y - 100, level, w - 90, 95, door);
        basket(
          x + 36,
          rear + 25,
          level,
          w - 72,
          dep - (u === 'hinged' ? 155 : 55),
          draw ? slide(b.travel, 0.5, n) : rack,
        );
      }
      if (u !== 'drawers') box('Rack spine', x + w / 2 - 10, rear + 13, z + 40, 20, 12, h - 80, 'metal', rack);
      for (const part of parts)
        if (part.bay === bay && part.motion?.drawer !== undefined && part.motion.drawer !== drawer)
          delete part.motion;
    }
    bay = r.id;
    surface(length);
    // Continue the two upper rows to the inside turn. End each return
    // against the previous run so the intersection is never counted twice.
    for (const tier of ['middle', 'loft'] as const) {
      const depth = k[tier],
        z = tier === 'middle' ? mid : loft,
        h = tier === 'middle' ? k.middleH : k.loftH;
      for (const [a, width] of [
        [depth, start - depth],
        [length - end, end],
      ]) {
        if (width < 80) continue;
        carcass(a, z, width, h, depth, 0);
        const visible = width - (a === length - end ? depth + 22 : 0);
        const filler = a === length - end ? 0 : 24;
        if (visible > 60 + filler) fronts(a + filler, depth, z, visible - filler, h, false, !!filler);
      }
    }
    if (i === runs.length - 1) continue;
    const corner = r.corner,
      turn = length - d;
    bay = r.id + '-corner';
    record('Corner', corner);
    if (corner === 'closed') {
      box('Closed void', turn, 0, 0, d, d, base, 'cab-back');
      continue;
    }
    const left = corner !== 'blind-right',
      right = corner !== 'blind-left';
    const z = 80,
      h = base - z,
      wing = 400;
    for (const height of [z, base - t]) {
      const role = height === z ? 'bottom' : 'top';
      board(role, turn - (left ? wing : 0), 0, height, d + (left ? wing : 0), d - t, t);
      if (right) board(role, turn + t, d - t, height, d - t, wing + t, t);
    }
    board('side', turn - (left ? wing : 0), 0, z + t, t, d - t, h - 2 * t);
    board('side', length - t, 0, z + t, t, d - t + (right ? wing : 0), h - 2 * t);
    if (right) board('divider', turn + t, d + wing - t, z + t, d - 2 * t, t, h - 2 * t);
    const pivot = point(turn - wing, d),
      joint = point(turn, d);
    if (left)
      board('door', turn - wing + 2, d - t, z + 2, wing - 4, t, h - 4, {
        kind: 'swing',
        pivot,
        angle: Math.PI / 2,
        start: right ? 0.45 : 0,
      });
    if (right)
      board(
        'door',
        turn,
        d + 2,
        z + 2,
        t,
        wing - 4,
        h - 4,
        left
          ? { kind: 'swing', pivot, fold: joint, angle: Math.PI / 2 }
          : { kind: 'swing', pivot: point(turn, d + wing), angle: -Math.PI / 2 },
      );
    if (!right) board('door', turn, d - t, z + 2, d, t, h - 4);
    if (!left) board('door', turn, d - t, z + 2, d - t, t, h - 4);
    buy(left && right ? 'Connected door hinge set' : 'Blind corner hinge set');
  }
  return { parts, panels, purchases, site, errors: [...new Set(errors)] };
}
