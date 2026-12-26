import { drawButton, drawUndo, faceOf, inkOf } from '../../gl/ivory';
import type { Color, Renderer } from '../../gl/types';
import { BUTTON_IDS, type ButtonId, type Layout } from './layout';
import { cellFenceCount, type EdgeState, gridTopo, type LoopOrder, MAX_HINTS, starsForHints, type Puzzle } from './rules';
import { formatTime, texts } from './texts';

export const hex = (v: number): Color => [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255, 1];
const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const lum = (c: Color) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
export const contrast = (a: Color, b: Color): number => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
export const fontSize = (wanted: number, pixels = 1): number => Math.max(wanted, 12.2 / pixels);
export const MEADOW_PITCH = 1.02;
export const RAIL_CENTER_Y = 0.1055;
const RAIL_SHIFT_3D = RAIL_CENTER_Y * Math.cos(MEADOW_PITCH);

/**
 * WCAG relative luminance (sRGB -> lin -> 0.2126R + 0.7152G + 0.0722B, ratio = (Lmax+0.05)/(Lmin+0.05)):
 * - Pale chestnut rail top 0xebd0a7 (L=0.656), mid 0xdcb989 (L=0.517).
 * - Day grass: C 0x33581f (L=0.078), A 0x3b6324 (L=0.100), B 0x446e2a (L=0.125)
 *   -> top 4.02:1 to 5.52:1, mid 3.23:1 to 4.44:1; won grass max B 0x507f31 (L=0.171) -> top 3.19:1.
 * - Dusk grass: C 0x244642 (L=0.051), A 0x2b524c (L=0.071), B 0x335d55 (L=0.092), all >3x lighter than hillNight 0x162530 (L=0.017)
 *   -> top 4.97:1 to 6.96:1, mid 4.00:1 to 5.59:1; won grass max B 0x427461 (L=0.145) -> top 3.62:1.
 */
export const P = {
  // Golden-hour outer pasture (darker and softer than the mown grid meadow)
  hillDay: hex(0x2c4c1b), hillFarDay: hex(0x254016), hillSoftDay: hex(0x335620),
  hedgeDayA: hex(0x233f16), hedgeDayB: hex(0x2b4b1b), hedgeDayC: hex(0x345921),
  // Rich sunlit mown grid meadow
  grassDayA: hex(0x3b6324), grassDayB: hex(0x446e2a), grassDayC: hex(0x33581f),
  grassWinDayA: hex(0x4a782d), grassWinDayB: hex(0x507f31), grassWinDayC: hex(0x426e28),
  // Readable blue dusk (outer ground much darker than inner meadow, no pink cast)
  hillNight: hex(0x162530), hillFarNight: hex(0x101c26), hillSoftNight: hex(0x1c2f3b),
  hedgeNightA: hex(0x112028), hedgeNightB: hex(0x152730), hedgeNightC: hex(0x1b3038),
  grassNightA: hex(0x2b524c), grassNightB: hex(0x335d55), grassNightC: hex(0x244642),
  grassWinNightA: hex(0x3a6a59), grassWinNightB: hex(0x427461), grassWinNightC: hex(0x325e50),
  // Soft turf details, brook, tree & golden shadow
  seamDay: hex(0x2b491a), seamNight: hex(0x162b2c),
  tuftDay: hex(0x294a18), tuftNight: hex(0x1c3a37),
  cloverDay: hex(0x4b7d31), cloverNight: hex(0x2d584e),
  daisyDay: hex(0xf5f0dc), butterDay: hex(0xe8c448), flowerNight: hex(0x9fb5c2),
  bankDay: hex(0x3a6427), bankNight: hex(0x1a3533),
  bankWetDay: hex(0x315431), bankWetNight: hex(0x152c31),
  brookDay: hex(0x548798), brookGlintDay: hex(0x7cb0bf),
  brookNight: hex(0x1a3a4e), brookGlintNight: hex(0x2f5a75),
  stoneDay: hex(0x8b8677), stoneNight: hex(0x3b4953),
  trunkDay: hex(0x4a3424), trunkNight: hex(0x241d1b),
  treeLeafDayA: hex(0x2f541d), treeLeafDayB: hex(0x3e6a26), treeLeafDayC: hex(0x568030),
  treeLeafNightA: hex(0x162a28), treeLeafNightB: hex(0x1e3834), treeLeafNightC: hex(0x274740),
  treeShadowDay: [0.16, 0.14, 0.04, 0.34] as Color,
  treeShadowNight: [0.03, 0.06, 0.1, 0.38] as Color,
  // Broad pale-chestnut fence & sturdy posts
  postDark: hex(0x3b2517), postMid: hex(0x6a4930), postCap: hex(0xbd976f),
  pegDark: hex(0x3f2d1e), pegCap: hex(0x8b6c50),
  railShadow: [0.08, 0.06, 0.03, 0.38] as Color,
  railDark: hex(0x5c3c24), railMid: hex(0xdcb989), railLight: hex(0xebd0a7),
  railWave: hex(0xf6cf6f),
  // Pale dry twigs for crosses (clearly weaker than a fence)
  twigDarkDay: hex(0x6d5b44), twigLightDay: hex(0xd2c1a5),
  twigDarkNight: hex(0x414c48), twigLightNight: hex(0x9ea8a4),
  // Enamelled ivory plaques (WCAG >= 4.5:1)
  plaqueDay: hex(0xf7f0df), plaqueRimDay: hex(0x8b7c65),
  plaqueInkDay: hex(0x221c16), plaqueDoneDay: hex(0x6f6556), plaqueErrDay: hex(0xa81e1c),
  plaqueNight: hex(0xdfd4be), plaqueRimNight: hex(0x5e5344),
  plaqueInkNight: hex(0x1f1c18), plaqueDoneNight: hex(0x5f574a), plaqueErrNight: hex(0x9c1b1b),
  plaqueShadow: [0.08, 0.06, 0.03, 0.3] as Color,
  // Lanterns, still fireflies, sheep, highlights, info panel
  lanternGlow: hex(0xffd272), lanternHalo: [1.0, 0.8, 0.36, 0.38] as Color, lanternIron: hex(0x2a2623),
  fireflyCore: hex(0xedf28a), fireflyHalo: [0.9, 0.92, 0.42, 0.42] as Color,
  sheepWool: hex(0xf5f0e5), sheepShade: hex(0xd6ccb8), sheepFace: hex(0x3a3129), sheepEye: hex(0xefe8da),
  hintGood: hex(0x2fb36c), hintErr: hex(0xd1382e),
  cursorGold: hex(0xf2be42), cursorEdgeDark: hex(0x2a1f14),
  panelDay: hex(0xf8f1e0), panelEdgeDay: hex(0x8c6d3b), panelInkDay: hex(0x241c13), panelSubDay: hex(0x5c4a32),
  panelNight: hex(0xefe3c8), panelEdgeNight: hex(0x7c5e31), panelInkNight: hex(0x241c13), panelSubNight: hex(0x55432d),
  starFull: hex(0xdc9b25), starEmpty: hex(0xc2b59a), starRim: hex(0x6d5220),
};

