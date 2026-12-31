/**
 * What is painted on the sixth table: glazed tiles of eight-pointed stars and crosses in indigo, turquoise and gold, the light dots of the pierced
 * lanterns, the woven nest of the Roc, and the celestial emblems. Both views draw the floor from here. No letters anywhere.
 */
import type { Color } from '../../../gl/types';
import { arcOf, hex, type Painter, times, TURN } from '../kit';
import type { Place } from '../tables/types';
import { EGG } from './arabian-nights.journey';

export const [INDIGO, TURQUOISE, LAPIS, GOLD, PEARL, WALNUT, CRIMSON, CLAY, SANDSTONE, CREAM, NIGHT, SILVER, STRAW, SMOKE, AMBER] = [
  '123a5c', '1f7f86', '1b5073', 'e0b04a', 'e9dcc3', '3a2430', 'a3242f', 'c4703c', '8a6f57', 'efe6d6', '16132b', 'd6e0ec', 'c79c56', '3ad1c8', 'ffc766',
].map(hex);

/** Two rotated squares make an eight-pointed star: both are convex, so 2D `traced` paints them identically. */
export function star8(p: Painter, x: number, z: number, r: number, color: Color) {
  const s = r * 0.7071;
  p.fill([[x - s, z - s], [x + s, z - s], [x + s, z + s], [x - s, z + s]], color);
  p.fill([[x, z - r], [x + r, z], [x, z + r], [x - r, z]], color);
}

/** A tile cross: two overlapping convex bars. */
function cross(p: Painter, x: number, z: number, r: number, color: Color) {
  const w = r * 0.36;
  p.fill([[x - r, z - w], [x + r, z - w], [x + r, z + w], [x - r, z + w]], color);
  p.fill([[x - w, z - r], [x + w, z - r], [x + w, z + r], [x - w, z + r]], color);
}

/** Crescent moon, drawn with convex wedges so both 3D and 2D painters render it cleanly. */
export function crescent(p: Painter, x: number, z: number, r: number, color: Color, steps = 10) {
  for (let i = 0; i < steps; i++) {
    const a0 = -2.2 + (4.4 * i) / steps;
    const a1 = -2.2 + (4.4 * (i + 1)) / steps;
    const t0 = Math.sin((Math.PI * i) / steps);
    const t1 = Math.sin((Math.PI * (i + 1)) / steps);
    const in0 = r * (1 - 0.48 * t0);
    const in1 = r * (1 - 0.48 * t1);
    p.fill([
      [x + Math.cos(a0) * r, z + Math.sin(a0) * r],
      [x + Math.cos(a1) * r, z + Math.sin(a1) * r],
      [x + Math.cos(a1) * in1, z + Math.sin(a1) * in1],
      [x + Math.cos(a0) * in0, z + Math.sin(a0) * in0],
    ], color);
  }
}

/** Sun with twelve triangular rays. */
export function sunEmblem(p: Painter, x: number, z: number, r: number, color: Color) {
  for (let i = 0; i < 12; i++) {
    const a = (i * TURN) / 12;
    const [da, inner] = [0.22, r * 0.56];
    p.fill([
      [x + Math.cos(a - da) * inner, z + Math.sin(a - da) * inner],
      [x + Math.cos(a) * r, z + Math.sin(a) * r],
      [x + Math.cos(a + da) * inner, z + Math.sin(a + da) * inner],
    ], color);
  }
  p.circle(x, z, r * 0.58, color, 16);
}

/** The floor: indigo-and-turquoise tilework of eight-pointed stars and crosses, pierced-lantern light dots, cave floor and Roc nest.
 * Shapes are grouped by colour so Painter uses ~13 flat layers total (keeping y < 0.02 everywhere, including the launcher lane). */
