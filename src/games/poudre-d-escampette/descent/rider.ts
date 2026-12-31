import type { Color } from '../../../gl/types';
import type { Renderer3D, Vec3 } from '../../../gl3d/types';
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

/** Enters the coordinates of the rider, shared by the studio model and its fallback. */
export function placeRider(r: Renderer3D, { position: [x, y, z], heading, pitch }: RiderPose, lift = 0) {
  r.push();
  r.translate(x, y + lift, z);
  r.rotateY(-heading);
  r.rotateX(-pitch);
}

/** A simple figure is visible while the studio mesh is decoded. */
export const drawSacha: DrawRider = (r, pose) => {
  const board = pose.craft === 'board';
  const sag = Math.max(pose.crouch, Number(pose.air) * .7, pose.landing);
  const hip = .88 - sag * .23;
  const chest = hip + .38;
  placeRider(r, pose);
  r.rotateZ(-.55 * pose.edge + 1.35 * Math.sin(Math.PI * pose.fall));
  if (board) r.box(0, .04, 0, .29, .07, 1.51, ivory, .035);
  for (const side of [-1, 1]) {
    if (!board) r.box(side * .18, .04, 0, .115, .069, 1.71, ivory, .028);
    limb(r, [side * .18, .11, 0], [side * .18, .44, -.17 * sag], .14, .14, ink);
    limb(r, [side * .18, .44, -.17 * sag], [side * .11, hip, 0], .17, .16, ink);
    limb(r, [side * .21, chest, -.13], [side * .38, chest - .29, -.24], .11, .11, berry);
  }
  limb(r, [0, hip - .04, 0], [0, chest, -.13], .38, .25, berry);
  r.sphere(0, chest + .16, -.15, .135, plum);
  r.pop();
};
