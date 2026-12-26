import { hex, withAlpha } from '../../gl/color';
import { bake } from '../../gl3d/bake';
import { approach, type CameraRig, createPerspectiveCamera, createRig } from '../../gl3d/camera';
import { orthographic } from '../../gl3d/matrix';
import { DAY, EVENING, type Mood } from '../../gl3d/moods';
import type { Camera, Mat4, Renderer3D, SceneLook } from '../../gl3d/types';
import type { Layout } from './layout';
import { type CrossHint, type CrossPuzzle, isRunSatisfied, type RunFault } from './rules';
import { PALETTE } from './view2d';

const DEG = Math.PI / 180;
export const BASE_YAW = 0;
export const BASE_PITCH = 1.02; // ~58 deg steep angle: zero tile occlusion, crisp diagonals
const MIN_PITCH = 0.62;
const MAX_PITCH = 1.32;
const STAGE_BOUNDS = { min: [-6.5, -0.8, -6.5] as const, max: [6.5, 2.2, 6.5] as const };

const DESK_DAY: Mood = {
  ...DAY,
  key: { direction: [-0.42, 0.82, 0.38], color: [2.2, 2.14, 2.02], soft: 0.1 },
  sky: [0.5, 0.54, 0.6],
  bounce: [0.38, 0.34, 0.28],
  exposure: 0.94,
  vignette: 0.14,
  backdrop: {
    top: [0.32, 0.38, 0.44],
    middle: [0.58, 0.56, 0.52],
    bottom: [0.42, 0.38, 0.34],
    horizon: 0.38,
  },
};

// Neutral-cool evening balance keeps ivory numerals crisp with zero pink shift.
const DESK_EVENING: Mood = {
  ...EVENING,
  key: { direction: [-0.42, 0.82, 0.38], color: [1.46, 1.54, 1.68], soft: 0.09 },
  pool: undefined,
  sky: [0.22, 0.28, 0.38],
  bounce: [0.16, 0.19, 0.23],
  rim: { direction: [0.6, 0.42, -0.66], color: [0.82, 1.05, 1.44] },
  window: { direction: [0.16, 0.72, -0.68], outer: 0.94, inner: 0.985, color: [1.12, 1.32, 1.8] },
  exposure: 1.06,
  saturation: 1.02,
  vignette: 0.24,
  backdrop: {
    top: [0.035, 0.046, 0.064],
    middle: [0.072, 0.088, 0.114],
    bottom: [0.044, 0.054, 0.072],
    horizon: 0.38,
  },
};

const DAY_LOOK: SceneLook = { whole: true, stage: STAGE_BOUNDS, mood: DESK_DAY, background: hex(0x82786a) };
const EVENING_LOOK: SceneLook = { whole: true, stage: STAGE_BOUNDS, mood: DESK_EVENING, background: hex(0x1f262e) };

const TABLE_DAY = hex(0x7c5e42);
const TABLE_EVENING = hex(0x342a22);
const BLOTTER_DAY = hex(0x4b5c54);
const BLOTTER_EVENING = hex(0x26312d);
const WELL_EMPTY = hex(0xebe0c9);
const WELL_DONE = hex(0xdfe8cc);
const TILE_IVORY = hex(0xf5ecd8);
const FAULT_RED = hex(0xa83226);
const HINT_CYAN = withAlpha(hex(0x26b2c7), 0.72);
const CURSOR_GOLD = hex(0xf0c95a);
const RUN_WASH = hex(0xdce6ba);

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

