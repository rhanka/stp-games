import type { Camera, Renderer3D, SceneLook } from '../../gl3d/types';
import type { Layout } from './layout';
import { type DrawState, type Ink, MOSAIC, P, writeMix } from './view2d';

const PITCH = 1.04;
const SIN_P = Math.sin(PITCH);
const COS_P = Math.cos(PITCH);
const STAGE_MIN: readonly [number, number, number] = [-6, -1, -6];
const STAGE_MAX: readonly [number, number, number] = [6, 2, 6];
const LIGHT: readonly [number, number, number] = [0.45, 1.35, 0.72];

const lookDay: SceneLook = { background: P.roomDay, light: LIGHT, ambient: 0.65, stage: { min: STAGE_MIN, max: STAGE_MAX }, whole: true };
const lookNight: SceneLook = { background: P.roomNight, light: LIGHT, ambient: 0.48, stage: { min: STAGE_MIN, max: STAGE_MAX }, whole: true };
const tileInk: Ink = [0, 0, 0, 1];
const rimInk: Ink = [0, 0, 0, 1];
const STRUTS: readonly (readonly [number, number])[] = [[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]];

export function museumCamera(layout: Layout, size: number): Camera {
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

export function drawMuseum3D(r: Renderer3D, camera: Camera, s: DrawState) {
  const dark = r.theme.dark;
  const { size, walls } = s.board;
  const zStep = 1 / SIN_P;
  r.begin(camera, dark ? lookNight : lookDay);
  r.material('matte');
  r.box(0, -0.26, 0, 28, 0.2, 24, dark ? P.roomNight : P.roomDay, 0);
  r.material('stone');
  r.box(0, -0.14, 0, size + 0.5, 0.1, size * zStep + 0.5, dark ? P.frameNight : P.frameDay, 0.04);

  const worldX = (col: number) => col + 0.5 - size / 2;
  const worldZ = (row: number) => (row + 0.5 - size / 2) * zStep;
  const floorDark = dark ? P.floorNight : P.floorDay;
  const sub = 2, ts = 0.44;

  // Corner museum bollards outside the board frame
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const px = sx * (size / 2 + 0.46), pz = sz * (size * zStep / 2 + 0.46);
    r.box(px, 0.12, pz, 0.34, 0.42, 0.34, dark ? P.wallNight : P.wallDay, 0.03);
    r.box(px, 0.36, pz, 0.4, 0.08, 0.4, dark ? P.wallCapNight : P.wallCapDay, 0.02);
  }

  for (let i = 0; i < size * size; i++) {
    const row = Math.floor(i / size), col = i % size;
    const wx = worldX(col), wz = worldZ(row);
    if (walls[i]) {
      r.material('stone');
      r.box(wx, 0.05, wz, 0.94, 0.26, 0.94 * zStep, dark ? P.wallSideNight : P.wallSideDay, 0.03);
      r.box(wx, 0.22, wz, 0.88, 0.2, 0.88 * zStep, dark ? P.wallNight : P.wallDay, 0.04);
      r.box(wx, 0.35, wz, 0.8, 0.08, 0.8 * zStep, dark ? P.wallCapNight : P.wallCapDay, 0.02);
      continue;
    }
    const lv = r.reducedMotion ? (s.litNow[i] ? 1 : 0) : s.bright[i];
    if (lv <= 0.01) {
      r.material('stone');
      r.box(wx, -0.05, wz, 0.96, 0.08, 0.96 * zStep, floorDark, 0.015);
      continue;
    }
    r.material('matte');
    r.box(wx, -0.05, wz, 0.96, 0.08, 0.96 * zStep, writeMix(rimInk, floorDark, P.groutLit, lv), 0.015);
    r.push();
    r.glow(0.18 * lv);
    for (let sy = 0; sy < sub; sy++) for (let sx = 0; sx < sub; sx++) {
      const mCol = MOSAIC[s.mosaic3d[(row * sub + sy) * (size * sub) + (col * sub + sx)]];
      writeMix(tileInk, floorDark, mCol, lv);
      r.box(wx + (sx - 0.5) * 0.45, -0.004 + lv * 0.014, wz + (sy - 0.5) * 0.45 * zStep, ts, 0.04, ts * zStep, tileInk, 0.012);
    }
    r.pop();
    if (s.marks[i] === 1) {
      const bad = s.conflicts.has(i);
      r.shadow(wx, 0.02, wz, 0.56, 0.56);
      r.halo(wx, 0.03, wz, 1.35, bad ? P.haloRed : P.haloWarm, true);
      r.material('wood');
      r.cylinder(wx, 0.06, wz, 0.22, 0.1, P.lanternDark);
      for (const [ox, oz] of STRUTS) r.box(wx + ox, 0.23, wz + oz, 0.035, 0.26, 0.035, P.lanternBrass, 0.008);
      r.push();
      r.glow(bad ? 0.65 : 0.9);
      r.cylinder(wx, 0.23, wz, 0.135, 0.24, bad ? P.conflictHi : P.lanternGlow);
      r.pop();
      r.cone(wx, 0.43, wz, 0.24, 0.14, bad ? P.conflict : P.lanternDark);
      r.cylinder(wx, 0.51, wz, 0.07, 0.06, P.lanternBrass);
    }
  }

  for (const [a, c] of s.conflictPairs) {
    const ax = worldX(a % size), az = worldZ(Math.floor(a / size));
    const cx = worldX(c % size), cz = worldZ(Math.floor(c / size));
    r.push();
    r.glow(0.85);
    r.translate((ax + cx) / 2, 0.22, (az + cz) / 2);
    r.rotateY(-Math.atan2(cz - az, cx - ax));
    r.box(0, 0, 0, Math.hypot(cx - ax, cz - az), 0.04, 0.06, P.conflictHi, 0.015);
    r.pop();
  }
}