export interface SheepSpot {
  r: number;
  c: number;
  phase: number;
  facing: number;
}

export interface DrawState {
  puzzle: Puzzle | null;
  size: number;
  edges: readonly EdgeState[];
  edgeDrop: Float32Array;
  inside: Uint8Array;
  loopOrder: LoopOrder;
  sheep: readonly SheepSpot[];
  puzzleIndex: number;
  puzzlesTotal: number;
  hintsLeft: number;
  starsSum: number;
  elapsedMs: number;
  cursor: number;
  btnFocus: ButtonId | null;
  pressed: ButtonId | null;
  hintEdge: number;
  hintIsError: boolean;
  canUndo: boolean;
  won: boolean;
  winT: number;
  waveT: number;
  time: number;
  making: boolean;
}

const optR8 = { radius: 8 };
const optR6 = { radius: 6 };
const optR3 = { radius: 3 };
const optR2 = { radius: 2 };
const optR8S = { radius: 8, stroke: 1.8 };
const optR6S = { radius: 6, stroke: 2 };
const optR6S3 = { radius: 6, stroke: 2.8 };
const optR10S4 = { radius: 10, stroke: 3.8 };
const optR10S2 = { radius: 10, stroke: 2.0 };
const optR3S = { radius: 3, stroke: 1.4 };
const optS2 = { stroke: 2 };
const optHalo = { halo: true as const };
const optNum = { align: 'center' as const, baseline: 'middle' as const, weight: 'title' as const };
const optLbl = { align: 'center' as const, baseline: 'middle' as const, weight: 'label' as const };
const optLeft = { align: 'left' as const, baseline: 'middle' as const, weight: 'label' as const };
const optRight = { align: 'right' as const, baseline: 'middle' as const, weight: 'label' as const };
const NUMS = ['0', '1', '2', '3'] as const;
const GRASS_DAY = [P.grassDayA, P.grassDayB, P.grassDayC] as const;
const GRASS_WIN_DAY = [P.grassWinDayA, P.grassWinDayB, P.grassWinDayC] as const;
const GRASS_NIGHT = [P.grassNightA, P.grassNightB, P.grassNightC] as const;
const GRASS_WIN_NIGHT = [P.grassWinNightA, P.grassWinNightB, P.grassWinNightC] as const;
const HEDGE_DAY = [P.hedgeDayA, P.hedgeDayB, P.hedgeDayC] as const;
const HEDGE_NIGHT = [P.hedgeNightA, P.hedgeNightB, P.hedgeNightC] as const;
const starPoly = [0, 0, 0, 0, 0, 0, 0, 0];
const postOnBuf = new Uint8Array(64);
const edgeLoopBuf = new Int16Array(128);

const FIREFLY_OFFSETS: readonly (readonly [number, number])[] = [
  [-0.08, 0.14], [-0.14, 0.56], [-0.06, 0.88], [0.18, -0.07],
  [0.52, -0.09], [0.84, -0.06], [1.08, 0.18], [1.14, 0.52],
  [1.07, 0.84], [0.82, 1.07], [0.42, 1.08], [0.12, 1.06],
];

