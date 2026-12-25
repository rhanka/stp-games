/**
 * Dust, drops, sparkles and rings: small things that live less than a second. A fixed number of them, so nothing is allocated
 * during a round. They have their own numbers: `ctx.random` belongs to the rules.
 */
import type { Color } from '../../gl/types';
import type { Renderer3D } from '../../gl3d/types';

/** `trail` and `wake` are the two colours of what the hero leaves behind: see trails.ts. */
export type Speck = 'dust' | 'drop' | 'star' | 'ring' | 'trail' | 'wake';
const SPECKS: readonly Speck[] = ['dust', 'drop', 'star', 'ring', 'trail', 'wake'];

const COUNT = 96;
const PUFFS = 16;
/** x, y, z, their speeds, age, life, size. */
const STRIDE = 9;
const FALL: Readonly<Record<Speck, number>> = { dust: 1.2, drop: 9, star: -0.6, ring: 0, trail: 0.7, wake: 0.7 };

export type SpeckColors = Readonly<Record<Exclude<Speck, 'trail' | 'wake'>, Color>>;

export interface Effects {
  /** `count` specks around a point, thrown at `speed` metres per second. */
  burst(kind: Speck, x: number, y: number, z: number, count: number, speed: number): void;
  ring(x: number, y: number, z: number, size: number): void;
  step(dt: number): void;
  /** Calls `use` for each living speck. `left` goes from 1 to 0. */
  each(use: (kind: Speck, x: number, y: number, z: number, size: number, left: number) => void): void;
}

export function createEffects(): Effects {
  const data = new Float32Array(COUNT * STRIDE);
  const kinds = new Uint8Array(COUNT);
  let next = 0;
  let turn = 0;
  /** Well spread numbers in [0, 1), always the same: the multiples of the golden ratio less one, without their whole part. */
  const spread = () => (turn = (turn + 0.6180339887) % 1);

  const add = (kind: Speck, x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, size: number) => {
    const at = next * STRIDE;
    kinds[next] = SPECKS.indexOf(kind);
    next = (next + 1) % COUNT;
    data[at] = x;
    data[at + 1] = y;
    data[at + 2] = z;
    data[at + 3] = vx;
    data[at + 4] = vy;
    data[at + 5] = vz;
    data[at + 6] = 0;
    data[at + 7] = life;
    data[at + 8] = size;
  };

  return {
    burst(kind, x, y, z, count, speed) {
      for (let i = 0; i < count; i++) {
        const angle = ((i + spread() * 0.8) / count) * Math.PI * 2;
        const force = speed * (0.6 + spread() * 0.6);
        const rise = kind === 'dust' ? 0.5 : kind === 'drop' ? 1.7 : 1.1;
        add(kind, x + Math.cos(angle) * 0.16, y + 0.05, z + Math.sin(angle) * 0.16,
          Math.cos(angle) * force, rise * (0.6 + spread() * 0.7) * speed, Math.sin(angle) * force * 0.7,
          kind === 'star' ? 0.62 : isTrail(kind) ? 1.1 : 0.42, kind === 'star' ? 0.13 : isTrail(kind) ? 0.27 : 0.11);
      }
    },
    ring: (x, y, z, size) => add('ring', x, y, z, 0, 0, 0, 0.6, size),
    step(dt) {
      for (let i = 0; i < COUNT; i++) {
        const at = i * STRIDE;
        if (data[at + 6] >= data[at + 7]) continue;
        data[at + 6] += dt;
        data[at + 4] -= FALL[SPECKS[kinds[i]]] * dt;
        for (let axis = 0; axis < 3; axis++) data[at + axis] += data[at + 3 + axis] * dt;
      }
    },
    each(use) {
      for (let i = 0; i < COUNT; i++) {
        const at = i * STRIDE;
        const left = 1 - data[at + 6] / data[at + 7];
        if (left > 0) use(SPECKS[kinds[i]], data[at], data[at + 1], data[at + 2], data[at + 8], left);
      }
    },
  };
}

/** What a giant raises when it lands: the ring and the dust, in specks. */
export const SHOCK = 14;
/** Triangles of the rings and of the dust of two landings: the second one comes before the first one has gone. */
export const weighShock = (square: boolean): number => 2 * 12 * (SHOCK + (square ? 4 : 5 * PUFFS));

export const isTrail = (kind: Speck): kind is 'trail' | 'wake' => kind === 'trail' || kind === 'wake';

/** Draws one speck in the scene. A ring is a square of four bars with the cubes, a disc otherwise. */
export function drawSpeck(
  r3: Renderer3D, colors: SpeckColors, square: boolean, kind: keyof SpeckColors, x: number, y: number, z: number, size: number, left: number,
): void {
  const color = colors[kind];
  if (kind === 'ring') {
    const reach = size * (1.7 - left * 0.9);
    if (!square && size > 1) {
      // Under a giant: puffs that run outwards, not a wide pale disc.
      for (let i = 0; i < PUFFS; i++) {
        const angle = (i / PUFFS) * Math.PI * 2;
        r3.cylinder(x + reach * Math.cos(angle), y, z + reach * Math.sin(angle), 0.05 + 0.17 * left, 0.02 + 0.05 * left, color);
      }
      return;
    }
    if (!square) {
      r3.cylinder(x, y, z, reach, 0.012, color);
      return;
    }
    const bar = 0.07 * left + 0.02;
    for (let side = -1; side <= 1; side += 2) {
      r3.box(x, y, z + side * reach, reach * 2, 0.012, bar, color);
      r3.box(x + side * reach, y, z, bar, 0.012, reach * 2 - bar, color);
    }
    return;
  }
  const wide = size * (0.35 + 0.65 * left);
  if (kind !== 'star') {
    r3.box(x, y, z, wide, wide, wide, color, 0); // a small cube in both looks
    return;
  }
  // Four points, so that a sparkle is not a dust of another colour.
  r3.push();
  r3.translate(x, y, z);
  r3.rotateX(-0.9);
  r3.rotateZ(left * 2);
  r3.box(0, 0, 0, wide * 2, wide * 0.45, wide * 0.3, color);
  r3.box(0, 0, 0, wide * 0.45, wide * 2, wide * 0.3, color);
  r3.pop();
}
