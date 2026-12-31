import { half } from '../../../gl3d/bake';
import { MODEL_FLOATS, type Model } from '../../../gl3d/scene';
import type { Renderer3D } from '../../../gl3d/types';
import ridges from './assets/alpine-ridges.webp';
import foothills from './assets/alpine-near.webp';

const DEG = Math.PI / 180;
const NOTHING = () => {};

/** Maps the studio's 160° × 80° equirectangular camera to a curved band. */
function band(atlas: ImageBitmap, radius: number, rise: number): Model {
  const columns = 30;
  const rows = 16;
  const vertices = new Float32Array((columns + 1) * (rows + 1) * MODEL_FLOATS);
  const packed = new Uint16Array(vertices.buffer);
  const bytes = new Uint8Array(vertices.buffer);
  const indices = new Uint32Array(columns * rows * 6);
  let next = 0;
  for (let j = 0; j <= rows; j++) {
    const latitude = (48 - 80 * j / rows) * DEG;
    const across = Math.cos(latitude) * radius;
    const height = Math.sin(latitude) * radius * rise;
    for (let i = 0; i <= columns; i++) {
      const longitude = (160 * i / columns - 80) * DEG;
      const index = i + j * (columns + 1);
      const v = index * MODEL_FLOATS;
      vertices[v] = across * Math.sin(longitude);
      vertices[v + 1] = height;
      vertices[v + 2] = -across * Math.cos(longitude);
      bytes[v * 4 + 13] = 127;
      bytes.fill(255, v * 4 + 20, v * 4 + 24);
      packed[v * 2 + 14] = half(1); // Exclude the band from the engine's shadow pass.
      packed[v * 2 + 16] = half(i / columns);
      packed[v * 2 + 17] = half(j / rows);
      packed[v * 2 + 19] = half(-5);
      if (i > 0 && j > 0) {
        const above = index - columns - 1;
        indices.set([above - 1, index - 1, index, above - 1, index, above], next);
        next += 6;
      }
    }
  }
  return { vertices, indices, atlas };
}

/** An optional resource can retry after a break, with no request left after the round. */
export function streamed<T>(url: string, lifetime: AbortSignal, decode: (reply: Response) => Promise<T>, discard?: (asset: T) => void) {
  let value: T | undefined;
  let retry = 0;
  return () => {
    if (!value && !lifetime.aborted && performance.now() >= retry) {
      retry = Infinity;
      const signal = AbortSignal.any([lifetime, AbortSignal.timeout(10_000)]);
      void fetch(url, { signal }).then(reply => {
        if (!reply.ok) throw new Error('Asset unavailable');
        return decode(reply);
      }).then(asset => {
        if (lifetime.aborted) discard?.(asset);
        else value = asset;
      }).catch(() => { retry = performance.now() + 2500; });
    }
    return value;
  };
}

function layer(url: string, radius: number, rise: number, lifetime: AbortSignal) {
  return streamed(url, lifetime, async reply =>
    band(await createImageBitmap(await reply.blob(), { premultiplyAlpha: 'none' }), radius, rise),
  model => model.atlas!.close());
}

export function createPanorama() {
  const lifetime = new AbortController();
  const far = layer(ridges, 960, 1.25, lifetime.signal);
  // The bottom arc stays behind the furthest strip, even when parallax pulls it forward.
  const near = layer(foothills, 330, 1.24, lifetime.signal);
  let started = false;
  const draw = (r: Renderer3D, model: Model | undefined, name: string, x: number, y: number, z: number) => {
    if (!model) return;
    r.push();
    r.translate(x, y, z);
    r.still(name, () => model, NOTHING, model);
    r.pop();
  };
  return {
    start() { started = true; far(); near(); },
    draw(r: Renderer3D, x: number, y: number, s: number) {
      if (!started) return;
      draw(r, far(), 'descent-panorama', x * 0.88, y + 14, -s);
      draw(r, near(), 'descent-foothills', x * .15 + 6 * Math.sin(s / 105), y - 3, -s + 20 * Math.sin(s / 140));
    },
    dispose() { lifetime.abort(); far()?.atlas?.close(); near()?.atlas?.close(); },
  };
}
