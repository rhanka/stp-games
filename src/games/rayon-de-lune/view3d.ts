import type { Mood } from '../../gl3d/moods';
import type { Camera, Renderer3D, SceneLook } from '../../gl3d/types';
import type { Layout } from './layout';
import { DC, DR } from './rules';
import { type DrawState, P } from './view2d';

const PITCH = 1.02, SIN_P = Math.sin(PITCH), COS_P = Math.cos(PITCH);
const STAGE_MIN: readonly [number, number, number] = [-7, -1, -8];
const STAGE_MAX: readonly [number, number, number] = [7, 3, 7];

const MOOD_NIGHT: Mood = {
  key: { direction: [-0.45, 0.85, 0.35], color: [0.95, 1.08, 1.38], soft: 0.08 },
  shadow: 0.65, sky: [0.22, 0.29, 0.48], bounce: [0.14, 0.17, 0.24],
  rim: { direction: [0.55, 0.45, -0.7], color: [0.35, 0.48, 0.72] },
  window: { direction: [0.1, 0.78, -0.62], outer: 0.92, inner: 0.985, color: [1.1, 1.25, 1.65] },
  occlusion: { radius: 0.45, strength: 0.75 }, exposure: 1.08, saturation: 1.02, vignette: 0.2, shine: 0.25,
  backdrop: { top: [0.02, 0.035, 0.08], middle: [0.055, 0.09, 0.17], bottom: [0.03, 0.05, 0.09], horizon: 0.32 },
};
const MOOD_DAY: Mood = {
  key: { direction: [-0.5, 0.82, 0.35], color: [1.32, 1.28, 1.34], soft: 0.1 },
  shadow: 0.6, sky: [0.38, 0.45, 0.64], bounce: [0.22, 0.25, 0.3],
  rim: { direction: [0.5, 0.45, -0.7], color: [0.36, 0.42, 0.56] },
  window: { direction: [-0.35, 0.7, -0.62], outer: 0.93, inner: 0.985, color: [1.4, 1.45, 1.6] },
  occlusion: { radius: 0.45, strength: 0.7 }, exposure: 1.02, saturation: 1.04, vignette: 0.12, shine: 0.35,
  backdrop: { top: [0.1, 0.16, 0.32], middle: [0.24, 0.32, 0.48], bottom: [0.14, 0.2, 0.3], horizon: 0.34 },
};
const LOOK_NIGHT: SceneLook = { mood: MOOD_NIGHT, background: P.grassNight, stage: { min: STAGE_MIN, max: STAGE_MAX }, whole: true };
const LOOK_DAY: SceneLook = { mood: MOOD_DAY, background: P.grassDay, stage: { min: STAGE_MIN, max: STAGE_MAX }, whole: true };
const PETAL_POS = [0, 1, 2, 3, 4, 5].map((k) => [Math.cos((k * Math.PI) / 3), Math.sin((k * Math.PI) / 3)] as const);
const BLUE_POS = [0, 1, 2, 3].map((k) => [Math.cos((k * Math.PI) / 2 + Math.PI / 4), Math.sin((k * Math.PI) / 2 + Math.PI / 4)] as const);

export function gardenCamera(layout: Layout, size: number): Camera {
  const { width: W, height: H, board: b } = layout;
  const cx = b.x + b.width / 2, cy = b.y + b.height / 2, scale = b.width / size;
  const near = 0.5, far = 42, dist = 16;
  const view = new Float32Array([1, 0, 0, 0, 0, COS_P, SIN_P, 0, 0, -SIN_P, COS_P, 0, 0, 0, -dist, 1]);
  const projection = new Float32Array([
    (2 * scale) / W, 0, 0, 0, 0, (2 * scale) / H, 0, 0, 0, 0, -2 / (far - near), 0,
    (2 * cx) / W - 1, 1 - (2 * cy) / H, -(far + near) / (far - near), 1,
  ]);
  return { views: [{ projection, view, area: { x: 0, y: 0, width: W, height: H } }] };
}

