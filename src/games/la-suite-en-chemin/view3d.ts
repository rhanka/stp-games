import type { Camera, Renderer3D, SceneLook } from '../../gl3d/types';
import type { Layout } from './layout';
import { areAdjacent } from './rules';
import { type DrawState, P } from './view2d';

const PITCH = 0.96;
const SIN_P = Math.sin(PITCH);
const COS_P = Math.cos(PITCH);
const STAGE_MIN: readonly [number, number, number] = [-6, -1, -6];
const STAGE_MAX: readonly [number, number, number] = [6, 2, 6];
const LIGHT: readonly [number, number, number] = [0.55, 1.3, 0.75];

const lookDay: SceneLook = { background: P.bankDay, light: LIGHT, ambient: 0.62, stage: { min: STAGE_MIN, max: STAGE_MAX }, whole: true };
const lookNight: SceneLook = { background: P.bankNight, light: LIGHT, ambient: 0.45, stage: { min: STAGE_MIN, max: STAGE_MAX }, whole: true };

export function pondCamera(layout: Layout, size: number): Camera {
  const { width: W, height: H, board: b } = layout;
  const cx = b.x + b.width / 2;
  const cy = b.y + b.height / 2;
  const scale = b.width / size;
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

export function drawPond3D(r: Renderer3D, camera: Camera, s: DrawState) {
  const dark = r.theme.dark;
  const { size, stones: n, holes, givens } = s.board;
  r.begin(camera, dark ? lookNight : lookDay);
  const wDepth = size / SIN_P;
  r.material('matte');
  r.box(0, -0.34, 0, 26, 0.16, 22, dark ? P.bankNight : P.bankDay, 0);
  r.box(0, -0.22, 0, size + 0.55, 0.08, wDepth + 0.55, dark ? P.waterDeepNight : P.waterDeepDay, 0.04);
  r.box(0, -0.17, 0, size + 0.35, 0.05, wDepth + 0.35, dark ? P.waterNight : P.waterDay, 0.03);

  const worldX = (col: number) => col + 0.5 - size / 2;
  const worldZ = (row: number) => (row + 0.5 - size / 2) / SIN_P;
  const pos: number[] = [];
  for (let i = 0; i <= n; i++) pos.push(-1);
  for (let i = 0; i < size * size; i++) if (s.cells[i] > 0) pos[s.cells[i]] = i;

  r.material('stone');
  for (let i = 0; i < size * size; i++) {
    const row = Math.floor(i / size), col = i % size;
    const wx = worldX(col), wz = worldZ(row);
    if (holes[i]) {
      if (i % 3 === 0) {
        r.push(); r.material('leaf');
        r.cylinder(wx, -0.125, wz, 0.25, 0.03, P.lily);
        r.pop();
      }
      continue;
    }
    const given = givens[i] > 0;
    if (given) {
      r.box(wx, -0.09, wz, 0.82, 0.18, 0.82, dark ? P.givenNight : P.givenDay, 0.06);
      r.box(wx, -0.12, wz, 0.9, 0.1, 0.9, dark ? P.givenRimNight : P.givenRimDay, 0.04);
    } else {
      r.cylinder(wx, -0.09, wz, 0.42, 0.18, dark ? P.stoneNight : P.stoneDay);
      r.cylinder(wx, -0.125, wz, 0.46, 0.1, dark ? P.stoneRimNight : P.stoneRimDay);
    }
    if (i === s.anchor && !s.walking) r.halo(wx, 0.01, wz, 0.92, P.gold, true);
  }

  r.material('wood');
  for (let v = 1; v < n; v++) {
    const a = pos[v], c = pos[v + 1];
    if (a < 0 || c < 0 || !areAdjacent(size, a, c)) continue;
    const ax = worldX(a % size), az = worldZ(Math.floor(a / size));
    const cx = worldX(c % size), cz = worldZ(Math.floor(c / size));
    const dx = cx - ax, dz = cz - az;
    const len = Math.hypot(dx, dz);
    r.push();
    r.translate((ax + cx) / 2, 0.03, (az + cz) / 2);
    r.rotateY(-Math.atan2(dz, dx));
    r.box(0, 0, 0, len, 0.06, 0.09, P.rope, 0.025);
    r.pop();
  }

  const fx = worldX(s.frogX);
  const fz = worldZ(s.frogY) - (s.walking ? 0 : 0.34);
  const fy = 0.08 + s.frogZ * 0.9 + (r.reducedMotion || s.walking ? 0 : Math.abs(Math.sin(s.time * 2.4)) * 0.03);
  r.shadow(fx, 0.01, fz, 0.42, 0.38);
  r.push();
  r.translate(fx, fy, fz);
  r.material('felt');
  r.push(); r.scale(0.22, 0.16, 0.2); r.sphere(0, 0, 0, 1, P.frog); r.pop();
  r.push(); r.scale(0.14, 0.09, 0.15); r.sphere(0, -0.4, 0.1, 1, P.frogBelly); r.pop();
  for (const side of [-1, 1]) {
    r.sphere(side * 0.12, 0.14, 0.1, 0.08, P.frog);
    r.sphere(side * 0.12, 0.16, 0.16, 0.04, P.ink);
    r.box(side * 0.18, -0.05, -0.1, 0.1, 0.09, 0.16, P.frogDark, 0.03);
  }
  r.pop();
}
