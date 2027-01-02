/**
 * What is painted on the seventh table: beaten jungle earth after the rain, mossy borders, the running river under the right lane, scattered leaves,
 * and animal footprints leading toward Council Rock, the monkeys' well, Kaa and Shere Khan. Both views paint the floor from here. No letters anywhere.
 */
import type { Color } from '../../../gl/types';
import { arcOf, hex, type Painter, TURN } from '../kit';
import type { Place } from '../tables/types';
import { COUNCIL, LAIRS, TIGER, TORCH_PLACES } from './jungle-book.journey';

export const [
  EARTH, EARTH_DARK, MOSS, LEAF, LEAF_BRIGHT, RIVER, FOAM, STONE, BAMBOO, TEAK, CLAY, EMBER, AMBER,
  LOTUS, KAA_GOLD, KAA_OLIVE, TIGER_FUR, STRIPE, CREAM, NIGHT, MONKEY_FUR, BEAR_FUR, WELL_RIM,
] = [
  '8a6a44', '6d5031', '3c5b2b', '4a6a34', '749c42', '48847c', 'a8cec2', '8f8f7a', 'a08a4a', '5a3a22', '8a4a34', 'ff7a1e', 'ffc64a',
  'f09ab8', 'b08a34', '4a5a2a', 'e08a34', '2a1f1a', 'f2e6cf', '182016', '9c6540', '6a4a34', 'c2bda4',
].map(hex);

/** One convex pointed leaf at (x, z), turned by `angle`. */
export function leafShape(p: Painter, x: number, z: number, long: number, wide: number, angle: number, color: Color) {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const at = (u: number, v: number): Place => [x + u * c - v * s, z + u * s + v * c];
  p.fill([at(-long * 0.5, 0), at(0, -wide * 0.5), at(long * 0.5, 0), at(0, wide * 0.5)], color);
}

/** One wolf or tiger pawprint (heel pad + three toes, all convex), facing `angle`. */
export function pawprint(p: Painter, x: number, z: number, size: number, angle: number, color: Color) {
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  const at = (u: number, v: number): Place => [x + u * c - v * s, z + u * s + v * c];
  const [hx, hz] = at(-size * 0.2, 0);
  p.circle(hx, hz, size * 0.42, color, 8);
  for (const [u, v] of [[0.46, -0.34], [0.62, 0], [0.46, 0.34]] as const) {
    const [tx, tz] = at(size * u, size * v);
    p.circle(tx, tz, size * 0.2, color, 6);
  }
}

/** Four-petal lotus blossom emblem (convex wedges), used on the floor medallion and porthole icon. */
export function lotusMark(p: Painter, x: number, z: number, r: number, color: Color) {
  for (let i = 0; i < 6; i++) {
    const a = (i * TURN) / 6;
    leafShape(p, x + Math.cos(a) * r * 0.48, z + Math.sin(a) * r * 0.48, r * 0.92, r * 0.42, a, color);
  }
}

/**
 * The beaten-earth playfield floor, grouped by colour so Painter stays at ~11 flat layers (`y < 0.02` everywhere, clear of the launcher lane).
 * Footprint trails guide a child's eyes naturally to the wolves, the ruined-city well, Kaa's ramp and Shere Khan's clearing.
 */
