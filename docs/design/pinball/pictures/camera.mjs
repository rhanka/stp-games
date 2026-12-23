// Stage camera in closed form (src/gl3d/stage.ts does the same): pose = yaw, pitch, lens (1 / distance), scale (px per metre at the target), and where the target falls.
import { makeCamera } from './render.mjs';
const R = Math.PI / 180;
export const axes = (yaw, pitch) => {
  const p = pitch * R,
    y = yaw * R;
  const back = [Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)],
    right = [Math.cos(y), 0, -Math.sin(y)];
  const up = [back[1] * right[2] - back[2] * right[1], back[2] * right[0] - back[0] * right[2], back[0] * right[1] - back[1] * right[0]];
  return { back, right, up };
};
/** Lens that gives `converge` = far edge / near edge of a ground of depth `depth`, seen at `pitch` with a yaw of 0. */
export const lensFor = (converge, depth, pitch) => (2 * (1 - converge)) / (depth * Math.cos(pitch * R) * (1 + converge));
export function fit({ yaw = 0, pitch, lens, show, target = [0, 0, 0], area, anchor = 1 }) {
  // show: list of points that must stay in area; anchor 0 top, .5 middle, 1 bottom
  const { back, right, up } = axes(yaw, pitch);
  let x0 = 1e9,
    x1 = -1e9,
    y0 = 1e9,
    y1 = -1e9;
  for (const q of show) {
    const d = q.map((v, i) => v - target[i]);
    const w = 1 - lens * (d[0] * back[0] + d[1] * back[1] + d[2] * back[2]);
    const X = (d[0] * right[0] + d[2] * right[2]) / w,
      Y = -(d[0] * up[0] + d[1] * up[1] + d[2] * up[2]) / w;
    x0 = Math.min(x0, X);
    x1 = Math.max(x1, X);
    y0 = Math.min(y0, Y);
    y1 = Math.max(y1, Y);
  }
  const scale = Math.min(area.width / (x1 - x0), area.height / (y1 - y0));
  return { yaw, pitch, lens, scale, x: area.x + area.width / 2 - (scale * (x0 + x1)) / 2, y: area.y - scale * y0 + anchor * (area.height - scale * (y1 - y0)) };
}
export function toCamera({ yaw, pitch, lens, scale, x, y }, target, screen) {
  // for the software renderer: eye at 1 / lens
  const { back, right, up } = axes(yaw, pitch);
  const d = 1 / Math.max(lens, 1e-4),
    f = scale * d;
  const cam = makeCamera(
    [0, 1, 2].map((i) => target[i] + back[i] * d),
    back,
    right,
    up,
    f,
    screen,
    x,
  );
  const cy = y; // move the centre of the picture down to y
  cam.project = (q) => {
    const e = q.map((v, i) => v - cam.eye[i]);
    const z = -(e[0] * back[0] + e[1] * back[1] + e[2] * back[2]);
    return [x + ((e[0] * right[0] + e[2] * right[2]) * f) / z, cy - ((e[0] * up[0] + e[1] * up[1] + e[2] * up[2]) * f) / z, z];
  };
  cam.centreY = cy;
  cam.ray = (sx, sy) => {
    const a = (sx - x) / f,
      b = -(sy - cy) / f;
    const v = [0, 1, 2].map((i) => right[i] * a + up[i] * b - back[i]);
    const l = Math.hypot(...v);
    return v.map((q) => q / l);
  };
  return cam;
}
