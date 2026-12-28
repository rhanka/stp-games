import { hex, withAlpha } from '../../gl/color';
import type { Color } from '../../gl/types';
import { bake } from '../../gl3d/bake';
import { approach, type CameraRig, createPerspectiveCamera } from '../../gl3d/camera';
import { DAY, EVENING, type Mood } from '../../gl3d/moods';
import type { Camera, Mat4, Renderer3D, SceneLook } from '../../gl3d/types';
import type { BlueprintId, Layout } from './layout';
import {
  floatingMask,
  hasBlock,
  type HintAction,
  N,
  offendingMask,
  type Projections,
  type StageDef,
  vBit,
} from './rules';
import { PALETTE, STONE_TONES } from './view2d';

const DEG = Math.PI / 180;
export const BASE_YAW = 0.56;
export const BASE_PITCH = 0.62;
const MIN_PITCH = 0.28;
const MAX_PITCH = 1.28;
const SNAP_RAD = 0.08;

const STAGE_BOUNDS = { min: [-6, -0.8, -6] as const, max: [6, 5.2, 6] as const };

const ATELIER_DAY: Mood = {
  ...DAY,
  key: { direction: [-0.45, 0.78, 0.44], color: [2.25, 2.18, 2.04], soft: 0.1 },
  sky: [0.48, 0.53, 0.6],
  bounce: [0.36, 0.33, 0.28],
  exposure: 0.94,
  vignette: 0.14,
  backdrop: {
    top: [0.34, 0.42, 0.52],
    middle: [0.64, 0.63, 0.59],
    bottom: [0.46, 0.43, 0.38],
    horizon: 0.36,
  },
};

const ATELIER_EVENING: Mood = {
  ...EVENING,
  key: { direction: [-0.45, 0.78, 0.44], color: [1.45, 1.54, 1.72], soft: 0.09 },
  pool: undefined,
  sky: [0.22, 0.28, 0.4],
  bounce: [0.16, 0.19, 0.24],
  rim: { direction: [0.62, 0.4, -0.66], color: [0.82, 1.08, 1.52] },
  window: { direction: [0.18, 0.7, -0.68], outer: 0.94, inner: 0.985, color: [1.15, 1.38, 1.9] },
  exposure: 1.06,
  saturation: 1.02,
  vignette: 0.26,
  backdrop: {
    top: [0.032, 0.046, 0.072],
    middle: [0.068, 0.09, 0.128],
    bottom: [0.042, 0.055, 0.078],
    horizon: 0.36,
  },
};

const DAY_LOOK: SceneLook = {
  whole: true,
  stage: STAGE_BOUNDS,
  mood: ATELIER_DAY,
  background: hex(0x8e96a0),
};

const EVENING_LOOK: SceneLook = {
  whole: true,
  stage: STAGE_BOUNDS,
  mood: ATELIER_EVENING,
  background: hex(0x1f2833),
};

const TABLE_DAY = hex(0x8a7052);
const TABLE_EVENING = hex(0x3a322c);
const MAT_DAY = hex(0x526170);
const MAT_EVENING = hex(0x283440);
const SCREEN_VELLUM_DAY = hex(0xf2ebdb);
const SCREEN_VELLUM_EVENING = hex(0xdcd3bf);
const MORTAR_COLOR = hex(0x6d6150);
const MATCH_SLATE = hex(0x2d4154);
const BRASS_PIP = hex(0xc8a256);
const OK_TICK = hex(0x2e8042);
const GHOST_CYAN = withAlpha(hex(0x26b2c7), 0.56);
const GHOST_AMBER = withAlpha(hex(0xe69524), 0.62);
const CURSOR_GOLD = hex(0xf0c95a);

