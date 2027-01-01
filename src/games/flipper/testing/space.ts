/** What a scene really draws, as triangles in the world. For tests only. */
import { testTheme } from '../../../core/testing';
import { type Batch, INSTANCE_FLOATS, MODEL_FLOATS, Scene, trianglesOf } from '../../../gl3d/scene';
import type { Level } from '../../../gl3d/quality';
import { BALLS, hex, VEILS } from '../kit';
import type { View3D } from '../view3d';

/** Three places of three numbers. */
export type Triangle = readonly number[];

export const openScene = (level: Level = 'high') => new Scene({ view: { width: 360, height: 592 }, theme: testTheme, reducedMotion: false, level });
/** Those that draw differently: `medium` draws as `high`. */
export const DRAWN: readonly Level[] = ['high', 'low', 'plain'];

/** The opaque triangles of one frame, with the transforms of their instances. */
export function drawn(
  view: View3D, scene = openScene(),
  options?: { keep?(batch: Batch): boolean; visit?(triangle: Triangle, batch: Batch, vertex: number): void },
): Triangle[] {
  scene.reset();
  view.render(scene, null);
  const out: Triangle[] = [];
  for (const batch of scene.batches) {
    if (batch.count === 0 || batch.translucent || batch.shape === 'shadow' || options?.keep?.(batch) === false) continue;
    const { vertices, indices, first, count } = trianglesOf(batch);
    const wide = batch.model ? MODEL_FLOATS : 6;
    for (let n = 0; n < batch.count; n++) {
      const m = batch.data.subarray(n * INSTANCE_FLOATS, (n + 1) * INSTANCE_FLOATS);
      const at = (index: number) => {
        const p = [0, 1, 2].map((axis) => vertices[index * wide + axis] * (batch.model ? 1 : m[12 + axis]));
        return [0, 4, 8].map((row) => m[row] * p[0] + m[row + 1] * p[1] + m[row + 2] * p[2] + m[row + 3]);
      };
      const known = new Map<number, number[]>();
      const place = (index: number) => known.get(index) ?? (known.set(index, at(index)), known.get(index)!);
      for (let i = first; i < first + count; i += 3) {
        const triangle = [0, 1, 2].flatMap((k) => place(indices[i + k]));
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
