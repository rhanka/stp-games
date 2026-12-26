import { bake } from '../../gl3d/bake';
import type { Mood } from '../../gl3d/moods';
import type { Camera, Renderer3D, SceneLook } from '../../gl3d/types';
import type { Layout } from './layout';
import type { Puzzle } from './rules';
import { type DrawState, hex, P, SLATE_PITCH } from './view2d';

const PITCH = SLATE_PITCH;
const SIN_P = Math.sin(PITCH);
const COS_P = Math.cos(PITCH);
const STAGE_MIN: readonly [number, number, number] = [-10, -0.8, -11];
const STAGE_MAX: readonly [number, number, number] = [10, 3.0, 9];

/** Late afternoon sunlight across a blue-grey slate table in a dry-stone garden. */
export const MOOD_DAY: Mood = {
  key: { direction: [-0.56, 0.62, 0.54], color: [1.38, 1.24, 0.96], soft: 0.1 },
  shadow: 0.54,
  sky: [0.46, 0.56, 0.68],
  bounce: [0.22, 0.24, 0.18],
  rim: { direction: [0.58, 0.4, -0.7], color: [0.44, 0.44, 0.36] },
  window: { direction: [-0.46, 0.64, 0.6], outer: 0.92, inner: 0.985, color: [1.45, 1.32, 1.04] },
  occlusion: { radius: 0.4, strength: 0.68 },
  exposure: 1.0,
  saturation: 1.04,
  vignette: 0.14,
  shine: 0.22,
  backdrop: { top: [0.2, 0.34, 0.48], middle: [0.5, 0.54, 0.48], bottom: [0.18, 0.22, 0.18], horizon: 0.35 },
};

/** Evening dusk: cool blue moonlight (no pink shift on inks) + warm lantern beside the table. */
export const MOOD_NIGHT: Mood = {
  key: { direction: [-0.48, 0.78, 0.38], color: [0.9, 1.04, 1.24], soft: 0.1 },
  shadow: 0.58,
  sky: [0.22, 0.32, 0.46],
  bounce: [0.1, 0.14, 0.2],
  rim: { direction: [0.54, 0.48, -0.68], color: [0.32, 0.5, 0.72] },
  window: { direction: [0.18, 0.72, -0.68], outer: 0.91, inner: 0.98, color: [1.14, 1.26, 1.48] },
  occlusion: { radius: 0.44, strength: 0.74 },
  exposure: 1.08,
  saturation: 1.02,
  vignette: 0.2,
  shine: 0.2,
  backdrop: { top: [0.025, 0.055, 0.11], middle: [0.055, 0.1, 0.17], bottom: [0.025, 0.05, 0.08], horizon: 0.34 },
};

const LOOK_DAY: SceneLook = {
  mood: MOOD_DAY,
  background: P.gardenDayA,
  stage: { min: STAGE_MIN, max: STAGE_MAX },
  whole: true,
  set: 'enclos-a-calcul',
};

const LOOK_NIGHT: SceneLook = {
  mood: MOOD_NIGHT,
  background: P.gardenNightA,
  stage: { min: STAGE_MIN, max: STAGE_MAX },
  whole: true,
  set: 'enclos-a-calcul',
};

const C = {
  shrubDayA: hex(0x3f5832),
  shrubDayB: hex(0x526b3f),
  shrubNightA: hex(0x1b2e2a),
  shrubNightB: hex(0x263c35),
  iron: hex(0x262423),
  lanternGlassDay: hex(0x465864),
  lanternGlow: P.lanternGlow,
  lanternHalo: [1.0, 0.78, 0.36, 0.36] as const,
};

