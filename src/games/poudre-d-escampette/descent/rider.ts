import type { Color } from '../../../gl/types';
import type { Renderer3D, Vec3 } from '../../../gl3d/types';
import { clamp } from '../maths';
import type { Craft } from './rules';

export interface RiderPose {
  craft: Craft;
  position: Vec3;
  heading: number;
  pitch: number;
  edge: number;
  crouch: number;
  air: boolean;
  landing: number;
  fall: number;
}

/** A replacement model receives metres, radians and posture amounts, with its origin at the boots. */
export type DrawRider = (renderer: Renderer3D, pose: Readonly<RiderPose>) => void;

const ink = [0.13, 0.16, 0.26, 1] as const;
const plum = [0.30, 0.16, 0.31, 1] as const;
const berry = [0.88, 0.30, 0.39, 1] as const;
const saffron = [0.96, 0.68, 0.29, 1] as const;
const copper = [0.82, 0.43, 0.3, 1] as const;
const navy = [0.17, 0.22, 0.34, 1] as const;
const ivory = [0.87, 0.96, 0.94, 1] as const;
const teal = [0.12, 0.55, 0.6, 1] as const;

function limb(r: Renderer3D, a: Vec3, b: Vec3, wide: number, deep: number, color: Color) {
  const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const length = Math.hypot(dx, dy, dz);
  r.push();
  r.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  r.rotateY(Math.atan2(dx, dz));
  r.rotateX(Math.atan2(Math.hypot(dx, dz), dy));
  r.box(0, 0, 0, wide, length + 0.035, deep, color, 0.036);
  r.pop();
}

export const drawSacha: DrawRider = (r, pose) => {
  const board = pose.craft === 'board';
  const sag = Math.max(pose.crouch, pose.air ? 0.72 : 0, pose.landing * 0.95, 0.13 + Math.abs(pose.edge) * 0.25);
  const fall = Math.sin(Math.PI * Math.sqrt(pose.fall) * 0.74);
  const edge = pose.air ? pose.edge * 0.23 : pose.edge;
  r.push();
  r.translate(...pose.position);
  r.rotateY(-pose.heading);
  r.rotateX(-pose.pitch);
  r.rotateZ(-0.64 * edge + 1.35 * fall);
  if (board) {
    r.box(0, 0.045, 0, 0.29, 0.075, 1.51, ivory, 0.035);
    r.box(0, 0.09, -0.31, 0.27, 0.025, 0.39, teal, 0.01);
    r.box(0, 0.09, 0.55, 0.27, 0.025, 0.21, berry, 0.01);
    r.rotateY(-0.96);
  } else {
    for (const side of [-1, 1]) {
      r.box(side * 0.18, 0.042, 0, 0.115, 0.069, 1.71, ivory, 0.028);
      r.box(side * 0.18, 0.082, -0.52, 0.109, 0.022, 0.47, side < 0 ? teal : berry, 0.01);
    }
  }

  const hips = 0.93 - 0.26 * sag;
  const hipZ = 0.09 * sag;
  const chest = hips + 0.40 - 0.07 * sag;
  const chestZ = hipZ - 0.28 * sag - 0.07;
  const torso: Vec3 = [0, chest, chestZ];
  limb(r, [0, hips - 0.03, hipZ], torso, 0.39, 0.25, ink);
  limb(r, [0, chest - 0.105, chestZ + 0.05], [0, chest + 0.09, chestZ - 0.045], 0.47, 0.26, berry);
  r.box(0, chest + 0.105, chestZ - 0.017, 0.24, 0.10, 0.22, plum, 0.033);
  r.sphere(0, chest + 0.233, chestZ - 0.03, 0.136, plum);
  r.box(0, chest + 0.233, chestZ - 0.101, 0.245, 0.062, 0.18, copper, 0.024);
  r.box(0, chest + 0.252, chestZ + 0.085, 0.045, 0.106, 0.042, berry, 0.012);
  limb(r, [0.07, chest + 0.109, chestZ + 0.09], [0.16 - edge * 0.16, chest + 0.08, chestZ + 0.37 + sag * 0.12], 0.087, 0.047, saffron);

  for (const side of [-1, 1]) {
    const flex = clamp(sag + side * edge * 0.28, 0, 1);
    const foot: Vec3 = [side * (board ? 0.25 : 0.18), 0.15, board ? side * 0.175 : 0];
    const knee: Vec3 = [foot[0] - side * 0.012, 0.48 - flex * 0.076, foot[2] - 0.05 - 0.22 * flex];
    r.box(foot[0], 0.16, foot[2] - 0.04, 0.125, 0.15, 0.26, plum, 0.028);
    r.box(foot[0], 0.19, foot[2] - 0.063, 0.129, 0.036, 0.224, saffron, 0.012);
    limb(r, foot, knee, 0.145, 0.14, navy);
    limb(r, knee, [side * 0.128, hips, hipZ], 0.18, 0.183, ink);

    const reach = (pose.air ? 0.19 : 0.12) * (1 - sag * 0.65);
    const elbow: Vec3 = [side * (0.28 + reach), chest - 0.19 + 0.18 * fall, chestZ + 0.04];
    const hand: Vec3 = [side * (0.28 + reach * 1.55), chest - (pose.air ? 0.22 : 0.33) + sag * 0.15, chestZ - 0.17 - 0.12 * sag];
    limb(r, [side * 0.207, chest + 0.025, chestZ], elbow, 0.125, 0.13, berry);
    limb(r, elbow, hand, 0.107, 0.107, navy);
    r.sphere(...hand, 0.064, plum);
    if (!board) {
      const tail: Vec3 = [hand[0] + side * 0.15, hand[1] - 0.46 + 0.22 * sag, hand[2] + 0.93];
      limb(r, hand, tail, 0.022, 0.022, ink);
      r.box(...tail, 0.082, 0.034, 0.086, berry, 0.01);
    }
  }
  r.pop();
};
