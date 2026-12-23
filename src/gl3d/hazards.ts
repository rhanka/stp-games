/**
 * What acts at a beat, for any scene made of rows: a jet out of the ground, water that floods a row, a gust, a leaf that swings up. Where, how far
 * the warning is (`omen`) and how far the action is (`act`, from 0 to 1, or -1) come from the game; so do the colours. Each one is known by its
 * shape before it acts. Boxes only: at most 14 of them for each call.
 */
import type { Color } from '../gl/types';
import type { Renderer3D } from './types';

/** Goes up at once, stays, then falls. */
const burst = (act: number) => Math.min(1, act * 6, (1 - act) * 3);

/** Bubbles that get bigger over a hole, then a column with a crown. */
export function drawJet(r3: Renderer3D, x: number, y: number, z: number, omen: number, act: number, clock: number, body: Color, foam: Color): void {
  if (omen > 0) {
    for (let i = 0; i < 4; i++) {
      const phase = (clock * 2.2 + i * 0.27) % 1;
      const size = (0.08 + 0.14 * omen) * (1 - phase * 0.4);
      r3.box(x + ((i % 2) - 0.5) * 0.3, y + 0.1 + phase * (0.15 + 0.35 * omen), z + ((i >> 1) - 0.5) * 0.3, size, size, size, foam, 0);
    }
  }
  if (act < 0) return;
  const high = 1.5 * burst(act);
  r3.box(x, y + high / 2, z, 0.375, high, 0.375, body, 0);
  r3.box(x, y + high, z, 0.75, 0.25, 0.75, foam, 0);
  r3.box(x, y + high + 0.2, z, 0.375, 0.2, 0.375, foam, 0);
  for (let i = 0; i < 4; i++) {
    const fall = (clock * 1.6 + i * 0.25) % 1;
    r3.box(x + (i % 2 ? 0.45 : -0.45), y + high * (1 - fall), z + (i < 2 ? 0.2 : -0.2), 0.125, 0.125, 0.125, foam, 0);
  }
}

/** A row that fills with water: puddles that spread, a float that climbs on a post at both ends, then the water over all of it. */
export function drawFlood(r3: Renderer3D, middle: number, width: number, y: number, z: number, omen: number, act: number, water: Color, foam: Color, post: Color): void {
  const high = act < 0 ? 0 : 0.34 * burst(act);
  for (let side = -1; side <= 1; side += 2) {
    const x = middle + side * (width / 2 - 0.1);
    r3.box(x, y + 0.5, z - 0.4, 0.1, 1, 0.1, post, 0);
    r3.box(x, y + 0.15 + 0.7 * Math.max(omen, act < 0 ? 0 : 1), z - 0.4, 0.3, 0.2, 0.3, foam, 0);
  }
  if (omen > 0) for (let i = 0; i < 5; i++) r3.box(middle + ((i - 2) * width) / 5, y + 0.01, z + ((i % 2) - 0.5) * 0.4, (width / 5) * omen, 0.02, 0.2 + 0.5 * omen, water, 0);
  if (high <= 0) return;
  r3.box(middle, y + high / 2, z, width, high, 0.98, water, 0);
  for (let i = 0; i < 5; i++) r3.box(middle + ((i - 2) * width) / 5 + (i % 2) * 0.3, y + high + 0.03, z + ((i % 3) - 1) * 0.3, width / 8, 0.07, 0.125, foam, 0);
}

/** Arrows on the ground say which way it blows (`way`: 1 to the right); short streaks before it, long ones while it blows. */
export function drawGust(r3: Renderer3D, middle: number, width: number, y: number, z: number, way: 1 | -1, omen: number, act: number, clock: number, mark: Color, air: Color): void {
  for (let i = -1; i <= 1; i++) for (let step = 0; step < 2; step++) r3.box(middle + i * (width / 3) + way * step * 0.14, y + 0.012, z, 0.14, 0.02, 0.5 - step * 0.28, mark, 0);
  const strong = act >= 0 ? 1 : omen;
  if (strong <= 0) return;
  const long = act >= 0 ? 1.4 : 0.2 + 0.3 * omen;
  for (let i = 0; i < 8; i++) {
    const along = (((clock * (act >= 0 ? 9 : 2) + i * 2.9) % width) + width) % width;
    r3.box(middle + way * (along - width / 2), y + 0.25 + (i % 4) * 0.22, z + ((i % 3) - 1) * 0.3, long, 0.05, 0.05, air, 0);
  }
}
