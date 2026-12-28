import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { gzipSync } from 'node:zlib';
import { all, point, read, values } from './glb.mjs';
import { keepRoadMaterial, plateMount, roadCars, roadFinish, roadGrille, roadWheel } from './road-cars.mjs';

const [source, dependencies = 'tmp/car-tools', output = 'public/race-cars/v3', ...selected] = process.argv.slice(2);
if (!source) throw new Error('Pass the directory containing the source GLBs named by car ID');
const require = createRequire(resolve(dependencies, 'package.json'));
const { MeshoptEncoder, MeshoptSimplifier } = await import(require.resolve('meshoptimizer'));
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
await mkdir(output, { recursive: true });

const paint = (color) => ['enamel', color];
const glass = (color, alpha = 255) => ['glass', [...color, alpha]];
const lamp = (color, glow = 1.2) => ['ceramic', color, glow];
const metal = (color) => ['steel', color];
const trim = (color) => ['satin', color];
const rubber = ['rubber', [32, 35, 40]];
const white = lamp([196, 228, 255]);
const red = lamp([252, 29, 55]);
const tail = (color = [250, 24, 41], glow = 0.95) => ['ceramic', color, glow, 0, true];
const tinted = [79, 123, 151];

// Slots: shell, glass, then left/right front and left/right rear.
const wheel = (x, z) => (z < 0 ? 2 : 4) + Number(x > 0);
const between = (n, lo, hi) => n >= lo && n <= hi;
const selvaDrop = new Set([14, 39, 53, 90, 105, 106, 107]);
const vacumWheelCovers = new Set([24, 25, 26, 56, 57, 58, 88, 89, 90, 120, 121, 122, 140, 142]);

function classify(id, { n, p, path }, x, y, z) {
  const m = p.material;
  if (id === 'goblin') {
    const rolling = /\/car_wheel_/.test(path);
    if (m === 2) {
      if (z < -1.55) return [0, white];
      if (z > 1.55) return [0, tail([222, 31, 44], 0.68)];
      return [1, glass([116, 167, 190], 171)];
    }
    return [rolling ? wheel(x, z) : 0, m === 0 ? ['rubber', [255, 255, 255], 0, 2]
      : [rolling ? 'satin' : 'enamel', [255, 255, 255], 0, 1]];
  }
  if (id === 'selva') {
    const rolling = [43, 44, 50, 57, 58, 64, 96, 97, 103].includes(n);
    const finish = [paint([232, 154, 48]), trim([55, 54, 56]), metal([131, 141, 154]),
      trim([31, 33, 41]), metal([118, 122, 133]), paint([39, 43, 57]), white,
      glass(tinted, 153), n === 30 ? tail() : red, metal([145, 134, 122]), rubber, trim([100, 72, 52]), rubber, trim([152, 68, 42])][m];
    if (m === 7 && [125, 128].includes(n)) return [1, finish];
    return [rolling ? wheel(x, z) : 0, m === 7 ? glass([69, 101, 126], 255) : finish];
  }
  const rolling = n < 137;
  if (rolling && m === 2) return [wheel(x, z), metal([103, 110, 123])];
  if (n === 156) return [0, trim([86, 25, 36])];
  if (n === 158) return [0, trim([42, 25, 33])];
  if (n === 188) return [1, glass([148, 185, 208], 87)];
  const finish = [paint([83, 154, 135]), metal([150, 155, 165]), metal([142, 145, 151]), rubber,
    trim([197, 208, 211]), red, rubber, rubber, rubber, metal([175, 184, 190]), trim([49, 52, 59]),
    glass([93, 147, 157], 179), glass([67, 84, 96], 152), red, paint([40, 46, 55]), trim([38, 43, 48]),
    white, metal([134, 141, 152]), metal([148, 156, 161])][m];
  if (m === 12) return [1, finish];
  if (m === 11) return [1, finish];
  return [rolling ? wheel(x, z) : 0, finish];
}

function keep(id, { n, p }) {
  if (id === 'goblin') return p.material < 3;
  if (id === 'selva') return !selvaDrop.has(n);
  return !vacumWheelCovers.has(n);
}