const hash = (a: number, b: number) => {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

let hudPuzzleLabel = '';
let hudPuzzleIdx = -1;
let hudPuzzleTotal = -1;
let hudPuzzleText = '';
let hudTimeSec = -1;
let hudTimeText = '';
let hudHintLabel = '';
let hudHintsLeft = -1;
let hudHintText = '';

function puzzleText(s: DrawState): string {
  const lbl = texts.puzzleLabel;
  if (lbl !== hudPuzzleLabel || s.puzzleIndex !== hudPuzzleIdx || s.puzzlesTotal !== hudPuzzleTotal) {
    hudPuzzleLabel = lbl;
    hudPuzzleIdx = s.puzzleIndex;
    hudPuzzleTotal = s.puzzlesTotal;
    hudPuzzleText = `${lbl} ${s.puzzleIndex + 1}/${s.puzzlesTotal}`;
  }
  return hudPuzzleText;
}

function timeText(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000));
  if (sec !== hudTimeSec) {
    hudTimeSec = sec;
    hudTimeText = formatTime(sec * 1000);
  }
  return hudTimeText;
}

function hintText(left: number): string {
  const lbl = texts.buttons.hint;
  if (lbl !== hudHintLabel || left !== hudHintsLeft) {
    hudHintLabel = lbl;
    hudHintsLeft = left;
    hudHintText = `${lbl} (${left})`;
  }
  return hudHintText;
}

export function canPlaceLanterns(layout: Layout | undefined, size: number): boolean {
  if (!layout || !layout.wide) return false;
  const u = layout.board.width / size;
  const b = layout.board;
  const lx = 0.5 * u;
  const lz = 0.48 * u;
  const rad = 0.28 * u;
  const tr = layout.tray;
  for (let si = 0; si < 2; si++) {
    const cx = si === 0 ? b.x - lx : b.x + b.width + lx;
    if (cx - rad < 8 || cx + rad > layout.width - 8) return false;
    for (let sj = 0; sj < 2; sj++) {
      const cy = sj === 0 ? b.y - lz : b.y + b.height + lz;
      if (cy - rad < 8 || cy + rad > layout.height - 8) return false;
      for (let j = 0; j < BUTTON_IDS.length; j++) {
        const btn = layout.buttons[BUTTON_IDS[j]];
        if (cx + rad >= btn.x && cx - rad <= btn.x + btn.width && cy + rad >= btn.y && cy - rad <= btn.y + btn.height) {
          return false;
        }
      }
      if (cx + rad >= tr.x && cx - rad <= tr.x + tr.width && cy + rad >= tr.y && cy - rad <= tr.y + tr.height) {
        return false;
      }
    }
  }
  return true;
}

function bounceProgress(t: number): number {
  if (t >= 1) return 1;
  if (t <= 0) return 0;
  return 1 - Math.exp(-5.5 * t) * Math.cos(t * Math.PI * 2.1);
}

function drawStar(r: Renderer, cx: number, cy: number, rad: number, filled: boolean) {
  const col = filled ? P.starFull : P.starEmpty;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 - Math.PI / 2;
    starPoly[i * 2] = cx + Math.cos(a) * rad;
    starPoly[i * 2 + 1] = cy + Math.sin(a) * rad;
  }
  r.poly(starPoly, col);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 - Math.PI / 4;
    starPoly[i * 2] = cx + Math.cos(a) * rad * 0.85;
    starPoly[i * 2 + 1] = cy + Math.sin(a) * rad * 0.85;
  }
  r.poly(starPoly, col);
  r.circle(cx, cy, rad * 0.28, P.starRim);
}

function drawSheep2D(r: Renderer, cx: number, cy: number, u: number, facing: number, nod: number) {
  // Total horizontal span ~0.62 * u (>= 27 CSS px even on 7x7 at 360 px width).
  const sc = u * 0.23;
  const legW = Math.max(2.2, sc * 0.22);
  // Soft contact shadow on grass
  r.circle(cx - sc * 0.25, cy + sc * 0.56, sc * 0.62, P.railShadow);
  r.circle(cx + sc * 0.28, cy + sc * 0.56, sc * 0.56, P.railShadow);
  // Four legs & hooves
  r.line(cx - sc * 0.56, cy + sc * 0.14, cx - sc * 0.62, cy + sc * 0.72, legW, P.sheepFace);
  r.line(cx - sc * 0.24, cy + sc * 0.18, cx - sc * 0.22, cy + sc * 0.75, legW, P.sheepFace);
  r.line(cx + sc * 0.22, cy + sc * 0.18, cx + sc * 0.24, cy + sc * 0.75, legW, P.sheepFace);
  r.line(cx + sc * 0.52, cy + sc * 0.14, cx + sc * 0.58, cy + sc * 0.72, legW, P.sheepFace);
  // Fluffy wool body (shaded underside, cream puffs, puffy tail)
  r.circle(cx - facing * sc * 0.86, cy - sc * 0.04, sc * 0.26, P.sheepWool);
  r.circle(cx - sc * 0.34, cy + sc * 0.04, sc * 0.58, P.sheepShade);
  r.circle(cx + sc * 0.2, cy + sc * 0.02, sc * 0.56, P.sheepShade);
  r.circle(cx - sc * 0.3, cy - sc * 0.14, sc * 0.56, P.sheepWool);
  r.circle(cx + sc * 0.24, cy - sc * 0.16, sc * 0.54, P.sheepWool);
  r.circle(cx - sc * 0.02, cy - sc * 0.36, sc * 0.46, P.sheepWool);
  // Grazing head, drooping ears & eye dot
  const hx = cx + facing * sc * 0.96;
  const hy = cy - sc * 0.1 + nod * sc * 0.34;
  r.circle(hx - facing * sc * 0.28, hy - sc * 0.22, sc * 0.15, P.sheepFace);
  r.circle(hx - facing * sc * 0.1, hy - sc * 0.32, sc * 0.14, P.sheepFace);
  r.circle(hx, hy, sc * 0.36, P.sheepFace);
  r.circle(hx + facing * sc * 0.1, hy + sc * 0.08, sc * 0.24, P.sheepFace);
  r.circle(hx + facing * sc * 0.12, hy - sc * 0.06, Math.max(1.1, sc * 0.08), P.sheepEye);
}

