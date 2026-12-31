import { half } from '../../../gl3d/bake';
import { MODEL_FLOATS, type Model } from '../../../gl3d/scene';
import type { Renderer3D } from '../../../gl3d/types';

const empty = () => {};
/** Draws a pre-baked model without pulling render.ts into the deferred chunk. */
export function drawLaterModel(r: Renderer3D, name: string, model: Model, translucent?: boolean) {
  r.still(name, () => model, empty, model, translucent);
}

const DEG = Math.PI / 180;
const PHOTO = half(-5);

/** Maps the studio's 160° × 80° equirectangular camera to a curved band. */
function band(atlas: ImageBitmap, radius: number, rise: number) {
  const columns = 30;
  const rows = 16;
  const vertices = new Float32Array((columns + 1) * (rows + 1) * MODEL_FLOATS);
  const packed = new Uint16Array(vertices.buffer);
  const indices = new Uint32Array(columns * rows * 6);
  for (let j = 0; j <= rows; j++) {
    const latitude = (48 - 80 * j / rows) * DEG;
    const across = Math.cos(latitude) * radius;
    const height = Math.sin(latitude) * radius * rise;
    for (let i = 0; i <= columns; i++) {
      const longitude = (160 * i / columns - 80) * DEG;
      const index = i + j * (columns + 1);
      const v = index * MODEL_FLOATS;
      vertices.set([across * Math.sin(longitude), height, -across * Math.cos(longitude)], v);
      // The panorama shader reads the photo directly, using only position and UV.
      packed[v * 2 + 16] = half(i / columns);
      packed[v * 2 + 17] = half(j / rows);
      packed[v * 2 + 19] = PHOTO;
      if (i > 0 && j > 0) {
        const above = index - columns - 1;
        indices.set([above - 1, index - 1, index, above - 1, index, above], 6 * ((j - 1) * columns + i - 1));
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
    if (!lifetime.aborted && performance.now() >= retry) {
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
  return streamed(url, lifetime, async reply => {
    const bitmap = await createImageBitmap(await reply.blob(), { premultiplyAlpha: 'none' });
    return band(bitmap, radius, rise);
  }, model => model.atlas.close());
}

export function createPanorama(urls: readonly [string, string] = ['ridges', 'foothills']) {
  const lifetime = new AbortController();
  // The foothills' bottom arc stays behind the furthest strip, even when parallax pulls it forward.
  const layers = [layer(urls[0], 960, 1.25, lifetime.signal), layer(urls[1], 330, 1.24, lifetime.signal)];
  let started = false;
  return {
    start() { started = true; for (const load of layers) load(); },
    draw(r: Renderer3D, x: number, y: number, s: number) {
      if (!started) return;
      for (const [i, load] of layers.entries()) {
        const model = load();
        if (!model) continue;
        r.push();
        if (i === 0) r.translate(x * .88, y + 14, -s);
        else r.translate(x * .15 + 6 * Math.sin(s / 105), y - 3, -s + 20 * Math.sin(s / 140));
        drawLaterModel(r, `descent-panorama-${i}`, model);
        r.pop();
      }
    },
    dispose() { lifetime.abort(); for (const load of layers) load()?.atlas.close(); },
  };
}