const sizes = {
  goblin: [37.6, 0.102, -0.355, -0.001, 1],
  selva: [1.034, 0, 0.007, -0.056, -1],
  'vacum-gt': [0.001, 0, -344.125, -105, 1],
  ...Object.fromEntries(Object.entries(roadCars).map(([id, { scale, centre }]) => [id, [scale, 0, 0, centre, -1]])),
};
const work = {
  goblin: [0.145, 0.49, 1],
  selva: [0.009, 0.023, 0.097],
  'vacum-gt': [0.006, 0.024, 0.102],
};
const tierNames = ['low', 'medium', 'high'];
const materials = ['satin', 'matte', 'rubber', 'enamel', 'steel', 'glass', 'ceramic'];
const partCount = 6;

function empty() {
  return { points: [], normals: [], uv: [], finishes: [], indices: [] };
}

function plate(u, v) {
  return u > 0.143 && u < 0.232 && v > 0.137 && v < 0.244;
}

function goblinMark(x, y, z) {
  if (Math.abs(x) < 0.046) {
    if (between(y, 0.652, 0.726) && between(z, 2.101, 2.13)) return true;
    if (between(y, 0.289, 0.351) && between(z, -2.050, -2.040)) return true;
  }
  return Math.abs(x) < 0.097 && Math.abs(x) > 0.07 && between(y, 0.524, 0.539) && between(z, 2.127, 2.136);
}

// Wider emitters follow the original curved rear light housings.
function rearLamps(id) {
  const profile = id === 'selva'
    ? [[0.26, 0.769, 2.220], [0.34, 0.766, 2.202], [0.46, 0.763, 2.180], [0.56, 0.758, 2.145],
      [0.66, 0.753, 2.103], [0.76, 0.747, 2.042], [0.84, 0.740, 1.983], [0.91, 0.731, 1.917], [0.96, 0.724, 1.845]]
    : id === 'vacum-gt'
      ? [[0.28, 0.380, 2.225], [0.42, 0.380, 2.211], [0.55, 0.381, 2.193], [0.66, 0.382, 2.162],
        [0.75, 0.384, 2.126], [0.81, 0.386, 2.090], [0.86, 0.389, 2.048], [0.90, 0.391, 2.000]]
      : [];
  if (profile.length === 0) return [];
  return [-1, 1].map((side) => {
    const points = [], normals = [], indices = [];
    for (const [i, [x, y, z]] of profile.entries()) {
      const end = i === 0 || i === profile.length - 1;
      const height = end ? 0.010 : 0.025;
      points.push(side * x, y - height, z, side * x, y + height, z);
      normals.push(side * x * 0.7, 0, 1, side * x * 0.7, 0, 1);
      if (i) {
        const a = i * 2 - 2;
        const face = side > 0 ? [0, 2, 1, 1, 2, 3] : [0, 1, 2, 1, 3, 2];
        indices.push(...face.map((j) => a + j));
      }
    }
    return { slot: 0, finish: tail(), points: Float32Array.from(points), normals: Float32Array.from(normals),
      indices: Uint32Array.from(indices), uv: new Float32Array(points.length / 3 * 2), preserve: true };
  });
}

function vacumSpokes(pivots, tyreBounds) {
  return pivots.slice(2).map(([x, y, z], i) => {
    const slot = i + 2;
    const side = Math.sign(x);
    const outer = tyreBounds[slot][side > 0 ? 3 : 0] - side * 0.012;
    const points = [], normals = [], indices = [];
    for (let spoke = 0; spoke < 8; spoke++) {
      const angle = spoke * Math.PI / 4;
      const start = points.length / 3;
      for (const [radius, sweep, recess] of [[0.049, -0.32, 0.008], [0.248, 0.04, 0], [0.248, 0.23, 0.005], [0.049, 0.32, 0.018]]) {
        points.push(outer - side * recess, y + Math.cos(angle + sweep) * radius, z + Math.sin(angle + sweep) * radius);
        normals.push(side, 0, 0);
      }
      const face = side > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
      indices.push(...face.map((j) => start + j));
    }
    return { slot, finish: metal([132, 143, 156]), points: Float32Array.from(points), normals: Float32Array.from(normals),
      indices: Uint32Array.from(indices), uv: new Float32Array(points.length / 3 * 2), preserve: true };
  });
}

