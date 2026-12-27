/** 3D Observatory Vault scene on shared src/gl3d renderer. Batched static dais + walls, zero per-frame allocation. */
import type { Rect } from '../../core/contract';
import { hex, withAlpha } from '../../gl/color';
import type { Color } from '../../gl/types';
import { bake } from '../../gl3d/bake';
import { type CameraRig, createPerspectiveCamera, createRig } from '../../gl3d/camera';
import { orthographic } from '../../gl3d/matrix';
import { DAY, EVENING, type Mood } from '../../gl3d/moods';
import type { Camera, Mat4, Renderer3D, SceneLook } from '../../gl3d/types';
import { type Layout, MIN_HIT } from './layout';
import {
  activeBeamMask,
  CELL_COUNT,
  cellBit,
  cellX,
  cellY,
  GRID,
  hWallBit,
  type RoundPhase,
  type VaultDef,
  vWallBit,
  WALL_COUNT,
} from './rules';

const DEG = Math.PI / 180;
const BASE_YAW = 0.0;
const BASE_PITCH = 0.96;
const STAGE_BOUNDS = { min: [-4.5, -0.6, -4.5] as const, max: [4.5, 2.2, 4.5] as const };

const OBS_DAY: Mood = {
  ...DAY,
  key: { direction: [-0.42, 0.84, 0.34], color: [2.3, 2.18, 1.98], soft: 0.1 },
  sky: [0.46, 0.54, 0.66],
  bounce: [0.34, 0.32, 0.28],
  exposure: 0.95,
  vignette: 0.14,
  backdrop: {
    top: [0.16, 0.24, 0.36],
    middle: [0.32, 0.4, 0.52],
    bottom: [0.18, 0.22, 0.28],
    horizon: 0.38,
  },
};

const OBS_EVENING: Mood = {
  ...EVENING,
  key: { direction: [-0.42, 0.84, 0.34], color: [1.35, 1.48, 1.72], soft: 0.09 },
  pool: undefined,
  sky: [0.22, 0.3, 0.44],
  bounce: [0.14, 0.18, 0.25],
  rim: { direction: [0.58, 0.42, -0.68], color: [0.78, 1.04, 1.48] },
  window: { direction: [0.15, 0.72, -0.68], outer: 0.94, inner: 0.985, color: [1.05, 1.32, 1.85] },
  exposure: 1.12,
  saturation: 1.0,
  vignette: 0.22,
  backdrop: {
    top: [0.025, 0.04, 0.07],
    middle: [0.055, 0.082, 0.132],
    bottom: [0.032, 0.048, 0.078],
    horizon: 0.38,
  },
};

const DAY_LOOK: SceneLook = {
  whole: true,
  stage: STAGE_BOUNDS,
  mood: OBS_DAY,
  background: hex(0x2d3f54),
};

const EVENING_LOOK: SceneLook = {
  whole: true,
  stage: STAGE_BOUNDS,
  mood: OBS_EVENING,
  background: hex(0x132032),
};

const TABLE_DAY = hex(0x524538);
const TABLE_EVENING = hex(0x182334);
const DAIS_RIM = hex(0xc69d4c);
const DAIS_DARK = hex(0x7d5d24);
const PLINTH_COLOR = hex(0x1e3046);
const TILE_LIT_A = hex(0xe3d8c2);
const TILE_LIT_B = hex(0xd5c7ab);
const TILE_DUSK_A = hex(0x283a52);
const TILE_DUSK_B = hex(0x213248);
const TILE_VISITED = hex(0x365274);
const WALL_STONE = hex(0x6d7f92);
const WALL_CAP = hex(0x98a9ba);
const WALL_GHOST = hex(0x5c7188);
const SW_OFF = hex(0x3e5874);
const SW_LIT = hex(0x2e854b);
const EXIT_LOCK = hex(0x687c92);
const EXIT_OPEN = hex(0x34ad6c);
const CHALK = hex(0xf5efe2);
const PAWN_GOLD = hex(0xf2c155);
const PAWN_DARK = hex(0x5a3912);
const HINT_AMBER = hex(0xffbe42);
const BEAM_ONE = withAlpha(hex(0xf29f3d), 0.56);
const BEAM_TWO = withAlpha(hex(0xe4624c), 0.56);
const BUMP_RED = hex(0xe45a4a);