function drawClumpGroup(r: Renderer, bx: number, by: number, rad: number, dark: boolean, idx: number) {
  const pal = dark ? HEDGE_NIGHT : HEDGE_DAY;
  r.circle(bx + 2, by + 3, rad * 1.05, P.railShadow);
  r.circle(bx, by, rad, pal[idx % 3]);
  r.circle(bx - rad * 0.38, by + rad * 0.1, rad * 0.72, pal[(idx + 1) % 3]);
  r.circle(bx + rad * 0.36, by - rad * 0.18, rad * 0.62, pal[(idx + 2) % 3]);
}

function drawTuftAndFlower(r: Renderer, fx: number, fy: number, u: number, dark: boolean, seed: number) {
  const tuftCol = dark ? P.tuftNight : P.tuftDay;
  const h = Math.max(3.5, u * 0.09);
  const w = Math.max(1.1, u * 0.025);
  r.line(fx, fy, fx - h * 0.45, fy - h, w, tuftCol);
  r.line(fx, fy, fx + h * 0.08, fy - h * 1.15, w, tuftCol);
  r.line(fx, fy, fx + h * 0.55, fy - h * 0.9, w, tuftCol);
  if (seed > 0.7) {
    const fl = dark ? P.flowerNight : (seed > 0.85 ? P.daisyDay : P.butterDay);
    const fr = Math.max(1.5, u * 0.032);
    r.circle(fx + h * 0.65, fy - h * 0.42, fr, fl);
    r.circle(fx - h * 0.52, fy - h * 0.25, fr * 0.8, fl);
  } else if (seed > 0.42) {
    const cl = dark ? P.cloverNight : P.cloverDay;
    const cr = Math.max(1.4, u * 0.028);
    r.circle(fx + h * 0.55, fy - h * 0.12, cr, cl);
    r.circle(fx + h * 0.75, fy - h * 0.3, cr, cl);
    r.circle(fx + h * 0.35, fy - h * 0.32, cr, cl);
  }
}