const hash = (a: number, b: number) => {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

export function slateCamera(layout: Layout, size: number): Camera {
  const { width: W, height: H, board: b } = layout;
  const cx = b.x + b.width / 2;
  const cy = b.y + b.height / 2;
  const scale = b.width / size;
  const near = 0.5;
  const far = 48;
  const dist = 16;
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

let staticState: DrawState | null = null;
let staticDark = false;
let gardenKey = '';
let gardenDark = false;
let gardenSize = -1;
let gardenPuzzle: Puzzle | null = null;
let gardenWide = false;
let gardenW = NaN;
let gardenH = NaN;
let gardenBx = NaN;
let gardenBy = NaN;
let gardenBw = NaN;
let gardenBh = NaN;
let tagKey = '';
let tagDark = false;
let tagSize = -1;
let tagPuzzle: Puzzle | null = null;

function getGardenKey(dark: boolean, size: number, p: Puzzle | null, layout?: Layout): string {
  const wide = layout ? layout.wide : false;
  const w = layout ? layout.width : 0;
  const h = layout ? layout.height : 0;
  const bx = layout ? layout.board.x : 0;
  const by = layout ? layout.board.y : 0;
  const bw = layout ? layout.board.width : 0;
  const bh = layout ? layout.board.height : 0;
  if (
    gardenKey !== '' && dark === gardenDark && size === gardenSize && p === gardenPuzzle &&
    wide === gardenWide && w === gardenW && h === gardenH &&
    bx === gardenBx && by === gardenBy && bw === gardenBw && bh === gardenBh
  ) {
    return gardenKey;
  }
  gardenDark = dark;
  gardenSize = size;
  gardenPuzzle = p;
  gardenWide = wide;
  gardenW = w;
  gardenH = h;
  gardenBx = bx;
  gardenBy = by;
  gardenBw = bw;
  gardenBh = bh;
  const pid = p ? `${p.level}:${p.seed}:${p.puzzleIndex}` : 'none';
  gardenKey = `${dark ? 'n' : 'd'}:${size}:${pid}:${wide ? 1 : 0}:${w.toFixed(1)},${h.toFixed(1)},${bx.toFixed(1)},${by.toFixed(1)},${bw.toFixed(1)},${bh.toFixed(1)}`;
  return gardenKey;
}

function getTagKey(dark: boolean, size: number, p: Puzzle): string {
  if (tagKey !== '' && dark === tagDark && size === tagSize && p === tagPuzzle) return tagKey;
  tagDark = dark;
  tagSize = size;
  tagPuzzle = p;
  tagKey = `${dark ? 'n' : 'd'}:${size}:${p.level}:${p.seed}:${p.puzzleIndex}`;
  return tagKey;
}

/** Draw one dry-stone wall segment made of two staggered courses of real limestone blocks + moss. */
function drawStoneWall3D(
  r: Renderer3D,
  ax: number,
  az: number,
  len: number,
  horiz: boolean,
  thick: number,
  tall: number,
  moss: typeof P.mossDay,
  seed: number,
) {
  // Mortar bed
  r.material('stone', seed);
  if (horiz) r.box(ax + len / 2, tall * 0.14, az, len, tall * 0.28, thick * 0.94, P.wallDark, 0.01);
  else r.box(ax, tall * 0.14, az + len / 2, thick * 0.94, tall * 0.28, len, P.wallDark, 0.01);

  // Two staggered courses of chamfered stones
  const courses = 2;
  for (let row = 0; row < courses; row++) {
    const blocks = row === 0 ? 3 : 2;
    const ch = (tall * 0.52) / courses;
    const cy = tall * 0.24 + (row + 0.5) * ch;
    for (let i = 0; i < blocks; i++) {
      const seg = len / blocks;
      const jitter = (hash(seed + i, row * 5.3) - 0.5) * 0.018;
      const tone = (i + row + seed) % 2 === 0 ? P.wallLight : P.wallMid;
      const bl = seg - 0.018;
      const bt = thick * (0.94 + (hash(i, seed + row) - 0.5) * 0.12);
      const bh = ch * (0.92 + (hash(row, i + seed) - 0.5) * 0.1);
      r.material('stone', seed * 7 + i * 3 + row);
      if (horiz) r.box(ax + (i + 0.5) * seg + jitter, cy, az, bl, bh, bt, tone, 0.018);
      else r.box(ax, cy, az + (i + 0.5) * seg + jitter, bt, bh, bl, tone, 0.018);
    }
  }
  // Small moss cushions tucked in the top joints
  if ((seed % 2) === 0) {
    r.material('grass', seed);
    const f = 0.32 + hash(seed, 9.1) * 0.36;
    if (horiz) r.box(ax + len * f, tall * 0.72, az + thick * 0.16, 0.12, 0.04, 0.09, moss, 0.016);
    else r.box(ax + thick * 0.16, tall * 0.72, az + len * f, 0.09, 0.04, 0.12, moss, 0.016);
  }
}

function drawStaticGarden(r: Renderer3D) {
  const s = staticState!;
  const dark = staticDark;
  const size = s.size;
  const zStep = 1 / SIN_P;
  const halfW = size / 2;
  const halfD = (size * zStep) / 2;
  const moss = dark ? P.mossNight : P.mossDay;

  // Wide garden terrace floor extending past every viewport edge
  r.material('earth', 1);
  r.box(0, -0.34, 0, 44, 0.2, 36, dark ? P.gardenNightA : P.gardenDayA, 0);
  // Subtle paving flagstones under the slate table
  r.material('stone', 4);
  r.box(0, -0.22, 0, size + 2.4, 0.08, (size + 2.0) * zStep, dark ? P.gardenFlagNight : P.gardenFlagDay, 0.03);
  // Oak drafting frame holding the slate slab
  r.material('wood', 7);
  r.box(0, -0.11, 0, size + 0.56, 0.18, (size + 0.56) * zStep, dark ? P.frameNight : P.frameDay, 0.03);
  // Recessed slate slab base
  r.material('stone', 11);
  r.box(0, -0.04, 0, size + 0.16, 0.1, (size + 0.16) * zStep, dark ? P.slateEdgeNight : P.slateEdgeDay, 0.02);

  // Two subtle olive/boxwood garden shrubs beyond the back edge
  r.material('leaf', 2);
  r.sphere(-halfW - 1.15, 0.18, -halfD - 0.65, 0.42, dark ? C.shrubNightA : C.shrubDayA);
  r.sphere(-halfW - 0.72, 0.14, -halfD - 0.92, 0.34, dark ? C.shrubNightB : C.shrubDayB);
  r.sphere(halfW + 1.08, 0.16, -halfD - 0.85, 0.38, dark ? C.shrubNightA : C.shrubDayA);

  // Corner iron lantern base outside top-right of the table
  const lx = halfW + 0.62;
  const lz = -halfD - 0.42 * zStep;
  r.material('steel', 3);
  r.cylinder(lx, 0.06, lz, 0.14, 0.12, C.iron);
  r.cylinder(lx, 0.24, lz, 0.04, 0.28, C.iron);
  r.box(lx, 0.39, lz, 0.19, 0.03, 0.19, C.iron, 0.008);
  r.cone(lx, 0.57, lz, 0.17, 0.12, C.iron);
  if (!dark) {
    r.material('glass', 1);
    r.box(lx, 0.47, lz, 0.12, 0.15, 0.12, C.lanternGlassDay, 0.01);
  }

  // Bevelled slate tiles (two depths: recessed seam + slightly raised slate face)
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const wx = col + 0.5 - halfW;
      const wz = (row + 0.5 - size / 2) * zStep;
      const alt = (row + col) % 2 === 0;
      const colSlate = dark ? (alt ? P.slateNightA : P.slateNightB) : (alt ? P.slateDayA : P.slateDayB);
      r.material('stone', row * 13 + col * 5 + 2);
      r.box(wx, 0.015, wz, 0.96, 0.045, 0.96 * zStep, colSlate, 0.018);
    }
  }

  // Dry-stone pen walls along outer perimeter & between distinct pens
  const p = s.puzzle;
  if (p) {
    for (let row = 0; row <= size; row++) {
      for (let col = 0; col < size; col++) {
        const outer = row === 0 || row === size;
        const diff = !outer && p.penOf[(row - 1) * size + col] !== p.penOf[row * size + col];
        if (!outer && !diff) continue;
        drawStoneWall3D(
          r, col - halfW, (row - size / 2) * zStep, 1, true,
          outer ? 0.13 : 0.11, outer ? 0.2 : 0.16, moss, row * 17 + col,
        );
      }
    }
    for (let row = 0; row < size; row++) {
      for (let col = 0; col <= size; col++) {
        const outer = col === 0 || col === size;
        const diff = !outer && p.penOf[row * size + col - 1] !== p.penOf[row * size + col];
        if (!outer && !diff) continue;
        drawStoneWall3D(
          r, col - halfW, (row - size / 2) * zStep, zStep, false,
          outer ? 0.13 : 0.11, outer ? 0.2 : 0.16, moss, row * 23 + col + 5,
        );
      }
    }
  }
}

