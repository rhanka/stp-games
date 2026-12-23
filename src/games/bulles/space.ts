/**
 * The space of the 3D view. The bubbles live on a plane that leans back from the boat to the reef, so the far rows are smaller, and what
 * falls leaves this plane and goes straight down to the water, at height 0. A straight line of the rules stays straight on the screen:
 * a finger is brought back to the plane, never guessed.
 */
import { createPerspectiveCamera } from '../../gl3d/camera';
import { invert, multiply, transformPoint } from '../../gl3d/matrix';
import type { CameraRig } from '../../gl3d/camera';
import type { MutableVec3 } from '../../gl3d/types';
import { VIEW } from './layout';
import { LAUNCH } from './rules';

const RADIANS = Math.PI / 180;
/** Of the plane above the horizon. */
export const LEAN = 58 * RADIANS;
const PITCH = 5 * RADIANS;
export const UP = Math.sin(LEAN);
export const BACK = Math.cos(LEAN);
/** Height of the slingshot above the water. */
export const BASE = 1.5;

/** From the eye to the slingshot, along the axis of the eye and up from it. */
const AHEAD = 14.6;
const ABOVE = 4.35;
const FOV = 46.4 * RADIANS;
const REACH = 17;

/** Place in the scene of a point of the board. */
export function toScene(x: number, y: number, out: MutableVec3): MutableVec3 {
  out[0] = x - LAUNCH.x;
  out[1] = BASE + (LAUNCH.y - y) * UP;
  out[2] = -(LAUNCH.y - y) * BACK;
  return out;
}

const COS = Math.cos(PITCH);
const SIN = Math.sin(PITCH);
export const EYE = { y: BASE + AHEAD * SIN + ABOVE * COS, z: AHEAD * COS - ABOVE * SIN } as const;

export function createBoatCamera(): CameraRig {
  return createPerspectiveCamera(VIEW, {
    target: [0, EYE.y - REACH * SIN, EYE.z - REACH * COS],
    distance: REACH,
    pitch: PITCH,
    fov: FOV,
    near: 3,
    far: 220,
  });
}

/** Turns a thing so that it faces the eye: up, then to the side. */
export const tiltTo = (y: number, z: number): number => -Math.atan2(EYE.y - y, EYE.z - z);
export const turnTo = (x: number, z: number): number => -Math.atan2(x, EYE.z - z);

export interface Lens {
  /** Where a point of the board is drawn, and the size of one metre there. */
  locate(x: number, y: number): { x: number; y: number; scale: number };
  /** The point of the board under a finger, also outside the view. */
  pointAt(x: number, y: number, out: { x: number; y: number }): void;
}

/** Links the screen and the board for a camera that does not move. */
export function createLens({ views: [{ projection, view }] }: CameraRig): Lens {
  const matrix = new Float64Array(16);
  const inverse = new Float64Array(16);
  multiply(matrix, projection, view);
  invert(inverse, matrix);
  const point: MutableVec3 = [0, 0, 0];
  const near: MutableVec3 = [0, 0, 0];
  const far: MutableVec3 = [0, 0, 0];
  const focal = projection[5] * (VIEW.height / 2);
  return {
    locate(x, y) {
      toScene(x, y, point);
      const w = transformPoint(point, matrix, ...point);
      return { x: ((point[0] + 1) / 2) * VIEW.width, y: ((1 - point[1]) / 2) * VIEW.height, scale: focal / w };
    },
    pointAt(x, y, out) {
      const clipX = (x / VIEW.width) * 2 - 1;
      const clipY = 1 - (y / VIEW.height) * 2;
      transformPoint(near, inverse, clipX, clipY, -1);
      transformPoint(far, inverse, clipX, clipY, 1);
      // Heights above the plane, along its normal: (0, BACK, UP).
      const above = (at: MutableVec3) => (at[1] - BASE) * BACK + at[2] * UP;
      const along = above(near) / (above(near) - above(far));
      const height = near[1] + (far[1] - near[1]) * along;
      out.x = near[0] + (far[0] - near[0]) * along + LAUNCH.x;
      out.y = LAUNCH.y - (height - BASE) / UP;
    },
  };
}
