/** The same things without a graphics card: one still picture for each face, made from the triangles of the scene by the processor. */
import { type Scene, trianglesOf } from '../gl3d/scene';
import { project } from '../gl3d/picking';
import { surfaceTable } from '../gl3d/materials';
import type { MutableVec3, Vec3 } from '../gl3d/types';

const unit = ([x, y, z]: Vec3): Vec3 => {
  const length = Math.hypot(x, y, z) || 1;
  return [x / length, y / length, z / length];
};
/** That of scene.ts, INSTANCE_FLOATS: bench.test.ts compares them. A name less in the file that every 3D game loads. */
export const STRIDE = 24;
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** What is kept from one picture to the next of the same size. */
export interface Page { readonly picture: ImageData; readonly near: Float32Array }

/** Draws the scene in `out`, `ratio` pixels for one unit of the view. `yaw` is that of the eye: the lamp goes with it. */
export function drawFlat(scene: Scene, out: CanvasRenderingContext2D, { picture, near }: Page, ratio: number, yaw: number): void {
  const { width: wide, height: high } = picture;
  const pixels = picture.data;
  near.fill(-Infinity);
  for (let i = 0; i < wide * high; i++) pixels.set([26, 23, 24, 255], i * 4);
  const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
  const seen = ([x, y, z]: Vec3): Vec3 => unit([x * cos + z * sin, y, z * cos - x * sin]);
  const [lamp, back] = [seen([-0.5, 0.74, 0.46]), seen([0, 0.42, 0.9])];
  const half = unit([lamp[0] + back[0], lamp[1] + back[1], lamp[2] + back[2]]);
  const at: MutableVec3 = [0, 0, 0];
  const surfaces = surfaceTable();
  for (const batch of scene.batches) {
    if (!batch.count || batch.shape === 'shadow') continue;
    const { vertices, indices, first, count } = trianglesOf(batch);
    for (let k = 0; k < batch.count; k++) {
      const d = batch.data.subarray(k * STRIDE);
      const [gloss, , metal] = surfaces.subarray(d[20] * 8);
      const r = d[15];
      const corners = new Map<number, readonly number[]>();
      const corner = (index: number) => {
        let made = corners.get(index);
        if (made) return made;
        const v = index * 6;
        const local = [0, 1, 2].map((a) => vertices[v + a] * (d[12 + a] - 2 * r) + vertices[v + 3 + a] * r);
        const own = [0, 1, 2].map((a) => (r ? vertices[v + 3 + a] : vertices[v + 3 + a] / d[12 + a]));
        const world = [0, 1, 2].map((m) => d[m * 4] * local[0] + d[m * 4 + 1] * local[1] + d[m * 4 + 2] * local[2] + d[m * 4 + 3]);
        const normal = unit([0, 1, 2].map((m) => d[m * 4] * own[0] + d[m * 4 + 1] * own[1] + d[m * 4 + 2] * own[2]) as unknown as Vec3);
        project(scene.camera!, world[0], world[1], world[2], at);
        const light = 0.34 + 0.16 * normal[1] + 0.62 * Math.max(0, dot(normal, lamp));
        made = [at[0] * ratio, at[1] * ratio, -at[2], light + d[22], (0.12 + gloss * 0.5 + metal * 0.2) * Math.max(0, dot(normal, half)) ** (metal ? 10 : 40)];
        corners.set(index, made);
        return made;
      };
      for (let i = first; i < first + count; i += 3) {
        const [a, b, c] = [corner(indices[i]), corner(indices[i + 1]), corner(indices[i + 2])];
        const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
        if (area >= 0) continue; // turned away
        const [left, right] = [Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]) - 0.5)), Math.min(wide - 1, Math.floor(Math.max(a[0], b[0], c[0]) - 0.5))];
        const [top, foot] = [Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]) - 0.5)), Math.min(high - 1, Math.floor(Math.max(a[1], b[1], c[1]) - 0.5))];
        for (let y = top; y <= foot; y++) for (let x = left; x <= right; x++) {
          const u = ((b[0] - x - 0.5) * (c[1] - y - 0.5) - (b[1] - y - 0.5) * (c[0] - x - 0.5)) / area;
          const v = ((c[0] - x - 0.5) * (a[1] - y - 0.5) - (c[1] - y - 0.5) * (a[0] - x - 0.5)) / area;
          const w = 1 - u - v;
          if (u < 0 || v < 0 || w < 0) continue;
          const [to, depth] = [y * wide + x, u * a[2] + v * b[2] + w * c[2]];
          if (depth < near[to]) continue;
          if (!batch.translucent) near[to] = depth;
          const [light, shine, share] = [u * a[3] + v * b[3] + w * c[3], u * a[4] + v * b[4] + w * c[4], d[19]];
          for (let n = 0; n < 3; n++) pixels[to * 4 + n] += (Math.min(1, d[16 + n] * light + shine) * 255 - pixels[to * 4 + n]) * share;
        }
      }
    }
  }
  out.putImageData(picture, 0, 0);
}