function drawStaticAtelier(r: Renderer3D, dark: boolean): void {
  // Workbench table surface
  r.material('wood', 2);
  r.box(0, -0.46, 0, 28, 0.28, 28, dark ? TABLE_EVENING : TABLE_DAY, 0);
  // Recessed slate drafting mat
  r.material('stone', 5);
  r.box(0, -0.3, 0, 7.2, 0.06, 7.2, dark ? MAT_EVENING : MAT_DAY, 0.04);
  // Brass turntable base ring & chamfered collar
  r.material('brass', 1);
  r.cylinder(0, -0.2, 0, 2.52, 0.16, PALETTE.brass);
  r.cylinder(0, -0.1, 0, 2.38, 0.06, PALETTE.brassDark);
  // Dark honed slate plinth slab holding the 3x3 build grid
  r.material('stone', 9);
  r.box(0, -0.04, 0, 3.24, 0.09, 3.24, dark ? PALETTE.plinthEvening : PALETTE.plinthDay, 0.03);
  // Subtle engraved brass axis grid lines on plinth top
  r.material('brass', 3);
  for (let i = -1; i <= 1; i += 2) {
    const p = i * 0.5;
    r.box(p, 0.009, 0, 0.018, 0.004, 3.0, PALETTE.brass, 0);
    r.box(0, 0.009, p, 3.0, 0.004, 0.018, PALETTE.brass, 0);
  }
}

function drawScreenWall(
  r: Renderer3D,
  kind: 'front' | 'side',
  sideSign: number,
  targetMask: number,
  targetCounts: readonly number[],
  curMask: number,
  curCounts: readonly number[],
  matched: boolean,
  dark: boolean,
): void {
  const dist = 2.08 * sideSign;
  r.push();
  if (kind === 'front') {
    r.translate(0, 1.5, dist);
    if (sideSign > 0) r.rotateY(Math.PI);
  } else {
    r.translate(dist, 1.5, 0);
    r.rotateY(sideSign < 0 ? Math.PI / 2 : -Math.PI / 2);
  }
  // Brass outer frame + vertical uprights
  r.material('brass', kind === 'front' ? 4 : 7);
  r.box(0, 1.56, 0, 3.28, 0.12, 0.14, matched ? OK_TICK : PALETTE.brass, 0.02);
  r.box(0, -1.52, 0, 3.28, 0.14, 0.16, PALETTE.brassDark, 0.02);
  r.box(-1.58, 0, 0, 0.12, 3.2, 0.14, PALETTE.brass, 0.02);
  r.box(1.58, 0, 0, 0.12, 3.2, 0.14, PALETTE.brass, 0.02);
  // Frosted parchment drafting plate
  r.material('matte');
  r.box(0, 0.02, 0, 3.06, 3.0, 0.06, dark ? SCREEN_VELLUM_EVENING : SCREEN_VELLUM_DAY, 0.01);

  // 3x3 shadow tiles on the inner face (+z in local wall space)
  for (let y = 0; y < N; y++) {
    for (let u = 0; u < N; u++) {
      // Match screen coordinates to blueprint coordinates when viewed from front-right (+x, +z).
      const dataCol = kind === 'front'
        ? (sideSign < 0 ? u : N - 1 - u)
        : (sideSign < 0 ? N - 1 - u : u);
      const i = y * N + dataCol;
      const expect = ((targetMask >> i) & 1) === 1;
      const have = ((curMask >> i) & 1) === 1;
      const stamp = targetCounts[i];
      const count = curCounts[i];
      const countBad = stamp >= 0 && count !== stamp;
      const lx = (u - 1) * 0.98;
      const ly = (y - 1) * 0.98 + 0.02;

      if (expect && have && !countBad) {
        r.material('stone', i + 1);
        r.box(lx, ly, 0.042, 0.88, 0.88, 0.022, MATCH_SLATE, 0.01);
      } else if ((!expect && have) || (expect && have && countBad && count > stamp)) {
        r.material('enamel');
        r.box(lx, ly, 0.042, 0.88, 0.88, 0.022, PALETTE.fault, 0.01);
        r.box(lx, ly, 0.056, 0.82, 0.1, 0.014, SCREEN_VELLUM_DAY, 0);
      } else if (expect && !have) {
        r.material('brass', i + 2);
        r.box(lx, ly + 0.39, 0.042, 0.86, 0.07, 0.018, PALETTE.brass, 0);
        r.box(lx, ly - 0.39, 0.042, 0.86, 0.07, 0.018, PALETTE.brass, 0);
        r.box(lx - 0.39, ly, 0.042, 0.07, 0.86, 0.018, PALETTE.brass, 0);
        r.box(lx + 0.39, ly, 0.042, 0.07, 0.86, 0.018, PALETTE.brass, 0);
      } else if (expect && have && countBad && count < stamp) {
        r.material('enamel');
        r.box(lx, ly, 0.042, 0.86, 0.86, 0.02, PALETTE.amber, 0.01);
      }

      // Raised brass pips for ray-count stamps (1, 2, or 3)
      if (stamp >= 1 && stamp <= 3) {
        r.material('brass', 11 + stamp);
        const startX = -((stamp - 1) * 0.22) / 2;
        for (let k = 0; k < stamp; k++) {
          r.push();
          r.translate(lx + startX + k * 0.22, ly, 0.068);
          r.rotateX(Math.PI / 2);
          r.cylinder(0, 0, 0, 0.072, 0.024, BRASS_PIP);
          r.pop();
        }
      }
    }
  }
  r.pop();
}

