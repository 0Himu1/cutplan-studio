/** Small readers for written 3D files. They share no code with the writers, so a fault in a writer cannot hide itself. */
export type ReadPart = { name: string; groups: string[]; corners: number[][]; materials: string[] };
export type ReadModel = { parts: ReadPart[]; /** Metres in one unit of the file. */ unit: number; pictures: number };

export function readDae(text: string): ReadModel {
  const plain = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  const attr = (tag: string, name: string) => plain(tag.match(new RegExp(` ${name}="([^"]*)"`))?.[1] ?? ''), numbers = (s: string) => s.trim().split(/\s+/).map(Number);
  const names = new Map([...text.matchAll(/<material [^>]*>/g)].map(([tag]) => [attr(tag, 'id'), attr(tag, 'name')]));
  const shapes = new Map([...text.matchAll(/<geometry id="([^"]+)"[^>]*>([\s\S]*?)<\/geometry>/g)].map(([, id, body]) => [id, { points: numbers(body.match(/-positions-array" count="\d+">([^<]*)</)![1]), used: [...body.matchAll(/<p>([^<]*)<\/p>/g)].flatMap(m => numbers(m[1])) }]));
  // Corners are given with Y up, whatever the file has.
  const high = text.includes('<up_axis>Z_UP</up_axis>');
  // Put the content of each library node in the place where it is used.
  const library = new Map<string, string>(), open: { id: string; from: number }[] = [], shelf = text.match(/<library_nodes>([\s\S]*)<\/library_nodes>/)?.[1] ?? '';
  for (const m of shelf.matchAll(/<node [^>]*>|<\/node>/g)) {
    if (m[0] !== '</node>') { open.push({ id: attr(m[0], 'id'), from: m.index + m[0].length }); continue; }
    const { id, from } = open.pop()!; if (!open.length) library.set(id, shelf.slice(from, m.index));
  }
  const filled = (body: string): string => body.replace(/<instance_node url="#([^"]+)"\/>/g, (_, id) => { const inside = library.get(id); if (inside === undefined) throw new Error('A component is not in the file.'); return filled(inside); });
  const stack: { name: string; matrix?: number[] }[] = [], parts: ReadPart[] = [];
  for (const [tag] of filled(text.slice(text.indexOf('<visual_scene '))).matchAll(/<node [^>]*>|<\/node>|<matrix[^>]*>[^<]*<\/matrix>|<instance_geometry [^>]*>|<instance_material [^>]*>/g)) {
    if (tag.startsWith('<node')) stack.push({ name: attr(tag, 'name') });
    else if (tag === '</node>') { if (!stack.pop()) throw new Error('A node is closed twice.'); }
    else if (tag.startsWith('<matrix')) stack.at(-1)!.matrix = numbers(tag.replace(/<[^>]*>/g, ''));
    else if (tag.startsWith('<instance_material')) { const name = names.get(attr(tag, 'target').slice(1)); if (!name) throw new Error('A part uses a material that is not in the file.'); parts.at(-1)!.materials.push(name); }
    else {
      const shape = shapes.get(attr(tag, 'url').slice(1));
      if (!shape || !stack.at(-1)!.matrix) throw new Error('Unexpected part in the file.');
      parts.push({ name: stack.at(-1)!.name, groups: stack.slice(1, -1).map(n => n.name), materials: [], corners: shape.used.map(i => {
        const p = shape.points.slice(i * 3, i * 3 + 3); if (p.length < 3) throw new Error('A triangle has no corner.');
        const [x, y, z] = stack.reduceRight((q, { matrix: m }) => m ? [0, 4, 8].map(r => m[r] * q[0] + m[r + 1] * q[1] + m[r + 2] * q[2] + m[r + 3]) : q, p);
        return high ? [x, z, -y] : [x, y, z];
      }) });
    }
  }
  if (stack.length) throw new Error('A node is not closed.');
  return { parts, unit: Number(text.match(/<unit [^>]*meter="([^"]+)"/)![1]), pictures: (text.match(/<image /g) ?? []).length };
}

