/**
 * What is painted on the tenth table: a floor of warm sandstone with the rings of a labyrinth laid in it as a thin mosaic, its openings and its
 * turns, a band of sea under the arch and along the launcher, and the round of the thread between the slings. Everything is flat: what stands is drawn by the scene.
 */
import type { Color } from '../../../gl/types';
import { arcOf, hex, type Painter } from '../kit';
import type { Place } from '../tables/types';
import { HEART } from './theseus.journey';

export const [
  SAND, PALE, GROUT, SHADE, CLAY, SEA, DEEP, FOAM, RED, RED_DARK, GOLD, CREAM, INK, STONE, STONE_LIGHT, STONE_DARK, OLIVE, CYPRESS, WOOD, SKIN, HIDE, HIDE_LIGHT, MUZZLE, HORN, AMBER,
] = [
  'cfa66c', 'e6c891', 'a1713f', 'b98a52', 'a9502c', '2b8f9b', '14506e', 'e9f2ec', 'c8202c', '8e1a26', 'f4ce84', 'f8ecd2', '2a2030', 'd8bd8f', 'efdcb4', 'a98758',
  '7f8f4c', '3c6145', '9a6434', 'e0a878', '8a4f30', 'b8743f', 'f0d3a4', 'f6e6c4', 'f09a00',
].map(hex);

/** Middle and rings of the labyrinth on the floor: radius, then where it opens, in degrees. */
const HUB: Place = [-0.4, 9.6];
const RINGS: readonly (readonly [radius: number, from: number, to: number])[] = [
  [1.05, -65, 245], [1.75, 115, 425], [2.45, -65, 245], [3.15, 115, 425], [3.85, -65, 245],
];
/** Inside the walls of the table, and clear of the lanes at the sides. */
const inside = ([x, z]: Place) => x > -3.86 && x < 3.06 && z < 13.6 && (z > 8.3 || x < 0.9);

/** The key of the Greeks along a line, one turn for each unit. */
function key(p: Painter, x: number, z: number, turns: number, size: number, width: number, color: Color) {
  const line: Place[] = [];
  for (let i = 0; i < turns; i++) for (const [a, b] of [[0, 0], [0, 1], [0.75, 1], [0.75, 0.4], [0.4, 0.4], [0.4, 0]] as const) line.push([x + b * size * 0.5, z + (i + a) * size]);
  p.path(line, width, color);
}

export function mazeFloor(p: Painter) {
  const fine = p.cut < 2;
  p.fill([...arcOf([0, 5], 5, 180, 0, fine ? 40 : 20), [5, 21.4], [-5, 21.4]], SAND, [0, 8]);

  // Large slabs, paler by turns, in rows that the mosaic crosses.
  for (let row = 0; row < (fine ? 9 : 0); row++) for (let i = 0; i < 4; i++) {
    if ((row + i) % 2) continue;
    const [x, z] = [-3.5 + i * 1.72 + (row % 2) * 0.1, 2.2 + row * 1.9];
    p.fill([[x, z], [x + 1.62, z], [x + 1.62, z + 1.8], [x, z + 1.8]], hex('c69a5c'));
  }
  // The sea: under the arch and along the lane of the launcher.
  const bow = fine ? 32 : 16;
  const at = (s: number, r: number): Place => [-Math.cos(Math.PI * s) * r, 5 - Math.sin(Math.PI * s) * r];
  for (let i = 0; i < bow; i++) p.fill([at(i / bow, 4.97), at((i + 1) / bow, 4.97), at((i + 1) / bow, 4.2), at(i / bow, 4.2)], SEA);
  p.fill([[4.26, 5], [4.98, 5], [4.98, 21.4], [4.26, 21.4]], SEA);
  for (let i = 0; i < bow; i++) if (i % 2) p.fill([at(i / bow, 4.66), at((i + 1) / bow, 4.66), at((i + 1) / bow, 4.56), at(i / bow, 4.56)], FOAM);
  for (let z = 6; z < 20; z += 1.2) p.fill([[4.4, z], [4.84, z - 0.16], [4.84, z - 0.04], [4.4, z + 0.12]], FOAM);

  // The labyrinth.
  for (const [radius, from, to] of RINGS) {
    const steps = fine ? Math.round(radius * 15) : Math.round(radius * 8);
    const ring = arcOf(HUB, radius, from, to, steps);
    for (let i = 0; i < steps; i++) if (inside(ring[i]) && inside(ring[i + 1])) p.line(...ring[i], ...ring[i + 1], 0.13, GROUT);
  }
  for (const [a, r] of [[-65, 1.05], [245, 1.05], [-65, 2.45], [245, 2.45], [115, 1.75], [65, 1.75], [115, 3.15], [65, 3.15]] as const) {
    const [[x0, z0]] = arcOf(HUB, r, a, a, 1);
    const [[x1, z1]] = arcOf(HUB, r + 0.7, a, a, 1);
    if (inside([x0, z0]) && inside([x1, z1])) p.line(x0, z0, x1, z1, 0.13, GROUT);
  }

  // A paving of pale stone around the heart.
  p.fill(HEART.map(([x, z]): Place => [-1.1 + (x + 1.1) * 1.45, 5.05 + (z - 5.05) * 1.3]), PALE);

  // The round of the thread between the slings, and the key that frames the lower floor.
  p.circle(-0.42, 15.75, 1, CLAY, 26);
  p.circle(-0.42, 15.75, 0.88, PALE, 26);
  p.circle(-0.42, 15.75, 0.6, CLAY, 20);
  p.circle(-0.42, 15.75, 0.5, PALE, 20);
  if (fine) {
    key(p, -3.05, 16.9, 2, 0.7, 0.1, GROUT);
    key(p, 1.9, 16.9, 2, 0.7, 0.1, GROUT);
  }
  for (const x of [-4.5, 3.7]) for (const z of [7.4, 8.5, 9.6]) {
    p.fill([[x - 0.26, z + 0.16], [x, z - 0.14], [x, z + 0.02], [x - 0.26, z + 0.32]], PALE);
    p.fill([[x + 0.26, z + 0.16], [x, z - 0.14], [x, z + 0.02], [x + 0.26, z + 0.32]], PALE);
  }
}
