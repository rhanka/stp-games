import { bake } from '../../gl3d/bake';
import type { Mood } from '../../gl3d/moods';
import type { Camera, Lamp, Renderer3D, SceneLook } from '../../gl3d/types';
import { type Layout, TOOL_IDS } from './layout';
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

// Reused evening lantern lamp mutated in place (zero per-frame allocation).
const NIGHT_LAMP_AT: [number, number, number] = [0, 0.5, 0];
const NIGHT_LAMP: Lamp = { at: NIGHT_LAMP_AT, color: [1.35, 0.8, 0.32], reach: 2.6 };

const LOOK_DAY: SceneLook = {
  mood: MOOD_DAY,
  background: P.gardenDayA,
  stage: { min: STAGE_MIN, max: STAGE_MAX },
  shadow: [0.03, 0.05, 0.05, 0.13],
  whole: true,
  set: 'enclos-a-calcul',
};

const LOOK_NIGHT: SceneLook = {
  mood: MOOD_NIGHT,
  background: P.gardenNightA,
  stage: { min: STAGE_MIN, max: STAGE_MAX },
  lamps: [NIGHT_LAMP],
  whole: true,
  set: 'enclos-a-calcul',
};

const C = {
  shrubDayA: hex(0x3f5832),
  shrubDayB: hex(0x526b3f),
  shrubDayC: hex(0x617849),
  shrubNightA: hex(0x1b2e2a),
  shrubNightB: hex(0x263c35),
  shrubNightC: hex(0x2f493e),
  veinDay: hex(0x3a4957),
  veinNight: hex(0x2d3a49),
  striaDay: hex(0x222e39),
  striaNight: hex(0x18212c),
  iron: hex(0x262423),
  lanternGlassDay: hex(0x465864),
  lanternGlow: P.lanternGlow,
  lanternHalo: [1.0, 0.78, 0.36, 0.36] as const,
  lanternPoolFlat: [1.0, 0.72, 0.28, 0.22] as const,
};

// Precomputed soft dappled leaf shadows sweeping from the left/top-left rim by day (offset from table edge).
const LEAF_SHADOWS: readonly (readonly [number, number, number, number, number])[] = [
  [-0.08, -0.82, 1.05, 0.62, 0.42],
  [0.24, -0.94, 0.78, 0.48, -0.25],
  [-0.22, -0.35, 0.72, 0.44, 0.68],
  [-0.14, 0.78, 0.96, 0.56, -0.36],
  [0.26, 0.92, 0.68, 0.42, 0.22],
];

const hash = (a: number, b: number) => {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

function makeSlate3D(baseA: typeof P.slateDayA, baseB: typeof P.slateDayB): readonly (readonly [number, number, number, number])[] {
  const out: [number, number, number, number][] = new Array(36);
  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 6; col++) {
      const base = (row + col) % 2 === 0 ? baseA : baseB;
      const v = (hash(row * 17 + 3, col * 31 + 7) - 0.5) * 0.036;
      const w = (hash(col * 13 + 5, row * 23 + 11) - 0.5) * 0.012;
      out[row * 6 + col] = [
        clamp01(base[0] + v + w),
        clamp01(base[1] + v),
        clamp01(base[2] + v - w),
        1,
      ];
    }
  }
  return out;
}

const SLATE_DAY = makeSlate3D(P.slateDayA, P.slateDayB);
const SLATE_NIGHT = makeSlate3D(P.slateNightA, P.slateNightB);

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
let staticLayout: Layout | null = null;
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
const lanternXZ: [number, number] = [0, 0];

export function puzzleDrawKey(p: Puzzle): string {
  return `${p.size}:${p.penOf.join(',')}:${p.pens.map((pen) => `${pen.anchor}:${pen.target}${pen.op}`).join(',')}`;
}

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
  const pid = p ? puzzleDrawKey(p) : 'none';
  gardenKey = `${dark ? 'n' : 'd'}:${size}:${pid}:${wide ? 1 : 0}:${w.toFixed(1)},${h.toFixed(1)},${bx.toFixed(1)},${by.toFixed(1)},${bw.toFixed(1)},${bh.toFixed(1)}`;
  return gardenKey;
}

function getTagKey(dark: boolean, size: number, p: Puzzle): string {
  if (tagKey !== '' && dark === tagDark && size === tagSize && p === tagPuzzle) return tagKey;
  tagDark = dark;
  tagSize = size;
  tagPuzzle = p;
  tagKey = `${dark ? 'n' : 'd'}:${size}:${puzzleDrawKey(p)}`;
  return tagKey;
}