export function drawMeadow2D(r: Renderer, layout: Layout, s: DrawState) {
  const dark = r.theme.dark;
  const { board: b, width: W, height: H } = layout;
  const size = s.size;
  const u = b.width / size;
  // Smooth darker meadow extending edge to edge (no stone frame).
  r.clear(dark ? P.hillFarNight : P.hillFarDay);
  r.circle(b.x + b.width * 0.15, b.y + b.height * 0.3, b.width * 0.95, dark ? P.hillNight : P.hillDay);
  r.circle(b.x + b.width * 0.88, b.y + b.height * 0.62, b.width * 0.9, dark ? P.hillSoftNight : P.hillSoftDay);
  r.circle(b.x + b.width * 0.5, b.y + b.height * 0.5, b.width * 0.76, dark ? P.hillNight : P.hillDay);
  r.rect(0, b.y + b.height * 0.22, W, H, dark ? P.hillNight : P.hillDay);

  // Soft winding brook with grassy banks and round stones when there is room on the right.
  if (layout.wide && W - (b.x + b.width) >= u * 1.4) {
    const bankCol = dark ? P.bankNight : P.bankDay;
    const wetCol = dark ? P.bankWetNight : P.bankWetDay;
    const waterCol = dark ? P.brookNight : P.brookDay;
    const glintCol = dark ? P.brookGlintNight : P.brookGlintDay;
    const stoneCol = dark ? P.stoneNight : P.stoneDay;
    const bxR = b.x + b.width;
    const sx0 = bxR + Math.min(u * 1.5, (W - bxR) * 0.56);
    const bw = Math.max(18, u * 0.42);
    const segs = 20;
    const y0 = -36;
    const ySpan = H + 72;
    const brookX = (f: number) => sx0 + Math.sin(f * Math.PI * 1.8) * u * 0.24;
    for (let i = 0; i < segs; i++) {
      const f0 = i / segs;
      const f1 = (i + 1) / segs;
      r.line(brookX(f0), y0 + f0 * ySpan, brookX(f1), y0 + f1 * ySpan, bw + 20, bankCol);
    }
    for (let i = 0; i < segs; i++) {
      const f0 = i / segs;
      const f1 = (i + 1) / segs;
      r.line(brookX(f0), y0 + f0 * ySpan, brookX(f1), y0 + f1 * ySpan, bw + 8, wetCol);
    }
    for (let i = 0; i < segs; i++) {
      const f0 = i / segs;
      const f1 = (i + 1) / segs;
      r.line(brookX(f0), y0 + f0 * ySpan, brookX(f1), y0 + f1 * ySpan, bw, waterCol);
    }
    for (let i = 0; i < 4; i++) {
      const f0 = 0.14 + i * 0.22;
      const f1 = f0 + 0.09;
      r.line(brookX(f0), y0 + f0 * ySpan, brookX(f1), y0 + f1 * ySpan, 2.2, glintCol);
    }
    for (let i = 0; i < 5; i++) {
      const f = 0.16 + i * 0.17;
      const side = i % 2 === 0 ? -1 : 1;
      r.circle(brookX(f) + side * (bw * 0.62 + 3), y0 + f * ySpan, 3.6 + (i % 2) * 1.2, stoneCol);
    }
  }

  // Soft low irregular hedge & tall grass clusters loosely outside the grid (never like a fence).
  const count = size + 1;
  for (let k = 0; k < count; k++) {
    const f = (k + 0.35) / count;
    const j1 = hash(k, 1.7);
    const j2 = hash(k, 4.3);
    const rad = Math.max(10, u * (0.2 + j1 * 0.13));
    if (j1 > 0.22) drawClumpGroup(r, b.x + f * b.width, b.y - u * (0.34 + j2 * 0.24), rad, dark, k);
    if (j2 > 0.26) drawClumpGroup(r, b.x + f * b.width, b.y + b.height + u * (0.38 + j1 * 0.22), rad * 0.95, dark, k + 1);
    if (j1 > 0.34) drawClumpGroup(r, b.x - u * (0.4 + j2 * 0.25), b.y + f * b.height, rad * 0.92, dark, k + 2);
  }

  // Tree outside the top-left corner and its long golden shadow falling diagonally across the grass.
  const tx = b.x - (layout.wide ? u * 0.72 : 16);
  const ty = b.y - (layout.wide ? u * 0.3 : 10);
  const tRad = layout.wide ? u * 0.58 : 26;
  const shCol = dark ? P.treeShadowNight : P.treeShadowDay;
  r.line(tx + 4, ty + 8, b.x + u * 1.15, b.y + u * 0.58, tRad * 1.15, shCol);
  r.circle(b.x + u * 1.18, b.y + u * 0.62, tRad * 0.62, shCol);

  // Soft mown meadow pasture base (blends into outer meadow with no hard border).
  r.rect(b.x - 5, b.y - 5, b.width + 10, b.height + 10, dark ? P.seamNight : P.seamDay, optR8);

  const pal = dark ? GRASS_NIGHT : GRASS_DAY;
  const winPal = dark ? GRASS_WIN_NIGHT : GRASS_WIN_DAY;
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const idx = row * size + col;
      const x = b.x + col * u;
      const y = b.y + row * u;
      const isIn = s.won && s.inside[idx] === 1;
      const basePal = isIn ? winPal : pal;
      const cA = basePal[(row + col) % 2 === 0 ? 0 : 1];
      const cB = basePal[(row + col) % 2 === 0 ? 1 : 2];
      // Alternating mown stripes along columns and across rows.
      r.rect(x + 0.5, y + 0.5, u - 1, u - 1, cA, optR2);
      if ((row + col) % 2 === 0) {
        r.rect(x + u * 0.5, y + 0.5, u * 0.5 - 0.5, u - 1, cB, optR2);
      } else {
        r.rect(x + 0.5, y + u * 0.5, u - 1, u * 0.5 - 0.5, cB, optR2);
      }
      // Quiet tufts, clover & wildflowers tucked in cell corners, away from clue plaques.
      const h1 = hash(col + 19, row + 11);
      if (h1 > 0.36) {
        const corner = Math.floor(hash(row * 3, col * 5) * 4);
        const fx = x + ((corner & 1) === 0 ? u * 0.14 : u * 0.84);
        const fy = y + (corner < 2 ? u * 0.2 : u * 0.88);
        drawTuftAndFlower(r, fx, fy, u, dark, h1);
      }
    }
  }

  // Draw tree crown over the outer edge so it sits nicely above its ground shadow.
  r.line(tx, ty + tRad * 0.4, tx, ty + tRad * 1.15, Math.max(5, tRad * 0.22), dark ? P.trunkNight : P.trunkDay);
  r.circle(tx, ty, tRad, dark ? P.treeLeafNightA : P.treeLeafDayA);
  r.circle(tx - tRad * 0.28, ty - tRad * 0.24, tRad * 0.72, dark ? P.treeLeafNightB : P.treeLeafDayB);
  r.circle(tx + tRad * 0.24, ty - tRad * 0.22, tRad * 0.54, dark ? P.treeLeafNightC : P.treeLeafDayC);

  // Evening corner lantern light pools (only when all four fit cleanly inside) & still fireflies outside the grid.
  if (dark) {
    if (canPlaceLanterns(layout, size)) {
      const lx = 0.5 * u;
      const lz = 0.48 * u;
      for (const cx of [b.x - lx, b.x + b.width + lx]) {
        for (const cy of [b.y - lz, b.y + b.height + lz]) {
          r.circle(cx, cy, u * 0.52, P.lanternHalo, optHalo);
          r.circle(cx, cy, 4.4, P.lanternIron);
          r.circle(cx, cy, 2.8, P.lanternGlow);
        }
      }
    }
    for (let k = 0; k < FIREFLY_OFFSETS.length; k++) {
      const ff = FIREFLY_OFFSETS[k];
      const fx = b.x + ff[0] * b.width;
      const fy = b.y + ff[1] * b.height;
      r.circle(fx, fy, Math.max(6, u * 0.14), P.fireflyHalo, optHalo);
      r.circle(fx, fy, Math.max(1.6, u * 0.036), P.fireflyCore);
    }
  }
}

