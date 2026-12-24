/** What is painted on the sixth table: the plan of an engineer, in lines of light on dark steel. Both views draw it from here. No number and no letter in it. */
import { arcOf, hex, type Painter, times, TURN } from '../kit';
import type { Place } from '../tables/types';

export const [NIGHT, PLAN, LINE, FAINT, FIRE, HOT, COPPER, IRON, STEEL, BONE, DUST, CYAN, WHITE] =
  ['070c1c', '122546', '58b9dc', '24477a', 'ff6a24', 'ffc45a', 'd98242', '2a303c', '56657c', 'd9d6cc', 'a7a59f', '4fe3f0', 'f2f6fa'].map(hex);

/** The way of the shell on the floor: round the Earth, across, round the Moon, and back. */
const EARTH: Place = [-1.7, 16.1];
const FAR: Place = [1.45, 10.7];
export const VOYAGE: readonly Place[] = times(41, (i): Place => {
  const a = (i * TURN) / 40;
  // An eight, wide at its foot, that leans from the one to the other.
  const [along, side] = [Math.cos(a), Math.sin(2 * a)];
  const wide = 0.95 - 0.28 * -along;
  return [(EARTH[0] + FAR[0]) / 2 - along * 2.15 + side * wide * 0.86, (EARTH[1] + FAR[1]) / 2 + along * 3.55 + side * wide * 0.5];
});

export function plan(p: Painter) {
  const fine = p.cut < 2;
  p.fill([...arcOf([0, 5], 5, 180, 0, fine ? 44 : 22), [5, 21.4], [-5, 21.4]], PLAN, [0, 8]);
  p.rise(1);
  // The squares of the paper, inside the arch.
  for (let z = 1; z < 21; z += fine ? 1 : 2) {
    const half = z < 5 ? Math.sqrt(25 - (z - 5) ** 2) - 0.08 : 4.95;
    p.line(-half, z, Math.min(half, 4.2), z, 0.022, FAINT);
  }
  for (let x = -4; x < 5; x += fine ? 1 : 2) p.line(x, 5 - Math.sqrt(25 - x * x) + 0.08, x, 21.3, 0.022, FAINT);
  p.rise(1);
  // Orbits under the arch.
  for (const [r, wide] of [[4.45, 0.05], [4.2, 0.025]] as const) p.path(arcOf([0, 5], r, 0, 180, fine ? 48 : 24), wide, LINE, false, fine ? [3, 1] : undefined);
  // The gun, cut open: its two walls, its powder, its shell, down the middle of the floor.
  for (const s of [-1, 1]) {
    p.fill([[-0.4 + s * 0.52, 7.4], [-0.4 + s * 0.78, 7.4], [-0.4 + s * 0.98, 12.6], [-0.4 + s * 0.52, 12.6]], FAINT);
    p.path([[-0.4 + s * 0.52, 7.4], [-0.4 + s * 0.78, 7.4], [-0.4 + s * 0.98, 12.9], [-0.4 + s * 0.6, 13.3], [-0.4, 13.42]], 0.055, LINE);
    p.line(-0.4 + s * 0.52, 7.4, -0.4 + s * 0.52, 12.6, 0.04, LINE);
  }
  p.line(-0.92, 12.6, 0.12, 12.6, 0.04, LINE);
  for (let i = 0; i < 4; i++) p.line(-0.86 + i * 0.27, 12.5, -0.72 + i * 0.27, 11.5, 0.05, FIRE);
  p.rise(1);
  p.fill([[-0.82, 11.3], [0.02, 11.3], [0.02, 10.4], [-0.16, 9.85], [-0.4, 9.6], [-0.64, 9.85], [-0.82, 10.4]], COPPER);
  p.rise(1);
  p.circle(-0.4, 10.55, 0.2, NIGHT, 16);
  p.circle(-0.4, 10.55, 0.13, CYAN, 14);
  // The voyage, in dashes, and its two ends.
  p.path(VOYAGE, 0.07, CYAN, true, [2, 1]);
  p.rise(1);
  p.circle(...EARTH, 0.72, NIGHT, 28);
  p.circle(...EARTH, 0.64, hex('2f7fc0'), 28);
  p.rise(1);
  for (const land of [[[-0.42, -0.2], [-0.1, -0.44], [0.12, -0.2], [-0.05, 0.08], [-0.3, 0.12]], [[0.1, 0.12], [0.42, 0.02], [0.36, 0.34], [0.12, 0.48]]] as const) p.fill(land.map(([x, z]): Place => [EARTH[0] + x, EARTH[1] + z]), hex('58b58a'));
  p.circle(...FAR, 0.46, NIGHT, 24);
  p.circle(...FAR, 0.39, BONE, 24);
  p.rise(1);
  for (const [x, z, r] of [[-0.12, -0.1, 0.1], [0.14, 0.04, 0.07], [-0.04, 0.18, 0.06]]) p.circle(FAR[0] + x, FAR[1] + z, r, DUST, 10);
  // Marks of the engineer beside the flippers, and the lane of the launcher.
  for (const s of [-1, 1]) for (const r of [0.5, 0.75]) p.path(arcOf([-0.4 + s * 3.3, 14.2], r, 0, 360, 24), 0.03, LINE, false, [2, 1]);
  p.fill([[4.26, 5], [4.98, 5], [4.98, 21.4], [4.26, 21.4]], NIGHT);
  p.rise(1);
  for (let i = 0; i < (fine ? 16 : 8); i++) {
    const z = 6.4 + i * (fine ? 0.92 : 1.84);
    p.line(4.4, z + 0.22, 4.62, z, 0.07, FIRE);
    p.line(4.62, z, 4.84, z + 0.22, 0.07, FIRE);
  }
}

/** The four pictures of the porthole: a flame, the gun, the Moon, the Earth. Around the middle, 0.4 at most. */
export function sign(p: Painter, step: number) {
  if (step === 0) {
    p.fill([[-0.26, 0.12], [-0.16, 0.3], [0.16, 0.3], [0.26, 0.12], [0.12, -0.1], [0.02, -0.38], [-0.16, -0.06]], FIRE, [0, 0.1]);
    p.rise(1);
    p.fill([[-0.12, 0.16], [0, 0.28], [0.12, 0.16], [0, -0.1]], HOT);
  } else if (step === 1) {
    p.fill([[-0.3, 0.34], [-0.02, 0.34], [0.3, -0.24], [0.1, -0.36]], STEEL);
    p.rise(1);
    p.circle(0.27, -0.33, 0.09, FIRE, 12);
  } else if (step === 2) {
    p.circle(0, 0, 0.36, BONE, 24);
    p.rise(1);
    for (const [x, z, r] of [[-0.12, -0.12, 0.1], [0.14, 0, 0.07], [-0.04, 0.17, 0.08]]) p.circle(x, z, r, DUST, 12);
  } else {
    p.circle(0, 0, 0.36, hex('2f7fc0'), 24);
    p.rise(1);
    p.fill([[-0.26, -0.1], [-0.04, -0.28], [0.1, -0.1], [-0.02, 0.1], [-0.2, 0.08]], hex('58b58a'));
    p.fill([[0.06, 0.1], [0.27, 0.04], [0.2, 0.24], [0.06, 0.28]], hex('58b58a'));
  }
}
