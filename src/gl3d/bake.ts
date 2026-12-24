/** Turns shapes into one model. In a file of its own, so that only the games that draw models pay for it. */
import { VERTEX_FLOATS } from './geometry';
// Through the renderer: a part of a game that asked for scene.ts itself would cut the 3D part in two files.
import { type Batch, INSTANCE_FLOATS, type Model, MODEL_FLOATS, trianglesOf } from './renderer';

const bits = new Float32Array(1);
const word = new Uint32Array(bits.buffer);
/** The bits of a half float. What is nearly 0 becomes 0. */
export function half(value: number): number {
  bits[0] = value;
  const [all] = word;
  const size = (all & 0x7fffffff) >>> 13;
  return ((all >>> 16) & 0x8000) | Math.max(0, size - 0x1c000);
}

/** The shapes of some batches as one model: the formulas of `INSTANCE` in shaders.ts, once and for all. */
export function bake(batches: readonly Batch[]): Model {
  const parts = batches.filter(({ count }) => count > 0).map((batch) => {
    const { vertices, indices, first, count } = trianglesOf(batch);
    const used = indices.subarray(first, first + count);
    let [low, high] = [Infinity, 0];
    for (const index of used) {
      low = Math.min(low, index);
      high = Math.max(high, index);
    }
    return { batch, vertices, used, low, size: high + 1 - low };
  });
  const sum = (of: (part: typeof parts[number]) => number) => parts.reduce((total, part) => total + of(part) * part.batch.count, 0);
  const out = new Float32Array(sum(({ size }) => size) * MODEL_FLOATS);
  const bytes = new Int8Array(out.buffer);
  const halves = new Uint16Array(out.buffer);
  const indices = new Uint32Array(sum(({ used }) => used.length));
  let index = 0;
  let base = 0;
  const local = [0, 0, 0];
  const flat = [0, 0, 0];
  const unitBytes = (x: number, y: number, z: number, at: number) => {
    const scale = 127 / (Math.sqrt(x * x + y * y + z * z) || 1);
    bytes[at] = Math.round(x * scale);
    bytes[at + 1] = Math.round(y * scale);
    bytes[at + 2] = Math.round(z * scale);
  };
  for (const { batch: { data, count }, vertices, used, low, size } of parts) {
    for (let m = 0; m < count * INSTANCE_FLOATS; m += INSTANCE_FLOATS) {
      const radius = data[m + 15];
      // Rows of the matrix of cofactors.
      const turn = [0, 1, 2].flatMap((row) => {
        const [a, b] = [m + ((row + 1) % 3) * 4, m + ((row + 2) % 3) * 4];
        return [data[a + 1] * data[b + 2] - data[a + 2] * data[b + 1], data[a + 2] * data[b] - data[a] * data[b + 2], data[a] * data[b + 1] - data[a + 1] * data[b]];
      });
      for (let i = 0; i < size; i++) {
        const from = (low + i) * VERTEX_FLOATS;
        const to = (base + i) * MODEL_FLOATS;
        for (let axis = 0; axis < 3; axis++) {
          const normal = vertices[from + 3 + axis];
          local[axis] = vertices[from + axis] * (data[m + 12 + axis] - 2 * radius) + normal * radius;
          flat[axis] = radius > 0 ? normal : normal / data[m + 12 + axis];
          halves[to * 2 + 16 + axis] = half(local[axis]);
          bytes[to * 4 + 20 + axis] = Math.round(data[m + 16 + axis] * 255);
          halves[to * 2 + 12 + axis] = half(data[m + 20 + axis]);
        }
        for (let axis = 0; axis < 3; axis++) {
          const row = m + axis * 4;
          out[to + axis] = data[row] * local[0] + data[row + 1] * local[1] + data[row + 2] * local[2] + data[row + 3];
        }
        // Thousands of times for one model: no list is made here.
        const [x, y, z] = flat;
        unitBytes(turn[0] * x + turn[1] * y + turn[2] * z, turn[3] * x + turn[4] * y + turn[5] * z, turn[6] * x + turn[7] * y + turn[8] * z, to * 4 + 12);
        unitBytes(x, y, z, to * 4 + 16);
        bytes[to * 4 + 23] = -1; // 255: opaque
      }
      for (let i = 0; i < used.length; i++) indices[index++] = base + used[i] - low;
      base += size;
    }
  }
  return { vertices: out, indices };
}