function drawFenceRail2D(r: Renderer, x0: number, y0: number, x1: number, y1: number, horiz: boolean, drop: number, waveGlow: number, u: number) {
  const b1 = bounceProgress(Math.min(1, drop * 1.35));
  const b2 = bounceProgress(Math.max(0, Math.min(1, (drop - 0.12) * 1.35)));
  // Two broad parallel pale-chestnut rails in BOTH directions (total visible width >= 10.8 CSS px at 360 px).
  const off = Math.max(3.2, u * 0.064);
  const wDark = Math.max(4.4, u * 0.088);
  const wTop = Math.max(3.0, u * 0.06);
  const lift1 = (1 - b1) * 7;
  const lift2 = (1 - b2) * 9;
  const topA = waveGlow > 0.1 ? P.railWave : P.railLight;
  const topB = waveGlow > 0.1 ? P.railWave : P.railMid;
  // Soft shadow on the grass
  r.line(x0 + 1.8, y0 + 2.8, x1 + 1.8, y1 + 2.8, off * 2 + wDark + 3.5, P.railShadow);
  if (horiz) {
    r.line(x0, y0 - off - lift1, x1, y1 - off - lift1, wDark, P.railDark);
    r.line(x0, y0 - off - 0.65 - lift1, x1, y1 - off - 0.65 - lift1, wTop, topA);
    if (drop > 0.12) {
      r.line(x0, y0 + off - lift2, x1, y1 + off - lift2, wDark, P.railDark);
      r.line(x0, y0 + off - 0.65 - lift2, x1, y1 + off - 0.65 - lift2, wTop, topB);
    }
  } else {
    r.line(x0 - off, y0 - lift1 * 0.35, x1 - off, y1 - lift1 * 0.35, wDark, P.railDark);
    r.line(x0 - off - 0.55, y0 - lift1 * 0.35, x1 - off - 0.55, y1 - lift1 * 0.35, wTop, topA);
    if (drop > 0.12) {
      r.line(x0 + off, y0 - lift2 * 0.35, x1 + off, y1 - lift2 * 0.35, wDark, P.railDark);
      r.line(x0 + off - 0.55, y0 - lift2 * 0.35, x1 + off - 0.55, y1 - lift2 * 0.35, wTop, topB);
    }
  }
}

function drawTwigCross2D(r: Renderer, mx: number, my: number, u: number, dark: boolean) {
  // Two short pale dry twigs: readable at 360 px, clearly weaker than a twin-rail fence.
  const d = Math.max(5.5, u * 0.125);
  const tDark = dark ? P.twigDarkNight : P.twigDarkDay;
  const tLight = dark ? P.twigLightNight : P.twigLightDay;
  r.line(mx - d, my - d + 1.4, mx + d, my + d + 1.4, 3.0, P.railShadow);
  r.line(mx - d, my + d + 1.4, mx + d, my - d + 1.4, 3.0, P.railShadow);
  r.line(mx - d, my - d, mx + d, my + d, 2.8, tDark);
  r.line(mx - d, my - d, mx + d, my + d, 1.5, tLight);
  r.line(mx - d, my + d, mx + d, my - d, 2.8, tDark);
  r.line(mx - d, my + d, mx + d, my - d, 1.5, tLight);
}

function drawPlaque(r: Renderer, cx: number, cy: number, u: number, clue: number, onCount: number, dark: boolean, px: number, is3D: boolean) {
  const sz = Math.max(12.2 / px, u * 0.44);
  const pw = u * 0.56;
  const ph = u * 0.56;
  const x = cx - pw / 2;
  const y = cy - ph / 2;
  const tooMany = onCount > clue;
  const done = onCount === clue;
  const fill = dark ? P.plaqueNight : P.plaqueDay;
  const rim = tooMany
    ? (dark ? P.plaqueErrNight : P.plaqueErrDay)
    : (dark ? P.plaqueRimNight : P.plaqueRimDay);
  const ink = tooMany
    ? (dark ? P.plaqueErrNight : P.plaqueErrDay)
    : done
      ? (dark ? P.plaqueDoneNight : P.plaqueDoneDay)
      : (dark ? P.plaqueInkNight : P.plaqueInkDay);

  if (!is3D) {
    r.rect(x + 1, y + 2, pw, ph, P.plaqueShadow, optR6);
    r.rect(x, y, pw, ph, fill, optR6);
    r.rect(x, y, pw, ph, rim, tooMany ? optR6S3 : optR6S);
  } else if (tooMany) {
    r.rect(x, y, pw, ph, rim, optR6S3);
  } else if (done) {
    r.rect(x + 2, y + 2, pw - 4, ph - 4, rim, optR3S);
  }
  r.text(NUMS[clue] ?? String(clue), cx, cy + (tooMany ? -1 : 0.5), sz, ink, optNum);
  if (tooMany) {
    const bx0 = cx - pw * 0.28;
    const bx1 = cx + pw * 0.28;
    const by = y + ph - 5;
    r.line(bx0, by, bx1, by, 2.2, rim);
    r.circle(x + pw - 5.5, y + 5.5, 2.4, rim);
  }
}

