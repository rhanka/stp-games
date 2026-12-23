/**
 * How many pixels a frame shades, counted without a graphics card: the triangles of a scene are laid on a small canvas, in the order and with the
 * depth test of the renderer. A pixel that is painted five times counts five times. For tests only.
 */
import { PASSAGE, widen } from './renderer';
import { type Batch, INSTANCE_FLOATS, MODEL_FLOATS, type Scene, trianglesOf } from './scene';
import type { Area } from './types';

/** What is free for a game on a screen, and where its box lies there, in the units of its view. */
export interface Screen {
  /** CSS pixels. */
  readonly width: number;
  readonly height: number;
  /** Of the box, in CSS pixels, then CSS pixels per unit. */
  readonly left: number;
  readonly top: number;
  readonly scale: number;
  readonly free: Area;
}

export interface Fill {
  /** Shaded pixels for each pixel of the canvas: opaque shapes, translucent ones, soft discs and halos. */
  readonly solid: number;
  readonly glass: number;
  readonly discs: number;
  /** Share of the canvas where at least one pixel is shaded. */
  readonly touched: number;
}

/**
 * `kept`: batches that a still picture holds. They hide what is behind them, and are not counted. `cell`: CSS pixels for one point of the count. `back`:
 * how far the still picture puts its depth back, see fluid.ts. */
export function fillOf(scene: Scene, screen: Screen, kept: (batch: Batch) => boolean = () => false, cell = 4, back = { slope: 0, most: 0 }): Fill {
  const wide = Math.round(screen.width / cell);
  const high = Math.round(screen.height / cell);
  const [eye] = scene.camera!.views;
  const unit = screen.scale / cell;
  const [left, top] = [screen.left / cell, screen.top / cell];
  const m = new Float32Array(16);
  widen(m, eye.projection, [0, 0, wide, high], [left, high - top - scene.height * unit, left + scene.width * unit, high - top]);
  // A scene that is not whole stops a little after the sides of the box: see drawView in renderer.ts.
  const { area } = eye;
  const whole = scene.look?.whole === true;
  const passage = whole ? Infinity : PASSAGE * Math.min(area.width, area.height) * unit;
  const [from, to] = [[left + area.x * unit, top + area.y * unit], [left + (area.x + area.width) * unit, top + (area.y + area.height) * unit]];
  const edges = [
    area.x > 0 ? from[0] : from[0] - passage, area.y > 0 ? from[1] : from[1] - passage,
    area.x + area.width < scene.width ? to[0] : to[0] + passage, area.y + area.height < scene.height ? to[1] : to[1] + passage,
  ].map((edge, i) => Math.min(i % 2 ? high : wide, Math.max(0, Math.round(edge))));
  const depth = new Float32Array(wide * high).fill(1);
  const seen = new Uint8Array(wide * high);
  const count = { solid: 0, glass: 0, discs: 0 };
  const p = [0, 1, 2].map(() => [0, 0, 0]);

  /** As the shader does it, in squares of 2 x 2 points. The depth goes from -1 to 1 here, twice as far as there. */
  const goBack = () => {
    const was = depth.slice();
    for (let y = 0; y < high; y++) for (let x = 0; x < wide; x++) {
      const at = y * wide + x;
      const change = Math.abs(was[at] - (was[y * wide + (x ^ 1)] ?? 1)) + Math.abs(was[at] - (was[(y ^ 1) * wide + x] ?? 1));
      depth[at] = was[at] + Math.min(back.slope * change, 2 * back.most);
    }
  };

  for (const pass of [true, false]) for (const batch of [...scene.batches, null]) {
    if (!batch) {
      if (pass && back.most > 0) goBack();
      continue;
    }
    if (batch.count === 0 || kept(batch) !== pass) continue;
    const { shape, translucent, model, data } = batch;
    const kind = shape === 'shadow' ? 'discs' : translucent ? 'glass' : 'solid';
    const { vertices, indices, first, count: length } = trianglesOf(batch);
    const stride = model ? MODEL_FLOATS : 6;
    for (let n = 0; n < batch.count * INSTANCE_FLOATS; n += INSTANCE_FLOATS) {
      const turned = shape === 'shadow' && data[n + 23] > 1.5;
      for (let i = first; i < first + length; i += 3) {
        let behind = false;
        for (let k = 0; k < 3; k++) {
          const at = indices[i + k] * stride;
          const radius = data[n + 15];
          const local = [0, 1, 2].map((axis) => (turned ? 0 : model ? vertices[at + axis] : vertices[at + axis] * (data[n + 12 + axis] - 2 * radius) + vertices[at + 3 + axis] * radius));
          const world = [0, 4, 8].map((row) => data[n + row] * local[0] + data[n + row + 1] * local[1] + data[n + row + 2] * local[2] + data[n + row + 3]);
          const v = eye.view;
          const e = [0, 1, 2].map((axis) => v[axis] * world[0] + v[4 + axis] * world[1] + v[8 + axis] * world[2] + v[12 + axis]);
          if (turned) { // a halo faces the eye, in front of its middle
            e[0] += vertices[at] * data[n + 12];
            e[1] -= vertices[at + 2] * data[n + 14];
            e[2] += data[n + 12];
          }
          const c = [0, 1, 2, 3].map((row) => m[row] * e[0] + m[4 + row] * e[1] + m[8 + row] * e[2] + m[12 + row]);
          if (c[3] <= 0.01) behind = true;
          p[k][0] = ((c[0] / c[3] + 1) / 2) * wide;
          p[k][1] = ((1 - c[1] / c[3]) / 2) * high;
          p[k][2] = c[2] / c[3];
        }
        if (behind) continue;
        const [a, b, c] = p;
        const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
        if (area >= 0) continue; // seen from its back; y goes down here
        const [x0, x1] = [Math.max(edges[0], Math.ceil(Math.min(a[0], b[0], c[0]) - 0.5)), Math.min(edges[2] - 1, Math.floor(Math.max(a[0], b[0], c[0]) - 0.5))];
        const [y0, y1] = [Math.max(edges[1], Math.ceil(Math.min(a[1], b[1], c[1]) - 0.5)), Math.min(edges[3] - 1, Math.floor(Math.max(a[1], b[1], c[1]) - 0.5))];
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const [px, py] = [x + 0.5, y + 0.5];
          const u = ((b[0] - px) * (c[1] - py) - (b[1] - py) * (c[0] - px)) / area;
          const w = ((c[0] - px) * (a[1] - py) - (c[1] - py) * (a[0] - px)) / area;
          if (u < 0 || w < 0 || u + w > 1) continue;
          const z = u * a[2] + w * b[2] + (1 - u - w) * c[2];
          const to = y * wide + x;
          if (z < -1 || z >= depth[to]) continue;
          if (kind === 'solid') depth[to] = z;
          if (pass) continue;
          count[kind]++;
          seen[to] = 1;
        }
      }
    }
  }
  const all = wide * high;
  return { solid: count.solid / all, glass: count.glass / all, discs: count.discs / all, touched: seen.reduce((sum, one) => sum + one, 0) / all };
}