function unproject(inv: Float32Array, ndcX: number, ndcY: number, ndcZ: number, out: [number, number, number]): void {
  const w = inv[3] * ndcX + inv[7] * ndcY + inv[11] * ndcZ + inv[15];
  const iw = Math.abs(w) < 1e-8 ? 1 : 1 / w;
  out[0] = (inv[0] * ndcX + inv[4] * ndcY + inv[8] * ndcZ + inv[12]) * iw;
  out[1] = (inv[1] * ndcX + inv[5] * ndcY + inv[9] * ndcZ + inv[13]) * iw;
  out[2] = (inv[2] * ndcX + inv[6] * ndcY + inv[10] * ndcZ + inv[14]) * iw;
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

const UNPROJ_A: [number, number, number] = [0, 0, 0];
const UNPROJ_B: [number, number, number] = [0, 0, 0];

export function pickBoardCell3D(camera: Camera, size: 4 | 5, sx: number, sy: number): number {
  const eye = camera.views[0];
  mulMat4(eye.projection, eye.view, SCRATCH_MVP);
  if (!invertMat4(SCRATCH_MVP, SCRATCH_INV)) return -1;
  const ndcX = ((sx - eye.area.x) / eye.area.width) * 2 - 1;
  const ndcY = 1 - ((sy - eye.area.y) / eye.area.height) * 2;
  unproject(SCRATCH_INV, ndcX, ndcY, -1, UNPROJ_A);
  unproject(SCRATCH_INV, ndcX, ndcY, 1, UNPROJ_B);
  const dx = UNPROJ_B[0] - UNPROJ_A[0];
  const dy = UNPROJ_B[1] - UNPROJ_A[1];
  const dz = UNPROJ_B[2] - UNPROJ_A[2];
  if (Math.abs(dy) < 1e-6) return -1;
  const t = (0.14 - UNPROJ_A[1]) / dy;
  if (t <= 0) return -1;
  const hx = UNPROJ_A[0] + dx * t;
  const hz = UNPROJ_A[2] + dz * t;
  const half = size / 2;
  if (hx < -half || hx > half || hz < -half || hz > half) return -1;
  const col = Math.max(0, Math.min(size - 1, Math.floor(hx + half)));
  const row = Math.max(0, Math.min(size - 1, Math.floor(hz + half)));
  return row * size + col;
}

function drawStaticDesk(r: Renderer3D, size: 4 | 5, dark: boolean): void {
  const half = size / 2;
  // Warm walnut desk slab
  r.material('wood', 3);
  r.box(0, -0.36, 0, 26, 0.28, 26, dark ? TABLE_EVENING : TABLE_DAY, 0);
  // Felt writing blotter
  r.material('felt', 5);
  r.box(0, -0.2, 0, size + 2.6, 0.04, size + 2.4, dark ? BLOTTER_EVENING : BLOTTER_DAY, 0.03);
  // Bevelled wooden tray cradle
  r.material('wood', 7);
  r.box(0, -0.06, 0, size + 0.56, 0.22, size + 0.56, dark ? PALETTE.frameEvening : PALETTE.frameDay, 0.05);
  // Honed basalt base plate
  r.material('stone', 2);
  r.box(0, 0.04, 0, size + 0.14, 0.08, size + 0.14, PALETTE.basalt, 0.02);
  // Four brass bezel rails
  r.material('brass', 4);
  const rail = half + 0.14;
  r.box(0, 0.12, -rail, size + 0.36, 0.16, 0.14, PALETTE.brass, 0.02);
  r.box(0, 0.12, rail, size + 0.36, 0.16, 0.14, PALETTE.brass, 0.02);
  r.box(-rail, 0.12, 0, 0.14, 0.16, size + 0.14, PALETTE.brass, 0.02);
  r.box(rail, 0.12, 0, 0.14, 0.16, size + 0.14, PALETTE.brass, 0.02);
}

export interface SceneView3D {
  readonly camera: CameraRig;
  fit(layout: Layout): void;
  orbitBy(dyaw: number, dpitch: number): void;
  pick(size: 4 | 5, sx: number, sy: number): number;
  projectCells(size: 4 | 5, out: Float32Array): void;
  draw(
    r3: Renderer3D,
    puzzle: CrossPuzzle,
    values: Int8Array,
    selectedCell: number,
    selectedRun: number,
    hint: CrossHint | null,
    fault: RunFault | null,
    dropCell: number,
    dropTimer: number,
    winShimmer: number,
    dt: number,
  ): void;
}

function makeTopDownCamera(layout: Layout): CameraRig {
  return createRig(
    { target: [0, 0.08, 0] },
    layout.boardRect,
    0,
    Math.PI / 2,
    (projection) => {
      orthographic(projection, layout.size, layout.size, 0, 40);
      return 16;
    },
  );
}

export function createSceneView3D(): SceneView3D {
  let camera: CameraRig = createRig(
    { target: [0, 0.08, 0] },
    { x: 2, y: 21, width: 235, height: 235 },
    0,
    Math.PI / 2,
    (projection) => {
      orthographic(projection, 5, 5, 0, 40);
      return 16;
    },
  );
  let topDown = true;
  let targetYaw = BASE_YAW;
  let targetPitch = BASE_PITCH;
  let curYaw = BASE_YAW;
  let curPitch = BASE_PITCH;

  function frameFor(layout: Layout): void {
    topDown = !layout.wide || layout.flatPhone || layout.height < 420;
    if (topDown) {
      camera = makeTopDownCamera(layout);
      targetYaw = BASE_YAW;
      targetPitch = BASE_PITCH;
      curYaw = BASE_YAW;
      curPitch = BASE_PITCH;
      return;
    }
    const fov = 38 * DEG;
    const halfV = Math.tan(fov / 2);
    const halfH = halfV * (layout.width / layout.height);
    const targetHalf = layout.size / 2 + 0.48;
    const distW = (targetHalf * 1.5) / halfH;
    const distH = (targetHalf * 1.18) / halfV;
    const distance = Math.max(distW, distH, 7.6);
    camera = createPerspectiveCamera(layout, {
      area: { x: 0, y: 0, width: layout.width, height: layout.height },
      target: [0, 0.08, 0],
      distance,
      pitch: BASE_PITCH,
      fov,
      near: 0.8,
      far: distance * 6,
    });
    camera.turnTo(curYaw, curPitch);
  }

  return {
    get camera() {
      return camera;
    },
    fit(layout) {
      frameFor(layout);
    },
    orbitBy(dyaw, dpitch) {
      if (topDown) return;
      targetYaw = Math.max(-0.65, Math.min(0.65, targetYaw + dyaw));
      targetPitch = Math.max(MIN_PITCH, Math.min(MAX_PITCH, targetPitch + dpitch));
    },
    pick(size, sx, sy) {
      return pickBoardCell3D(camera, size, sx, sy);
    },
    projectCells(size, out) {
      const half = size / 2;
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          const i = r * size + c;
          const base = i * 4;
          const wx = c + 0.5 - half;
          const wz = r + 0.5 - half;
          if (!projectPoint(camera, wx, 0.24, wz, SCRATCH_PT)) {
            out[base + 3] = 0;
            continue;
          }
          const cx = SCRATCH_PT[0];
          const cy = SCRATCH_PT[1];
          let unit = 44;
          if (projectPoint(camera, wx + 0.5, 0.24, wz, SCRATCH_PT)) {
            unit = Math.hypot(SCRATCH_PT[0] - cx, SCRATCH_PT[1] - cy) * 2;
          }
          out[base] = cx;
          out[base + 1] = cy;
          out[base + 2] = unit;
          out[base + 3] = 1;
        }
      }
    },
    draw(r3, puzzle, values, selectedCell, selectedRun, hint, fault, dropCell, dropTimer, winShimmer, dt) {
      const dark = r3.theme.dark;
      if (topDown) {
        camera.turnTo(0, Math.PI / 2);
      } else {
        if (r3.reducedMotion) {
          curYaw = targetYaw;
          curPitch = targetPitch;
        } else {
          curYaw = approach(curYaw, targetYaw, 8, dt);
          curPitch = approach(curPitch, targetPitch, 8, dt);
        }
        camera.turnTo(curYaw, curPitch);
      }
      r3.begin(camera, dark ? EVENING_LOOK : DAY_LOOK);

      const n = puzzle.size;
      const half = n / 2;
      const bakeKey = dark ? `desk:d:${n}` : `desk:l:${n}`;
      r3.still('desk', bake, (b) => drawStaticDesk(b, n, dark), bakeKey);

      const activeRun = selectedRun >= 0 && selectedRun < puzzle.runs.length ? puzzle.runs[selectedRun] : null;

      // Batch clue keystones (stone)
      r3.material('stone', 6);
      for (let i = 0; i < n * n; i++) {
        if (puzzle.given[i] !== 1) continue;
        const r = Math.floor(i / n);
        const c = i % n;
        const wx = c + 0.5 - half;
        const wz = r + 0.5 - half;
        const dc = puzzle.downClue[i];
        const ac = puzzle.acrossClue[i];
        const isClue = dc > 0 || ac > 0;
        const isFault = fault !== null && fault.clueCell === i;
        r3.box(wx, isClue ? 0.16 : 0.13, wz, 0.94, isClue ? 0.18 : 0.12, 0.94, isFault ? FAULT_RED : isClue ? PALETTE.basalt : PALETTE.basaltAlt, 0.035);
      }

      // Batch brass diagonal bars on clue keystones
      r3.material('brass', 9);
      for (let i = 0; i < n * n; i++) {
        if (puzzle.given[i] !== 1) continue;
        const dc = puzzle.downClue[i];
        const ac = puzzle.acrossClue[i];
        if (dc === 0 && ac === 0) continue;
        const r = Math.floor(i / n);
        const c = i % n;
        const wx = c + 0.5 - half;
        const wz = r + 0.5 - half;
        const dRunId = dc > 0 ? puzzle.downRunOf[i + n] : -1;
        const aRunId = ac > 0 ? puzzle.acrossRunOf[i + 1] : -1;
        const done =
          (dRunId >= 0 && isRunSatisfied(puzzle.runs[dRunId], values)) ||
          (aRunId >= 0 && isRunSatisfied(puzzle.runs[aRunId], values));
        if (done || winShimmer > 0) r3.glow(0.32);
        r3.push();
        r3.translate(wx, 0.255, wz);
        r3.rotateY(-Math.PI / 4);
        r3.box(0, 0, 0, 1.12, 0.02, 0.045, done || winShimmer > 0 ? PALETTE.brassBright : PALETTE.brass, 0);
        r3.pop();
        if (done || winShimmer > 0) r3.glow(0);
      }

      // Batch recessed ivory wells for playable white cells
      r3.material('ceramic', 3);
      for (let k = 0; k < puzzle.whiteCells.length; k++) {
        const i = puzzle.whiteCells[k];
        const r = Math.floor(i / n);
        const c = i % n;
        const wx = c + 0.5 - half;
        const wz = r + 0.5 - half;
        let inRun = false;
        if (activeRun) {
          for (let j = 0; j < activeRun.cells.length; j++) {
            if (activeRun.cells[j] === i) inRun = true;
          }
        }
        let inFault = false;
        if (fault) {
          for (let j = 0; j < fault.cells.length; j++) {
            if (fault.cells[j] === i) inFault = true;
          }
        }
        const col = inFault ? FAULT_RED : i === selectedCell ? PALETTE.selectedFill : inRun ? RUN_WASH : WELL_EMPTY;
        r3.box(wx, 0.11, wz, 0.92, 0.08, 0.92, col, 0.025);
      }

      // Batch placed bevelled boxwood/ivory digit tiles
      r3.material('enamel', 5);
      for (let k = 0; k < puzzle.whiteCells.length; k++) {
        const i = puzzle.whiteCells[k];
        if (values[i] < 0) continue;
        const r = Math.floor(i / n);
        const c = i % n;
        const wx = c + 0.5 - half;
        const wz = r + 0.5 - half;
        const lift = !r3.reducedMotion && i === dropCell && dropTimer > 0
          ? 0.24 * (dropTimer / 0.14)
          : 0;
        let inFault = false;
        if (fault) {
          for (let j = 0; j < fault.cells.length; j++) {
            if (fault.cells[j] === i) inFault = true;
          }
        }
        const aRun = puzzle.runs[puzzle.acrossRunOf[i]];
        const dRun = puzzle.runs[puzzle.downRunOf[i]];
        const bothDone = isRunSatisfied(aRun, values) && isRunSatisfied(dRun, values);
        r3.shadow(wx, 0.155, wz, 0.84, 0.84);
        r3.box(wx, 0.19 + lift, wz, 0.84, 0.1, 0.84, inFault ? FAULT_RED : bothDone ? WELL_DONE : TILE_IVORY, 0.035);
      }

      // Selection & hint frames
      if (selectedCell >= 0) {
        const r = Math.floor(selectedCell / n);
        const c = selectedCell % n;
        const wx = c + 0.5 - half;
        const wz = r + 0.5 - half;
        r3.material('matte');
        r3.glow(0.38);
        r3.box(wx, 0.24, wz - 0.44, 0.96, 0.03, 0.06, CURSOR_GOLD, 0);
        r3.box(wx, 0.24, wz + 0.44, 0.96, 0.03, 0.06, CURSOR_GOLD, 0);
        r3.box(wx - 0.44, 0.24, wz, 0.06, 0.03, 0.96, CURSOR_GOLD, 0);
        r3.box(wx + 0.44, 0.24, wz, 0.06, 0.03, 0.96, CURSOR_GOLD, 0);
        r3.glow(0);
      }
      if (hint && hint.cell >= 0) {
        const r = Math.floor(hint.cell / n);
        const c = hint.cell % n;
        const wx = c + 0.5 - half;
        const wz = r + 0.5 - half;
        r3.material('matte');
        r3.glow(0.42);
        r3.box(wx, 0.26, wz - 0.44, 0.96, 0.04, 0.06, HINT_CYAN, 0);
        r3.box(wx, 0.26, wz + 0.44, 0.96, 0.04, 0.06, HINT_CYAN, 0);
        r3.box(wx - 0.44, 0.26, wz, 0.06, 0.04, 0.96, HINT_CYAN, 0);
        r3.box(wx + 0.44, 0.26, wz, 0.06, 0.04, 0.96, HINT_CYAN, 0);
        r3.glow(0);
      }
    },
  };
}
