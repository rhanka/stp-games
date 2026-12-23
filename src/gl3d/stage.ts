/** A camera chosen by an angle and a convergence. The size on the screen follows from what must stay in view. */
import { orbit } from './matrix';
import type { Area, Camera, Vec3 } from './types';

/**
 * Where the scene is drawn. For a point at `a`, `b`, `c` from the target, along the right, the up and the back of the eye:
 * `w = 1 - lens * c`, screen x = `x + scale * a / w`, screen y = `y - scale * b / w`.
 */
export interface Pose {
  /** Of the eye around the target, in radians: 0 looks along -z, a positive angle moves the eye to the right. */
  yaw: number;
  /** Height of the eye above the horizon, `PI / 2` straight above. */
  pitch: number;
  /** 1 / distance of the eye, per metre. 0 for parallel lines. */
  lens: number;
  /** Size of one metre at the target, in logical units. */
  scale: number;
  /** Where the target is drawn, in logical units. */
  x: number;
  y: number;
}

/** The lens that draws the far edge of a ground of this depth at `converge` times the size of the near one. */
export const lensFor = (converge: number, depth: number, pitch: number): number =>
  (2 * (1 - converge)) / (depth * Math.cos(pitch) * (1 + converge));

/**
 * Reads the yaw, the pitch and the lens of `out`, and writes the rest, so that every point is inside `area` and as large as
 * possible. `anchor` 1 puts the scene on the bottom of `area`, 0.5 in the middle.
 */
export function fitPose(out: Pose, points: readonly Vec3[], area: Area, anchor = 0.5): void {
  const cosYaw = Math.cos(out.yaw);
  const sinYaw = Math.sin(out.yaw);
  const cosPitch = Math.cos(out.pitch);
  const sinPitch = Math.sin(out.pitch);
  let left = Infinity;
  let right = -Infinity;
  let low = Infinity;
  let high = -Infinity;
  for (let i = 0; i < points.length; i++) {
    const x = points[i][0];
    const y = points[i][1];
    const z = points[i][2];
    const back = x * sinYaw + z * cosYaw;
    const w = 1 - out.lens * (back * cosPitch + y * sinPitch);
    const across = (x * cosYaw - z * sinYaw) / w;
    const up = (y * cosPitch - back * sinPitch) / w;
    left = Math.min(left, across);
    right = Math.max(right, across);
    low = Math.min(low, up);
    high = Math.max(high, up);
  }
  out.scale = Math.min(area.width / (right - left), area.height / (high - low));
  out.x = area.x + area.width / 2 - (out.scale * (left + right)) / 2;
  out.y = area.y + anchor * (area.height - out.scale * (high - low)) + out.scale * high;
}

export interface StageCamera extends Camera {
  readonly pose: Readonly<Pose>;
  /** Allocates nothing. */
  set(pose: Readonly<Pose>): void;
}

/** What is drawn, in metres in front of the target and behind it. */
const NEAR = 14;
const FAR = 48;

/** Draws in the whole view. The target is the origin of the world. */
export function createStageCamera(view: { width: number; height: number }, first: Readonly<Pose>): StageCamera {
  const pose = { ...first };
  const eye = { projection: new Float32Array(16), view: new Float32Array(16), area: { x: 0, y: 0, ...view } };
  const camera: StageCamera = {
    views: [eye],
    pose,
    set({ yaw, pitch, lens, scale, x, y }) {
      pose.yaw = yaw;
      pose.pitch = pitch;
      pose.lens = lens;
      pose.scale = scale;
      pose.x = x;
      pose.y = y;
      orbit(eye.view, 0, 0, 0, yaw, pitch, 0);
      const near = Math.min(NEAR, 0.8 / lens); // never behind the eye
      const depth = (lens * (near - FAR) - 2) / (near + FAR);
      const aside = (2 * x) / view.width - 1;
      const above = 1 - (2 * y) / view.height;
      const out = eye.projection;
      out.fill(0);
      out[0] = (2 * scale) / view.width;
      out[5] = (2 * scale) / view.height;
      out[8] = -lens * aside;
      out[9] = -lens * above;
      out[10] = depth;
      out[11] = -lens;
      out[12] = aside;
      out[13] = above;
      out[14] = 1 + lens * FAR + depth * FAR;
      out[15] = 1;
    },
  };
  camera.set(first);
  return camera;
}
