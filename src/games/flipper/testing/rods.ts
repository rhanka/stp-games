/** The ramps of wire as a scene draws them: the rods along a way, and the hoops or the ties across it. For tests only. */
import type { Vec3 } from '../../../gl3d/types';
import type { Scene } from '../../../gl3d/scene';
import { LIP, Pen } from '../kit';
import type { View3D } from '../view3d';

export interface Bar { readonly line: readonly Vec3[]; readonly radius: number }
const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** From a place to the middle of a bar. */
export const toLine = (p: Vec3, { line }: Bar) => Math.min(...line.slice(1).map((b, i) => {
  const [way, from] = [minus(b, line[i]), minus(p, line[i])];
  const t = Math.min(1, Math.max(0, dot(from, way) / (dot(way, way) || 1)));
  return Math.hypot(from[0] - t * way[0], from[1] - t * way[1], from[2] - t * way[2]);
}));
/** The sharpest corner of a bar, in degrees. */
export const sharpest = ({ line }: Bar) => Math.max(...line.slice(2).map((c, i) => {
  const [p, q] = [minus(line[i + 1], line[i]), minus(c, line[i + 1])];
  return (Math.acos(Math.min(1, dot(p, q) / Math.hypot(...p) / Math.hypot(...q))) * 180) / Math.PI;
}));

/** What the scene draws as tubes around the way `pts` of a ball. `scene`: a new one, which makes its models now. */
export function rampOf(view: View3D, scene: Scene, pts: readonly (readonly number[])[]) {
  const bars: Bar[] = [];
  const { tube } = Pen.prototype;
  Pen.prototype.tube = function record(this: Pen, points, radius, ...rest) {
    if (typeof radius === 'number' && points.every((p) => pts.some(([x, y, z]) => Math.hypot(p[0] - x, p[1] - y, p[2] - z) < 0.8))) bars.push({ line: points, radius });
    tube.call(this, points, radius, ...rest);
  };
  try {
    scene.reset();
    view.render(scene, null);
  } finally {
    Pen.prototype.tube = tube;
  }
  return {
    rods: bars.filter(({ line }) => line.length > 15), hoops: bars.filter(({ line }) => line.length > 4 && line.length < 9),
    /** The middle of the ball, as long as it is held. */
    balls: pts.filter(([, y]) => y > LIP).map(([x, y, z]): Vec3 => [x, y + 0.36, z]),
  };
}
