import type { Color } from '../../../gl/types';
import type { Renderer3D, Vec3 } from '../../../gl3d/types';
import type { Craft } from './rules';
import type { GrabKind } from './tricks';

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
  spinAngle?: number;
  flipAngle?: number;
  grab?: GrabKind | null;
  grabAmount?: number;
  railAngle?: number;
  railBalance?: number;
  switchStance?: boolean;
}

/** A replacement model receives metres, radians and posture amounts, with its origin at the boots. */
export type DrawRider = (renderer: Renderer3D, pose: Readonly<RiderPose>) => void;

const ink = [0.13, 0.16, 0.26, 1] as const;
const plum = [0.30, 0.16, 0.31, 1] as const;
const berry = [0.88, 0.30, 0.39, 1] as const;
const ivory = [0.87, 0.96, 0.94, 1] as const;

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

/** Transforms a point on the rig to course coordinates, where distance increases downhill. */
export function coursePoint({ position: [x, y, z], heading, pitch }: RiderPose) {
  const ch = Math.cos(heading), sh = Math.sin(heading);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  return (side: number, up: number, back: number) => {
    const depth = cp * back - sp * up;
    return [x + ch * side - sh * depth, y + cp * up + sp * back, -z - sh * side - ch * depth] as const;
  };
}

function grabTweak(grab: GrabKind | null | undefined, amount: number): readonly [number, number, number] {
  if (!grab || amount <= 0) return [0, 0, 0];
  switch (grab) {
    case 'nose': return [0.24 * amount, 0, 0.08 * amount];
    case 'tail': return [-0.24 * amount, 0, -0.08 * amount];
    case 'edge': return [0.06 * amount, 0.24 * amount, -0.30 * amount];
    case 'cross': return [0.06 * amount, -0.24 * amount, 0.30 * amount];
  }
}

/** Enters the coordinates of the rider, shared by the studio model and its fallback. */
export function placeRider(r: Renderer3D, pose: RiderPose, lift = 0) {
  const { position: [x, y, z], heading, pitch } = pose;
  r.push();
  r.translate(x, y + lift, z);
  r.rotateY(-heading);
  r.rotateX(-pitch);
  const spin = (pose.spinAngle ?? 0) + (pose.railAngle ?? 0) + (pose.switchStance ? Math.PI : 0);
  const flip = pose.flipAngle ?? 0;
  const bal = pose.railBalance ?? 0;
  const [gPitch, gYaw, gRoll] = grabTweak(pose.grab, pose.grabAmount ?? 0);
  if (spin || flip || bal || gPitch || gYaw || gRoll) {
    // Pivot spins, flips and grab tweaks around centre of mass so equipment rotates rigidly with the boots.
    r.translate(0, 0.78, 0);
    if (spin || gYaw) r.rotateY(-(spin + gYaw));
    if (flip || gPitch) r.rotateX(flip + gPitch);
    if (bal || gRoll) r.rotateZ(gRoll + bal * 0.28);
    r.translate(0, -0.78, 0);
  }
}

/** A simple figure is visible while the studio mesh is decoded; limbs stay clear of skis and board in every trick pose. */
export const drawSacha: DrawRider = (r, pose) => {
  const board = pose.craft === 'board';
  const grabAmt = pose.grab ? (pose.grabAmount ?? 1) : 0;
  const rail = Math.abs(pose.railAngle ?? 0) > 0.1;
  const sag = Math.max(pose.crouch, Number(pose.air) * .7, pose.landing, grabAmt * .85, rail ? .45 : 0);
  const hip = .88 - sag * .22;
  const chest = hip + .38;
  placeRider(r, pose);
  r.rotateZ(-.55 * pose.edge + 1.35 * Math.sin(Math.PI * pose.fall));
  if (board) r.box(0, .04, 0, .29, .07, 1.51, ivory, .035);
  for (const side of [-1, 1]) {
    if (!board) r.box(side * .18, .04, 0, .115, .069, 1.71, ivory, .028);
    const footZ = board ? side * .26 : 0;
    const footX = board ? 0 : side * .18;
    const kneeX = board ? side * .08 : side * .18;
    const kneeZ = footZ - .16 * sag;
    limb(r, [footX, .12, footZ], [kneeX, .46, kneeZ], .14, .14, ink);
    limb(r, [kneeX, .46, kneeZ], [side * .11, hip, 0], .17, .16, ink);

    // Hands: reach cleanly above equipment surface for grabs, spread wide for rail balance.
    let hand: Vec3 = [side * .38, chest - .26, -.22];
    if (rail) {
      hand = [side * .64, chest + .02 - side * (pose.railBalance ?? 0) * .18, 0];
    } else if (grabAmt > 0.2) {
      const reaching = (pose.grab === 'edge' && side < 0) || (pose.grab === 'cross' && side > 0)
        || ((pose.grab === 'nose' || pose.grab === 'tail') && side > 0);
      if (reaching) {
        const targetZ = pose.grab === 'nose' ? -.52 : pose.grab === 'tail' ? .52 : -.05;
        const targetX = pose.grab === 'edge' ? -.22 : pose.grab === 'cross' ? .22 : side * .18;
        hand = [targetX, .22, targetZ];
      } else {
        hand = [side * .54, chest + .14, -.10];
      }
    }
    limb(r, [side * .21, chest, -.12], hand, .11, .11, berry);
  }
  limb(r, [0, hip - .04, 0], [0, chest, -.12], .38, .25, berry);
  r.sphere(0, chest + .16, -.14, .135, plum);
  r.pop();
};
