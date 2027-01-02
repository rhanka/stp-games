/** What a scene really draws, as triangles in the world. For tests only. */
import { testTheme } from '../../../core/testing';
import { type Batch, INSTANCE_FLOATS, MODEL_FLOATS, Scene, trianglesOf } from '../../../gl3d/scene';
import type { Level } from '../../../gl3d/quality';
import { BALLS, hex } from '../kit';
import { VEILS } from '../lamps';
import type { View3D } from '../view3d';

/** Three places of three numbers. */
export type Triangle = readonly number[];

export const openScene = (level: Level = 'high') => new Scene({ view: { width: 360, height: 592 }, theme: testTheme, reducedMotion: false, level });
/** Those that draw differently: `medium` draws as `high`. */
export const DRAWN: readonly Level[] = ['high', 'low', 'plain'];

/** The opaque triangles of one frame, with the transforms of their instances. `shown`: the scene has its picture already. */
export function drawn(
  view: View3D, scene = openScene(),
  options?: { keep?(batch: Batch): boolean; visit?(triangle: Triangle, batch: Batch, vertex: number): void; translucent?: boolean; shown?: boolean },
): Triangle[] {
  if (!options?.shown) {
    scene.reset();
    view.render(scene, null);
  }
  const out: Triangle[] = [];
  for (const batch of scene.batches) {
    if (batch.count === 0 || (!options?.translucent && batch.translucent) || batch.shape === 'shadow' || options?.keep?.(batch) === false) continue;
    const { vertices, indices, first, count } = trianglesOf(batch);
    const wide = batch.model ? MODEL_FLOATS : 6;
    for (let n = 0; n < batch.count; n++) {
      const m = batch.data.subarray(n * INSTANCE_FLOATS, (n + 1) * INSTANCE_FLOATS);
      const isModel = !!batch.model;
      const m0 = m[0], m1 = m[1], m2 = m[2], m3 = m[3];
      const m4 = m[4], m5 = m[5], m6 = m[6], m7 = m[7];
      const m8 = m[8], m9 = m[9], m10 = m[10], m11 = m[11];
      const sx = isModel ? 1 : m[12], sy = isModel ? 1 : m[13], sz = isModel ? 1 : m[14];
      const known = new Map<number, [number, number, number]>();
      const place = (index: number): [number, number, number] => {
        let hit = known.get(index);
        if (!hit) {
          const v = index * wide;
          const px = vertices[v] * sx, py = vertices[v + 1] * sy, pz = vertices[v + 2] * sz;
          hit = [
            m0 * px + m1 * py + m2 * pz + m3,
            m4 * px + m5 * py + m6 * pz + m7,
            m8 * px + m9 * py + m10 * pz + m11,
          ];
          known.set(index, hit);
        }
        return hit;
      };
      for (let i = first; i < first + count; i += 3) {
        const a = place(indices[i]), b = place(indices[i + 1]), c = place(indices[i + 2]);
        const triangle = [a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]];
        options?.visit?.(triangle, batch, indices[i]);
        out.push(triangle);
      }
    }
  }
  return out;
}

/** Where each model of a frame has been put, by its name: the numbers of each instance, in the order of the calls. The place is at 3, 7 and 11. */
export function placed(view: View3D, scene: Scene): Record<string, Float32Array[]> {
  const put: Record<string, Float32Array[]> = {};
  const { still } = scene;
  scene.reset();
  scene.still = (name, ...rest) => {
    const before = new Map(scene.batches.map((batch) => [batch, batch.count]));
    still.call(scene, name, ...rest);
    const batch = scene.batches.find((one) => one.count > (before.get(one) ?? 0));
    if (batch) (put[name] ??= []).push(batch.data.slice((batch.count - 1) * INSTANCE_FLOATS, batch.count * INSTANCE_FLOATS));
  };
  try {
    view.render(scene, null);
  } finally {
    scene.still = still;
  }
  return put;
}

/** The middle of each ball of steel in the last picture, in the order of the round: the view draws it falling, thrown or rolling where the rules only know its rail. */
export const steelAt = ({ batches }: Pick<Scene, 'batches'>) => batches.flatMap(({ mesh, data, count }) => (BALLS.some((one) => one === mesh)
  ? Array.from({ length: count }, (_, n): [x: number, y: number, z: number] => [data[n * INSTANCE_FLOATS + 3], data[n * INSTANCE_FLOATS + 7], data[n * INSTANCE_FLOATS + 11]]) : []));

const near = (a: number, b: number) => Math.abs(a - b) < 1e-4;
/** What a frame really draws of the small things that come and go, outside the models. `wake`: colour of the trail. */
export function loose({ batches }: Pick<Scene, 'batches'>, wake = hex('8fe8f2')) {
  const seen = { discs: 0, bubbles: 0, sparks: 0, balls: 0, lamps: 0 };
  for (const { shape, mesh, model, data, count } of batches) {
    if (model) continue;
    const veil = VEILS.some((one) => one.mesh === mesh);
    const ball = BALLS.some((one) => one === mesh);
    for (let n = 0; n < count; n++) {
      const [width, , , , red, green, blue, , , , glow, halo] = data.subarray(n * INSTANCE_FLOATS + 12, (n + 1) * INSTANCE_FLOATS);
      if (ball) seen.balls++;
      else if (veil && near(glow, 0.6)) seen.discs++;
      else if (veil && near(glow, 0.4)) seen.lamps++;
      else if ((shape === 'box' || shape === 'bevelBox') && near(glow, 0.6)) seen.sparks++;
      else if (halo > 0 && width < 0.33 && [red, green, blue].every((part, i) => near(part, wake[i]))) seen.bubbles++;
    }
  }
  return seen;
}