function drawStaticTags(r: Renderer3D) {
  const s = staticState!;
  const p = s.puzzle;
  if (!p) return;
  const dark = staticDark;
  const size = s.size;
  const zStep = 1 / SIN_P;
  const halfW = size / 2;
  const fill = dark ? P.brassNight : P.brassDay;
  const edge = dark ? P.brassEdgeNight : P.brassEdgeDay;
  // Brass clue plate seated cleanly in the top-left band of each pen anchor cell.
  for (let pid = 0; pid < p.pens.length; pid++) {
    const pen = p.pens[pid];
    const row = (pen.anchor / size) | 0;
    const col = pen.anchor % size;
    const wx = col + 0.34 - halfW;
    const wz = (row + 0.2 - size / 2) * zStep;
    r.material('brass', pid + 1);
    r.box(wx, 0.052, wz, 0.56, 0.028, 0.26 * zStep, edge, 0.008);
    r.box(wx, 0.068, wz, 0.51, 0.018, 0.22 * zStep, fill, 0.006);
  }
}

export function drawSlate3D(r: Renderer3D, camera: Camera, s: DrawState, layout?: Layout) {
  const dark = r.theme.dark;
  const size = s.size;
  const zStep = 1 / SIN_P;
  const halfW = size / 2;
  const halfD = (size * zStep) / 2;

  staticState = s;
  staticDark = dark;

  r.begin(camera, dark ? LOOK_NIGHT : LOOK_DAY);
  r.still('slate-garden', bake, drawStaticGarden, getGardenKey(dark, size, s.puzzle, layout));

  if (s.puzzle && !s.making) {
    r.still('tags', bake, drawStaticTags, getTagKey(dark, size, s.puzzle));
  }

  // Evening corner lantern warm glow & halo
  if (dark) {
    const lx = halfW + 0.62;
    const lz = -halfD - 0.42 * zStep;
    r.material('glass', 1);
    r.push();
    r.glow(0.95);
    r.box(lx, 0.47, lz, 0.12, 0.15, 0.12, C.lanternGlow, 0.01);
    r.pop();
    r.halo(lx, 0.47, lz, 1.8, C.lanternHalo);
  }

  // Subtle brass pulse along completed pen tags (no motion under reducedMotion)
  if (s.puzzle && !s.making && !r.reducedMotion) {
    for (let pid = 0; pid < s.puzzle.pens.length; pid++) {
      const pulse = s.penPulse[pid];
      if (pulse <= 0.05) continue;
      const pen = s.puzzle.pens[pid];
      const row = (pen.anchor / size) | 0;
      const col = pen.anchor % size;
      const wx = col + 0.34 - halfW;
      const wz = (row + 0.2 - size / 2) * zStep;
      r.material('brass', pid + 1);
      r.push();
      r.glow(pulse * 0.45);
      r.box(wx, 0.072, wz, 0.52, 0.016, 0.23 * zStep, P.brassDone, 0.006);
      r.pop();
    }
  }
}
