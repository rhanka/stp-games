import { readFileSync } from 'node:fs';

/** Input models use one GLB buffer and embedded images. No external URIs are resolved. */
export function read(path) {
  const bytes = readFileSync(path);
  if (bytes.readUInt32LE(0) !== 0x46546c67 || bytes.readUInt32LE(4) !== 2) {
    throw new Error('Expected a glTF 2 binary');
  }
  const jsonLength = bytes.readUInt32LE(12);
  const jsonEnd = 20 + jsonLength;
  return [JSON.parse(bytes.subarray(20, jsonEnd)), bytes.subarray(jsonEnd + 8)];
}

function matrix(node) {
  if (node.matrix) return node.matrix;
  const [x, y, z, w] = node.rotation ?? [0, 0, 0, 1];
  const [sx, sy, sz] = node.scale ?? [1, 1, 1];
  const [tx, ty, tz] = node.translation ?? [0, 0, 0];
  return [
    (1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + w * z) * sx, 2 * (x * z - w * y) * sx, 0,
    2 * (x * y - w * z) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + w * x) * sy, 0,
    2 * (x * z + w * y) * sz, 2 * (y * z - w * x) * sz, (1 - 2 * (x * x + y * y)) * sz, 0,
    tx, ty, tz, 1,
  ];
}

function multiply(a, b) {
  return b.map((_, i) => {
    const row = i % 4;
    const col = i - row;
    return a[row] * b[col] + a[row + 4] * b[col + 1] + a[row + 8] * b[col + 2] + a[row + 12] * b[col + 3];
  });
}

export function point(m, x, y, z, w = 1) {
  return [0, 1, 2].map((i) => x * m[i] + y * m[4 + i] + z * m[8 + i] + w * m[12 + i]);
}

function* pieces(gltf, n, parent = matrix({}), ancestors = '') {
  const node = gltf.nodes[n];
  const m = multiply(parent, matrix(node));
  const path = ancestors + '/' + (node.name ?? n);
  if (node.mesh !== undefined) {
    for (const p of gltf.meshes[node.mesh].primitives) yield { n, path, m, p };
  }
  for (const child of node.children ?? []) yield* pieces(gltf, child, m, path);
}

export function all(gltf) {
  return gltf.scenes[gltf.scene ?? 0].nodes.flatMap((n) => [...pieces(gltf, n)]);
}

const widths = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const formats = {
  5121: [1, 'readUInt8'],
  5123: [2, 'readUInt16LE'],
  5125: [4, 'readUInt32LE'],
  5126: [4, 'readFloatLE'],
};

export function values(gltf, bin, index) {
  const accessor = gltf.accessors[index];
  const view = gltf.bufferViews[accessor.bufferView];
  const width = widths[accessor.type];
  const [size, read] = formats[accessor.componentType];
  const stride = view.byteStride ?? width * size;
  const start = (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0);
  if (accessor.sparse || view.buffer !== 0) throw new Error('Unexpected GLB accessor layout');
  return Array.from({ length: accessor.count * width }, (_, i) => {
    const at = start + Math.floor(i / width) * stride + (i % width) * size;
    return bin[read](at);
  });
}
