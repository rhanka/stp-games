import { lathe, type Mesh } from '../../gl3d/shapes';
import type { Camera, Renderer3D, SceneLook } from '../../gl3d/types';
import { GOAL_HALF_W, HL, HW, MALLET_R, type MatchState, PUCK_R, type TableId, TRAIL_LEN } from './rules';
import { paletteOf } from './view2d';

const STAGE_MIN: readonly [number, number, number] = [-1.4, -0.4, -1.4];
const STAGE_MAX: readonly [number, number, number] = [1.4, 0.5, 1.4];
const LIGHT: readonly [number, number, number] = [0.55, 1.65, 0.72];
const HEAT_GLOW = [0, 0.45, 0.6, 0.75, 0.88, 0.96, 1.0];
const HEAT_COL = [
  [0, 0, 0, 0] as const, [0.96, 0.65, 0.14, 0.85] as const, [0.96, 0.51, 0.12, 0.88] as const,
  [0.91, 0.35, 0.11, 0.9] as const, [0.85, 0.22, 0.16, 0.92] as const, [0.79, 0.13, 0.26, 0.95] as const,
  [1.0, 0.22, 0.39, 1.0] as const,
];

const LOOKS: Record<TableId, { day: SceneLook; night: SceneLook }> = {
  glace: {
    day: { background: paletteOf('glace', false).room, light: LIGHT, ambient: 0.68, stage: { min: STAGE_MIN, max: STAGE_MAX }, whole: true },
    night: { background: paletteOf('glace', true).room, light: LIGHT, ambient: 0.54, stage: { min: STAGE_MIN, max: STAGE_MAX }, whole: true },
  },
  laiton: {
    day: { background: paletteOf('laiton', false).room, light: LIGHT, ambient: 0.62, stage: { min: STAGE_MIN, max: STAGE_MAX }, whole: true },
    night: { background: paletteOf('laiton', true).room, light: LIGHT, ambient: 0.48, stage: { min: STAGE_MIN, max: STAGE_MAX }, whole: true },
  },
  neon: {
    day: { background: paletteOf('neon', false).room, light: LIGHT, ambient: 0.56, stage: { min: STAGE_MIN, max: STAGE_MAX }, whole: true },
    night: { background: paletteOf('neon', true).room, light: LIGHT, ambient: 0.46, stage: { min: STAGE_MIN, max: STAGE_MAX }, whole: true },
  },
};

function buildAirHolesMesh(): Mesh {
  const cols = 7, rows = 11, dx = 0.13, dz = 0.14, r = 0.0085, sides = 6;
  const maxW = (cols - 1) * dx + r * 2;
  const maxL = (rows - 1) * dz + r * 2;
  const count = cols * rows;
  const verts = new Float32Array(count * (sides + 1) * 6);
  const idx = new Uint16Array(count * sides * 3);
  let vo = 0, io = 0, base = 0;
  for (let rz = 0; rz < rows; rz++) {
    const cz = (rz - (rows - 1) / 2) * dz;
    for (let cx = 0; cx < cols; cx++) {
      const wx = (cx - (cols - 1) / 2) * dx;
      verts[vo++] = wx / maxW; verts[vo++] = 0; verts[vo++] = cz / maxL;
      verts[vo++] = 0; verts[vo++] = 1; verts[vo++] = 0;
      for (let k = 0; k < sides; k++) {
        const a = (k * Math.PI * 2) / sides;
        verts[vo++] = (wx + Math.cos(a) * r) / maxW; verts[vo++] = 0; verts[vo++] = (cz - Math.sin(a) * r) / maxL;
        verts[vo++] = 0; verts[vo++] = 1; verts[vo++] = 0;
        idx[io++] = base; idx[io++] = base + 1 + k; idx[io++] = base + 1 + ((k + 1) % sides);
      }
      base += sides + 1;
    }
  }
  return { vertices: verts, indices: idx, size: [maxW, 0.002, maxL], centre: [0, 0, 0], rounds: [], parts: [] };
}

let cachedHoles: Mesh | null = null;
let cachedMalletFoot: Mesh | null = null;
let cachedMalletBody: Mesh | null = null;
let cachedPuckRim: Mesh | null = null;
const holesMesh = (): Mesh => (cachedHoles ??= buildAirHolesMesh());
const malletFootMesh = (): Mesh => (cachedMalletFoot ??= lathe([[0, 0], [MALLET_R, 0], [MALLET_R, 0.012], [MALLET_R - 0.004, 0.015], [0, 0.015]], 20));
const malletBodyMesh = (): Mesh => (cachedMalletBody ??= lathe([
  [0, 0.012], [MALLET_R - 0.004, 0.012], [MALLET_R - 0.002, 0.022], [0.056, 0.036],
  [0.032, 0.044], [0.022, 0.058], [0.030, 0.074], [0.028, 0.088], [0.018, 0.098], [0, 0.100],
], 20));
const puckRimMesh = (): Mesh => (cachedPuckRim ??= lathe([
  [0, 0], [PUCK_R - 0.002, 0], [PUCK_R, 0.005], [PUCK_R, 0.018], [PUCK_R - 0.004, 0.022], [PUCK_R - 0.011, 0.022], [0, 0.018],
], 20));

