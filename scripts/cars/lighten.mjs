// Lightens the car meshes written by prepare.mjs so every tier together stays within 8 MB compressed.
// Each part is simplified per finish with meshoptimizer (the same tool prepare.mjs uses), keeping the
// packed WCR1 format, palettes, pivots and atlases untouched, then vertices are reordered for fetch
// locality and the result is gzipped at level 9. A file already at or under its triangle target is left
// alone, so running this twice changes nothing the second time.
// Usage: node scripts/cars/lighten.mjs [dependencies-dir] [cars-dir]
// The dependencies directory must hold meshoptimizer (see ASSETS.md, "Rebuilding the adaptations").
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { gunzipSync, gzipSync } from 'node:zlib';

const [dependencies = 'tmp/car-tools', dir = 'public/race-cars/v3'] = process.argv.slice(2);
const require = createRequire(resolve(dependencies, 'package.json'));
const { MeshoptEncoder, MeshoptSimplifier } = await import(require.resolve('meshoptimizer'));
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);

const surfaces = ['satin', 'matte', 'rubber', 'enamel', 'steel', 'glass', 'ceramic'];
// Shares of the prepare.mjs triangle counts kept per part kind, and the triangle ceiling per file:
// a file at or under its ceiling is already lightened and is skipped.
const road = {
  low: { shell: 0.85, glass: 0.85, wheel: 0.85, err: 0.3 },
  medium: { shell: 0.78, glass: 0.85, wheel: 0.78, err: 0.3 },
  high: { shell: 0.47, glass: 0.6, wheel: 0.16, err: 0.5 },
};
const shares = {
  goblin: { ...road, high: { shell: 0.78, glass: 0.8, wheel: 0.5, err: 0.5 } },
  selva: { ...road, high: { shell: 0.49, glass: 0.6, wheel: 0.35, err: 0.5 } },
  'vacum-gt': { ...road, high: { shell: 0.4, glass: 0.6, wheel: 0.3, err: 0.5 } },
};
const ceilings = {
  'ternik-low': 11130, 'ternik-medium': 29550, 'ternik-high': 55680,
  'orvane-low': 10780, 'orvane-medium': 29500, 'orvane-high': 55040,
  'cadrin-gt-low': 10890, 'cadrin-gt-medium': 26910, 'cadrin-gt-high': 48770,
  'sorell-low': 10850, 'sorell-medium': 28660, 'sorell-high': 53420,
  'ioneve-low': 10580, 'ioneve-medium': 26920, 'ioneve-high': 49630,
  'goblin-light': 10060, 'goblin-medium': 25560, 'goblin-high': 46180,
  'selva-low': 10840, 'selva-medium': 32400, 'selva-high': 59990,
  'vacum-gt-light': 10330, 'vacum-gt-medium': 23160, 'vacum-gt-high': 46990,
};
const cars = ['ternik', 'orvane', 'cadrin-gt', 'sorell', 'ioneve', 'goblin', 'selva', 'vacum-gt'];
const stemOf = (car, tier) => car + '-' + (tier === 0 && (car === 'goblin' || car === 'vacum-gt') ? 'light' : ['low', 'medium', 'high'][tier]);

function parse(buffer) {
  const bytes = new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  const data = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  const paletteSize = bytes[4], mapped = bytes[5] === 1, stride = mapped ? 14 : 10;
  const palette = [];
  let from = 8;
  for (let i = 0; i < paletteSize; i++, from += 8) palette.push([...bytes.subarray(from, from + 8)]);
  const parts = [];
  for (let part = 0; part < 6; part++) {
    const pivot = [data.getFloat32(from, true), data.getFloat32(from + 4, true), data.getFloat32(from + 8, true)];
    const count = data.getUint32(from + 12, true), elements = data.getUint32(from + 16, true);
    const small = count <= 65535, indexSize = small ? 2 : 4;
    from += 20;
    const verts = [], fins = [];
    for (let i = 0; i < count; i++, from += stride) {
      verts.push({
        pos: [data.getInt16(from, true) / 8192, data.getInt16(from + 2, true) / 8192, data.getInt16(from + 4, true) / 8192],
        nor: [bytes[from + 6], bytes[from + 7], bytes[from + 8]].map((b) => (b > 127 ? b - 256 : b) / 127),
        uv: mapped ? [data.getUint16(from + 10, true) / 65535, data.getUint16(from + 12, true) / 65535] : [0, 0],
      });
      fins.push(bytes[from + 9]);
    }
    const indices = new Uint32Array(elements);
    for (let i = 0; i < elements; i++, from += indexSize) indices[i] = small ? data.getUint16(from, true) : data.getUint32(from, true);
    parts.push({ pivot, verts, fins, indices });
  }
  return { palette, mapped, parts };
}

