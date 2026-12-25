/** The toy: a jerboa of tin. Its feet are at the origin and it looks along x. */
import { bake } from '../../gl3d/bake';
import { type Mesh, plate } from '../../gl3d/shapes';
import type { Renderer3D } from '../../gl3d/types';
import { INK } from './theme';

export interface Pose {
  /** Turns of its legs, how wide they go from 0 to 1, and whether it is in the air. */
  readonly run: number;
  readonly stride: number;
  readonly air: boolean;
  /** Tiles per second upwards. */
  readonly rise: number;
  /** Radians of the key. */
  readonly key: number;
  /** The side of it that the eye does not see, along z: 1 or -1. */
  readonly away: number;
}

/** Angles of the three bones of a hind leg, from straight down, forwards. Bent like a spring; pushed back; reaching for the ground. */
type Bones = readonly [thigh: number, shank: number, foot: number];
const [REST, PUSH, REACH]: readonly Bones[] = [[0.85, -0.95, 1.5], [-0.55, -1.15, -0.35], [1.15, -0.25, 1.25]];
const LONG: Bones = [0.33, 0.4, 0.44];
/** Its hip, when it stands on both feet. */
const HIP = { x: -0.12, y: LONG[0] * Math.cos(REST[0]) + LONG[1] * Math.cos(REST[1]) + LONG[2] * Math.cos(REST[2]) + 0.03, z: 0.2 };

const meshes: { ear?: Mesh; brush?: Mesh } = {};
const blade = (long: number, wide: number, low: number) => plate([[-0.03, 0], [0.03, 0], [wide, long * low], [0, long], [-wide, long * low]], 0.05, 0.015);

/** `INK.edge` of a bench and a dark workshop are both behind it: a dark line around the light tin parts it from the first, and is lost on the second. */
const LINE = 0.032;

function leg(r: Renderer3D, side: number, bones: Bones, away: number): void {
  r.push(); r.translate(HIP.x, HIP.y, side * HIP.z);
  let turned = 0;
  bones.forEach((angle, i) => {
    r.rotateZ(angle - turned); turned = angle;
    r.material(i ? 'steel' : 'enamel');
    r.box(0, -LONG[i] / 2, 0, i ? 0.065 : 0.15, LONG[i] + 0.04, i ? 0.065 : 0.11, i ? INK.steel : INK.copper, 0.03);
    r.material('matte');
    r.box(0, -LONG[i] / 2, away * 0.06, (i ? 0.065 : 0.15) + LINE * 2, LONG[i] + 0.04 + LINE * 2, 0.02, INK.eye, 0.008);
    r.translate(0, -LONG[i], 0);
    r.material('brass');
    if (i < 2) r.sphere(0, 0, 0, 0.055, INK.brass);
  });
  r.pop();
}