// ---------------------------------------------------------------------------
// Analytic matrix helpers for zero-allocation raycast face picking & projection
// ---------------------------------------------------------------------------

const SCRATCH_MVP = new Float32Array(16);
const SCRATCH_INV = new Float32Array(16);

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

export function projectWorldPoint(
  camera: Camera,
  wx: number,
  wy: number,
  wz: number,
  out: [number, number, number],
): boolean {
  const eye = camera.views[0];
  mulMat4(eye.projection, eye.view, SCRATCH_MVP);
  const m = SCRATCH_MVP;
  const cx = m[0] * wx + m[4] * wy + m[8] * wz + m[12];
  const cy = m[1] * wx + m[5] * wy + m[9] * wz + m[13];
  const cz = m[2] * wx + m[6] * wy + m[10] * wz + m[14];
  const cw = m[3] * wx + m[7] * wy + m[11] * wz + m[15];
  if (Math.abs(cw) < 1e-8) return false;
  const ndcX = cx / cw;
  const ndcY = cy / cw;
  out[0] = eye.area.x + (ndcX * 0.5 + 0.5) * eye.area.width;
  out[1] = eye.area.y + (0.5 - ndcY * 0.5) * eye.area.height;
  out[2] = cz / cw;
  return true;
}

export type PickHit =
  | { kind: 'block'; x: number; y: number; z: number; nx: number; ny: number; nz: number }
  | { kind: 'plinth'; x: number; z: number };

function unprojectPoint(inv: Float32Array, ndcX: number, ndcY: number, ndcZ: number): [number, number, number] {
  const w = inv[3] * ndcX + inv[7] * ndcY + inv[11] * ndcZ + inv[15];
  const iw = Math.abs(w) < 1e-8 ? 1 : 1 / w;
  return [
    (inv[0] * ndcX + inv[4] * ndcY + inv[8] * ndcZ + inv[12]) * iw,
    (inv[1] * ndcX + inv[5] * ndcY + inv[9] * ndcZ + inv[13]) * iw,
    (inv[2] * ndcX + inv[6] * ndcY + inv[10] * ndcZ + inv[14]) * iw,
  ];
}