function hitsRect(x: number, y: number, rx: number, ry: number, rw: number, rh: number, pad: number): boolean {
  return x >= rx - pad && x <= rx + rw + pad && y >= ry - pad && y <= ry + rh + pad;
}

function isFree3D(wx: number, wz: number, size: number, zStep: number, layout: Layout | null, pad: number): boolean {
  const halfW = size / 2;
  const halfD = (size * zStep) / 2;
  if (Math.abs(wx) <= halfW + 0.34 && Math.abs(wz) <= halfD + 0.34 * zStep) return false;
  if (!layout) return true;
  const scale = layout.board.width / size;
  const cx = layout.board.x + layout.board.width / 2;
  const cy = layout.board.y + layout.board.height / 2;
  const sx = cx + wx * scale;
  const sy = cy + (wz / zStep) * scale;
  const padPx = pad * scale;
  if (sx < 6 || sx > layout.width - 6 || sy < 6 || sy > layout.height - 6) return false;
  if (layout.wide) {
    const pillW = layout.width < 600 ? 128 : 238;
    const pillH = layout.width < 600 ? 88 : 172;
    if (sx < pillW + padPx && sy < pillH + padPx) return false;
    if (sx > layout.width - 108 - padPx && sy < 66 + padPx) return false;
  } else if (sy < 126 + padPx) {
    return false;
  }
  if (layout.tray && hitsRect(sx, sy, layout.tray.x, layout.tray.y, layout.tray.width, layout.tray.height, padPx)) {
    return false;
  }
  const db = layout.digits(size);
  for (let i = 0; i < db.length; i++) {
    if (hitsRect(sx, sy, db[i].x, db[i].y, db[i].width, db[i].height, padPx)) return false;
  }
  for (let i = 0; i < TOOL_IDS.length; i++) {
    const t = layout.tools[TOOL_IDS[i]];
    if (hitsRect(sx, sy, t.x, t.y, t.width, t.height, padPx)) return false;
  }
  return true;
}

function updateLanternPos(size: number, zStep: number, layout: Layout | null): void {
  const halfW = size / 2;
  const halfD = (size * zStep) / 2;
  if (layout && !layout.wide) {
    // Portrait: sit cleanly beside the top-right table corner just inside the visible field.
    lanternXZ[0] = halfW + 0.14;
    lanternXZ[1] = -halfD + 0.2 * zStep;
    return;
  }
  if (layout && layout.width < 600) {
    // 1280x800 narrow right margin: seat directly on the outer top-right oak corner lip.
    lanternXZ[0] = halfW + 0.16;
    lanternXZ[1] = -halfD + 0.16 * zStep;
    return;
  }
  // Wide layout (740x360, 1024x360): visible top-right beside the oak frame, clear of tray & shell buttons.
  lanternXZ[0] = halfW + 0.28;
  lanternXZ[1] = -halfD + 0.12 * zStep;
}

function drawLowPlant(r: Renderer3D, x: number, z: number, dark: boolean, seed: number, scale: number) {
  const cA = dark ? C.shrubNightA : C.shrubDayA;
  const cB = dark ? C.shrubNightB : C.shrubDayB;
  const cC = dark ? C.shrubNightC : C.shrubDayC;
  r.material('leaf', seed);
  const count = 5;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + hash(seed, i * 1.7) * 0.5;
    const dist = (0.09 + hash(i, seed) * 0.05) * scale;
    const lw = (0.14 + hash(seed + i, 2.3) * 0.07) * scale;
    const lh = (0.055 + hash(seed + i, 3.1) * 0.03) * scale;
    const ld = (0.11 + hash(seed + i, 4.7) * 0.05) * scale;
    const lx = x + Math.cos(a) * dist;
    const lz = z + Math.sin(a) * dist;
    r.push();
    r.translate(lx, -0.18 + lh * 0.45, lz);
    r.rotateY(-a);
    r.box(0, 0, 0, lw, lh, ld, i % 3 === 0 ? cA : i % 3 === 1 ? cB : cC, Math.min(lw, lh, ld) * 0.46);
    r.pop();
  }
  const cw = 0.08 * scale;
  r.box(x, -0.155 + 0.025 * scale, z, cw, cw * 0.72, cw, cC, cw * 0.34);
}

