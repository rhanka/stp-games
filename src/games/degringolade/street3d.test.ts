import { expect, it } from 'vitest';
import type { Mesh } from '../../gl3d/shapes';
import { HALF, type Place, placeAt, STREET, VERGE } from './street';
import { buildStreet, PIER, rampAt, SEA } from './street3d';

const place: Place = { x: 0, y: 0, z: 0, heading: 0, pitch: 0 };
const { road, side, hill, blocks } = buildStreet();

/** Height of a mesh at a point of the world, its highest face, or null beside it. */
function heights({ vertices, indices, size, centre }: Mesh): (x: number, z: number) => number | null {
  const stride = vertices.length / (Math.max(...indices) + 1);
  const at = (i: number) => [0, 1, 2].map((k) => vertices[i * stride + k] * size[k] + centre[k]);
  const faces = Array.from({ length: indices.length / 3 }, (_, i) => [at(indices[i * 3]), at(indices[i * 3 + 1]), at(indices[i * 3 + 2])]);
  return (x, z) => {
    let best: number | null = null;
    for (const [a, b, c] of faces) {
      const area = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2]);
      if (Math.abs(area) < 1e-6) continue;
      const u = ((x - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (z - a[2])) / area;
      const v = ((b[0] - a[0]) * (z - a[2]) - (x - a[0]) * (b[2] - a[2])) / area;
      if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
      best = Math.max(best ?? -Infinity, a[1] + u * (b[1] - a[1]) + v * (c[1] - a[1]));
    }
    return best;
  };
}

it('keeps the hill under the street, and the street where the rules have it', () => {
  const [ground, surface, bank] = [hill, road, side].map(heights);
  for (let s = 0; s < STREET.length; s += 7) {
    for (const d of [-8.7, -HALF + 0.1, 0, HALF - 0.1, 8.7]) {
      const { x, y, z } = placeAt(place, s, d);
      expect(ground(x, z), `hill at ${s}`).toBeLessThan(y - 0.5);
      expect(Math.abs((Math.abs(d) < HALF ? surface(x, z)! : bank(x, z)!) - y), `road at ${s}, ${d}`).toBeLessThan(0.13);
    }
  }
});

it('puts nothing on the road but what lies flat, the ramps and the band of the finish', () => {
  for (const { s, x, y, z, height } of blocks) {
    if (s > STREET.length - 1 && height > 1) continue;
    const middle = placeAt(place, s);
    const across = Math.hypot(x - middle.x, z - middle.z);
    if (across < HALF) expect(height).toBeLessThanOrEqual(0.12);
    // The hay begins where the rules stop the middle of a car, with room for its side.
    else if (height > 0.5 && y - middle.y < 0.6) expect(across - 0.65).toBeGreaterThan(HALF + VERGE + 0.6);
  }
});

it('rises over the ramps without a jump, and is flat elsewhere', () => {
  for (let s = 0; s < PIER; s += 0.1) expect(Math.abs(rampAt(s + 0.1) - rampAt(s))).toBeLessThan(0.05);
  for (const { s } of STREET.ramps) expect(rampAt(s)).toBeCloseTo(0.6);
  expect(rampAt(0)).toBe(0);
});

it('ends over the sea', () => {
  const end = placeAt(place, STREET.length);
  expect(end.y - SEA).toBeGreaterThan(2);
  expect(heights(hill)(end.x, end.z)).toBeLessThan(SEA);
});
