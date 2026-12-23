/** The camera of the 3D view, and the way back from the screen to the field, for both views. */
import { type CameraRig, createPerspectiveCamera } from '../../gl3d/camera';
import { pickGround } from '../../gl3d/picking';
import type { MutableVec3 } from '../../gl3d/types';
import { FLAT, VIEW } from './layout';
import { clamp, DEPTH, type Point, WIDTH } from './rules';

const DEGREES = Math.PI / 180;
/** Behind and above the player: the far edge is 0.62 of the near one, and the planet shows over it. */
export const POSE = { distance: 19.75, pitch: 54 * DEGREES, fov: 55.4 * DEGREES, z: 0.5 } as const;

/** Metres of the scene: the middle of the field is the origin, and the plane of play lies at height 0. */
export const sceneX = (x: number): number => x - WIDTH / 2;
export const sceneZ = (y: number): number => y - DEPTH / 2;

export const createEye = (): CameraRig => createPerspectiveCamera(VIEW, {
  distance: POSE.distance, pitch: POSE.pitch, fov: POSE.fov, target: [0, 0, POSE.z], near: 2, far: 110,
});

/** How far beyond the edges one can point: the tug then goes through. */
const BEYOND = 3;
/** Rounded so that two views that show the same place give the same round. */
export const roundPlace = (x: number, y: number): Point => ({
  x: Math.round(clamp(x, -BEYOND, WIDTH + BEYOND) * 64) / 64, y: Math.round(clamp(y, -BEYOND, DEPTH + BEYOND) * 64) / 64,
});

const ground: MutableVec3 = [0, 0, 0];
export function locate3D(eye: CameraRig, x: number, y: number): Point {
  // The camera looks down: every point of the view shows the plane. A finger can leave the view, though.
  pickGround(eye, clamp(x, 0, VIEW.width), clamp(y, 0, VIEW.height), ground);
  return roundPlace(ground[0] + WIDTH / 2, ground[2] + DEPTH / 2);
}
export const locate2D = (x: number, y: number): Point => roundPlace((x - FLAT.x) / FLAT.unit, (y - FLAT.y) / FLAT.unit);
