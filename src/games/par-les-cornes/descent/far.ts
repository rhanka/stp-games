/** What is far away and never comes closer: a painted strip around the eye, one call and 560 triangles. paint.ts says what is on it. */
import { half } from '../../../gl3d/bake';
import { type Model, MODEL_FLOATS } from '../../../gl3d/scene';

/** Degrees to each side of the way of the start, and over and under the eye. */
export const STRIP_OF_SKY = { side: 115, top: 42, bottom: -30 } as const;
const DEG = Math.PI / 180, PHOTO = half(-5), [COLUMNS, ROWS, AWAY] = [40, 7, 1400];

export function band(atlas: ImageBitmap): Model {
  const { side, top, bottom } = STRIP_OF_SKY;
  const vertices = new Float32Array((COLUMNS + 1) * (ROWS + 1) * MODEL_FLOATS), shorts = new Uint16Array(vertices.buffer), indices = new Uint32Array(COLUMNS * ROWS * 6);
  for (let j = 0; j <= ROWS; j++) for (let i = 0; i <= COLUMNS; i++) {
    const [lat, lon] = [(top + (bottom - top) * j / ROWS) * DEG, (2 * i / COLUMNS - 1) * side * DEG], n = i + j * (COLUMNS + 1), v = n * MODEL_FLOATS;
    vertices.set([Math.cos(lat) * Math.sin(lon) * AWAY, Math.sin(lat) * AWAY, -Math.cos(lat) * Math.cos(lon) * AWAY], v);
    shorts[v * 2 + 16] = half(i / COLUMNS); shorts[v * 2 + 17] = half(j / ROWS); shorts[v * 2 + 19] = PHOTO;
    if (!i || !j) continue;
    const up = n - COLUMNS - 1;
    indices.set([up - 1, n - 1, n, up - 1, n, up], 6 * ((j - 1) * COLUMNS + i - 1));
  }
  return { vertices, indices, atlas };
}