export function drawTable3D(r: Renderer3D, camera: Camera, s: MatchState): void {
  const dark = r.theme.dark;
  const pal = paletteOf(s.table, dark);
  r.begin(camera, dark ? LOOKS[s.table].night : LOOKS[s.table].day);

  r.material('matte');
  r.box(0, -0.2, 0, 8, 0.06, 8, pal.room, 0);
  for (let i = -3; i <= 3; i++) r.box(i * 0.62, -0.168, 0, 0.28, 0.006, 6, pal.roomAlt, 0);

  const railMat = s.table === 'neon' ? 'matte' : 'wood';
  const surfMat = s.table === 'laiton' ? 'felt' : 'matte';
  r.material(railMat);
  r.box(0, -0.095, 0, 1.18, 0.12, 1.98, pal.plinth, 0.04);
  r.box(0, -0.03, 0, 1.16, 0.04, 1.96, pal.rail, 0.03);
  r.material(surfMat);
  r.box(0, -0.012, 0, 1.01, 0.024, 1.81, pal.surface, 0.01);

  r.material(railMat);
  const sideW = 0.072, railH = 0.088, railY = 0.028;
  for (const sx of [-1, 1]) {
    r.box(sx * (HW + sideW / 2), railY, 0, sideW, railH, 1.94, pal.rail, 0.022);
    r.box(sx * (HW + sideW / 2), railY + 0.042, 0, sideW - 0.014, 0.014, 1.92, pal.railTop, 0.006);
  }
  const endSeg = HW - GOAL_HALF_W + sideW;
  for (const sz of [-1, 1]) {
    for (const sx of [-1, 1]) {
      const cx = sx * (GOAL_HALF_W + (HW - GOAL_HALF_W + sideW) / 2);
      r.box(cx, railY, sz * (HL + sideW / 2), endSeg, railH, sideW, pal.rail, 0.022);
      r.box(cx, railY + 0.042, sz * (HL + sideW / 2), endSeg - 0.012, 0.014, sideW - 0.014, pal.railTop, 0.006);
    }
    const lit = sz < 0 ? s.goalGlow1 > 0 : s.goalGlow0 > 0;
    r.push();
    if (lit) r.glow(0.85);
    r.box(0, 0.01, sz * (HL + 0.022), GOAL_HALF_W * 2, 0.032, 0.056, lit ? pal.slotGlow : pal.plinth, 0.01);
    r.pop();
    if (lit && !r.reducedMotion) r.halo(0, 0.05, sz * HL, 0.42, pal.slotGlow, true);
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    r.box(sx * (HW + 0.038), 0.072, sz * (HL + 0.038), 0.088, 0.018, 0.088, pal.trim, 0.008);
  }

  r.material('matte');
  r.push();
  if (s.table === 'neon') r.glow(0.55);
  r.box(0, 0.002, 0, 0.99, 0.004, 0.012, pal.lines, 0);
  r.box(0, 0.002, -0.58, 0.56, 0.004, 0.008, pal.lines, 0);
  r.box(0, 0.002, 0.58, 0.56, 0.004, 0.008, pal.lines, 0);
  r.box(-0.28, 0.002, -0.74, 0.008, 0.004, 0.32, pal.lines, 0);
  r.box(0.28, 0.002, -0.74, 0.008, 0.004, 0.32, pal.lines, 0);
  r.box(-0.28, 0.002, 0.74, 0.008, 0.004, 0.32, pal.lines, 0);
  r.box(0.28, 0.002, 0.74, 0.008, 0.004, 0.32, pal.lines, 0);
  r.pop();
  r.mesh(holesMesh(), 0, 0.003, 0, pal.holes);

  if (!r.reducedMotion && Math.hypot(s.pvx, s.pvz) > 0.7) {
    for (let i = 0; i < TRAIL_LEN; i++) {
      const idx = (s.trailHead - i + TRAIL_LEN) % TRAIL_LEN;
      const frac = 1 - i / TRAIL_LEN;
      r.halo(s.trailX[idx], 0.006, s.trailZ[idx], PUCK_R * (1.2 + frac * 1.1), pal.trail, true);
    }
  }
  if (!r.reducedMotion && s.ringTimer > 0) {
    const t = 1 - s.ringTimer / 0.28;
    r.halo(s.ringX, 0.012, s.ringZ, 0.1 + 0.28 * t, pal.ring, true);
  }

  r.shadow(s.px, 0.004, s.pz, PUCK_R * 2.5, PUCK_R * 2.5);
  if (s.heat > 0) {
    r.push();
    r.glow(HEAT_GLOW[s.heat]);
    r.halo(s.px, 0.008, s.pz, PUCK_R * 3.8, HEAT_COL[s.heat], true);
    r.pop();
  }
  r.material('stone');
  r.mesh(puckRimMesh(), s.px, 0.001, s.pz, pal.puck);
  r.cylinder(s.px, 0.02, s.pz, PUCK_R * 0.68, 0.006, pal.puckTop);

  for (let side = 0; side < 2; side++) {
    const m = s.m[side];
    r.shadow(m.x, 0.004, m.z, MALLET_R * 2.5, MALLET_R * 2.5);
    r.material('felt');
    r.mesh(malletFootMesh(), m.x, 0.001, m.z, side === 0 ? pal.m0Foot : pal.m1Foot);
    r.material('matte');
    r.mesh(malletBodyMesh(), m.x, 0.001, m.z, side === 0 ? pal.m0 : pal.m1);
    r.cylinder(m.x, 0.096, m.z, 0.021, 0.012, side === 0 ? pal.m0Knob : pal.m1Knob);
    if (side === 1) r.cylinder(m.x, 0.036, m.z, 0.058, 0.006, pal.m1Knob);
  }
}