function extract(id, gltf, bin) {
  const isRoad = Object.hasOwn(roadCars, id);
  const chunks = [...roadGrille(id), ...rearLamps(id)];
  const tyreBounds = Array.from({ length: partCount }, () => [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
  const [s, cx, ground, cz, dir] = sizes[id];
  for (const piece of all(gltf)) {
    const { m, p, n, path } = piece;
    const material = gltf.materials[p.material].name;
    if (isRoad ? !keepRoadMaterial(material) : !keep(id, piece)) continue;
    const { POSITION, NORMAL, TEXCOORD_0 } = p.attributes;
    const pos = values(gltf, bin, POSITION);
    const normal = values(gltf, bin, NORMAL);
    const uv = id === 'goblin' ? values(gltf, bin, TEXCOORD_0) : [];
    const indices = values(gltf, bin, p.indices);
    const negative = m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9])
      + m[8] * (m[1] * m[6] - m[2] * m[5]) < 0;
    for (let i = 0; i < pos.length; i += 3) {
      const [x, y, z] = point(m, pos[i], pos[i + 1], pos[i + 2]);
      pos[i] = (x - cx) * s * dir;
      pos[i + 1] = (y - ground) * s;
      pos[i + 2] = (z - cz) * s * dir;
      const transformed = point(m, normal[i], normal[i + 1], normal[i + 2], 0);
      const length = Math.hypot(...transformed) || 1;
      normal[i] = transformed[0] / length * dir;
      normal[i + 1] = transformed[1] / length;
      normal[i + 2] = transformed[2] / length * dir;
    }
    const parts = new Map();
    for (let j = 0; j < indices.length; j += 3) {
      const a = indices[j], b = indices[j + (negative ? 2 : 1)], c = indices[j + (negative ? 1 : 2)];
      if (id === 'goblin' && n === 37 && ([a, b, c].some((i) => plate(uv[i * 2], uv[i * 2 + 1]))
        || [a, b, c].every((i) => goblinMark(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2])))) continue;
      const centre = [0, 1, 2].map((axis) => (pos[3 * a + axis] + pos[3 * b + axis] + pos[3 * c + axis]) / 3);
      if (isRoad && plateMount(id, material, centre[0], centre[2])) continue;
      let [slot, finish] = isRoad ? roadFinish(id, material, path, ...centre) : classify(id, piece, ...centre);
      if (id === 'goblin' && n === 37 && centre[2] > 2 && between(centre[1], 0.50, 0.69)
        && between(Math.abs(centre[0]), 0.09, 0.36) && [a, b, c].every(i => uv[i * 2 + 1] > 0.93)) {
        finish = ['matte', [218, 27, 40], 0.80, 0, true];
      }
      const key = slot + JSON.stringify(finish);
      if (!parts.has(key)) parts.set(key, { slot, finish, indices: [] });
      parts.get(key).indices.push(a, b, c);
    }
    for (const chunk of parts.values()) {
      const [remap, count] = MeshoptSimplifier.compactMesh(Uint32Array.from(chunk.indices));
      const points = new Float32Array(count * 3), normals = new Float32Array(count * 3);
      const texcoords = new Float32Array(count * 2);
      const bounds = tyreBounds[chunk.slot];
      const tyre = chunk.slot >= 2 && (isRoad ? roadWheel(path, material) : id === 'goblin' ? p.material === 0
        : id === 'selva' ? p.material === 10 : [35, 67, 99, 131].includes(n));
      for (let i = 0; i < remap.length; i++) {
        if (remap[i] === 0xffffffff) continue;
        const j = remap[i] * 3;
        for (let axis = 0; axis < 3; axis++) {
          const v = pos[i * 3 + axis];
          points[j + axis] = v;
          normals[j + axis] = normal[i * 3 + axis];
          if (tyre) {
            bounds[axis] = Math.min(bounds[axis], v);
            bounds[axis + 3] = Math.max(bounds[axis + 3], v);
          }
        }
        if (uv.length) {
          texcoords[remap[i] * 2] = uv[i * 2];
          texcoords[remap[i] * 2 + 1] = uv[i * 2 + 1];
        }
      }
      chunks.push({ ...chunk, n, material, points, normals, uv: texcoords, indices: Uint32Array.from(chunk.indices) });
      for (let i = 0; i < chunk.indices.length; i++) chunks.at(-1).indices[i] = remap[chunk.indices[i]];
    }
  }
  const pivots = tyreBounds.map((b, i) => i < 2 ? [0, 0, 0] : b.slice(0, 3).map((v, axis) => (v + b[axis + 3]) / 2));
  if (pivots.flat().some((v) => !Number.isFinite(v))) throw new Error('Missing tyre pivot for ' + id);
  if (id === 'vacum-gt') chunks.push(...vacumSpokes(pivots, tyreBounds));
  return { chunks, pivots };
}