function intersectSlab(
  ox: number, oy: number, oz: number,
  dx: number, dy: number, dz: number,
  minX: number, maxX: number,
  minY: number, maxY: number,
  minZ: number, maxZ: number,
): { t: number; nx: number; ny: number; nz: number } | null {
  let tMin = 0;
  let tMax = 1e9;
  let nx = 0;
  let ny = 0;
  let nz = 0;

  // X slab
  if (Math.abs(dx) < 1e-8) {
    if (ox < minX || ox > maxX) return null;
  } else {
    const inv = 1 / dx;
    let t1 = (minX - ox) * inv;
    let t2 = (maxX - ox) * inv;
    let s = -1;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
    if (t1 > tMin) { tMin = t1; nx = s; ny = 0; nz = 0; }
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return null;
  }
  // Y slab
  if (Math.abs(dy) < 1e-8) {
    if (oy < minY || oy > maxY) return null;
  } else {
    const inv = 1 / dy;
    let t1 = (minY - oy) * inv;
    let t2 = (maxY - oy) * inv;
    let s = -1;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
    if (t1 > tMin) { tMin = t1; nx = 0; ny = s; nz = 0; }
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return null;
  }
  // Z slab
  if (Math.abs(dz) < 1e-8) {
    if (oz < minZ || oz > maxZ) return null;
  } else {
    const inv = 1 / dz;
    let t1 = (minZ - oz) * inv;
    let t2 = (maxZ - oz) * inv;
    let s = -1;
    if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; s = 1; }
    if (t1 > tMin) { tMin = t1; nx = 0; ny = 0; nz = s; }
    if (t2 < tMax) tMax = t2;
    if (tMin > tMax) return null;
  }
  if (tMin <= 0) return null;
  return { t: tMin, nx, ny, nz };
}

export function pickSceneTarget(camera: Camera, mask: number, sx: number, sy: number): PickHit | null {
  const eye = camera.views[0];
  mulMat4(eye.projection, eye.view, SCRATCH_MVP);
  if (!invertMat4(SCRATCH_MVP, SCRATCH_INV)) return null;
  const ndcX = ((sx - eye.area.x) / eye.area.width) * 2 - 1;
  const ndcY = 1 - ((sy - eye.area.y) / eye.area.height) * 2;
  const p0 = unprojectPoint(SCRATCH_INV, ndcX, ndcY, -1);
  const p1 = unprojectPoint(SCRATCH_INV, ndcX, ndcY, 1);
  const dx = p1[0] - p0[0];
  const dy = p1[1] - p0[1];
  const dz = p1[2] - p0[2];
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-8) return null;
  const rx = dx / len;
  const ry = dy / len;
  const rz = dz / len;

  let bestT = 1e9;
  let bestHit: PickHit | null = null;

  // Test placed blocks first (6 faces).
  for (let y = 0; y < N; y++) {
    for (let z = 0; z < N; z++) {
      for (let x = 0; x < N; x++) {
        if (!hasBlock(mask, x, y, z)) continue;
        const hit = intersectSlab(
          p0[0], p0[1], p0[2],
          rx, ry, rz,
          x - 1.5, x - 0.5,
          y, y + 1,
          z - 1.5, z - 0.5,
        );
        if (hit && hit.t < bestT) {
          bestT = hit.t;
          bestHit = { kind: 'block', x, y, z, nx: hit.nx, ny: hit.ny, nz: hit.nz };
        }
      }
    }
  }

  // Test plinth top plane y = 0.
  if (Math.abs(ry) > 1e-6) {
    const t = -p0[1] / ry;
    if (t > 0 && t < bestT) {
      const hx = p0[0] + rx * t;
      const hz = p0[2] + rz * t;
      if (hx >= -1.52 && hx <= 1.52 && hz >= -1.52 && hz <= 1.52) {
        const cx = Math.max(0, Math.min(N - 1, Math.floor(hx + 1.5)));
        const cz = Math.max(0, Math.min(N - 1, Math.floor(hz + 1.5)));
        bestHit = { kind: 'plinth', x: cx, z: cz };
      }
    }
  }
  return bestHit;
}

export interface SceneView3D {
  readonly camera: CameraRig;
  readonly yaw: number;
  readonly pitch: number;
  fit(layout: Layout): void;
  orbitBy(dyaw: number, dpitch: number): void;
  resetOrbit(): void;
  alignToBlueprint(id: BlueprintId): void;
  pick(mask: number, sx: number, sy: number): PickHit | null;
  draw(
    r3: Renderer3D,
    stage: StageDef,
    mask: number,
    proj: Projections,
    screenOk: { top: boolean; front: boolean; side: boolean },
    hint: HintAction | null,
    focusedCell: { x: number; z: number } | null,
    dropBit: number,
    dropTimer: number,
    winSweep: number,
    dt: number,
  ): void;
}

