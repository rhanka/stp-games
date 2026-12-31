import { half } from '../../../gl3d/bake';
import { MODEL_FLOATS, type Model } from '../../../gl3d/scene';
import type { Renderer3D } from '../../../gl3d/types';
import { buildFar } from '../far3d';
import ridges from './assets/ridges.webp';
import foothills from './assets/near.webp';

const DEG = Math.PI / 180;
const NOTHING = () => {};
const peaks = () => buildFar('morning');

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

async function image(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error('Panorama download failed');
  return createImageBitmap(await response.blob(), { premultiplyAlpha: 'none' });
}

export function createPanorama() {
  let far: Model | undefined;
  let near: Model | undefined;
  let started = false;
  return {
    start() {
      if (started) return;
      started = true;
      void image(ridges).then(atlas => { far = band(atlas, 960, 1.25); }, () => {});
      void image(foothills).then(atlas => { near = band(atlas, 154, 1.24); }, () => {});
    },
    draw(r: Renderer3D, x: number, y: number, s: number) {
      r.push();
      r.translate(x * 0.88, y + 14, -s);
      if (far) r.still('descent-panorama', () => far!, NOTHING);
      else {
        r.translate(0, -21, 0);
        r.scale(1.14, 0.79, 1);
        r.still('descent-peaks', peaks, NOTHING);
      }
      r.pop();
      if (!near || !far) return;
      r.push();
      r.translate(x * .15 + 6 * Math.sin(s / 105), y - 3, -s + 20 * Math.sin(s / 140));
      r.still('descent-foothills', () => near!, NOTHING);
      r.pop();
    },
  };
}