function assemble(id, { chunks, pivots }, tier) {
  const parts = Array.from({ length: partCount }, empty);
  const isRoad = Object.hasOwn(roadCars, id);
  for (const { n, slot, finish, points, normals, uv, indices, material, preserve } of chunks) {
    const part = parts[slot];
    let simplified = indices;
    if (!preserve && (isRoad ? tier !== 2 : work[id][tier] < 1)) {
      // The small tier spends most of its triangles on the visible surfaces.
      if (id === 'selva' && tier === 0 && [18, 19, 20, 47, 61, 101, 117, 122].includes(n)) continue;
      const skin = slot === 1 || (slot === 0 && (finish[0] === 'glass' || finish[0] === 'enamel'));
      let share = isRoad ? [0.065, 0.25][tier] : work[id][tier];
      if (tier === 0 && id === 'orvane' && slot >= 2) share = 0.049;
      if (tier === 0 && !isRoad && skin) share = id === 'vacum-gt' ? 0.019 : id === 'selva' ? 0.05 : 0.17;
      const target = Math.max(12, Math.floor(indices.length * share / 3) * 3);
      const bodywork = isRoad && tier === 0 && /^(Paint_|Plastic|Grille_Frame)/.test(material);
      if (slot === 1 && (id === 'selva' || id === 'goblin')) {
        // The canopies sit against tightly fitted painted panels. Keep seams and silhouettes.
        [simplified] = MeshoptSimplifier.simplifyWithAttributes(indices, points, 3, normals, 3,
          [0.2, 0.2, 0.2], null, target, [0.003, 0.002, 0.0015][tier], ['LockBorder', 'ErrorAbsolute']);
      } else if (isRoad && (slot === 1 || /^(Exhaust|Lamp|LED|Reflector)/.test(material))) {
        [simplified] = MeshoptSimplifier.simplifyWithAttributes(indices, points, 3, normals, 3,
          [0.2, 0.2, 0.2], null, target, [0.006, 0.003][tier], ['LockBorder', 'ErrorAbsolute']);
      } else if (tier === 0 && skin && (id === 'goblin' || id === 'vacum-gt')) {
        // Use an absolute error limit to keep the curves and mapped seams close to the source.
        const attributes = id === 'goblin' ? Float32Array.from({ length: points.length / 3 * 5 }, (_, i) => {
          const vertex = Math.floor(i / 5);
          const channel = i % 5;
          return channel < 3 ? normals[vertex * 3 + channel] : uv[vertex * 2 + channel - 3];
        }) : normals;
        const weights = id === 'goblin' ? [0.15, 0.15, 0.15, 0.18, 0.18] : [0.2, 0.2, 0.2];
        [simplified] = MeshoptSimplifier.simplifyWithAttributes(indices, points, 3, attributes, weights.length,
          weights, null, target, id === 'goblin' ? 0.025 : 0.043, ['Permissive', 'ErrorAbsolute']);
      } else if (bodywork) {
        [simplified] = MeshoptSimplifier.simplifyWithAttributes(indices, points, 3, normals, 3,
          [0.33, 0.33, 0.33], null, target, 0.016, ['Permissive', 'ErrorAbsolute']);
      } else if (target < indices.length) {
        [simplified] = MeshoptSimplifier.simplifyWithAttributes(indices, points, 3, normals, 3, [0.11, 0.11, 0.11], null,
          target, isRoad && skin ? 0.012 : tier === 0 ? 0.065 : 0.055,
          skin ? ['Permissive'] : ['Permissive', 'Prune']);
        if (tier === 0 && !skin && simplified.length > Math.max(target * 3, 270)) {
          const [smaller] = MeshoptSimplifier.simplifySloppy(indices, points, 3, null, target, 0.024);
          if (smaller.length && smaller.length < simplified.length) simplified = smaller;
        }
        if (!simplified.length) {
          [simplified] = MeshoptSimplifier.simplify(indices, points, 3, target, 0.035, ['Permissive']);
        }
      }
    }
    const [remap, count] = MeshoptEncoder.reorderMesh(simplified.slice(), true, true);
    const offset = part.finishes.length;
    const ordered = new Uint32Array(count);
    for (let i = 0; i < remap.length; i++) if (remap[i] !== 0xffffffff) ordered[remap[i]] = i;
    for (const i of ordered) {
      for (let axis = 0; axis < 3; axis++) {
        part.points.push(points[i * 3 + axis] - pivots[slot][axis]);
        part.normals.push(normals[i * 3 + axis]);
      }
      part.uv.push(uv[i * 2], uv[i * 2 + 1]);
      part.finishes.push(finish);
    }
    for (const i of simplified) part.indices.push(offset + remap[i]);
  }
  return parts;
}