/** The nearest place of a triangle to a point, as a distance. */
export function apart(t: Triangle, x: number, y: number, z: number): number {
  const [ax, ay, az] = [t[0], t[1], t[2]];
  const u = [t[3] - ax, t[4] - ay, t[5] - az];
  const v = [t[6] - ax, t[7] - ay, t[8] - az];
  const w = [x - ax, y - ay, z - az];
  const dot = (p: number[], q: number[]) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const [uu, uv, vv, wu, wv] = [dot(u, u), dot(u, v), dot(v, v), dot(w, u), dot(w, v)];
  const d = uu * vv - uv * uv;
  const [s, r] = d > 1e-12 ? [(vv * wu - uv * wv) / d, (uu * wv - uv * wu) / d] : [-1, -1];
  const to = (a: number, b: number) => Math.hypot(w[0] - a * u[0] - b * v[0], w[1] - a * u[1] - b * v[1], w[2] - a * u[2] - b * v[2]);
  if (s >= 0 && r >= 0 && s + r <= 1) return to(s, r);
  const clamp = (k: number) => Math.min(1, Math.max(0, k || 0));
  const k = clamp((dot(w, v) - dot(w, u) + uu - uv) / (uu - 2 * uv + vv));
  return Math.min(to(clamp(wu / uu), 0), to(0, clamp(wv / vv)), to(1 - k, k));
}

/** The nearest place of a triangle to the line between two places, as a distance; 0 when the line goes through it. No thin triangle passes between two samples. */
export function apartWay(t: Triangle, a: readonly number[], b: readonly number[]): number {
  let [nx, ny, nz] = [0, 0, 0];
  for (let i = 0, j = 6; i < 9; j = i, i += 3) { // Newell
    nx += (t[j + 1] - t[i + 1]) * (t[j + 2] + t[i + 2]);
    ny += (t[j + 2] - t[i + 2]) * (t[j] + t[i]);
    nz += (t[j] - t[i]) * (t[j + 1] + t[i + 1]);
  }
  const from = nx * (a[0] - t[0]) + ny * (a[1] - t[1]) + nz * (a[2] - t[2]);
  const to = nx * (b[0] - t[0]) + ny * (b[1] - t[1]) + nz * (b[2] - t[2]);
  if (from * to < 0) {
    const k = from / (from - to);
    const on = [0, 1, 2].map((i) => a[i] + k * (b[i] - a[i]));
    if (apart(t, on[0], on[1], on[2]) < 1e-9) return 0;
  }
  let least = Math.min(apart(t, a[0], a[1], a[2]), apart(t, b[0], b[1], b[2]));
  for (let i = 0, j = 6; i < 9; j = i, i += 3) least = Math.min(least, between(a, b, t, j, i));
  return least;
}
/** From the line between `a` and `b` to a side of a triangle, between its numbers `j` and `i`. */
function between(a: readonly number[], b: readonly number[], t: Triangle, j: number, i: number): number {
  const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const [vx, vy, vz] = [t[i] - t[j], t[i + 1] - t[j + 1], t[i + 2] - t[j + 2]];
  const [wx, wy, wz] = [a[0] - t[j], a[1] - t[j + 1], a[2] - t[j + 2]];
  const [uu, uv, vv] = [ux * ux + uy * uy + uz * uz, ux * vx + uy * vy + uz * vz, vx * vx + vy * vy + vz * vz];
  const [uw, vw] = [ux * wx + uy * wy + uz * wz, vx * wx + vy * wy + vz * wz];
  const clamp = (k: number) => Math.min(1, Math.max(0, k || 0));
  const size = uu * vv - uv * uv;
  const s = size > 1e-12 ? clamp((uv * vw - vv * uw) / size) : 0;
  // The place of the side that is the nearest to this one, then the place of the line that is the nearest to it.
  const k = clamp((uv * s + vw) / vv);
  const n = clamp((uv * k - uw) / uu);
  return Math.hypot(wx + n * ux - k * vx, wy + n * uy - k * vy, wz + n * uz - k * vz);
}

/** Triangles by square of the floor, those that have a part between two heights. */
export function onFloor(triangles: readonly Triangle[], low: number, high: number, reach: number) {
  const cells = new Map<number, Triangle[]>();
  const key = (i: number, j: number) => i * 1000 + j;
  for (const t of triangles) {
    if (Math.max(t[1], t[4], t[7]) < low || Math.min(t[1], t[4], t[7]) > high) continue;
    const [x0, x1] = [Math.min(t[0], t[3], t[6]) - reach, Math.max(t[0], t[3], t[6]) + reach].map((n) => Math.floor(n * 2));
    const [z0, z1] = [Math.min(t[2], t[5], t[8]) - reach, Math.max(t[2], t[5], t[8]) + reach].map((n) => Math.floor(n * 2));
    if (x1 < -14 || x0 > 14 || z1 < -6 || z0 > 50) continue;
    for (let i = Math.max(-14, x0); i <= Math.min(14, x1); i++) for (let j = Math.max(-6, z0); j <= Math.min(50, z1); j++) {
      const list = cells.get(key(i, j));
      if (list) list.push(t);
      else cells.set(key(i, j), [t]);
    }
  }
  return (x: number, z: number): readonly Triangle[] => cells.get(key(Math.floor(x * 2), Math.floor(z * 2))) ?? [];
}
