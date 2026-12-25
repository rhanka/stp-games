/** From the screen to the scene and back. Screen positions are in logical units, as in `InputEvent`. */
import { invert, multiply, transformPoint } from './matrix';
import type { Area, Camera, EyeView, MutableVec3 } from './types';

// Double precision: a ray is the difference between two unprojected points.
const matrix = new Float64Array(16);
const inverse = new Float64Array(16);
const near: MutableVec3 = [0, 0, 0];
const far: MutableVec3 = [0, 0, 0];
const from: MutableVec3 = [0, 0, 0];
const ray: MutableVec3 = [0, 0, 0];
const hit: MutableVec3 = [0, 0, 0];

const contains = (area: Area, x: number, y: number) =>
  x >= area.x && x <= area.x + area.width && y >= area.y && y <= area.y + area.height;

function eyeAt({ views }: Camera, x: number, y: number): EyeView | null {
  for (let i = 0; i < views.length; i++) if (contains(views[i].area, x, y)) return views[i];
  return null;
}

/**
 * Writes the ray that goes into the scene at `x`, `y`: its start, on the near plane, and its whole length, down to the far one.
 * Returns false, and leaves both alone, outside the scene.
 */
export function pickRay(camera: Camera, x: number, y: number, start: MutableVec3, along: MutableVec3): boolean {
  const eye = eyeAt(camera, x, y);
  return eye !== null && eyeRay(eye, x, y, start, along);
}

/** The same for one eye, beside its area too: a scene goes on under what surrounds the view. */
export function eyeRay(eye: EyeView, x: number, y: number, start: MutableVec3, along: MutableVec3): boolean {
  multiply(matrix, eye.projection, eye.view);
  if (!invert(inverse, matrix)) return false;
  const clipX = ((x - eye.area.x) / eye.area.width) * 2 - 1;
  const clipY = 1 - ((y - eye.area.y) / eye.area.height) * 2;
  transformPoint(near, inverse, clipX, clipY, -1);
  transformPoint(far, inverse, clipX, clipY, 1);
  for (let i = 0; i < 3; i++) {
    start[i] = near[i];
    along[i] = far[i] - near[i];
  }
  return true;
}

/**
 * Writes in `out` the point of the horizontal plane at `height` metres that is drawn at `x`, `y`.
 * Returns false, and leaves `out` alone, outside the scene or above the horizon.
 */
export function pickGround(camera: Camera, x: number, y: number, out: MutableVec3, height = 0): boolean {
  if (!pickRay(camera, x, y, from, ray)) return false;
  const along = (height - from[1]) / ray[1];
  if (!(along >= 0 && along <= 1)) return false;
  out[0] = from[0] + ray[0] * along;
  out[1] = height;
  out[2] = from[2] + ray[2] * along;
  return true;
}

/** Board on a horizontal plane: columns go along x, rows along z, so row 0 is the furthest for a camera with a yaw of 0. */
export interface Grid {
  columns: number;
  rows: number;
  /** Side of a cell in metres. Default: 1. */
  cell?: number;
  /** Corner of the first cell. Default: the grid is centred on the origin. */
  x?: number;
  z?: number;
  /** Height of the top of the cells. Default: 0. */
  y?: number;
}

/** Index of the cell drawn at `x`, `y`, equal to `row * columns + column`, or -1 outside the board. */
export function pickCell(camera: Camera, x: number, y: number, grid: Grid): number {
  const { columns, rows, cell = 1 } = grid;
  if (!pickGround(camera, x, y, hit, grid.y)) return -1;
  const column = Math.floor((hit[0] - (grid.x ?? (-columns * cell) / 2)) / cell);
  const row = Math.floor((hit[2] - (grid.z ?? (-rows * cell) / 2)) / cell);
  return column >= 0 && column < columns && row >= 0 && row < rows ? row * columns + column : -1;
}

/**
 * Writes in `out` where a point of the scene appears on the screen: x and y in logical units, then its depth from -1
 * (near) to 1 (far). Returns false when it is out of sight. Serves to draw a text over the scene with the 2D renderer.
 */
export function project(camera: Camera, x: number, y: number, z: number, out: MutableVec3, view = 0): boolean {
  const eye = camera.views[view];
  multiply(matrix, eye.projection, eye.view);
  return projectWith(matrix, eye.area, x, y, z, out);
}

/** The same for many points: `toScreen` is the projection of the eye times its view, multiplied once. */
export function projectWith(toScreen: Float64Array, area: Area, x: number, y: number, z: number, out: MutableVec3): boolean {
  const w = transformPoint(out, toScreen, x, y, z);
  const visible = w > 0 && Math.abs(out[0]) <= 1 && Math.abs(out[1]) <= 1 && Math.abs(out[2]) <= 1;
  out[0] = area.x + ((out[0] + 1) / 2) * area.width;
  out[1] = area.y + ((1 - out[1]) / 2) * area.height;
  return visible;
}