function drawButtonIcon(r: Renderer, id: ButtonId, cx: number, cy: number, size: number, ink: Color) {
  const half = size * 0.46;
  if (id === 'reset') {
    r.circle(cx, cy, half * 0.72, ink, optS2);
    r.line(cx + half * 0.4, cy - half * 0.52, cx + half * 0.85, cy - half * 0.12, 2, ink);
  } else {
    r.circle(cx, cy - half * 0.16, half * 0.56, ink, optS2);
    r.line(cx - half * 0.28, cy + half * 0.68, cx + half * 0.28, cy + half * 0.68, 2, ink);
    r.line(cx, cy - half * 1.05, cx, cy - half * 0.82, 1.8, ink);
  }
}

function drawPanels(r: Renderer, layout: Layout, s: DrawState, px: number) {
  const dark = r.theme.dark;
  const fill = dark ? P.panelNight : P.panelDay;
  const edge = dark ? P.panelEdgeNight : P.panelEdgeDay;
  const ink = dark ? P.panelInkNight : P.panelInkDay;
  const sub = dark ? P.panelSubNight : P.panelSubDay;
  const sz = fontSize(12.2, px);
  const tr = layout.tray;
  r.rect(tr.x, tr.y, tr.width, tr.height, fill, optR8);
  r.rect(tr.x, tr.y, tr.width, tr.height, edge, optR8S);

  const starEarned = starsForHints(MAX_HINTS - s.hintsLeft);
  const pTxt = puzzleText(s);
  const tTxt = timeText(s.elapsedMs);
  if (!layout.wide || tr.height < 60) {
    const cy = tr.y + tr.height / 2;
    r.text(pTxt, tr.x + 10, cy, sz, sub, optLeft);
    const midX = tr.x + tr.width * 0.5;
    for (let k = 0; k < 3; k++) drawStar(r, midX + (k - 1) * 16, cy, 5.5, k < starEarned);
    r.text(tTxt, tr.x + tr.width - 10, cy, sz, ink, optRight);
  } else {
    const cx = tr.x + tr.width / 2;
    r.text(pTxt, cx, tr.y + 22, sz, sub, optLbl);
    const sy = tr.y + tr.height * 0.52;
    for (let k = 0; k < 3; k++) drawStar(r, cx + (k - 1) * 20, sy, 6.5, k < starEarned);
    r.text(tTxt, cx, tr.y + tr.height - 20, fontSize(14, px), ink, optLbl);
  }

  const readyLook = faceOf(r.theme, 'ready');
  for (let i = 0; i < BUTTON_IDS.length; i++) {
    const id = BUTTON_IDS[i];
    const btn = layout.buttons[id];
    const focused = s.btnFocus === id;
    const held = s.pressed === id;
    if (id === 'undo') {
      drawUndo(r, btn, s.canUndo ? 'ready' : 'flat', held, focused, fontSize(12.2, px), 10, texts.buttons.undo);
      continue;
    }
    const look = focused ? 'strong' : 'ready';
    const midY = drawButton(r, btn, look, held, focused, 10);
    const btnInk = focused ? inkOf(r.theme, 'strong') : readyLook.ink;
    const word = id === 'hint' ? hintText(s.hintsLeft) : texts.buttons.reset;
    const bsz = fontSize(btn.width < 108 ? 12.2 : 13, px);
    const iconSize = btn.width < 108 ? 9 : 11;
    const iconGap = btn.width < 108 ? 3 : 5;
    const tw = r.measureText(word, bsz, optLbl);
    const startX = btn.x + Math.max(4, (btn.width - (iconSize + iconGap + tw)) / 2);
    drawButtonIcon(r, id, startX + iconSize / 2, midY, iconSize, btnInk);
    r.text(word, startX + iconSize + iconGap, midY, bsz, btnInk, optLeft);
  }
}