export function tiles(p: Painter) {
  const fine = p.cut < 2;
  const step = 1.9;
  const inside = (x: number, z: number) => x > -4.6 && x < 3.9 && z > 1.2 && z < 20.6 && (z >= 5 || Math.hypot(x, z - 5) < 4.2);
  const [rx, rz] = [-0.4, 15.6];

  // 1. Base playfield outline.
  p.fill([...arcOf([0, 5], 5, 180, 0, fine ? 40 : 20), [5, 21.4], [-5, 21.4]], INDIGO, [0, 8]);

  // 2. Tile crosses + quiet filigree rosette base (LAPIS).
  for (let row = 0; row < 10; row++) for (let col = 0; col < 5; col++) {
    const [x, z] = [-4 + col * step, 2.2 + row * step];
    if (inside(x, z)) cross(p, x, z, 0.52, LAPIS);
  }
  p.circle(rx, rz, 0.92, LAPIS, 20);

  // 3. Outer eight-pointed tile stars (TURQUOISE).
  for (let row = 0; row < 10; row++) for (let col = 0; col < 5; col++) {
    const [sx, sz] = [-4 + col * step + step / 2, 2.2 + row * step + step / 2];
    if (inside(sx, sz)) star8(p, sx, sz, 0.58, TURQUOISE);
  }

  // 4. Inner indigo tile stars (high/medium only).
  if (fine) {
    for (let row = 0; row < 10; row++) for (let col = 0; col < 5; col++) {
      const [sx, sz] = [-4 + col * step + step / 2, 2.2 + row * step + step / 2];
      if (inside(sx, sz)) star8(p, sx, sz, 0.32, INDIGO);
    }
  }

  // 5. Center gold tile stars.
  for (let row = 0; row < 10; row++) for (let col = 0; col < 5; col++) {
    const [sx, sz] = [-4 + col * step + step / 2, 2.2 + row * step + step / 2];
    if (inside(sx, sz)) star8(p, sx, sz, fine ? 0.16 : 0.18, GOLD);
  }

  // 6. Dark walnut inlays: arch border, launcher lane, star medallion base, Roc nest rim.
  const under = (s: number, r: number): Place => [Math.cos(Math.PI * (1 - s)) * r, 5 - Math.sin(Math.PI * (1 - s)) * r];
  const bow = fine ? 32 : 16;
  for (let i = 0; i < bow; i++) p.fill([under(i / bow, 4.96), under((i + 1) / bow, 4.96), under((i + 1) / bow, 4.18), under(i / bow, 4.18)], WALNUT);
  p.fill([[4.26, 5], [4.98, 5], [4.98, 21.4], [4.26, 21.4]], WALNUT);
  p.circle(-1.35, 7.4, 0.72, WALNUT, 18);
  p.circle(EGG[0], EGG[1], 0.94, WALNUT, 18);

  // 7. Gold inlays: arch stars, star medallion star, rosette outer star, outer pierced-lantern light dots.
  const gems = fine ? 18 : 10;
  for (let i = 0; i < gems; i++) {
    const [gx, gz] = under((i + 0.5) / gems, 4.56);
    star8(p, gx, gz, 0.17, GOLD);
  }
  star8(p, -1.35, 7.4, 0.56, GOLD);
  star8(p, rx, rz, 0.84, GOLD);
  const dotCount = fine ? 5 : 3;
  for (const [ox, dir] of [[-4.1, 1], [3.3, -1]] as const) {
    for (let i = 0; i < dotCount; i++) {
      const a = -0.85 + (1.7 * i) / (dotCount - 1);
      const [dx, dz] = [ox + dir * Math.cos(a) * 1.17, 14.15 + Math.sin(a) * 1.17 * 1.15];
      if (dx > -4.2 && dx < 3.4) p.circle(dx, dz, 0.09, GOLD, 8);
    }
  }

  // 8. Mother-of-pearl inlays: launcher lane stars and inner pierced-lantern light dots.
  for (let z = 6.2; z < 20; z += 1.7) star8(p, 4.62, z, 0.17, PEARL);
  for (const [ox, dir] of [[-4.1, 1], [3.3, -1]] as const) {
    for (let i = 0; i < dotCount; i++) {
      const a = -0.85 + (1.7 * i) / (dotCount - 1);
      const [dx, dz] = [ox + dir * Math.cos(a) * 0.65, 14.15 + Math.sin(a) * 0.65 * 1.15];
      if (dx > -4.2 && dx < 3.4) p.circle(dx, dz, 0.12, PEARL, 8);
    }
  }

  // 9. Woven straw nest twigs under the Roc's egg (grouped by colour).
  for (const [parity, color] of [[1, STRAW], [0, SANDSTONE]] as const) {
    for (let i = 0; i < 12; i++) {
      if (i % 2 !== parity) continue;
      const a = (i * TURN) / 12;
      const b = a + 0.65;
      p.line(EGG[0] + Math.cos(a) * 0.88, EGG[1] + Math.sin(a) * 0.88, EGG[0] + Math.cos(b) * 0.74, EGG[1] + Math.sin(b) * 0.74, 0.13, color);
    }
  }

  // 10. Dark cave floor and egg nest hollow (NIGHT).
  p.fill([[-2.32, 5.02], [-2.26, 3.72], [-1.35, 3.04], [-0.44, 3.72], [-0.38, 5.02]], NIGHT, [-1.35, 4.2]);
  p.circle(EGG[0], EGG[1], 0.68, NIGHT, 16);

  // 11-13. Rosette & star-medallion inner layers.
  star8(p, rx, rz, 0.64, INDIGO);
  star8(p, -1.35, 7.4, 0.34, TURQUOISE);
  star8(p, rx, rz, 0.46, TURQUOISE);
  star8(p, rx, rz, 0.22, GOLD);
}

/** Coordinates of the 40 lit windows across the three skyline rows: x, y, z, width, height. */
export const WINDOWS: readonly (readonly [number, number, number, number, number])[] = times(40, (i) => {
  const row = i % 3;
  const col = Math.floor(i / 3);
  const span = row === 0 ? 15 : row === 1 ? 20 : 25;
  const x = -span / 2 + ((col + (row * 0.37)) / 13.5) * span;
  const y = 1.15 + row * 0.72 + ((i * 7) % 3) * 0.34;
  const z = -2.4 - row * 2.1;
  return [x, y, z, 0.18, 0.28] as const;
});