type Node = { name?: string; mesh?: number; children?: number[]; matrix?: number[]; translation?: number[]; rotation?: number[]; scale?: number[] };
export function readGlb(bytes: Uint8Array): ReadModel {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), length = view.getUint32(12, true);
  if (view.getUint32(0, true) !== 0x46546c67 || view.getUint32(8, true) !== bytes.byteLength) throw new Error('Not a complete glb file.');
  const json = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + length))), data = 28 + length, parts: ReadPart[] = [];
  const read = (index: number, size: number) => {
    const a = json.accessors[index], v = json.bufferViews[a.bufferView], wide = a.componentType === 5123 ? 2 : 4, step = v.byteStride ?? size * wide, start = data + (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    return Array.from({ length: a.count }, (_, i) => Array.from({ length: size }, (_, k) => { const at = start + i * step + k * wide; return a.componentType === 5126 ? view.getFloat32(at, true) : wide === 2 ? view.getUint16(at, true) : view.getUint32(at, true); }));
  };
  const local = (n: Node, [x, y, z]: number[]) => {
    if (n.matrix) { const m = n.matrix; return [0, 1, 2].map(r => m[r] * x + m[r + 4] * y + m[r + 8] * z + m[r + 12]); }
    const [sx, sy, sz] = n.scale ?? [1, 1, 1], [a, b, c, w] = n.rotation ?? [0, 0, 0, 1], [tx, ty, tz] = n.translation ?? [0, 0, 0], p = [x * sx, y * sy, z * sz];
    const t = [2 * (b * p[2] - c * p[1]), 2 * (c * p[0] - a * p[2]), 2 * (a * p[1] - b * p[0])];
    return [p[0] + w * t[0] + b * t[2] - c * t[1] + tx, p[1] + w * t[1] + c * t[0] - a * t[2] + ty, p[2] + w * t[2] + a * t[1] - b * t[0] + tz];
  };
  const walk = (index: number, above: Node[]) => {
    const node: Node = json.nodes[index], chain = [...above, node];
    if (node.mesh !== undefined) {
      const primitives: { attributes: { POSITION: number }; indices: number; material: number }[] = json.meshes[node.mesh].primitives;
      parts.push({ name: node.name ?? '', groups: above.slice(1).map(n => n.name ?? ''), materials: primitives.map(p => json.materials[p.material].name), corners: primitives.flatMap(p => { const points = read(p.attributes.POSITION, 3); return read(p.indices, 1).map(([i]) => chain.reduceRight((q, n) => local(n, q), points[i])); }) });
    }
    for (const child of node.children ?? []) walk(child, chain);
  };
  // The writer may put its own scene node around the home.
  const top: number[] = json.scenes[json.scene ?? 0].nodes; for (const index of top) walk(index, []);
  return { parts, unit: 1, pictures: (json.images ?? []).length };
}

/** Files of a zip made without compression. */
export function readStoredZip(bytes: Uint8Array): Map<string, Uint8Array> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), files = new Map<string, Uint8Array>();
  for (let at = 0; view.getUint32(at, true) === 0x04034b50;) { const size = view.getUint32(at + 18, true), name = view.getUint16(at + 26, true), start = at + 30 + name + view.getUint16(at + 28, true); files.set(new TextDecoder().decode(bytes.subarray(at + 30, at + 30 + name)), bytes.subarray(start, start + size)); at = start + size; }
  return files;
}

/** Smallest and largest place on each axis, in mm. */
export const boundsMm = (parts: ReadPart[], unit: number) => [0, 1, 2].map(axis => { let min = Infinity, max = -Infinity; for (const p of parts) for (const c of p.corners) { min = Math.min(min, c[axis]); max = Math.max(max, c[axis]); } return [min * unit * 1000, max * unit * 1000]; });
