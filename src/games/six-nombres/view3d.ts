import type { Camera, Renderer3D, SceneLook } from '../../gl3d/types';
import type { Layout } from './layout';
import { type DrawState, P } from './view2d';

const PITCH = 0.96;
const SIN_P = Math.sin(PITCH);
const COS_P = Math.cos(PITCH);
const STAGE_MIN: readonly [number, number, number] = [-6, -1, -6];
const STAGE_MAX: readonly [number, number, number] = [6, 3, 6];
const LIGHT: readonly [number, number, number] = [0.45, 1.35, 0.85];
const lookDay: SceneLook = { background: P.wallDay, light: LIGHT, ambient: 0.65, stage: { min: STAGE_MIN, max: STAGE_MAX }, whole: true };
const lookNight: SceneLook = { background: P.wallNight, light: LIGHT, ambient: 0.48, stage: { min: STAGE_MIN, max: STAGE_MAX }, whole: true };

export function counterCamera(l: Layout): Camera {
  const { width: W, height: H, counter: c } = l;
  const cx = c.x + c.width / 2, cy = c.y + c.height / 2;
  const scale = c.width / 3.4;
  const near = 0.5, far = 40, dist = 16;
  const view = new Float32Array([
    1, 0, 0, 0,
    0, COS_P, SIN_P, 0,
    0, -SIN_P, COS_P, 0,
    0, 0, -dist, 1,
  ]);
  const projection = new Float32Array([
    (2 * scale) / W, 0, 0, 0,
    0, (2 * scale) / H, 0, 0,
    0, 0, -2 / (far - near), 0,
    (2 * cx) / W - 1, 1 - (2 * cy) / H, -(far + near) / (far - near), 1,
  ]);
  return { views: [{ projection, view, area: { x: 0, y: 0, width: W, height: H } }] };
}

export function drawCounter3D(r: Renderer3D, camera: Camera, l: Layout, s: DrawState) {
  const dark = r.theme.dark;
  const c = l.counter, scale = c.width / 3.4;
  const cx = c.x + c.width / 2, cy = c.y + c.height / 2;
  r.begin(camera, dark ? lookNight : lookDay);
  r.material('wood');
  r.box(0, -0.32, 0.2, 22, 0.28, 12, dark ? P.deskNight : P.deskDay, 0.04);
  r.box(0, -0.14, 0, 3.65, 0.12, (c.height / scale) / SIN_P + 0.35, dark ? P.plankNight : P.plankDay, 0.05);
  r.material('matte');
  r.box(0, 0.85, -3.2, 16, 4.4, 0.3, dark ? P.wallNight : P.wallDay, 0);
  r.box(-1.6, 0.65, -2.55, 2.2, 0.12, 1.2, dark ? P.passNight : P.passDay, 0.04);

  for (let i = 0; i < s.stones.length; i++) {
    const st = s.stones[i], b = l.stones[i];
    const wx = (b.x + b.width / 2 - cx) / scale;
    const wz = (b.y + b.height / 2 - cy) / (scale * SIN_P);
    if (st.kind === 'brass') {
      r.material('stone');
      r.cylinder(wx, 0.06, wz, 0.44, 0.22, dark ? P.brassNight : P.brassDay);
      r.cylinder(wx, 0.18, wz, 0.18, 0.08, P.brassRim);
    } else if (st.kind === 'made') {
      r.material('stone');
      r.cylinder(wx, 0.06, wz, 0.42, 0.2, dark ? P.madeNight : P.madeDay);
      r.cylinder(wx, -0.02, wz, 0.47, 0.08, P.madeRim);
    } else {
      r.material('wood');
      r.box(wx, 0.03, wz, 0.9, 0.18, 0.72, dark ? P.woodNight : P.woodDay, 0.07);
      r.box(wx, -0.03, wz, 0.96, 0.08, 0.78, P.woodRim, 0.05);
    }
    if (i === s.selA || i === s.selB) r.halo(wx, 0.02, wz, 0.95, P.gold, true);
    if (i === s.hintA || i === s.hintB) r.halo(wx, 0.02, wz, 0.98, P.hint, true);
  }
  const bx = 2.05, bz = -1.6;
  const bellLift = !r.reducedMotion && s.bellT > 0 ? Math.abs(Math.sin(s.bellT * 26)) * 0.08 : 0;
  r.material('stone');
  r.sphere(bx, 0.08 + bellLift, bz, 0.22, P.brassDay);
  r.cylinder(bx, -0.02, bz, 0.26, 0.08, P.brassRim);
  if (!r.reducedMotion && s.bellT > 0) r.halo(bx, 0.18, bz, 0.9, P.gold, false);

  const px = -2.1 + (r.reducedMotion ? (s.exactHit ? 4.8 : 0) : s.parcelT * 4.8);
  r.material('wood');
  r.box(px, 0.18, -1.75, 0.65, 0.46, 0.55, P.parcel, 0.04);
  r.material('cloth');
  r.box(px, 0.19, -1.75, 0.07, 0.48, 0.57, P.twine, 0);
}
