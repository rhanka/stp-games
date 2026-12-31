import type { Color } from '../../../gl/types';
import type { Renderer3D, Vec3 } from '../../../gl3d/types';
import { SACHA } from './riders';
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

const { pants: ink, helmet: plum, jacket: berry, gear: ivory } = SACHA.palette;

function limb(r: Renderer3D, a: Vec3, b: Vec3, w: number, d: number, color: Color) {
  const [dx, dy, dz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  r.push();
  r.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  r.rotateY(Math.atan2(dx, dz));
  r.rotateX(Math.atan2(Math.hypot(dx, dz), dy));
  r.box(0, 0, 0, w, Math.hypot(dx, dy, dz) + .035, d, color, .036);
  r.pop();
}

/** Simple figure visible during the opening frames before the streamed studio rig arrives. */
export const drawSacha: DrawRider = (r, pose) => {
  const { position: [x, y, z], heading, pitch } = pose;
  const board = pose.craft === 'board', grabAmt = pose.grab ? (pose.grabAmount ?? 1) : 0;
  const sag = Math.max(pose.crouch, Number(pose.air) * .7, pose.landing, grabAmt * .85);
  const hip = .88 - sag * .22, chest = hip + .38;
  r.push();
  r.translate(x, y, z);
  r.rotateY(-heading - (pose.spinAngle ?? 0) - (pose.switchStance ? Math.PI : 0));
  r.rotateX(-pitch + (pose.flipAngle ?? 0));
  r.rotateZ(-.55 * pose.edge + 1.35 * Math.sin(Math.PI * pose.fall));
  if (board) r.box(0, .04, 0, .29, .07, 1.51, ivory, .035);
  for (const side of [-1, 1]) {
    if (!board) r.box(side * .18, .04, 0, .115, .069, 1.71, ivory, .028);
    const fz = board ? side * .26 : 0, knee: Vec3 = [board ? side * .08 : side * .18, .46, fz - .16 * sag];
    limb(r, [board ? 0 : side * .18, .12, fz], knee, .14, .14, ink);
    limb(r, knee, [side * .11, hip, 0], .17, .16, ink);
    const hand: Vec3 = grabAmt > .2 && side > 0 ? [side * .18, .22, -.52] : [side * .38, chest - .26, -.22];
    limb(r, [side * .21, chest, -.12], hand, .11, .11, berry);
  }
  limb(r, [0, hip - .04, 0], [0, chest, -.12], .38, .25, berry);
  r.sphere(0, chest + .16, -.14, .135, plum);
  r.pop();
};