/** Draw one dry-stone wall segment: two staggered courses of uneven rounded limestone blocks + soft moss cushions. */
function drawStoneWall3D(
  r: Renderer3D,
  ax: number,
  az: number,
  len: number,
  horiz: boolean,
  thick: number,
  tall: number,
  mossA: typeof P.mossDay,
  mossB: typeof P.mossDayLight,
  mossC: typeof P.mossDayDark,
  seed: number,
) {
  // Mortar bed sitting on top of the chamfered slate (y = 0.043).
  r.material('stone', seed);
  if (horiz) r.box(ax + len / 2, 0.056, az, len, 0.03, thick * 0.92, P.wallDark, 0);
  else r.box(ax, 0.056, az + len / 2, thick * 0.92, 0.03, len, P.wallDark, 0);

  // Lower course: 3 uneven-length bevelled limestone blocks (buried slightly inside slate for 44-tri bevelBox).
  const w0 = 0.62 + hash(seed, 1.3) * 0.88;
  const w1 = 0.62 + hash(seed, 2.7) * 0.88;
  const w2 = 0.62 + hash(seed, 4.1) * 0.88;
  const sumLo = w0 + w1 + w2;
  const loTop = tall * 0.58;
  const loH = loTop + 0.08;
  const loY = -0.08 + loH / 2;
  let acc = 0;
  for (let i = 0; i < 3; i++) {
    const wi = i === 0 ? w0 : i === 1 ? w1 : w2;
    const segLen = (wi / sumLo) * len;
    const bl = Math.max(0.11, segLen - 0.02);
    const center = acc + segLen * 0.5;
    acc += segLen;
    const bt = Math.max(0.105, thick * (0.94 + (hash(i, seed) - 0.5) * 0.14));
    const tIdx = (i + seed) % 3;
    const tone = tIdx === 0 ? P.wallLight : tIdx === 1 ? P.wallWarm : P.wallMid;
    const hj = (hash(seed + i, 5.1) - 0.5) * 0.014;
    r.material('stone', seed * 7 + i * 3);
    if (horiz) r.box(ax + center, loY + hj, az, bl, loH, bt, tone);
    else r.box(ax, loY + hj, az + center, bt, loH, bl, tone);
  }

  // Upper course: 2 staggered uneven-length rounded limestone stones.
  const split = 0.34 + hash(seed, 6.7) * 0.32;
  const upBase = loTop - 0.012;
  for (let i = 0; i < 2; i++) {
    const segLen = i === 0 ? len * split : len * (1 - split);
    const center = i === 0 ? segLen * 0.5 : len * split + segLen * 0.5;
    const bl = Math.max(0.12, segLen - 0.026);
    const bh = (tall - upBase) * (0.86 + hash(seed, i + 7.9) * 0.24);
    const bt = thick * (0.86 + hash(i + 2, seed) * 0.16);
    const rad = Math.min(bl, bh, bt) * 0.38;
    const tIdx = (i + 1 + seed) % 3;
    const tone = tIdx === 0 ? P.wallLight : tIdx === 1 ? P.wallWarm : P.wallMid;
    const cy = upBase + bh * 0.5;
    r.material('stone', seed * 11 + i * 5 + 1);
    if (horiz) r.box(ax + center, cy, az, bl, bh, bt, tone, rad);
    else r.box(ax, cy, az + center, bt, bh, bl, tone, rad);
  }

  // Irregular soft moss cushions perched along the stones' upper edges (never a single green rectangle).
  if (hash(seed, 3.7) > 0.52) {
    r.material('grass', seed * 13);
    const fBase = 0.24 + hash(seed, 9.1) * 0.52;
    const count = hash(seed, 10.3) > 0.45 ? 3 : 2;
    for (let k = 0; k < count; k++) {
      const f = fBase + (k - 1) * 0.068 + (hash(seed + k, 12.4) - 0.5) * 0.03;
      const off = (hash(seed + k, 14.2) - 0.5) * thick * 0.46;
      const mw = 0.056 + hash(seed + k, 15.8) * 0.044;
      const md = 0.05 + hash(seed + k, 16.9) * 0.038;
      const mh = 0.022 + hash(seed + k, 18.1) * 0.016;
      const my = tall - 0.008 + (hash(seed + k, 19.3) - 0.5) * 0.014;
      const rad = Math.min(mw, mh, md) * 0.48;
      const tone = k === 0 ? mossA : k === 1 ? mossB : mossC;
      if (horiz) r.box(ax + len * f, my, az + off, mw, mh, md, tone, rad);
      else r.box(ax + off, my, az + len * f, md, mh, mw, tone, rad);
    }
  }
}