function encode(parts, pivots, atlasWidth) {
  const palette = [...new Set(parts.flatMap((p) => p.finishes))].reduce((map, f) => {
    const key = JSON.stringify(f);
    if (!map.has(key)) map.set(key, map.size);
    return map;
  }, new Map());
  const head = Buffer.alloc(8 + palette.size * 8);
  head.write('WCR1');
  head.writeUInt8(palette.size, 4);
  head.writeUInt8(atlasWidth ? 1 : 0, 5);
  for (const [key, i] of palette) {
    const [name, [r, g, b, a = 255], glow = 0, map = 0, brake = false] = JSON.parse(key);
    head.set([r, g, b, a, materials.indexOf(name), Math.round(glow * 64), map, Number(brake)], 8 + i * 8);
  }
  const out = [head];
  for (let slot = 0; slot < partCount; slot++) {
    const { points, normals, uv, finishes, indices } = parts[slot];
    const stride = atlasWidth ? 14 : 10;
    const count = finishes.length;
    const indexSize = count > 65535 ? 4 : 2;
    const chunk = Buffer.alloc(20 + count * stride + indices.length * indexSize);
    for (let axis = 0; axis < 3; axis++) chunk.writeFloatLE(pivots[slot][axis], axis * 4);
    chunk.writeUInt32LE(count, 12);
    chunk.writeUInt32LE(indices.length, 16);
    for (let i = 0; i < count; i++) {
      const to = 20 + i * stride;
      for (let axis = 0; axis < 3; axis++) {
        chunk.writeInt16LE(Math.round(points[i * 3 + axis] * 8192), to + axis * 2);
        chunk.writeInt8(Math.round(Math.max(-1, Math.min(1, normals[i * 3 + axis])) * 127), to + 6 + axis);
      }
      chunk[to + 9] = palette.get(JSON.stringify(finishes[i]));
      if (atlasWidth) {
        const clamp = (v) => Math.max(0, Math.min(1, v));
        const map = finishes[i][3];
        const u = clamp(uv[i * 2]);
        const v = clamp(uv[i * 2 + 1]);
        chunk.writeUInt16LE(Math.round((u * (atlasWidth - 1) + 0.5) / atlasWidth * 65535), to + 10);
        chunk.writeUInt16LE(Math.round((v * (atlasWidth / 2 - 1) + 0.5 + (map === 2 ? atlasWidth / 2 : 0)) / atlasWidth * 65535), to + 12);
      }
    }
    for (let i = 0; i < indices.length; i++) chunk.writeUIntLE(indices[i], 20 + count * stride + i * indexSize, indexSize);
    out.push(chunk);
  }
  return gzipSync(Buffer.concat(out), { level: 9 });
}