/** What must stay in sight from the base view: plinth, both screens and the top of the tallest stack. */
export const SCULPTURE_POINTS: readonly (readonly [number, number, number])[] = [
  ...[-1.64, 1.64].flatMap((x) => [-0.1, 3.12].map((y) => [x, y, -2.08] as const)),
  ...[-1.64, 1.64].flatMap((z) => [-0.1, 3.12].map((y) => [-2.08, y, z] as const)),
  ...[-1.62, 1.62].flatMap((x) => [-1.62, 1.62].map((z) => [x, 0, z] as const)),
  ...[-1, 1].flatMap((x) => [-1, 1].map((z) => [x, 3, z] as const)),
];

/**
 * The nearest eye that keeps the whole sculpture inside the field of the upright stage, with a little room to turn.
 * The camera area is the whole box, not the field: the scene then fills the screen edge to edge behind the plans and the
 * buttons, as on the upright box, and only this framing follows the field. Touches are read in the same area, so they land
 * where the scene is seen.
 */
function uprightCamera(layout: Layout): CameraRig {
  const field = layout.stageRect;
  const fov = 42 * DEG;
  const at = (distance: number): CameraRig => {
    const cam = createPerspectiveCamera(layout, { target: [0, 1.05, 0], distance, pitch: BASE_PITCH, fov, near: 1, far: distance * 6 });
    cam.turnTo(BASE_YAW, BASE_PITCH);
    // The area is the whole box, whose middle is not the field's: move the eye so the sculpture is centred in the field.
    const out: [number, number, number] = [0, 0, 0];
    const plusX: [number, number, number] = [0, 0, 0];
    const plusY: [number, number, number] = [0, 0, 0];
    for (let i = 0; i < 2; i++) {
      let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
      let ok = true;
      for (const p of SCULPTURE_POINTS) {
        if (!projectWorldPoint(cam, p[0], p[1], p[2], out)) { ok = false; break; }
        minX = Math.min(minX, out[0]); maxX = Math.max(maxX, out[0]);
        minY = Math.min(minY, out[1]); maxY = Math.max(maxY, out[1]);
      }
      if (!ok || !projectWorldPoint(cam, 0, 1.05, 0, out) || !projectWorldPoint(cam, 1, 1.05, 0, plusX) || !projectWorldPoint(cam, 0, 2.05, 0, plusY)) break;
      const dx = (minX + maxX) / 2 - (field.x + field.width / 2);
      const dy = (minY + maxY) / 2 - (field.y + field.height / 2);
      if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) break;
      // Moving the target moves the eye with it: a fixed point shifts by the opposite of its own axis directions.
      const [ax, ay, bx, by] = [plusX[0] - out[0], plusX[1] - out[1], plusY[0] - out[0], plusY[1] - out[1]];
      const det = ax * by - bx * ay;
      if (Math.abs(det) < 1e-6) break;
      cam.moveTo(cam.target[0] + (dx * by - dy * bx) / det, cam.target[1] + (ax * dy - ay * dx) / det, 0);
    }
    return cam;
  };
  const fits = (cam: CameraRig): boolean => {
    const out: [number, number, number] = [0, 0, 0];
    return SCULPTURE_POINTS.every((p) => projectWorldPoint(cam, p[0], p[1], p[2], out)
      && out[0] >= field.x + field.width * 0.03 && out[0] <= field.x + field.width * 0.97
      && out[1] >= field.y + field.height * 0.04 && out[1] <= field.y + field.height * 0.96);
  };
  let [lo, hi] = [4, 80];
  for (let i = 0; i < 28; i++) {
    const mid = (lo + hi) / 2;
    if (fits(at(mid))) hi = mid; else lo = mid;
  }
  const cam = at(hi * 1.05);
  return cam;
}

function snapQuarter(yaw: number): number {
  const quarter = Math.PI / 2;
  const k = Math.round(yaw / quarter);
  if (Math.abs(yaw - k * quarter) < SNAP_RAD) return k * quarter;
  return yaw;
}

