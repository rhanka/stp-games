/** The card under a finger, as it is drawn now: lying, tilted or in the air. */
import { eyeRay } from '../picking';
import type { Camera, MutableVec3 } from '../types';
import type { CardPose, CardShape } from './card';

const start: MutableVec3 = [0, 0, 0];
const along: MutableVec3 = [0, 0, 0];

/** Turns `v` back by `angle` around an axis: `a` towards `b`. */
function back(v: MutableVec3, a: number, b: number, angle: number): void {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  const [first, second] = [v[a], v[b]];
  v[a] = first * cos + second * sin;
  v[b] = second * cos - first * sin;
}

/** Writes in `out` the point of the horizontal plane at `height` that is seen at `x`, `y`, beside the view too. */
export function groundAt({ views }: Camera, x: number, y: number, height: number, out: MutableVec3): boolean {
  if (!eyeRay(views[0], x, y, start, along)) return false;
  const at = (height - start[1]) / along[1];
  if (!(at >= 0 && at <= 1)) return false;
  for (let i = 0; i < 3; i++) out[i] = start[i] + along[i] * at;
  return true;
}

/**
 * Index of the card that is seen at `x`, `y`, the nearest to the eye, or -1. The side that the eye sees is touched; the edges do not count, they
 * are thin. `spot` takes the place on the card, from 0 to 1 from its far left corner when its face is up.
 */
export function cardAt({ views }: Camera, { width, length, thickness }: CardShape, count: number, poseOf: (index: number) => Readonly<CardPose>, x: number, y: number,
  spot?: { u: number; v: number }): number {
  let found = -1;
  let nearest = Infinity;
  for (let i = 0; i < count; i++) {
    if (!eyeRay(views[0], x, y, start, along)) return -1;
    const pose = poseOf(i);
    start[0] -= pose.x;
    start[1] -= pose.y;
    start[2] -= pose.z;
    for (const v of [start, along]) {
      back(v, 2, 0, pose.spin);
      back(v, 1, 2, pose.tilt);
      back(v, 0, 1, pose.turn);
    }
    const at = ((Math.sign(start[1]) * thickness) / 2 - start[1]) / along[1];
    if (!(at >= 0 && at < nearest)) continue;
    const [u, v] = [(start[0] + along[0] * at) / (width * pose.wide), (start[2] + along[2] * at) / (length * pose.long)];
    if (Math.abs(u) > 0.5 || Math.abs(v) > 0.5) continue;
    if (spot) [spot.u, spot.v] = [u + 0.5, v + 0.5];
    found = i;
    nearest = at;
  }
  return found;
}
