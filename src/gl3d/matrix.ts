/** Matrix maths without allocation: every function writes in `out`. Column-major, right-handed, clip space of WebGL. */
import type { MutableVec3 } from './types';

/** Float32Array for the graphics card, Float64Array for precise intermediate results. */
export type Numbers = Float32Array | Float64Array;

/** `out` may be neither `a` nor `b`. */
export function multiply(out: Numbers, a: Numbers, b: Numbers): void {
  for (let column = 0; column < 16; column += 4) {
    for (let row = 0; row < 4; row++) {
      out[column + row] = a[row] * b[column] + a[row + 4] * b[column + 1] + a[row + 8] * b[column + 2] + a[row + 12] * b[column + 3];
    }
  }
}

/** Box of `width` x `height` metres around the axis of the eye. */
export function orthographic(out: Numbers, width: number, height: number, near: number, far: number): void {
  out.fill(0);
  out[0] = 2 / width;
  out[5] = 2 / height;
  out[10] = -2 / (far - near);
  out[14] = -(far + near) / (far - near);
  out[15] = 1;
}

/** `fov` is the vertical angle in radians, `aspect` the width divided by the height. */
export function perspective(out: Numbers, fov: number, aspect: number, near: number, far: number): void {
  const zoom = 1 / Math.tan(fov / 2);
  out.fill(0);
  out[0] = zoom / aspect;
  out[5] = zoom;
  out[10] = -(far + near) / (far - near);
  out[11] = -1;
  out[14] = (-2 * far * near) / (far - near);
}

/**
 * World to eye, for an eye at `distance` from the target. `yaw` 0 looks along -z and turns the eye counterclockwise
 * seen from above; `pitch` is the height of the eye above the horizon, `PI / 2` looking straight down.
 */
export function orbit(out: Numbers, x: number, y: number, z: number, yaw: number, pitch: number, distance: number): void {
  const cosYaw = Math.cos(yaw);
  const sinYaw = Math.sin(yaw);
  const cosPitch = Math.cos(pitch);
  const sinPitch = Math.sin(pitch);
  // Rows: right, up and back axes of the eye.
  out[0] = cosYaw;
  out[4] = 0;
  out[8] = -sinYaw;
  out[1] = -sinYaw * sinPitch;
  out[5] = cosPitch;
  out[9] = -cosYaw * sinPitch;
  out[2] = sinYaw * cosPitch;
  out[6] = sinPitch;
  out[10] = cosYaw * cosPitch;
  out[3] = out[7] = out[11] = 0;
  out[12] = -(out[0] * x + out[8] * z);
  out[13] = -(out[1] * x + out[5] * y + out[9] * z);
  out[14] = -(out[2] * x + out[6] * y + out[10] * z) - distance;
  out[15] = 1;
}

/** Returns false, and leaves `out` alone, when the matrix has no inverse. `out` may not be `m`. */
export function invert(out: Numbers, m: Numbers): boolean {
  const a = m[0] * m[5] - m[1] * m[4];
  const b = m[0] * m[6] - m[2] * m[4];
  const c = m[0] * m[7] - m[3] * m[4];
  const d = m[1] * m[6] - m[2] * m[5];
  const e = m[1] * m[7] - m[3] * m[5];
  const f = m[2] * m[7] - m[3] * m[6];
  const g = m[8] * m[13] - m[9] * m[12];
  const h = m[8] * m[14] - m[10] * m[12];
  const i = m[8] * m[15] - m[11] * m[12];
  const j = m[9] * m[14] - m[10] * m[13];
  const k = m[9] * m[15] - m[11] * m[13];
  const l = m[10] * m[15] - m[11] * m[14];
  const determinant = a * l - b * k + c * j + d * i - e * h + f * g;
  if (!determinant) return false;
  const s = 1 / determinant;
  out[0] = (m[5] * l - m[6] * k + m[7] * j) * s;
  out[1] = (m[2] * k - m[1] * l - m[3] * j) * s;
  out[2] = (m[13] * f - m[14] * e + m[15] * d) * s;
  out[3] = (m[10] * e - m[9] * f - m[11] * d) * s;
  out[4] = (m[6] * i - m[4] * l - m[7] * h) * s;
  out[5] = (m[0] * l - m[2] * i + m[3] * h) * s;
  out[6] = (m[14] * c - m[12] * f - m[15] * b) * s;
  out[7] = (m[8] * f - m[10] * c + m[11] * b) * s;
  out[8] = (m[4] * k - m[5] * i + m[7] * g) * s;
  out[9] = (m[1] * i - m[0] * k - m[3] * g) * s;
  out[10] = (m[12] * e - m[13] * c + m[15] * a) * s;
  out[11] = (m[9] * c - m[8] * e - m[11] * a) * s;
  out[12] = (m[5] * h - m[4] * j - m[6] * g) * s;
  out[13] = (m[0] * j - m[1] * h + m[2] * g) * s;
  out[14] = (m[13] * b - m[12] * d - m[14] * a) * s;
  out[15] = (m[8] * d - m[9] * b + m[10] * a) * s;
  return true;
}

/** Transforms a point and divides by w. Returns w: at most 0 for a point behind a perspective eye. */
export function transformPoint(out: MutableVec3, m: Numbers, x: number, y: number, z: number): number {
  const w = m[3] * x + m[7] * y + m[11] * z + m[15];
  out[0] = (m[0] * x + m[4] * y + m[8] * z + m[12]) / w;
  out[1] = (m[1] * x + m[5] * y + m[9] * z + m[13]) / w;
  out[2] = (m[2] * x + m[6] * y + m[10] * z + m[14]) / w;
  return w;
}