function drawMirror3D(r: Renderer3D, wx: number, wz: number, mv: 1 | 2, fixed: boolean) {
  r.shadow(wx, 0.02, wz, 0.72, 0.72);
  r.material(fixed ? 'stone' : 'brass');
  r.cylinder(wx, 0.05, wz, fixed ? 0.25 : 0.19, 0.1, fixed ? P.blockDay : P.brassDark);
  r.push(); r.translate(wx, 0.27, wz); r.rotateY(mv === 1 ? Math.PI / 4 : -Math.PI / 4);
  r.material(fixed ? 'steel' : 'brass');
  r.box(0, 0, 0, 0.74, 0.42, 0.09, fixed ? P.blockTop : P.brass, 0.02);
  r.material('glass');
  r.box(0, 0, 0, 0.64, 0.34, 0.105, P.mirrorEdge, 0.015);
  r.push(); r.glow(0.65); r.box(0, 0.215, 0, 0.72, 0.035, 0.06, P.mirrorEdge, 0.01); r.pop();
  r.pop();
}

function drawFlower3D(r: Renderer3D, wx: number, wz: number, blue: boolean, open: boolean) {
  r.material('leaf'); r.cylinder(wx, 0.04, wz, 0.06, 0.1, P.moss);
  for (const sx of [-1, 1]) r.box(wx + sx * 0.16, 0.03, wz + 0.08, 0.2, 0.035, 0.1, P.moss, 0.01);
  if (open) {
    r.halo(wx, 0.06, wz, 1.05, blue ? P.haloBlue : P.haloWarm, true);
    r.push(); r.glow(0.85); r.material('ceramic');
    const pts = blue ? BLUE_POS : PETAL_POS;
    for (const [px, pz] of pts) r.box(wx + px * 0.22, 0.16, wz + pz * 0.22, blue ? 0.22 : 0.17, 0.06, blue ? 0.22 : 0.17, blue ? P.flowerBlueOpen : P.flowerWhiteOpen, 0.025);
    r.sphere(wx, 0.2, wz, 0.12, blue ? P.rayMoon : P.gold);
    r.pop();
  } else {
    r.material('ceramic');
    r.cone(wx, 0.18, wz, blue ? 0.2 : 0.16, 0.28, blue ? P.flowerBlueClosed : P.flowerWhiteClosed);
    if (blue) { r.material('brass'); r.cylinder(wx, 0.08, wz, 0.16, 0.05, P.brassDark); }
  }
}