function drawStaticGarden(r: Renderer3D) {
  const s = staticState!;
  const dark = staticDark;
  const layout = staticLayout;
  const size = s.size;
  const zStep = 1 / SIN_P;
  const halfW = size / 2;
  const halfD = (size * zStep) / 2;
  const mossA = dark ? P.mossNight : P.mossDay;
  const mossB = dark ? P.mossNightLight : P.mossDayLight;
  const mossC = dark ? P.mossNightDark : P.mossDayDark;

  // One continuous garden grass ground extending far past every viewport edge (no hard vertical bands).
  r.material('grass', 3);
  r.box(0, -0.3, 0, 56, 0.2, 46, dark ? P.gardenNightA : P.gardenDayA, 0);

  // Soft-edged organic gravel clearing around the table (low stepped irregular discs, no rectangular slab).
  const gOuter = dark ? P.gravelNightOuter : P.gravelDayOuter;
  const gMid = dark ? P.gravelNightMid : P.gravelDayMid;
  const gInner = dark ? P.gravelNightInner : P.gravelDayInner;
  r.material('earth', 2);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.18;
    const rx = halfW + 1.05 + hash(i, 1.3) * 0.7;
    const rz = halfD + 0.85 * zStep + hash(i, 2.7) * 0.55;
    r.cylinder(Math.cos(a) * rx, -0.197, Math.sin(a) * rz, 1.05 + hash(i, 3.9) * 0.55, 0.008, gOuter);
  }
  r.material('stone', 4);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.52;
    const rx = halfW + 0.72 + hash(i, 4.1) * 0.45;
    const rz = halfD + 0.62 * zStep + hash(i, 5.5) * 0.35;
    r.cylinder(Math.cos(a) * rx, -0.194, Math.sin(a) * rz, 0.95 + hash(i, 6.3) * 0.42, 0.01, gMid);
  }
  r.cylinder(0, -0.191, 0, Math.max(halfW, halfD) + 0.55, 0.012, gInner);

  // Scattered pebbles, fallen leaves, and grass tufts strictly in button-free, text-free ground.
  const pebA = dark ? P.pebbleNightA : P.pebbleDayA;
  const pebB = dark ? P.pebbleNightB : P.pebbleDayB;
  const leafA = dark ? P.leafNightA : P.leafDayA;
  const leafB = dark ? P.leafNightB : P.leafDayB;
  const leafC = dark ? P.leafNightC : P.leafDayC;
  const tuftA = dark ? P.tuftNightA : P.tuftDayA;
  const tuftB = dark ? P.tuftNightB : P.tuftDayB;
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2 + hash(i, 8.2) * 0.25;
    const dist = 0.55 + hash(i, 9.4) * 1.4;
    const wx = Math.cos(a) * (halfW + dist * 1.15);
    const wz = Math.sin(a) * (halfD + dist * 0.85 * zStep);
    if (!isFree3D(wx, wz, size, zStep, layout, 0.08)) continue;
    const kind = i % 3;
    if (kind === 0) {
      const sw = 0.08 + hash(i, 10.7) * 0.1;
      const sd = 0.07 + hash(i, 11.9) * 0.09;
      const sh = 0.026 + hash(i, 12.1) * 0.022;
      r.material('stone', i * 7 + 5);
      r.push();
      r.translate(wx, -0.19 + sh * 0.36, wz);
      r.rotateY(hash(i, 13.3) * Math.PI);
      r.box(0, 0, 0, sw, sh, sd, i % 2 === 0 ? pebA : pebB, Math.min(sw, sh, sd) * 0.45);
      r.pop();
    } else if (kind === 1) {
      r.material('leaf', i * 5 + 3);
      r.push();
      r.translate(wx, -0.186, wz);
      r.rotateY(hash(i, 14.5) * Math.PI * 2);
      const col = i % 9 === 1 ? leafA : i % 9 === 4 ? leafB : leafC;
      r.box(0, 0, 0, 0.11, 0.008, 0.06, col, 0);
      r.pop();
    } else {
      r.material('grass', i * 3 + 1);
      for (let b = 0; b < 3; b++) {
        const ang = (b / 3) * Math.PI * 2 + hash(i, b + 15.1);
        r.push();
        r.translate(wx + Math.cos(ang) * 0.03, -0.145, wz + Math.sin(ang) * 0.03);
        r.rotateY(ang);
        r.rotateZ(0.28);
        r.box(0, 0, 0, 0.024, 0.12 + hash(i + b, 16.7) * 0.06, 0.018, b === 1 ? tuftB : tuftA, 0);
        r.pop();
      }
    }
  }

  // Two or three low garden plants tucked at free outer table corners
  let plantsPlaced = 0;
  for (let ci = 0; ci < 6 && plantsPlaced < 3; ci++) {
    const px = ci === 0 ? -(halfW + 0.48) : ci === 1 ? halfW + 0.48 : ci === 2 ? -(halfW + 0.46) : ci === 3 ? halfW + 0.48 : ci === 4 ? halfW + 0.34 : -(halfW + 0.34);
    const pz = ci < 2 ? -(halfD + 0.25 * zStep) : ci < 4 ? halfD + 0.2 * zStep : 0;
    if (!isFree3D(px, pz, size, zStep, layout, 0.1)) continue;
    drawLowPlant(r, px, pz, dark, ci * 13 + 7, ci < 4 ? 1.0 : 0.82);
    plantsPlaced++;
  }

  // Oak drafting frame holding the chamfered slate bed (bottom flush with ground y = -0.20, top -0.02).
  r.material('wood', 7);
  r.box(0, -0.11, 0, size + 0.56, 0.18, (size + 0.56) * zStep, dark ? P.frameNight : P.frameDay, 0.03);
  // Recessed dark slate seam bed inside oak frame (top y = 0.005)
  r.material('stone', 11);
  r.box(0, -0.055, 0, size + 0.16, 0.12, (size + 0.16) * zStep, dark ? P.slateEdgeNight : P.slateEdgeDay, 0.02);

  // Garden iron lantern positioned where visible and clear of buttons/text
  updateLanternPos(size, zStep, layout);
  const lx = lanternXZ[0];
  const lz = lanternXZ[1];
  r.material('steel', 3);
  r.box(lx, -0.08, lz, 0.24, 0.24, 0.24, C.iron, 0.02);
  r.cylinder(lx, 0.18, lz, 0.036, 0.34, C.iron);
  r.box(lx, 0.36, lz, 0.19, 0.028, 0.19, C.iron, 0.008);
  // Four slender lantern cage corner bars
  for (let bx = -1; bx <= 1; bx += 2) {
    for (let bz = -1; bz <= 1; bz += 2) {
      r.box(lx + bx * 0.072, 0.445, lz + bz * 0.072, 0.014, 0.15, 0.014, C.iron, 0);
    }
  }
  r.box(lx, 0.525, lz, 0.2, 0.024, 0.2, C.iron, 0.006);
  r.cone(lx, 0.59, lz, 0.15, 0.12, C.iron);
  r.sphere(lx, 0.66, lz, 0.024, C.iron);
  if (!dark) {
    r.material('glass', 1);
    r.box(lx, 0.445, lz, 0.118, 0.145, 0.118, C.lanternGlassDay, 0.008);
  }

  // Chamfered slate slabs (height 0.24 buried to y = -0.197 triggers bevelBox: 0.019 m chamfer, 44 tris each)
  const slabs = dark ? SLATE_NIGHT : SLATE_DAY;
  const veinCol = dark ? C.veinNight : C.veinDay;
  const striaCol = dark ? C.striaNight : C.striaDay;
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const wx = col + 0.5 - halfW;
      const wz = (row + 0.5 - size / 2) * zStep;
      const colSlate = slabs[row * 6 + col];
      const cellSeed = row * 19 + col * 11 + 3;
      r.material('stone', cellSeed * 7 + 2);
      r.box(wx, -0.077, wz, 0.96, 0.24, 0.96 * zStep, colSlate);
      // Thin diagonal quartz/mineral veins flush on the slab top (y = 0.0438, 12 tris each)
      const vx = wx + (hash(cellSeed, 1.1) - 0.5) * 0.34;
      const vz = wz + (hash(cellSeed, 2.3) - 0.5) * 0.34 * zStep;
      const vLen = 0.38 + hash(cellSeed, 3.7) * 0.36;
      r.push();
      r.translate(vx, 0.0438, vz);
      r.rotateY(hash(cellSeed, 4.9) * Math.PI);
      r.box(0, 0, 0, vLen, 0.0016, 0.011, veinCol, 0);
      r.pop();
      // Two fine cleavage striae for close-up slate grain texture
      for (let g = 0; g < 2; g++) {
        const gx = wx + (hash(cellSeed + g * 5, 6.1) - 0.5) * 0.54;
        const gz = wz + (hash(cellSeed + g * 5, 8.3) - 0.5) * 0.54 * zStep;
        r.push();
        r.translate(gx, 0.0437, gz);
        r.rotateY((hash(cellSeed + g, 9.7) - 0.5) * 0.5);
        r.box(0, 0, 0, 0.22 + hash(cellSeed, g + 10.2) * 0.18, 0.0014, 0.009, g === 0 ? striaCol : veinCol, 0);
        r.pop();
      }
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
          outer ? 0.13 : 0.11, outer ? 0.205 : 0.165, mossA, mossB, mossC, row * 17 + col,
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
          outer ? 0.13 : 0.11, outer ? 0.205 : 0.165, mossA, mossB, mossC, row * 23 + col + 5,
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
  // Brass clue plate sized to fit the larger clue digits/signs cleanly in the top-left band.
  for (let pid = 0; pid < p.pens.length; pid++) {
    const pen = p.pens[pid];
    const row = (pen.anchor / size) | 0;
    const col = pen.anchor % size;
    const chars = String(pen.target).length + 1;
    const pw = chars >= 4 ? 0.78 : chars === 3 ? 0.66 : 0.56;
    const wx = col + 0.06 + pw * 0.5 - halfW;
    const wz = (row + 0.19 - size / 2) * zStep;
    r.material('brass', pid + 1);
    r.box(wx, 0.056, wz, pw, 0.024, 0.29 * zStep, edge, 0.008);
    r.box(wx, 0.072, wz, pw - 0.05, 0.016, 0.25 * zStep, fill, 0.006);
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
  staticLayout = layout ?? null;

  updateLanternPos(size, zStep, staticLayout);
  const lx = lanternXZ[0];
  const lz = lanternXZ[1];
  NIGHT_LAMP_AT[0] = lx;
  NIGHT_LAMP_AT[1] = 0.5;
  NIGHT_LAMP_AT[2] = lz;

  r.begin(camera, dark ? LOOK_NIGHT : LOOK_DAY);
  r.still('slate-garden', bake, drawStaticGarden, getGardenKey(dark, size, s.puzzle, layout));

  if (s.puzzle && !s.making) {
    r.still('tags', bake, drawStaticTags, getTagKey(dark, size, s.puzzle));
  }

  if (dark) {
    // Evening lit lantern glowing glass, air halo, and soft warm pool lying across the garden ground.
    r.material('glass', 1);
    r.push();
    r.glow(0.95);
    r.box(lx, 0.445, lz, 0.118, 0.145, 0.118, C.lanternGlow, 0.008);
    r.pop();
    r.halo(lx, 0.445, lz, 1.85, C.lanternHalo);
    r.halo(lx, -0.175, lz, 2.8, C.lanternPoolFlat, true);
  } else {
    // Soft dappled cast leaf shadows across the oak frame and left/top-left corners by day.
    for (let i = 0; i < LEAF_SHADOWS.length; i++) {
      const sh = LEAF_SHADOWS[i];
      r.push();
      r.translate(-halfW + sh[0], 0.046, sh[1] * halfD);
      r.rotateY(sh[4]);
      r.shadow(0, 0, 0, sh[2], sh[3]);
      r.pop();
    }
  }

  // Subtle brass pulse along completed pen tags (no motion under reducedMotion)
  if (s.puzzle && !s.making && !r.reducedMotion) {
    for (let pid = 0; pid < s.puzzle.pens.length; pid++) {
      const pulse = s.penPulse[pid];
      if (pulse <= 0.05) continue;
      const pen = s.puzzle.pens[pid];
      const row = (pen.anchor / size) | 0;
      const col = pen.anchor % size;
      const chars = String(pen.target).length + 1;
      const pw = chars >= 4 ? 0.78 : chars === 3 ? 0.66 : 0.56;
      const wx = col + 0.06 + pw * 0.5 - halfW;
      const wz = (row + 0.19 - size / 2) * zStep;
      r.material('brass', pid + 1);
      r.push();
      r.glow(pulse * 0.45);
      r.box(wx, 0.076, wz, pw - 0.04, 0.014, 0.25 * zStep, P.brassDone, 0.006);
      r.pop();
    }
  }
}