export function drawHero(r: Renderer3D, { run, stride, air, rise, key, away }: Pose): void {
  const fall = air ? Math.min(1, Math.max(0, 0.5 - rise / 9)) : 0;
  for (const side of [-1, 1]) {
    const part = (Math.sin(run + (side > 0 ? 2.2 : 0)) * 0.5 + 0.5) * stride;
    const bone = (i: 0 | 1 | 2) => (air ? PUSH[i] + (REACH[i] - PUSH[i]) * fall + side * 0.12 : REST[i] + ((part > 0.5 ? PUSH : REACH)[i] - REST[i]) * Math.abs(part * 2 - 1) * stride);
    leg(r, side, [bone(0), bone(1), bone(2)], away);
  }
  // It leans forward, more in a run, and dives a little when it falls.
  r.push(); r.translate(HIP.x, HIP.y, 0); r.rotateZ(-0.12 - 0.16 * stride + (air ? 0.3 - 0.45 * fall : 0));
  r.push(); r.translate(0.13, 0.12, away * 0.16); r.rotateZ(0.5); r.scale(1.35, 0.95, 0.3); r.material('matte'); r.sphere(0, 0, 0, 0.27 + LINE, INK.eye); r.pop();
  r.still('jerboa', bake, (r3) => {
    // Two halves of a shell, the seam between them, and its rivets.
    r3.push(); r3.translate(0.13, 0.13, 0); r3.rotateZ(0.5); r3.scale(1.35, 0.9, 0.86);
    r3.material('enamel');
    r3.sphere(0, 0.012, 0, 0.27, INK.copper); r3.sphere(0, -0.02, 0, 0.266, INK.sand);
    r3.material('steel'); r3.cylinder(0, 0, 0, 0.279, 0.03, INK.steel);
    for (let i = 0; i < 12; i++) r3.sphere(Math.cos(i * 0.5236) * 0.275, 0.045, Math.sin(i * 0.5236) * 0.275, 0.016, INK.stripe);
    // Paint worn to the tin.
    for (const [x, y, z, size] of [[0.12, 0.2, 0.13, 0.06], [-0.12, 0.17, 0.18, 0.045], [-0.05, -0.17, 0.2, 0.05], [0.12, 0.2, -0.13, 0.06]] as const) { r3.push(); r3.translate(x, y, z); r3.scale(1.3, 0.6, 1); r3.sphere(0, 0, 0, size, INK.steel); r3.pop(); }
    r3.pop();
    // A small head that ends in a point, its seam, a dark eye.
    r3.push(); r3.translate(0.44, 0.43, 0); r3.rotateZ(-0.1);
    r3.material('enamel');
    r3.push(); r3.scale(1.15, 0.92, 0.9); r3.sphere(0, 0, 0, 0.19, INK.copper); r3.pop();
    r3.push(); r3.translate(0.13, -0.05, 0); r3.scale(1.25, 0.8, 0.85); r3.sphere(0, 0, 0, 0.125, INK.sand); r3.pop();
    r3.sphere(0.28, -0.025, 0, 0.035, INK.eye);
    r3.material('steel'); r3.push(); r3.rotateX(Math.PI / 2); r3.cylinder(0, 0, 0, 0.182, 0.024, INK.steel); r3.pop();
    for (const side of [-1, 1]) { r3.material('enamel'); r3.sphere(0.08, 0.04, side * 0.135, 0.068, INK.eye); r3.sphere(0.115, 0.07, side * 0.185, 0.02, INK.white); }
    r3.pop();
    // Front paws no longer than a finger, held against the chest.
    for (const side of [-1, 1]) { r3.push(); r3.translate(0.4, 0.16, side * 0.11); r3.rotateZ(1.9); r3.material('steel'); r3.box(0, 0.06, 0, 0.04, 0.14, 0.04, INK.steel, 0.015); r3.sphere(0, 0.14, 0, 0.032, INK.sand); r3.pop(); }
    r3.material('cloth'); r3.push(); r3.translate(0.32, 0.29, 0); r3.rotateZ(-0.6); r3.cylinder(0, 0, 0, 0.185, 0.1, INK.scarf); r3.pop();
  });
  r.push(); r.translate(0.18, 0.31, 0.1); r.rotateZ(1.75 + (air ? rise * 0.03 : 0) + 0.12 * Math.sin(run * 1.3) * stride); r.rotateY(0.4); r.material('cloth'); r.box(0, 0.17, 0, 0.1, 0.36 + 0.1 * stride, 0.03, INK.scarf, 0.01); r.pop();
  // The ears: taller than all the rest, laid back in a run and on the way up, upright in a fall.
  const back = air ? 1.1 - 1.05 * fall : 0.28 + 0.6 * stride + 0.06 * Math.sin(run * 2) * stride;
  const ear = (meshes.ear ??= blade(1.05, 0.105, 0.36));
  for (const side of [-1, 1]) {
    r.push(); r.translate(0.4, 0.57, side * 0.09); r.rotateX(side * (0.12 + 0.12 * fall)); r.rotateZ(back + side * 0.09); r.material('enamel');
    r.mesh(ear, 0, 0, 0, INK.copper); r.translate(0, 0.1, side * 0.012); r.scale(0.62, 0.76, 1.1); r.mesh(ear, 0, 0, 0, INK.scarf); r.pop();
  }
  // The tail: as long as the ears, thin, and a brush in the shape of a leaf.
  r.push(); r.translate(-0.2, 0.02, 0); r.material('steel');
  for (let i = 0; i < 8; i++) { r.rotateZ((i ? -0.13 : 0.35) + (air ? rise * 0.012 : 0) + 0.06 * Math.sin(run - i * 0.6) * stride); r.box(-0.07, 0, 0, 0.17, 0.042, 0.042, INK.steel, 0.012); r.translate(-0.145, 0, 0); }
  r.rotateZ(Math.PI / 2); r.material('enamel'); r.mesh((meshes.brush ??= blade(0.36, 0.09, 0.55)), 0, 0, 0, INK.sand); r.pop();
  // The great key in its back: its sign, and the gauge of its spring.
  r.push(); r.translate(-0.16, 0.2, 0); r.rotateZ(-0.42); r.material('brass');
  r.push(); r.rotateZ(Math.PI / 2); r.cylinder(0, 0.14, 0, 0.055, 0.34, INK.brass); r.pop();
  r.translate(-0.4, 0, 0); r.rotateX(key);
  for (const side of [-1, 1]) { r.push(); r.translate(0, side * 0.26, 0); r.rotateZ(Math.PI / 2); r.cylinder(0, 0, 0, 0.26, 0.12, INK.brass); r.cylinder(0, 0, 0, 0.12, 0.14, INK.eye); r.pop(); }
  r.pop();
  r.pop();
}