export function drawGarden3D(r: Renderer3D, camera: Camera, s: DrawState) {
  const dark = r.theme.dark;
  const { size, cells, prismDir, entryRow, entryCol, entryDir } = s.board;
  const zStep = 1 / SIN_P;
  const worldX = (col: number) => col + 0.5 - size / 2;
  const worldZ = (row: number) => (row + 0.5 - size / 2) * zStep;
  r.begin(camera, dark ? LOOK_NIGHT : LOOK_DAY);
  r.material('grass'); r.box(0, -0.26, 0, 28, 0.2, 24, dark ? P.grassNight : P.grassDay, 0);
  r.material('earth'); r.box(0, -0.14, 0, size + 0.35, 0.1, size * zStep + 0.35, dark ? P.groutNight : P.groutDay, 0.03);
  r.material('leaf');
  const hw = size / 2 + 0.52, hd = (size * zStep) / 2 + 0.52;
  for (const sy of [-1, 1]) r.box(0, 0.1, sy * hd, size + 1.35, 0.42, 0.42, dark ? P.hedgeNight : P.hedgeDay, 0.08);
  for (const sx of [-1, 1]) r.box(sx * hw, 0.1, 0, 0.42, 0.42, size * zStep + 0.8, dark ? P.hedgeNight : P.hedgeDay, 0.08);

  // Observatory dome at the back that opens when all flowers are woken.
  const dz = -hd - 0.55, gap = s.openT * 0.42;
  r.material('stone'); r.cylinder(0, 0.25, dz, 0.82, 0.72, dark ? P.blockNight : P.blockDay);
  r.push(); r.glow(s.openT * 0.8); r.material('brass'); r.sphere(0, 0.62, dz, 0.42, P.core); r.pop();
  for (const sx of [-1, 1]) r.sphere(sx * (0.16 + gap), 0.72, dz, 0.54, P.dome);

  for (let i = 0; i < size * size; i++) {
    const row = Math.floor(i / size), col = i % size, wx = worldX(col), wz = worldZ(row), alt = (row + col) % 2 === 0;
    r.material('stone');
    r.box(wx, -0.05, wz, 0.94, 0.08, 0.94 * zStep, dark ? (alt ? P.stoneANight : P.stoneBNight) : (alt ? P.stoneADay : P.stoneBDay), 0.03);
    if ((i * 7 + 3) % 5 === 0) { r.material('leaf'); r.box(wx - 0.36, 0.01, wz - 0.34, 0.14, 0.04, 0.14, P.moss, 0.015); }
    const k = cells[i];
    if (k === 1) {
      r.material('brass'); r.cylinder(wx, 0.01, wz, 0.26, 0.06, P.brassDark);
      r.cylinder(wx, 0.04, wz, 0.2, 0.03, P.brass);
      if (s.mirrors[i] !== 0 && i !== s.dragFrom) drawMirror3D(r, wx, wz, s.mirrors[i] as 1 | 2, false);
    } else if (k === 2 || k === 3) drawMirror3D(r, wx, wz, k === 2 ? 1 : 2, true);
    else if (k === 4) {
      r.shadow(wx, 0.02, wz, 0.85, 0.85); r.material('stone');
      r.box(wx, 0.1, wz, 0.82, 0.2, 0.82, dark ? P.blockNight : P.blockDay, 0.035);
      r.box(wx, 0.31, wz, 0.68, 0.26, 0.68, P.blockTop, 0.035);
    } else if (k === 7) {
      r.material('brass'); r.cylinder(wx, 0.02, wz, 0.28, 0.06, P.brassDark);
      r.material('glass'); r.cone(wx, 0.28, wz, 0.28, 0.46, P.prism);
      r.material('brass'); r.box(wx + DC[prismDir] * 0.28, 0.1, wz + DR[prismDir] * 0.28, 0.16, 0.06, 0.16, P.brassHi, 0.02);
    } else if (k === 8) {
      r.material('brass'); r.box(wx, 0.02, wz, 0.72, 0.06, 0.18, P.brassDark, 0.015);
      r.material('glass'); r.box(wx, 0.26, wz, 0.56, 0.44, 0.12, P.glassBlue, 0.015);
    } else if (k === 5 || k === 6) {
      const reached = r.reducedMotion ? s.trace.maxDist : s.animT * s.trace.maxDist;
      const ft = s.trace.flowerTime[i];
      drawFlower3D(r, wx, wz, k === 6, ft >= 0 && ft <= reached);
    }
  }
  const ex = worldX(entryCol) - DC[entryDir] * 0.58, ez = worldZ(entryRow) - DR[entryDir] * 0.58;
  r.push(); r.glow(0.9); r.sphere(ex, 0.22, ez, 0.15, P.rayMoon); r.pop();

  const reached = r.reducedMotion ? s.trace.maxDist : s.animT * s.trace.maxDist;
  for (const seg of s.trace.segments) {
    if (seg.t0 >= reached) continue;
    const f = Math.min(1, (reached - seg.t0) / seg.len);
    const ax = seg.x0 - size / 2, az = (seg.y0 - size / 2) * zStep;
    const bx = ax + (seg.x1 - seg.x0) * f, bz = az + (seg.y1 - seg.y0) * f * zStep;
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 0.01) continue;
    r.push(); r.translate((ax + bx) / 2, 0.22, (az + bz) / 2); r.rotateY(-Math.atan2(bz - az, bx - ax));
    r.glow(0.95); r.material('matte');
    r.box(0, 0, 0, len, 0.04, 0.2, seg.color ? P.rayBlueSoft : P.rayMoonSoft, 0.015);
    r.box(0, 0.01, 0, len, 0.045, 0.075, seg.color ? P.rayBlue : P.rayMoon, 0.015);
    r.pop();
  }
  for (const st of s.trace.stars) {
    if (st.t0 > reached) continue;
    r.halo(st.x - size / 2, 0.24, (st.y - size / 2) * zStep, 0.48, st.color ? P.haloBlue : P.haloWarm);
  }
  if (s.won && !r.reducedMotion) {
    r.push(); r.glow(0.95);
    for (let k = 0; k < 8; k++) {
      r.sphere(Math.sin(s.time * 1.4 + k * 1.7) * (size * 0.42), 0.3 + ((s.time * 0.7 + k * 0.4) % 1.8), Math.cos(s.time * 1.2 + k) * (size * 0.42), 0.06, P.gold);
    }
    r.pop();
  }
}