export function drawOverlay(r: Renderer, layout: Layout, s: DrawState, is3D: boolean) {
  const dark = r.theme.dark;
  const { board: b } = layout;
  const size = s.size;
  const topo = gridTopo(size);
  const u = b.width / size;
  const px = r.pixels ?? 1;

  if (!is3D) {
    postOnBuf.fill(0, 0, topo.numPosts);
    const wavePos = s.won && !r.reducedMotion && s.waveT < 1 ? s.waveT * s.loopOrder.edges.length : -10;
    if (wavePos >= 0) {
      edgeLoopBuf.fill(-1, 0, topo.numEdges);
      for (let i = 0; i < s.loopOrder.edges.length; i++) edgeLoopBuf[s.loopOrder.edges[i]] = i;
    }
    // Draw fences and twigs before posts so sturdy posts cleanly join every closed corner.
    for (let e = 0; e < topo.numEdges; e++) {
      const st = s.edges[e];
      if (st === 0) continue;
      const info = topo.edgeInfo[e];
      const x0 = b.x + info.c * u;
      const y0 = b.y + info.r * u;
      const x1 = info.horiz ? x0 + u : x0;
      const y1 = info.horiz ? y0 : y0 + u;
      if (st === 1) {
        const [p0, p1] = topo.edgePosts[e];
        postOnBuf[p0] = 1;
        postOnBuf[p1] = 1;
        let waveGlow = 0;
        if (wavePos >= 0) {
          const idx = edgeLoopBuf[e];
          if (idx >= 0) waveGlow = Math.max(0, 1 - Math.abs(idx - wavePos) / 2.2);
        }
        drawFenceRail2D(r, x0, y0, x1, y1, info.horiz, r.reducedMotion ? 1 : s.edgeDrop[e], waveGlow, u);
      } else {
        drawTwigCross2D(r, (x0 + x1) / 2, (y0 + y1) / 2, u, dark);
      }
    }
    // Quiet pegs where no fence touches; sturdy square chestnut posts at built rails and corners.
    const postSide = Math.max(10.5, u * 0.22);
    const postHalf = postSide / 2;
    const pegR = Math.max(2.6, u * 0.056);
    for (let row = 0; row <= size; row++) {
      for (let col = 0; col <= size; col++) {
        const vx = b.x + col * u;
        const vy = b.y + row * u;
        const pi = row * (size + 1) + col;
        if (postOnBuf[pi] === 1) {
          r.rect(vx - postHalf + 1.5, vy - postHalf + 2.2, postSide, postSide, P.railShadow, optR3);
          r.rect(vx - postHalf, vy - postHalf, postSide, postSide, P.postDark, optR3);
          r.rect(vx - postHalf + 1.4, vy - postHalf + 1.1, postSide - 2.8, postSide - 2.8, P.postMid, optR2);
          r.rect(vx - postHalf + 2.6, vy - postHalf + 2.0, postSide - 5.2, postSide - 5.2, P.postCap, optR2);
        } else {
          r.circle(vx + 0.8, vy + 1.2, pegR * 1.12, P.railShadow);
          r.circle(vx, vy, pegR, P.pegDark);
          r.circle(vx - 0.3, vy - 0.4, pegR * 0.62, P.pegCap);
        }
      }
    }
    // Dusk lanterns on every 4th post of the closed loop.
    if (s.won && dark) {
      const posts = s.loopOrder.posts;
      for (let i = 0; i < posts.length; i += 4) {
        const p = posts[i];
        const pr2 = (p / (size + 1)) | 0;
        const pc2 = p % (size + 1);
        const lx = b.x + pc2 * u;
        const ly = b.y + pr2 * u;
        r.circle(lx, ly, u * 0.28, P.lanternHalo, optHalo);
        r.circle(lx, ly, Math.max(3.2, u * 0.075), P.lanternGlow);
      }
    }
    // Three sheep grazing strictly inside empty squares of the closed meadow.
    if (s.won) {
      for (let i = 0; i < s.sheep.length; i++) {
        const sh = s.sheep[i];
        const nod = r.reducedMotion ? 0.5 : 0.45 + 0.45 * Math.sin(s.time * 2.1 + sh.phase);
        drawSheep2D(r, b.x + (sh.c + 0.5) * u, b.y + (sh.r + 0.5) * u, u, sh.facing, nod);
      }
    }
  }

  // Enamelled ivory clue plaques (numbers always drawn crisp in 2D over both views).
  if (s.puzzle && !s.making) {
    for (let c = 0; c < topo.numCells; c++) {
      const clue = s.puzzle.clues[c];
      if (clue < 0) continue;
      const row = (c / size) | 0;
      const col = c % size;
      const onCount = cellFenceCount(topo, s.edges, c);
      drawPlaque(r, b.x + (col + 0.5) * u, b.y + (row + 0.5) * u, u, clue, onCount, dark, px, is3D);
    }
  }

  const yOff = is3D ? -RAIL_SHIFT_3D * u : 0;

  // Hint frame (green for forced edge, red for error edge).
  if (s.hintEdge >= 0 && !s.making) {
    const info = topo.edgeInfo[s.hintEdge];
    const col = s.hintIsError ? P.hintErr : P.hintGood;
    const thick = Math.max(16, u * 0.34);
    const strokePad = 1.5;
    const hx = info.horiz ? b.x + info.c * u : b.x + info.c * u - thick / 2;
    let hy = (info.horiz ? b.y + info.r * u - thick / 2 : b.y + info.r * u) + yOff;
    const hw = info.horiz ? u : thick;
    let hh = info.horiz ? thick : u;
    if (hy < strokePad) {
      hh = Math.max(12, hh - (strokePad - hy));
      hy = strokePad;
    }
    if (hy + hh > layout.height - strokePad) {
      hh = Math.max(12, layout.height - strokePad - hy);
    }
    r.rect(hx, hy, hw, hh, col, optR6S3);
  }

  // Keyboard cursor: thin rounded outline around the edge only (empty inside, keys only).
  if (s.cursor >= 0 && !s.btnFocus && !s.making) {
    const info = topo.edgeInfo[s.cursor];
    const thick = Math.max(18, u * 0.36);
    const pad = 2;
    const strokePad = 2;
    const cx = info.horiz ? b.x + info.c * u - pad : b.x + info.c * u - thick / 2;
    let cy = (info.horiz ? b.y + info.r * u - thick / 2 : b.y + info.r * u - pad) + yOff;
    const cw = info.horiz ? u + pad * 2 : thick;
    let ch = info.horiz ? thick : u + pad * 2;
    if (cy < strokePad) {
      ch = Math.max(12, ch - (strokePad - cy));
      cy = strokePad;
    }
    if (cy + ch > layout.height - strokePad) {
      ch = Math.max(12, layout.height - strokePad - cy);
    }
    r.rect(cx, cy, cw, ch, P.cursorEdgeDark, optR10S4);
    r.rect(cx, cy, cw, ch, P.cursorGold, optR10S2);
  }

  drawPanels(r, layout, s, px);
}