async function goblinAtlas(gltf, bin, width) {
  const sharp = require('sharp');
  const height = width / 2;
  const readMap = (i) => {
    const { byteOffset, byteLength } = gltf.bufferViews[gltf.images[i].bufferView];
    return sharp(bin.subarray(byteOffset, byteOffset + byteLength)).removeAlpha().raw().toBuffer();
  };
  const [normal, tyreAO, diffuse, specular, bodyAO] = await Promise.all([1, 2, 3, 4, 5].map(readMap));
  const originalWidth = 1024, originalHeight = 512;
  const body = Buffer.alloc(originalWidth * originalHeight * 4);
  const tyre = Buffer.alloc(body.length);
  for (let y = 0; y < originalHeight; y++) for (let x = 0; x < originalWidth; x++) {
    const u = x / originalWidth, v = y / originalHeight;
    const i = (y * originalWidth + x) * 3, at = i / 3 * 4;
    const [r, g, b] = diffuse.subarray(i, i + 3);
    const s = specular[i + 1] - specular[i];
    const ao = 0.64 + bodyAO[i + 1] / 255 * 0.36;
    const erased = plate(u, v) || (u < 0.073 && v > 0.128 && v < 0.215)
      || (between(u, 0.892, 0.949) && v > 0.32 && v < 0.493)
      || (u > 0.18 && u < 0.209 && v > 0.48 && v < 0.534)
      || (u > 0.692 && u < 0.716 && v > 0.688 && v < 0.746)
      || (u > 0.824 && u < 0.868 && v > 0.644 && v < 0.73);
    const light = !erased && u > 0.6 && u < 0.826 && v > 0.593 && v < 0.713 && r > g * 1.4 && r > 90;
    const color = erased ? [46, 52, 59] : s > 30 ? [55, 170, 187]
      : light ? [Math.min(255, r * 1.8), Math.max(19, g), Math.max(27, b)]
      : [r * 0.8 + 32, g * 0.8 + 36, b * 0.8 + 43];
    body.set([...color.map((c) => c * ao), light ? 185 : 0], at);
    const tread = v > 0.18 && v < 0.802 ? (normal[i + 1] - 128) * 0.45 : 0;
    const shade = Math.max(19, 44 + tread) * (0.65 + tyreAO[i + 1] / 255 * 0.35);
    tyre.set([shade, shade + 3, shade + 7, 0], at);
  }
  // Store light strength outside the alpha channel's transparency semantics. WebP keeps colour around black mask texels.
  const images = await Promise.all([body, tyre].map((rgba) => {
    for (let i = 3; i < rgba.length; i += 4) rgba[i] = 255 - rgba[i];
    return sharp(rgba, { raw: { width: originalWidth, height: originalHeight, channels: 4 } }).resize(width, height).png().toBuffer();
  }));
  await sharp({ create: { width, height: width, channels: 4, background: '#00000000' } })
    .composite(images.map((input, i) => ({ input, left: 0, top: i * height })))
    .webp({ quality: 91, alphaQuality: 100 }).toFile(resolve(output, 'goblin-' + ['light', 'medium', 'high'][[256, 512, 1024].indexOf(width)] + '.webp'));
}
for (const id of selected.length ? selected : Object.keys(sizes)) {
  if (!Object.hasOwn(sizes, id)) throw new Error('Unknown car: ' + id);
  const [gltf, bin] = read(resolve(source, id + '.glb'));
  const model = extract(id, gltf, bin);
  for (const [tier, name] of tierNames.entries()) {
    const parts = assemble(id, model, tier);
    const atlasWidth = id === 'goblin' ? [256, 512, 1024][tier] : 0;
    const bytes = encode(parts, model.pivots, atlasWidth);
    const stem = tier === 0 && (id === 'goblin' || id === 'vacum-gt') ? 'light' : name;
    await writeFile(resolve(output, id + '-' + stem + '.car'), bytes);
    if (atlasWidth) await goblinAtlas(gltf, bin, atlasWidth);
    console.log(id, name, parts.map((p) => p.indices.length / 3).join('+'), bytes.length);
  }
}