export function createSceneView3D(): SceneView3D {
  let camera: CameraRig = createPerspectiveCamera(
    { width: 360, height: 528 },
    { distance: 11.2, pitch: BASE_PITCH, fov: 40 * DEG, near: 1.0, far: 60 },
  );
  let targetYaw = BASE_YAW;
  let targetPitch = BASE_PITCH;
  let curYaw = BASE_YAW;
  let curPitch = BASE_PITCH;
  let wasWide = false;
  camera.turnTo(curYaw, curPitch);

  const view: SceneView3D = {
    get camera() {
      return camera;
    },
    get yaw() {
      return curYaw;
    },
    get pitch() {
      return curPitch;
    },
    fit(layout) {
      if (layout.upright) {
        camera = uprightCamera(layout);
      } else {
        const fov = layout.wide ? 38 * DEG : 42 * DEG;
        const halfV = Math.tan(fov / 2);
        const halfH = halfV * (layout.width / layout.height);
        const distW = 4.6 / halfH;
        const distH = 4.5 / halfV;
        const distance = Math.max(distW, distH, 8.6);
        camera = createPerspectiveCamera(layout, {
          area: { x: 0, y: 0, width: layout.width, height: layout.height },
          target: [0, 1.05, 0],
          distance,
          pitch: BASE_PITCH,
          fov,
          near: 1.0,
          far: distance * 6,
        });
      }
      // Reset immediately when coming back from a wide box so wide->upright comparisons match exactly.
      // Between two upright stages the eye the player chose stays.
      if (layout.wide !== wasWide) {
        targetYaw = BASE_YAW;
        targetPitch = BASE_PITCH;
        curYaw = BASE_YAW;
        curPitch = BASE_PITCH;
        wasWide = layout.wide;
      }
      camera.turnTo(curYaw, curPitch);
    },
    orbitBy(dyaw, dpitch) {
      targetYaw = snapQuarter(targetYaw + dyaw);
      targetPitch = Math.max(MIN_PITCH, Math.min(MAX_PITCH, targetPitch + dpitch));
    },
    resetOrbit() {
      targetYaw = BASE_YAW;
      targetPitch = BASE_PITCH;
    },
    alignToBlueprint(id) {
      if (id === 'top') {
        targetYaw = 0;
        targetPitch = MAX_PITCH;
      } else if (id === 'front') {
        targetYaw = 0;
        targetPitch = 0.36;
      } else {
        targetYaw = Math.PI / 2;
        targetPitch = 0.36;
      }
    },
    pick(mask, sx, sy) {
      return pickSceneTarget(camera, mask, sx, sy);
    },
    draw(r3, stage, mask, proj, screenOk, hint, focusedCell, dropBit, dropTimer, winSweep, dt) {
      const dark = r3.theme.dark;
      const sweepYaw = winSweep > 0 && !r3.reducedMotion ? Math.sin(winSweep * Math.PI) * (12 * DEG) : 0;
      if (r3.reducedMotion) {
        curYaw = targetYaw;
        curPitch = targetPitch;
      } else {
        curYaw = approach(curYaw, targetYaw, 8, dt);
        curPitch = approach(curPitch, targetPitch, 8, dt);
      }
      camera.turnTo(curYaw + sweepYaw, curPitch);
      r3.begin(camera, dark ? EVENING_LOOK : DAY_LOOK);

      const bakeKey = dark ? 'atelier:d' : 'atelier:l';
      r3.still('atelier', bake, (b) => drawStaticAtelier(b, dark), bakeKey);

      // Determine camera-side wall flip so upright drafting screens never occlude the sculpture.
      const frontSign = Math.cos(curYaw + sweepYaw) >= -0.05 ? -1 : 1;
      const sideSign = Math.sin(curYaw + sweepYaw) >= -0.05 ? -1 : 1;

      drawScreenWall(r3, 'front', frontSign, stage.front, stage.frontCounts, proj.front, proj.frontCounts, screenOk.front, dark);
      drawScreenWall(r3, 'side', sideSign, stage.right, stage.rightCounts, proj.right, proj.rightCounts, screenOk.side, dark);

      // Live Top-screen inlays directly on the slate plinth
      for (let z = 0; z < N; z++) {
        for (let x = 0; x < N; x++) {
          const i = z * N + x;
          const expect = ((stage.top >> i) & 1) === 1;
          const have = ((proj.top >> i) & 1) === 1;
          const stamp = stage.topCounts[i];
          const count = proj.topCounts[i];
          const countBad = stamp >= 0 && count !== stamp;
          const wx = x - 1;
          const wz = z - 1;
          if (expect && !have) {
            r3.material('brass', i + 5);
            r3.box(wx, 0.014, wz - 0.36, 0.82, 0.012, 0.06, PALETTE.brass, 0);
            r3.box(wx, 0.014, wz + 0.36, 0.82, 0.012, 0.06, PALETTE.brass, 0);
            r3.box(wx - 0.36, 0.014, wz, 0.06, 0.012, 0.82, PALETTE.brass, 0);
            r3.box(wx + 0.36, 0.014, wz, 0.06, 0.012, 0.82, PALETTE.brass, 0);
          } else if ((!expect && have) || (expect && have && countBad && count > stamp)) {
            r3.material('enamel');
            r3.box(wx, 0.014, wz, 0.86, 0.012, 0.86, PALETTE.fault, 0);
          }
          if (focusedCell && focusedCell.x === x && focusedCell.z === z) {
            r3.material('brass', 99);
            r3.glow(0.4);
            r3.box(wx, 0.022, wz - 0.43, 0.92, 0.018, 0.07, CURSOR_GOLD, 0);
            r3.box(wx, 0.022, wz + 0.43, 0.92, 0.018, 0.07, CURSOR_GOLD, 0);
            r3.box(wx - 0.43, 0.022, wz, 0.07, 0.018, 0.92, CURSOR_GOLD, 0);
            r3.box(wx + 0.43, 0.022, wz, 0.07, 0.018, 0.92, CURSOR_GOLD, 0);
            r3.glow(0);
          }
        }
      }

      // Placed cut-limestone blocks with bevelled joints and tone variation
      const badMask = offendingMask(stage, mask);
      const floatMask = floatingMask(mask);
      for (let y = 0; y < N; y++) {
        for (let z = 0; z < N; z++) {
          for (let x = 0; x < N; x++) {
            const bit = vBit(x, y, z);
            if ((mask & bit) === 0) continue;
            const wx = x - 1;
            const wy = y + 0.5;
            const wz = z - 1;
            const toneIdx = (x + y * 2 + z) % 3;
            const isBad = (badMask & bit) !== 0;
            const isFloat = (floatMask & bit) !== 0;
            const rock = !r3.reducedMotion && bit === dropBit && dropTimer > 0
              ? (3 * DEG) * Math.sin((dropTimer / 0.14) * Math.PI)
              : 0;

            if (y === 0) r3.shadow(wx, 0.012, wz, 0.94, 0.94);

            r3.push();
            r3.translate(wx, wy, wz);
            if (rock !== 0) r3.rotateZ(rock);
            // Mortar base seam for crisp joint readability
            r3.material('stone', toneIdx + 1);
            r3.box(0, -0.46, 0, 0.92, 0.06, 0.92, MORTAR_COLOR, 0.01);
            // Main cut-limestone block with bevel
            const col: Color = STONE_TONES[toneIdx];
            if (isBad || isFloat) r3.glow(0.32);
            r3.box(0, 0.02, 0, 0.96, 0.9, 0.96, isBad ? PALETTE.fault : isFloat ? PALETTE.amber : col, 0.045);
            if (isBad || isFloat) r3.glow(0);
            r3.pop();
          }
        }
      }

      // Hint ghost block (cyan to add, amber to remove)
      if (hint && hint.kind !== 'none') {
        const hx = hint.x - 1;
        const hy = hint.y + 0.5;
        const hz = hint.z - 1;
        r3.material('glass');
        r3.glow(0.45);
        r3.box(hx, hy, hz, 0.99, 0.99, 0.99, hint.kind === 'add' ? GHOST_CYAN : GHOST_AMBER, 0.04);
        r3.glow(0);
      }
    },
  };

  return view;
}