export function earth(p: Painter) {
  const fine = p.cut < 2;
  const under = (s: number, r: number): Place => [Math.cos(Math.PI * (1 - s)) * r, 5 - Math.sin(Math.PI * (1 - s)) * r];

  // 1. Beaten jungle earth base.
  p.fill([...arcOf([0, 5], 5, 180, 0, fine ? 40 : 20), [5, 21.4], [-5, 21.4]], EARTH, [0, 8]);
  p.rise(4); // the long triangles of the ground would mix with what is painted just above them

  // 2. Damp earth hollows & trail shading (EARTH_DARK).
  for (const [x, z, r] of [[-1.6, 12.2, 1.35], [1.2, 12.6, 1.25], [-0.4, 15.6, 1.05], [-0.2, 4.2, 1.45]] as const) {
    p.circle(x, z, r, EARTH_DARK, 14);
  }
  p.circle(TIGER[0], TIGER[1], 1.12, EARTH_DARK, 16);

  // 3. Mossy arch border, launcher bamboo-moss strip and Council Rock moss edge (MOSS).
  const bow = fine ? 32 : 16;
  for (let i = 0; i < bow; i++) p.fill([under(i / bow, 4.96), under((i + 1) / bow, 4.96), under((i + 1) / bow, 4.24), under(i / bow, 4.24)], MOSS);
  p.fill([[4.26, 5], [4.98, 5], [4.98, 21.4], [4.26, 21.4]], MOSS);
  p.circle(COUNCIL[0], COUNCIL[1], 1.05, MOSS, 16);

  // 4. Running Waingunga river under the right lane [3.1..4.2, z=4.2..9.8] (RIVER).
  p.fill([[3.14, 4.2], [4.16, 4.2], [4.16, 9.8], [3.14, 9.8]], RIVER);
  p.circle(3.65, 4.2, 0.51, RIVER, 12);
  p.circle(3.65, 9.8, 0.51, RIVER, 12);

  // 5. Scattered wet jungle leaves around the clearing & edges (LEAF).
  const leaves: readonly [number, number, number, number, number][] = [
    [-4.3, 9.4, 0.85, 0.36, -0.5], [-4.4, 10.6, 0.8, 0.34, 0.35], [-3.8, 13.8, 0.72, 0.3, -0.4],
    [3.4, 10.8, 0.78, 0.34, 0.6], [3.2, 13.6, 0.72, 0.3, 0.35],
    [TIGER[0] - 0.85, TIGER[1] + 0.15, 0.8, 0.34, -0.45], [TIGER[0] + 0.88, TIGER[1] + 0.25, 0.8, 0.34, 0.45],
    [-2.5, 4.4, 0.85, 0.36, 0.5], [0.8, 1.4, 0.8, 0.34, -0.25], [-1.2, 1.2, 0.8, 0.34, 0.3],
  ];
  for (const [x, z, l, w, a] of leaves) leafShape(p, x, z, l, w, a, LEAF);
  if (fine) {
    for (const [x, z, a] of [[-4.2, 11.4, -0.2], [3.4, 11.5, 0.5], [-0.4, 15.6, 0], [0.4, 7.6, -0.3], [-2.9, 9.5, 0.7]] as const) {
      leafShape(p, x, z, 0.64, 0.26, a, LEAF_BRIGHT);
    }
  }

  // 6. Ruined stone flagstones around the monkey well & Council Rock slab (STONE).
  p.fill([[1.02, 6.2], [1.06, 5.02], [2, 4.18], [3.04, 4.94], [3.04, 6.35]], STONE, LAIRS);
  p.fill([[-1.88, 5.95], [-0.08, 6.72], [-0.32, 7.12], [-2.02, 6.35]], STONE);
  // Two smooth river stones under the right lane.
  p.circle(3.42, 7.45, 0.22, STONE, 10);
  p.circle(3.86, 5.35, 0.19, STONE, 10);

  // 7. River foam strokes (FOAM).
  for (const z of [5.0, 6.8, 8.5]) {
    p.line(3.38, z, 3.65, z - 0.36, 0.08, FOAM);
    p.line(3.65, z - 0.36, 3.92, z, 0.08, FOAM);
  }

  // 8. Bamboo rings & inlays: launcher lane knots, Kaa mouth markers, rosette ring (BAMBOO).
  for (let z = 6.2; z < 20; z += 1.8) p.fill([[4.34, z - 0.07], [4.9, z - 0.07], [4.9, z + 0.07], [4.34, z + 0.07]], BAMBOO);
  p.circle(-0.4, 15.6, 0.86, BAMBOO, 18);
  for (const [tx, tz] of TORCH_PLACES) p.circle(tx, tz, 0.68, BAMBOO, 16);
  // Sinuous diamond scale track pointing into Kaa's mouth [-2.3, 8.7].
  for (const [x, z] of [[-2.05, 11.4], [-2.18, 10.6], [-2.26, 9.8], [-2.3, 9.05]] as const) {
    leafShape(p, x, z, 0.44, 0.26, -Math.PI / 2, KAA_GOLD);
  }

  // 9. Animal footprints in damp mud leading to each goal (TEAK).
  // Wolf tracks up to Council Rock.
  for (const [x, z, a] of [[-0.5, 13.4, -1.7], [-0.75, 12.2, -1.65], [-0.95, 10.9, -1.6], [-1.05, 7.6, -1.75]] as const) {
    pawprint(p, x, z, 0.34, a, TEAK);
  }
  // Monkey tracks curving up to the ruined-city well.
  for (const [x, z, a] of [[1.35, 12.4, -1.35], [1.75, 11.1, -1.45], [2.05, 7.6, -1.55], [2.02, 6.6, -1.55]] as const) {
    pawprint(p, x, z, 0.28, a, TEAK);
  }
  // Big tiger pawprints right at Shere Khan's clearing.
  pawprint(p, TIGER[0] - 0.32, TIGER[1] + 0.56, 0.42, 1.35, TEAK);
  pawprint(p, TIGER[0] + 0.44, TIGER[1] + 0.66, 0.42, 1.55, TEAK);

  // 10. The mouth of the monkeys' well in its rim of stone, dark torch hollows & center medallion base (NIGHT).
  p.circle(...LAIRS, 0.6, WELL_RIM, 18);
  p.rise(4);
  p.circle(...LAIRS, 0.5, NIGHT, 18);
  for (const [tx, tz] of TORCH_PLACES) p.circle(tx, tz, 0.54, NIGHT, 14);
  p.circle(-0.4, 15.6, 0.72, MOSS, 16);

  // 11. Ember centers inside the three torch braziers and lotus flower between the slings.
  for (const [tx, tz] of TORCH_PLACES) p.circle(tx, tz, 0.32, CLAY, 12);
  lotusMark(p, -0.4, 15.6, 0.58, LOTUS);
  p.circle(-0.4, 15.6, 0.16, AMBER, 10);
}