// Reusable scratch matrices for zero-allocation raycast picking and projection.
const SCRATCH_MVP = new Float32Array(16);
const SCRATCH_INV = new Float32Array(16);
const SCRATCH_PT: [number, number, number] = [0, 0, 0];

function mulMat4(a: Mat4, b: Mat4, out: Float32Array): void {
  for (let col = 0; col < 4; col++) {
    const c = col * 4;
    const b0 = b[c];
    const b1 = b[c + 1];
    const b2 = b[c + 2];
    const b3 = b[c + 3];
    out[c] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
    out[c + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
    out[c + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
    out[c + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
  }
}

function invertMat4(m: Mat4, out: Float32Array): boolean {
  const a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3];
  const a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7];
  const a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11];
  const a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];

  const b00 = a00 * a11 - a01 * a10;
  const b01 = a00 * a12 - a02 * a10;
  const b02 = a00 * a13 - a03 * a10;
  const b03 = a01 * a12 - a02 * a11;
  const b04 = a01 * a13 - a03 * a11;
  const b05 = a02 * a13 - a03 * a12;
  const b06 = a20 * a31 - a21 * a30;
  const b07 = a20 * a32 - a22 * a30;
  const b08 = a20 * a33 - a23 * a30;
  const b09 = a21 * a32 - a22 * a31;
  const b10 = a21 * a33 - a23 * a31;
  const b11 = a22 * a33 - a23 * a32;

  let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  if (Math.abs(det) < 1e-12) return false;
  det = 1 / det;

  out[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det;
  out[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
  out[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det;
  out[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
  out[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det;
  out[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
  out[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det;
  out[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
  out[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det;
  out[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
  out[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
  out[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
  out[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det;
  out[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
  out[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det;
  out[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
  return true;
}

function projectPoint(camera: Camera, wx: number, wy: number, wz: number, out: [number, number, number]): boolean {
  const eye = camera.views[0];
  mulMat4(eye.projection, eye.view, SCRATCH_MVP);
  const m = SCRATCH_MVP;
  const cx = m[0] * wx + m[4] * wy + m[8] * wz + m[12];
  const cy = m[1] * wx + m[5] * wy + m[9] * wz + m[13];
  const cz = m[2] * wx + m[6] * wy + m[10] * wz + m[14];
  const cw = m[3] * wx + m[7] * wy + m[11] * wz + m[15];
  if (Math.abs(cw) < 1e-8) return false;
  out[0] = eye.area.x + ((cx / cw) * 0.5 + 0.5) * eye.area.width;
  out[1] = eye.area.y + (0.5 - (cy / cw) * 0.5) * eye.area.height;
  out[2] = cz / cw;
  return true;
}

function pickBoardCell(camera: Camera, sx: number, sy: number): number {
  const eye = camera.views[0];
  if (
    sx < eye.area.x ||
    sx >= eye.area.x + eye.area.width ||
    sy < eye.area.y ||
    sy >= eye.area.y + eye.area.height
  ) {
    return -1;
  }
  mulMat4(eye.projection, eye.view, SCRATCH_MVP);
  if (!invertMat4(SCRATCH_MVP, SCRATCH_INV)) return -1;
  const ndcX = ((sx - eye.area.x) / eye.area.width) * 2 - 1;
  const ndcY = 1 - ((sy - eye.area.y) / eye.area.height) * 2;
  const inv = SCRATCH_INV;

  const w0 = inv[3] * ndcX + inv[7] * ndcY - inv[11] + inv[15];
  const iw0 = Math.abs(w0) < 1e-8 ? 1 : 1 / w0;
  const p0x = (inv[0] * ndcX + inv[4] * ndcY - inv[8] + inv[12]) * iw0;
  const p0y = (inv[1] * ndcX + inv[5] * ndcY - inv[9] + inv[13]) * iw0;
  const p0z = (inv[2] * ndcX + inv[6] * ndcY - inv[10] + inv[14]) * iw0;

  const w1 = inv[3] * ndcX + inv[7] * ndcY + inv[11] + inv[15];
  const iw1 = Math.abs(w1) < 1e-8 ? 1 : 1 / w1;
  const p1x = (inv[0] * ndcX + inv[4] * ndcY + inv[8] + inv[12]) * iw1;
  const p1y = (inv[1] * ndcX + inv[5] * ndcY + inv[9] + inv[13]) * iw1;
  const p1z = (inv[2] * ndcX + inv[6] * ndcY + inv[10] + inv[14]) * iw1;

  const dy = p1y - p0y;
  if (Math.abs(dy) < 1e-6) return -1;
  const t = (0.045 - p0y) / dy;
  if (t <= 0) return -1;
  const hx = p0x + (p1x - p0x) * t;
  const hz = p0z + (p1z - p0z) * t;
  const half = GRID * 0.5;
  if (hx < -half || hx >= half || hz < -half || hz >= half) return -1;
  const cx = Math.max(0, Math.min(GRID - 1, Math.floor(hx + half)));
  const cz = Math.max(0, Math.min(GRID - 1, Math.floor(hz + half)));
  return cz * GRID + cx;
}

function makeTopDownCamera(layout: Layout): CameraRig {
  return createRig(
    { target: [0, 0, 0] },
    layout.gridRect,
    0,
    Math.PI / 2,
    (projection) => {
      orthographic(projection, GRID, GRID, 0, 40);
      return 16;
    },
  );
}

function drawStaticObservatory(r: Renderer3D, dark: boolean): void {
  const plinth = GRID + 0.36;
  const parapet = GRID * 0.5 + 0.12;
  const parapetLen = GRID + 0.34;
  // Observatory floor deck
  r.material('wood', 2);
  r.box(0, -0.34, 0, 26, 0.24, 26, dark ? TABLE_EVENING : TABLE_DAY, 0);
  // Turned brass astrolabe dais ring
  r.material('brass', 3);
  r.cylinder(0, -0.18, 0, GRID * 0.5 + 1.35, 0.14, DAIS_DARK);
  r.cylinder(0, -0.1, 0, GRID * 0.5 + 1.18, 0.08, DAIS_RIM);
  // Honed slate maze base slab
  r.material('stone', 5);
  r.box(0, -0.04, 0, plinth, 0.08, plinth, PLINTH_COLOR, 0.04);
  // Outer brass parapet border walls
  r.material('brass', 7);
  r.box(0, 0.1, -parapet, parapetLen, 0.24, 0.1, DAIS_RIM, 0.02);
  r.box(0, 0.1, parapet, parapetLen, 0.24, 0.1, DAIS_RIM, 0.02);
  r.box(-parapet, 0.1, 0, 0.1, 0.24, parapetLen, DAIS_RIM, 0.02);
  r.box(parapet, 0.1, 0, 0.1, 0.24, parapetLen, DAIS_RIM, 0.02);
}

function cellRectOnCamera(camera: Camera, idx: number): Rect | null {
  const half = GRID * 0.5;
  const x0 = cellX(idx) - half;
  const z0 = cellY(idx) - half;
  const x1 = x0 + 1;
  const z1 = z0 + 1;
  const xs: readonly number[] = [x0, x1, x1, x0];
  const zs: readonly number[] = [z0, z0, z1, z1];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < 4; i++) {
    if (!projectPoint(camera, xs[i], 0.045, zs[i], SCRATCH_PT)) return null;
    if (SCRATCH_PT[0] < minX) minX = SCRATCH_PT[0];
    if (SCRATCH_PT[1] < minY) minY = SCRATCH_PT[1];
    if (SCRATCH_PT[0] > maxX) maxX = SCRATCH_PT[0];
    if (SCRATCH_PT[1] > maxY) maxY = SCRATCH_PT[1];
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

function projectedTargetsFit(camera: Camera, layout: Layout): boolean {
  const { cssScale, gridRect } = layout;
  const margin = 1;
  const half = GRID * 0.5;
  for (let i = 0; i < CELL_COUNT; i++) {
    const x0 = cellX(i) - half;
    const z0 = cellY(i) - half;
    if (!projectPoint(camera, x0, 0.045, z0, SCRATCH_PT)) return false;
    const p0x = SCRATCH_PT[0];
    const p0y = SCRATCH_PT[1];
    if (!projectPoint(camera, x0 + 1, 0.045, z0, SCRATCH_PT)) return false;
    const p1x = SCRATCH_PT[0];
    const p1y = SCRATCH_PT[1];
    if (!projectPoint(camera, x0 + 1, 0.045, z0 + 1, SCRATCH_PT)) return false;
    const p2x = SCRATCH_PT[0];
    const p2y = SCRATCH_PT[1];
    if (!projectPoint(camera, x0, 0.045, z0 + 1, SCRATCH_PT)) return false;
    const p3x = SCRATCH_PT[0];
    const p3y = SCRATCH_PT[1];

    const farW = Math.hypot(p1x - p0x, p1y - p0y);
    const nearW = Math.hypot(p2x - p3x, p2y - p3y);
    const cellH = Math.min(p3y - p0y, p2y - p1y);
    if (Math.min(farW, nearW, cellH) * cssScale < MIN_HIT) return false;

    const minX = Math.min(p0x, p1x, p2x, p3x);
    const maxX = Math.max(p0x, p1x, p2x, p3x);
    const minY = Math.min(p0y, p1y, p2y, p3y);
    const maxY = Math.max(p0y, p1y, p2y, p3y);
    if (
      minX < gridRect.x - margin ||
      maxX > gridRect.x + gridRect.width + margin ||
      minY < gridRect.y - margin ||
      maxY > gridRect.y + gridRect.height + margin
    ) {
      return false;
    }
  }
  return true;
}

export interface SceneView3D {
  readonly camera: CameraRig;
  fit(layout: Layout): void;
  pick(sx: number, sy: number): number;
  projectCells(out: Float32Array): void;
  cellRect(idx: number): Rect | null;
  draw(
    r3: Renderer3D,
    vault: VaultDef,
    pos: number,
    nextSwitch: number,
    sentryPhase: 0 | 1,
    phase: RoundPhase,
    knownWallsLo: number,
    knownWallsHi: number,
    knownSentries: number,
    chalksMask: number,
    visitedMask: number,
    hintCell: number,
    focusedCell: number,
    bumpCell: number,
    bumpTimer: number,
    pawnX: number,
    pawnZ: number,
  ): void;
}

export function createSceneView3D(): SceneView3D {
  let camera: CameraRig = createRig(
    { target: [0, 0, 0] },
    { x: 6, y: 67, width: 184, height: 184 },
    0,
    Math.PI / 2,
    (projection) => {
      orthographic(projection, 4, 4, 0, 40);
      return 16;
    },
  );
  let topDown = true;

  return {
    get camera() {
      return camera;
    },
    fit(layout) {
      topDown = !layout.wide || layout.flatPhone || layout.compactWide || layout.height * layout.cssScale < 420;
      if (topDown) {
        camera = makeTopDownCamera(layout);
        return;
      }
      const fov = 38 * DEG;
      const halfV = Math.tan(fov / 2);
      const halfH = halfV * (layout.width / layout.height);
      const boardHalf = GRID * 0.5 + 0.65;
      const distW = (boardHalf * 1.35) / halfH;
      const distH = (boardHalf * 1.25) / halfV;
      const distance = Math.max(distW, distH, 8.2);
      const bx = layout.gridRect.x + layout.gridRect.width * 0.5;
      const vx = layout.width * 0.5;
      const targetX = ((vx - bx) / Math.max(1, vx)) * (distance * halfH);
      camera = createPerspectiveCamera(layout, {
        area: { x: 0, y: 0, width: layout.width, height: layout.height },
        target: [targetX, 0.15, 0],
        distance,
        pitch: BASE_PITCH,
        fov,
        near: 1.0,
        far: distance * 6,
      });
      camera.turnTo(BASE_YAW, BASE_PITCH);
      if (!projectedTargetsFit(camera, layout)) {
        topDown = true;
        camera = makeTopDownCamera(layout);
      }
    },
    pick(sx, sy) {
      return pickBoardCell(camera, sx, sy);
    },
    projectCells(out) {
      const half = (GRID - 1) * 0.5;
      for (let i = 0; i < CELL_COUNT; i++) {
        const base = i * 4;
        const wx = cellX(i) - half;
        const wz = cellY(i) - half;
        if (!projectPoint(camera, wx, 0.16, wz, SCRATCH_PT)) {
          out[base + 3] = 0;
          continue;
        }
        const cx = SCRATCH_PT[0];
        const cy = SCRATCH_PT[1];
        let unit = 44;
        if (projectPoint(camera, wx + 0.5, 0.16, wz, SCRATCH_PT)) {
          unit = Math.hypot(SCRATCH_PT[0] - cx, SCRATCH_PT[1] - cy) * 2;
        }
        out[base] = cx;
        out[base + 1] = cy;
        out[base + 2] = unit;
        out[base + 3] = 1;
      }
    },
    cellRect(idx) {
      return cellRectOnCamera(camera, idx);
    },
    draw(
      r3,
      vault,
      pos,
      nextSwitch,
      sentryPhase,
      phase,
      knownWallsLo,
      knownWallsHi,
      knownSentries,
      chalksMask,
      visitedMask,
      hintCell,
      focusedCell,
      bumpCell,
      bumpTimer,
      pawnX,
      pawnZ,
    ) {
      const dark = r3.theme.dark;
      const lit = phase === 'flash';
      if (topDown) camera.turnTo(0, Math.PI / 2);
      r3.begin(camera, dark ? EVENING_LOOK : DAY_LOOK);
      r3.still('observatory', bake, (b) => drawStaticObservatory(b, dark), dark ? 'obs:d' : 'obs:l');

      const half = (GRID - 1) * 0.5;
      const drawPx = r3.reducedMotion ? cellX(pos) - half : pawnX;
      const drawPz = r3.reducedMotion ? cellY(pos) - half : pawnZ;

      const px = cellX(pos);
      const py = cellY(pos);
      const nextBeat = (1 - sentryPhase) as 0 | 1;
      const b0 = activeBeamMask(vault, 0);
      const b1 = activeBeamMask(vault, 1);

      // Floor tiles (single material batch)
      r3.material('stone', 2);
      for (let i = 0; i < CELL_COUNT; i++) {
        const x = cellX(i);
        const y = cellY(i);
        const wx = x - half;
        const wz = y - half;
        const checker = (x + y) % 2 === 0;
        const visited = (visitedMask & cellBit(i)) !== 0;
        const near = Math.abs(x - px) + Math.abs(y - py) <= 1;
        const col: Color = lit
          ? checker ? TILE_LIT_A : TILE_LIT_B
          : visited
            ? TILE_VISITED
            : near
              ? checker ? TILE_LIT_B : TILE_VISITED
              : checker ? TILE_DUSK_A : TILE_DUSK_B;
        r3.box(wx, 0.02, wz, 0.94, 0.05, 0.94, bumpCell === i && bumpTimer > 0 ? BUMP_RED : col, 0.02);
      }

      // Interior walls (stone masonry + bevelled caps)
      r3.material('stone', 8);
      for (let y = 0; y < GRID; y++) {
        for (let x = 0; x < GRID - 1; x++) {
          if (vault.vWalls[y][x] !== '#') continue;
          const known = (knownWallsLo & (1 << vWallBit(x, y))) !== 0;
          if (!lit && !known) continue;
          const wx = x + 0.5 - half;
          const wz = y - half;
          const h = lit ? 0.58 : 0.24;
          r3.box(wx, h * 0.5 + 0.02, wz, 0.14, h, 0.94, lit ? WALL_STONE : WALL_GHOST, 0.025);
          r3.box(wx, h + 0.04, wz, 0.18, 0.06, 0.96, WALL_CAP, 0.015);
        }
      }
      for (let y = 0; y < GRID - 1; y++) {
        for (let x = 0; x < GRID; x++) {
          if (vault.hWalls[y][x] !== '#') continue;
          const known = (knownWallsHi & (1 << (hWallBit(x, y) - WALL_COUNT))) !== 0;
          if (!lit && !known) continue;
          const wx = x - half;
          const wz = y + 0.5 - half;
          const h = lit ? 0.58 : 0.24;
          r3.box(wx, h * 0.5 + 0.02, wz, 0.94, h, 0.14, lit ? WALL_STONE : WALL_GHOST, 0.025);
          r3.box(wx, h + 0.04, wz, 0.96, 0.06, 0.18, WALL_CAP, 0.015);
        }
      }

      // Switches, exit gate and chalk beacons
      r3.material('brass', 4);
      for (let s = 0; s < vault.switches.length; s++) {
        const idx = vault.switches[s];
        const done = s < nextSwitch;
        const near = Math.abs(cellX(idx) - px) + Math.abs(cellY(idx) - py) <= 1;
        if (!lit && !done && !near) continue;
        const wx = cellX(idx) - half;
        const wz = cellY(idx) - half;
        r3.cylinder(wx, 0.08, wz, 0.34, 0.08, DAIS_DARK);
        if (done) r3.glow(0.32);
        r3.cylinder(wx, 0.13, wz, 0.27, 0.06, done ? SW_LIT : SW_OFF);
        if (done) r3.glow(0);
      }

      // Exit astrolabe gate
      const ex = cellX(vault.exit) - half;
      const ez = cellY(vault.exit) - half;
      const open = nextSwitch >= vault.switches.length;
      r3.material('brass', 6);
      r3.cylinder(ex, 0.09, ez, 0.38, 0.1, open ? EXIT_OPEN : EXIT_LOCK);
      if (open) r3.glow(0.5);
      r3.sphere(ex, 0.42, ez, 0.18, open ? EXIT_OPEN : EXIT_LOCK);
      if (open) r3.glow(0);

      // Chalk beacons
      r3.material('matte');
      for (let i = 0; i < CELL_COUNT; i++) {
        if ((chalksMask & cellBit(i)) === 0) continue;
        const wx = cellX(i) - half;
        const wz = cellY(i) - half;
        r3.cone(wx - 0.25, 0.14, wz - 0.25, 0.1, 0.2, CHALK);
      }

      // Hint and keyboard focus markers
      if (hintCell >= 0) {
        const hx = cellX(hintCell) - half;
        const hz = cellY(hintCell) - half;
        r3.material('brass', 9);
        r3.glow(0.45);
        r3.cylinder(hx, 0.07, hz, 0.42, 0.04, HINT_AMBER);
        r3.glow(0);
      }
      if (focusedCell >= 0) {
        const fx = cellX(focusedCell) - half;
        const fz = cellY(focusedCell) - half;
        r3.material('brass', 10);
        r3.glow(0.35);
        r3.box(fx, 0.065, fz - 0.44, 0.9, 0.04, 0.06, PAWN_GOLD, 0);
        r3.box(fx, 0.065, fz + 0.44, 0.9, 0.04, 0.06, PAWN_GOLD, 0);
        r3.box(fx - 0.44, 0.065, fz, 0.06, 0.04, 0.9, PAWN_GOLD, 0);
        r3.box(fx + 0.44, 0.065, fz, 0.06, 0.04, 0.9, PAWN_GOLD, 0);
        r3.glow(0);
      }

      // Player astrolabe lantern pawn + contact shadow
      r3.shadow(drawPx, 0.055, drawPz, 0.56, 0.56);
      r3.material('brass', 12);
      r3.cylinder(drawPx, 0.14, drawPz, 0.28, 0.18, PAWN_DARK);
      r3.cylinder(drawPx, 0.28, drawPz, 0.22, 0.12, PAWN_GOLD);
      r3.glow(lit ? 0.55 : 0.3);
      r3.sphere(drawPx, 0.48, drawPz, 0.15, PAWN_GOLD);
      r3.glow(0);

      // Translucent sentry light beams (drawn last; remembered beams show the upcoming beat).
      r3.material('glass');
      for (let i = 0; i < CELL_COUNT; i++) {
        const s0 = (b0 & cellBit(i)) !== 0 && (lit || ((knownSentries & 1) !== 0 && nextBeat === 0));
        const s1 = (b1 & cellBit(i)) !== 0 && (lit || ((knownSentries & 2) !== 0 && nextBeat === 1));
        if (!s0 && !s1) continue;
        const wx = cellX(i) - half;
        const wz = cellY(i) - half;
        r3.box(wx, 0.24, wz, 0.86, 0.34, 0.86, s1 ? BEAM_TWO : BEAM_ONE, 0.04);
      }
    },
  };
}