// Simplify one part finish by finish, so a triangle never mixes two finishes. The first three parts
// are the shell and glazing; the rest are the four wheels, which sit far from the eye and give most.
function simplifyPart(part, index, mapped, palette, spec) {
  const groups = new Map(), mixed = [];
  for (let t = 0; t < part.indices.length; t += 3) {
    const [a, b, c] = [part.indices[t], part.indices[t + 1], part.indices[t + 2]];
    const finish = part.fins[a];
    if (part.fins[b] === finish && part.fins[c] === finish) {
      if (!groups.has(finish)) groups.set(finish, []);
      groups.get(finish).push(a, b, c);
    } else mixed.push(a, b, c);
  }
  const verts = [], fins = [], indices = [];
  const share = index === 1 ? spec.glass : index >= 2 ? spec.wheel : spec.shell;
  for (const [finish, tris] of groups) {
    const remap = new Map(), local = [];
    for (const v of tris) { if (!remap.has(v)) remap.set(v, remap.size); local.push(remap.get(v)); }
    const mine = new Array(remap.size);
    for (const [global, at] of remap) mine[at] = part.verts[global];
    const positions = new Float32Array(mine.length * 3);
    const columns = mapped ? 5 : 3;
    const attributes = new Float32Array(mine.length * columns);
    mine.forEach((v, i) => { positions.set(v.pos, i * 3); attributes.set(v.nor, i * 3); if (mapped) attributes.set(v.uv, i * 3 + 3); });
    const surface = surfaces[palette[finish][4]];
    let error, flags;
    if (index === 1) { error = 0.003; flags = ['LockBorder', 'ErrorAbsolute']; }
    else if (index >= 2) { error = 0.055; flags = ['Permissive', 'Prune']; }
    else if (surface === 'glass' || surface === 'enamel') { error = 0.012; flags = ['Permissive', 'ErrorAbsolute']; }
    else { error = 0.055; flags = ['Permissive', 'Prune']; }
    const target = Math.max(12, Math.floor(local.length * share / 3) * 3);
    let simplified = Uint32Array.from(local);
    if (target < local.length) {
      const [smaller] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(local), positions, 3,
        attributes, columns, mapped ? [0.15, 0.15, 0.15, 0.18, 0.18] : [0.2, 0.2, 0.2], null, target, error * spec.err, flags);
      if (smaller.length) simplified = smaller;
    }
    const [move, count] = MeshoptEncoder.reorderMesh(Uint32Array.from(simplified), true, true);
    const ordered = new Uint32Array(count);
    for (let i = 0; i < move.length; i++) if (move[i] !== 0xffffffff) ordered[move[i]] = i;
    const offset = verts.length;
    for (const i of ordered) { verts.push(mine[i]); fins.push(finish); }
    for (const i of simplified) indices.push(offset + move[i]);
  }
  if (mixed.length) {
    const seen = new Map();
    for (const v of mixed) {
      if (!seen.has(v)) { seen.set(v, verts.length); verts.push(part.verts[v]); fins.push(part.fins[v]); }
      indices.push(seen.get(v));
    }
  }
  return { pivot: part.pivot, verts, fins, indices: Uint32Array.from(indices) };
}

// Whole-part fetch reordering, which also drops vertices no triangle uses.
function reorderPart(part) {
  const indices = Uint32Array.from(part.indices);
  const [move, count] = MeshoptEncoder.reorderMesh(indices, true, true);
  const verts = new Array(count), fins = new Array(count);
  part.verts.forEach((v, i) => { if (move[i] !== 0xffffffff) { verts[move[i]] = v; fins[move[i]] = part.fins[i]; } });
  const kept = [], keptFins = [], renumber = new Map();
  verts.forEach((v, i) => { if (v) { renumber.set(i, kept.length); kept.push(v); keptFins.push(fins[i]); } });
  return { pivot: part.pivot, verts: kept, fins: keptFins, indices: Uint32Array.from(indices.map((i) => renumber.get(move[i]))) };
}

function encode(parsed, parts) {
  const head = Buffer.alloc(8 + parsed.palette.length * 8);
  head.write('WCR1');
  head.writeUInt8(parsed.palette.length, 4);
  head.writeUInt8(parsed.mapped ? 1 : 0, 5);
  parsed.palette.forEach((row, i) => head.set(row, 8 + i * 8));
  const stride = parsed.mapped ? 14 : 10;
  const out = [head];
  for (const part of parts) {
    const count = part.verts.length, indexSize = count > 65535 ? 4 : 2;
    const chunk = Buffer.alloc(20 + count * stride + part.indices.length * indexSize);
    for (let axis = 0; axis < 3; axis++) chunk.writeFloatLE(part.pivot[axis], axis * 4);
    chunk.writeUInt32LE(count, 12);
    chunk.writeUInt32LE(part.indices.length, 16);
    part.verts.forEach((v, i) => {
      const to = 20 + i * stride;
      for (let axis = 0; axis < 3; axis++) {
        chunk.writeInt16LE(Math.round(v.pos[axis] * 8192), to + axis * 2);
        chunk.writeInt8(Math.round(Math.max(-1, Math.min(1, v.nor[axis])) * 127), to + 6 + axis);
      }
      chunk[to + 9] = part.fins[i];
      if (parsed.mapped) {
        chunk.writeUInt16LE(Math.round(v.uv[0] * 65535), to + 10);
        chunk.writeUInt16LE(Math.round(v.uv[1] * 65535), to + 12);
      }
    });
    part.indices.forEach((index, i) => chunk.writeUIntLE(index, 20 + count * stride + i * indexSize, indexSize));
    out.push(chunk);
  }
  return gzipSync(Buffer.concat(out), { level: 9 });
}

let total = 0;
for (const car of cars) {
  for (const [tierName, tier] of [['low', 0], ['medium', 1], ['high', 2]]) {
    const stem = stemOf(car, tier);
    const path = resolve(dir, stem + '.car');
    const parsed = parse(gunzipSync(readFileSync(path)));
    const triangles = parsed.parts.reduce((sum, p) => sum + p.indices.length / 3, 0);
    if (triangles <= ceilings[stem]) { console.log(stem, 'already light: skipped'); continue; }
    const spec = shares[car]?.[tierName] ?? road[tierName];
    const parts = parsed.parts.map((p, i) => reorderPart(simplifyPart(p, i, parsed.mapped, parsed.palette, spec)));
    const bytes = encode(parsed, parts);
    writeFileSync(path, bytes);
    total += bytes.length;
    console.log(stem, triangles, '->', parts.reduce((sum, p) => sum + p.indices.length / 3, 0), bytes.length);
  }
}
console.log('rewritten bytes:', total);
