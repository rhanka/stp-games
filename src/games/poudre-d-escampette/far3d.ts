/** What is far away: three rows of peaks over a sea of clouds. One model, which follows the eye and gives its own light, so it throws no shadow. */
import { chance } from '../../core/random';
import type { Model } from '../../gl3d/renderer';
import { Sculptor } from './sculptor';
import { type Hour, SKIES } from './sky';

/** Metres under the eye. */
const CLOUDS = -92;
/** From the far one to the near one: metres away, height over the eye, count of peaks. */
const ROWS = [{ far: 760, high: 150, count: 12, seed: 23 }, { far: 600, high: 74, count: 13, seed: 11 }, { far: 470, high: 14, count: 12, seed: 5 }];
const GLOW = 0.55;
const SIDES = 9;
const SPAN = 2.5;

export const mix = (a: number, b: number, t: number) => {
  const at = (shift: number) => Math.round(((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t) << shift;
  return at(16) + at(8) + at(0);
};
/** Its own light adds to the one of the sky: a darker paint gives the colour that is asked for. */
const dim = (color: number) => mix(color, 0, 0.13);

type Point = readonly [number, number, number];

export function buildFar(hour: Hour): Model {
  const { peaks, mood: { key: { direction } } } = SKIES[hour];
  const o = new Sculptor(9000);
  const face = (a: Point, b: Point, c: Point, rock: boolean) => {
    const [ux, uy, uz, vx, vy, vz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2], c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const size = Math.hypot(nx, ny, nz) || 1;
    // The side of the sun is seen as a side, wherever the sun is: only left and right count.
    const lit = Math.min(1, Math.max(0, ((nx / size) * Math.sign(direction[0]) + 0.12) * 2.4));
    const snow = mix(peaks.shade, peaks.lit, lit);
    o.paint(dim(rock ? mix(peaks.rock, snow, 0.12 + 0.3 * lit) : snow), 'matte', GLOW);
    o.triangle(o.vertex(...a, nx, ny, nz), o.vertex(...b, nx, ny, nz), o.vertex(...c, nx, ny, nz));
  };
  for (const { far, high, count, seed } of ROWS) for (let i = 0; i < count; i++) {
    const angle = SPAN * ((i + 0.5 + (chance(i, 1, seed) - 0.5) * 0.7) / count - 0.5);
    const top = high * (0.5 + 0.62 * chance(i, 2, seed)) + 12;
    const wide = (top - CLOUDS) * (0.95 + 0.4 * chance(i, 3, seed));
    const [x, z] = [Math.sin(angle) * far, -Math.cos(angle) * far];
    // A pyramid with uneven ribs: snow on the shoulders, rock where it is steep.
    const rings: Point[][] = [0, 0.2, 0.5, 1].map((t, ring) => Array.from({ length: SIDES + 1 }, (_, n): Point => {
      const j = n % SIDES;
      const turn = (j / SIDES) * 2 * Math.PI + 0.3 * chance(i, j, seed + 7);
      const rib = 1 + (j % 2 ? -0.34 : 0.16) * Math.min(1, t * 3) + 0.24 * (chance(i * 9 + j, ring, seed + 9) - 0.5);
      return [x + Math.sin(turn) * wide * t * rib, top - (top - CLOUDS + 25) * t ** 0.86 - (ring && ring < 3 ? 12 * chance(i * 9 + j, ring, seed + 8) : 0), z + Math.cos(turn) * wide * t * rib * 0.8];
    }));
    for (let ring = 1; ring < rings.length; ring++) for (let n = 0; n < SIDES; n++) {
      const [a, b, c, d] = [rings[ring][n], rings[ring][n + 1], rings[ring - 1][n + 1], rings[ring - 1][n]];
      const rock = (part: number) => ring > 1 && chance(i * 31 + n * 2 + part, ring, seed + 4) < (ring === 2 ? 0.3 : 0.5);
      face(a, b, d, rock(0));
      if (ring > 1) face(b, c, d, rock(1));
    }
  }
  // The clouds: rings around the eye, with soft heaps.
  const sides = 64;
  const rings = [140, 200, 260, 325, 400, 480, 580, 720, 950, 1900];
  const heap = (i: number, j: number) => {
    const n = (i + sides) % sides;
    return CLOUDS + (j === 0 ? -34 : 0) + (j < 9 ? 17 : 5) * (Math.sin(n * 0.9 + j * 2.1) * 0.5 + Math.sin(n * 0.37 - j * 1.3) * 0.5) + 9 * (chance(n, j, 42) - 0.5);
  };
  const first = o.vertices;
  rings.forEach((far, j) => {
    for (let i = 0; i <= sides; i++) {
      const angle = ((i / sides) * 2 - 1) * 1.7;
      const y = heap(i, j);
      o.paint(dim(mix(peaks.low, peaks.clouds, Math.min(1, Math.max(0, (y - CLOUDS) / 20 + 0.55)))), 'matte', GLOW);
      o.vertex(Math.sin(angle) * far, y, -Math.cos(angle) * far, (heap(i - 1, j) - heap(i + 1, j)) * 0.06, 1, 0.2);
      if (i === 0 || j === 0) continue;
      const c = first + j * (sides + 1) + i - 1;
      const a = c - sides - 1;
      // `a` is the near ring here: the far one is behind it.
      o.triangle(a + 1, c + 1, a);
      o.triangle(c + 1, c, a);
    }
  });
  return o.model();
}
