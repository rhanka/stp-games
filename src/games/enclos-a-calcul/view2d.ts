import { drawButton, drawUndo, faceOf, inkOf } from '../../gl/ivory';
import type { Color, Renderer } from '../../gl/types';
import { type Layout, TOOL_IDS, type ToolId } from './layout';
import { type Fault, type Hint, isPenSatisfied, MAX_HINTS, OP_SYMBOL, type Puzzle, starsForHints } from './rules';
import { formatTime, texts } from './texts';

export const hex = (v: number): Color => [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255, 1];
const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const lum = (c: Color) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
export const contrast = (a: Color, b: Color): number => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
export const fontSize = (wanted: number, pixels = 1): number => Math.max(wanted, 12.2 / pixels);
export const SLATE_PITCH = 1.04;

const hash2 = (a: number, b: number): number => {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

/**
 * Palette tuned for teenagers & adults: a blue-grey slate table in a dry-stone garden.
 * Dry-stone walls (>= 4.3:1 on day slate, >= 5.3:1 on evening slate, far above 3:1).
 * Engraved ivory digits (>= 9.8:1 day, >= 10.5:1 evening).
 * Brushed brass clue tags with dark engraved ink (>= 8.9:1 day, >= 7.5:1 evening).
 */
export const P = {
  // Continuous garden grass & gravel tones (no hard vertical bands)
  gardenDayA: hex(0x4a5941),
  gardenDayB: hex(0x546348),
  gravelDayOuter: hex(0x5c604e),
  gravelDayMid: hex(0x6b6857),
  gravelDayInner: hex(0x7a7462),
  pebbleDayA: hex(0x8a8370),
  pebbleDayB: hex(0x6e695b),
  leafDayA: hex(0x8f6b3e),
  leafDayB: hex(0x7d5836),
  leafDayC: hex(0x6b683b),
  tuftDayA: hex(0x3f5236),
  tuftDayB: hex(0x596d49),
  leafShadowDay: [0.03, 0.05, 0.04, 0.12] as Color,

  gardenNightA: hex(0x16222b),
  gardenNightB: hex(0x1c2a33),
  gravelNightOuter: hex(0x1c2932),
  gravelNightMid: hex(0x23303b),
  gravelNightInner: hex(0x2a3843),
  pebbleNightA: hex(0x33414e),
  pebbleNightB: hex(0x25323d),
  leafNightA: hex(0x322d28),
  leafNightB: hex(0x263134),
  leafNightC: hex(0x3a3228),
  tuftNightA: hex(0x19282f),
  tuftNightB: hex(0x22363c),

  // Slate table rim & inlaid oak lip
  frameDay: hex(0x5a4632),
  frameNight: hex(0x362a20),
  slateEdgeDay: hex(0x1b2530),
  slateEdgeNight: hex(0x111822),
  // Slate cells (two subtle alternating tones + fine cleavage veins & chamfer highlights)
  slateDayA: hex(0x26323e),
  slateDayB: hex(0x2d3a47),
  slateNightA: hex(0x1b2430),
  slateNightB: hex(0x222c3a),
  seamDay: hex(0x19232c),
  seamNight: hex(0x101720),
  veinDay: [0.30, 0.37, 0.44, 0.34] as Color,
  veinNight: [0.24, 0.31, 0.39, 0.32] as Color,
  grainDayDark: [0.09, 0.12, 0.16, 0.28] as Color,
  grainNightDark: [0.05, 0.08, 0.12, 0.30] as Color,
  bevelHiDay: [0.46, 0.54, 0.62, 0.24] as Color,
  bevelLoDay: [0.05, 0.08, 0.11, 0.38] as Color,
  bevelHiNight: [0.36, 0.44, 0.54, 0.20] as Color,
  bevelLoNight: [0.03, 0.05, 0.08, 0.44] as Color,
  // Dry-stone walls (3 tones + mortar base + soft moss cushions)
  wallLight: hex(0xc8c0ae),
  wallWarm: hex(0xb8af9c),
  wallMid: hex(0xa69e8c),
  wallDark: hex(0x6e685b),
  wallShadow: [0.05, 0.06, 0.08, 0.48] as Color,
  mossDay: hex(0x4e6c37),
  mossDayLight: hex(0x5e7d41),
  mossDayDark: hex(0x3b5629),
  mossNight: hex(0x344f38),
  mossNightLight: hex(0x405d42),
  mossNightDark: hex(0x283e2c),
  // Brass clue plaques (WCAG >= 7.5:1 with engraved dark ink)
  brassDay: hex(0xd8b264),
  brassEdgeDay: hex(0x8e6b2d),
  brassNight: hex(0xcba254),
  brassEdgeNight: hex(0x7c5c26),
  brassDone: hex(0xe8c878),
  brassInk: hex(0x1e160d),
  brassErrInk: hex(0x7a1914),
  // Engraved then painted ivory digits & chalk pencil notes
  digitDay: hex(0xf4ecd8),
  digitNight: hex(0xe6decb),
  digitCut: [0.02, 0.03, 0.05, 0.68] as Color,
  digitLipDay: [0.54, 0.61, 0.69, 0.24] as Color,
  digitLipNight: [0.46, 0.54, 0.64, 0.22] as Color,
  noteDay: hex(0xcad2dc),
  noteNight: hex(0xbec8d6),
  // Highlights (never colour alone: paired with bracket/double-border/!)
  selectBrass: hex(0xf0c75e),
  selectHalo: hex(0x1b150e),
  faultInk: hex(0xff9080),
  faultRim: hex(0xd93e32),
  faultBadgeInk: hex(0xfaf4e6),
  hintGood: hex(0x3bc27d),
  hintErr: hex(0xff786a),
  cursorGold: hex(0xf4cc68),
  // Warm parchment side info tray (WCAG >= 12:1)
  panelDay: hex(0xf3ead6),
  panelEdgeDay: hex(0x8a6d3e),
  panelInkDay: hex(0x1f1912),
  panelSubDay: hex(0x524532),
  panelNight: hex(0xe2d6bc),
  panelEdgeNight: hex(0x785d31),
  panelInkNight: hex(0x1f1912),
  panelSubNight: hex(0x4c3f2e),
  lanternIron: hex(0x262423),
  lanternGlow: hex(0xffcf6e),
  lanternHalo: [1.0, 0.78, 0.36, 0.34] as Color,
  lanternPool: [1.0, 0.74, 0.30, 0.16] as Color,
  starFull: hex(0xdc9b25),
  starEmpty: hex(0xc2b59a),
  starRim: hex(0x6d5220),
};

// Precomputed per-slab slate tints (zero allocation per frame, keeps >= 3:1 wall / >= 4.5:1 digit contrast).
function makeSlabPalette(baseA: Color, baseB: Color): readonly Color[] {
  const out: Color[] = new Array(36);
  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 6; col++) {
      const base = (row + col) % 2 === 0 ? baseA : baseB;
      const v = (hash2(row * 17 + 3, col * 31 + 7) - 0.5) * 0.036;
      const w = (hash2(col * 13 + 5, row * 23 + 11) - 0.5) * 0.012;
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

const SLAB_DAY = makeSlabPalette(P.slateDayA, P.slateDayB);
const SLAB_NIGHT = makeSlabPalette(P.slateNightA, P.slateNightB);

export interface DrawState {
  puzzle: Puzzle | null;
  size: number;
  values: readonly number[];
  notes: readonly number[];
  selected: number;
  pencil: boolean;
  activeDigit: number;
  fault: Fault | null;
  hint: Hint | null;
  cursorZone: 'board' | 'digit' | 'tool';
  cursorIdx: number;
  pressedKind: 'digit' | 'tool' | null;
  pressedIdx: number;
  canUndo: boolean;
  hintsLeft: number;
  puzzleIndex: number;
  puzzlesTotal: number;
  elapsedMs: number;
  penPulse: Float32Array;
  won: boolean;
  waveT: number;
  making: boolean;
}

const optR8 = { radius: 8 };
const optR4 = { radius: 4 };
const optR3 = { radius: 3 };
const optR2 = { radius: 2 };
const optRStone = { radius: 3.2 };
const optR8S = { radius: 8, stroke: 1.8 };
const optR4S2 = { radius: 4, stroke: 2.2 };
const optR4S3 = { radius: 4, stroke: 3.0 };
const optR6S4 = { radius: 6, stroke: 4.0 };
const optR6S2 = { radius: 6, stroke: 2.0 };
const optR3S = { radius: 3, stroke: 1.5 };
const optHalo = { halo: true as const };
const optDigit = { align: 'center' as const, baseline: 'middle' as const, weight: 'title' as const };
const optLabel = { align: 'center' as const, baseline: 'middle' as const, weight: 'label' as const };
const optBold = { weight: 'bold' as const };
const UNDO_ARROW_AND_GAP = 19 / 14; // matches src/gl/ivory.ts ARROW (12/14) + AFTER (7/14)
const DIGITS = ['0', '1', '2', '3', '4', '5', '6'] as const;
const starPoly = [0, 0, 0, 0, 0, 0, 0, 0];
const clueCache = new Map<string, string>();
let hudPuzzleText = '';
let hudPuzzleIdx = -1;
let hudPuzzleTotal = -1;
let hudPuzzleLbl = '';
let hudTimeSec = -1;
let hudTimeText = '';

function clueLabel(target: number, op: string): string {
  const key = `${target}:${op}`;
  let s = clueCache.get(key);
  if (!s) {
    s = `${target}${op}`;
    clueCache.set(key, s);
  }
  return s;
}

function puzzleHudText(s: DrawState): string {
  const lbl = texts.puzzleLabel;
  if (lbl !== hudPuzzleLbl || s.puzzleIndex !== hudPuzzleIdx || s.puzzlesTotal !== hudPuzzleTotal) {
    hudPuzzleLbl = lbl;
    hudPuzzleIdx = s.puzzleIndex;
    hudPuzzleTotal = s.puzzlesTotal;
    hudPuzzleText = `${lbl} ${s.puzzleIndex + 1}/${s.puzzlesTotal}`;
  }
  return hudPuzzleText;
}

function timeHudText(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000));
  if (sec !== hudTimeSec) {
    hudTimeSec = sec;
    hudTimeText = formatTime(sec * 1000);
  }
  return hudTimeText;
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

function drawCornerBrackets(r: Renderer, x: number, y: number, w: number, h: number, len: number, thick: number, color: Color) {
  r.line(x, y, x + len, y, thick, color);
  r.line(x, y, x, y + len, thick, color);
  r.line(x + w, y, x + w - len, y, thick, color);
  r.line(x + w, y, x + w, y + len, thick, color);
  r.line(x, y + h, x + len, y + h, thick, color);
  r.line(x, y + h, x, y + h - len, thick, color);
  r.line(x + w, y + h, x + w - len, y + h, thick, color);
  r.line(x + w, y + h, x + w, y + h - len, thick, color);
}

function hitsBox(x: number, y: number, bx: number, by: number, bw: number, bh: number, pad: number): boolean {
  return x >= bx - pad && x <= bx + bw + pad && y >= by - pad && y <= by + bh + pad;
}

function isFree2D(x: number, y: number, layout: Layout, size: number, px: number, pad: number): boolean {
  const b = layout.board;
  if (hitsBox(x, y, b.x, b.y, b.width, b.height, 10 + pad)) return false;
  if (layout.wide) {
    if (x < 225 / px + pad && y < 165 / px + pad) return false;
    if (x > layout.width - 104 / px - pad && y < 62 / px + pad) return false;
  } else if (y < 124 + pad) {
    return false;
  }
  if (layout.tray && hitsBox(x, y, layout.tray.x, layout.tray.y, layout.tray.width, layout.tray.height, pad)) return false;
  const db = layout.digits(size);
  for (let i = 0; i < db.length; i++) {
    if (hitsBox(x, y, db[i].x, db[i].y, db[i].width, db[i].height, pad)) return false;
  }
  for (let i = 0; i < TOOL_IDS.length; i++) {
    const t = layout.tools[TOOL_IDS[i]];
    if (hitsBox(x, y, t.x, t.y, t.width, t.height, pad)) return false;
  }
  return true;
}

function drawStoneWallSeg2D(
  r: Renderer,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  horiz: boolean,
  thick: number,
  mossA: Color,
  mossB: Color,
  seed: number,
) {
  // Shadow underneath
  r.line(x0 + 1.4, y0 + 2.0, x1 + 1.4, y1 + 2.0, thick + 2.4, P.wallShadow);
  // Dark mortar base
  r.line(x0, y0, x1, y1, thick + 0.4, P.wallDark);
  // Three uneven-length weathered limestone stones with rounded corners
  const w0 = 0.65 + hash2(seed, 1.3) * 0.85;
  const w1 = 0.65 + hash2(seed, 2.7) * 0.85;
  const w2 = 0.65 + hash2(seed, 4.1) * 0.85;
  const wSum = w0 + w1 + w2;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const halfT = thick * 0.5;
  let acc = 0;
  for (let i = 0; i < 3; i++) {
    const wi = i === 0 ? w0 : i === 1 ? w1 : w2;
    const t0 = acc / wSum + 0.025;
    acc += wi;
    const t1 = acc / wSum - 0.025;
    const toneIdx = (i + seed) % 3;
    const tone = toneIdx === 0 ? P.wallLight : toneIdx === 1 ? P.wallWarm : P.wallMid;
    const tJit = (hash2(seed + i, 5.9) - 0.5) * 0.9;
    const stThick = thick * (0.88 + hash2(seed + i, 7.1) * 0.18);
    if (horiz) {
      r.rect(x0 + dx * t0, y0 - stThick / 2 + tJit, dx * (t1 - t0), stThick, tone, optRStone);
    } else {
      r.rect(x0 - stThick / 2 + tJit, y0 + dy * t0, stThick, dy * (t1 - t0), tone, optRStone);
    }
  }
  // Irregular soft moss cushions on upper edges of the stones
  if (hash2(seed, 9.4) > 0.46) {
    const base = 0.24 + hash2(seed, 11.2) * 0.52;
    for (let k = 0; k < 3; k++) {
      const f = base + (k - 1) * 0.065 + (hash2(seed + k, 13.7) - 0.5) * 0.03;
      const off = -halfT * 0.42 + (hash2(seed + k, 15.1) - 0.5) * halfT * 0.36;
      const mx = x0 + dx * f + (horiz ? 0 : off);
      const my = y0 + dy * f + (horiz ? off : 0);
      const mr = thick * (0.28 + hash2(seed + k, 17.3) * 0.2);
      r.circle(mx, my, mr, k === 1 ? mossB : mossA);
    }
  }
}

export function drawGarden2D(r: Renderer, layout: Layout, s: DrawState) {
  const dark = r.theme.dark;
  const px = r.pixels ?? 1;
  const { board: b, width: W, height: H } = layout;
  const size = s.size;
  const u = b.width / size;
  const cx = b.x + b.width * 0.5;
  const cy = b.y + b.height * 0.5;

  // One continuous garden grass ground edge to edge (no hard bands)
  r.clear(dark ? P.gardenNightA : P.gardenDayA);
  const bgAlt = dark ? P.gardenNightB : P.gardenDayB;
  r.circle(cx - b.width * 0.45, cy - b.height * 0.25, b.width * 0.9, bgAlt);
  r.circle(cx + b.width * 0.55, cy + b.height * 0.35, b.width * 0.85, bgAlt);

  // Soft-edged gravel clearing around the table (concentric organic irregular discs)
  const gOuter = dark ? P.gravelNightOuter : P.gravelDayOuter;
  const gMid = dark ? P.gravelNightMid : P.gravelDayMid;
  const gInner = dark ? P.gravelNightInner : P.gravelDayInner;
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.2;
    const rad = b.width * (0.62 + hash2(i, 1.7) * 0.14);
    r.circle(cx + Math.cos(a) * rad * 0.95, cy + Math.sin(a) * rad * 0.72, b.width * (0.34 + hash2(i, 2.3) * 0.12), gOuter);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.55;
    const rad = b.width * (0.48 + hash2(i, 3.1) * 0.1);
    r.circle(cx + Math.cos(a) * rad * 0.92, cy + Math.sin(a) * rad * 0.72, b.width * (0.3 + hash2(i, 4.9) * 0.1), gMid);
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const rad = b.width * 0.34;
    r.circle(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad * 0.78, b.width * 0.32, gInner);
  }

  // Scattered pebbles, grass tufts, and fallen leaves strictly outside buttons and text
  const pebA = dark ? P.pebbleNightA : P.pebbleDayA;
  const pebB = dark ? P.pebbleNightB : P.pebbleDayB;
  const leafA = dark ? P.leafNightA : P.leafDayA;
  const leafB = dark ? P.leafNightB : P.leafDayB;
  const leafC = dark ? P.leafNightC : P.leafDayC;
  const tuftA = dark ? P.tuftNightA : P.tuftDayA;
  const tuftB = dark ? P.tuftNightB : P.tuftDayB;
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2 + hash2(i, 6.2) * 0.3;
    const dist = b.width * (0.58 + hash2(i, 7.4) * 0.35);
    const sx = cx + Math.cos(a) * dist * 1.1;
    const sy = cy + Math.sin(a) * dist * 0.72;
    if (sx < 4 || sx > W - 4 || sy < 4 || sy > H - 4) continue;
    if (!isFree2D(sx, sy, layout, size, px, 6)) continue;
    const kind = i % 3;
    if (kind === 0) {
      r.circle(sx, sy, 2.2 + hash2(i, 8.1) * 3.0, i % 2 === 0 ? pebA : pebB);
    } else if (kind === 1) {
      const ang = hash2(i, 9.5) * Math.PI;
      const dx = Math.cos(ang) * 3.2;
      const dy = Math.sin(ang) * 3.2;
      const col = i % 9 === 1 ? leafA : i % 9 === 4 ? leafB : leafC;
      r.line(sx - dx, sy - dy, sx + dx, sy + dy, 3.2, col);
    } else {
      r.line(sx, sy + 2, sx - 4, sy - 5, 1.8, tuftA);
      r.line(sx, sy + 2, sx, sy - 6, 1.8, tuftB);
      r.line(sx, sy + 2, sx + 4, sy - 4, 1.8, tuftA);
    }
  }

  // Two or three low plants tucked near free table corners
  const mossA = dark ? P.mossNight : P.mossDay;
  const mossB = dark ? P.mossNightLight : P.mossDayLight;
  const mossC = dark ? P.mossNightDark : P.mossDayDark;
  let placedPlants = 0;
  for (let cIdx = 0; cIdx < 4 && placedPlants < 3; cIdx++) {
    const px0 = cIdx % 2 === 0 ? b.x - 16 : b.x + b.width + 16;
    const py0 = cIdx < 2 ? b.y + 18 : b.y + b.height - 18;
    if (px0 < 6 || px0 > W - 6 || py0 < 6 || py0 > H - 6) continue;
    if (!isFree2D(px0, py0, layout, size, px, 6)) continue;
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + cIdx * 0.7;
      r.circle(px0 + Math.cos(a) * 6, py0 + Math.sin(a) * 5, 5 + (k % 2) * 1.5, k === 0 ? mossC : k % 2 === 0 ? mossA : mossB);
    }
    placedPlants++;
  }

  // Slate table oak frame & dark recessed bed
  r.rect(b.x - 9, b.y - 9, b.width + 18, b.height + 18, dark ? P.frameNight : P.frameDay, optR8);
  r.rect(b.x - 5, b.y - 5, b.width + 10, b.height + 10, dark ? P.slateEdgeNight : P.slateEdgeDay, optR4);

  // Evening corner lantern & warm pool of light
  if (dark && W - (b.x + b.width) >= 22) {
    const lx = b.x + b.width + 18;
    const ly = b.y + 22;
    r.circle(lx, ly, 58, P.lanternPool, optHalo);
    r.circle(lx, ly, 36, P.lanternHalo, optHalo);
    r.circle(lx, ly, 7, P.lanternIron);
    r.circle(lx, ly, 4.6, P.lanternGlow);
  }

  // Chamfered slate slabs with per-slab tint, fine grain, and thin cleavage veins
  const slabs = dark ? SLAB_NIGHT : SLAB_DAY;
  const veinCol = dark ? P.veinNight : P.veinDay;
  const grainCol = dark ? P.grainNightDark : P.grainDayDark;
  const bevHi = dark ? P.bevelHiNight : P.bevelHiDay;
  const bevLo = dark ? P.bevelLoNight : P.bevelLoDay;
  const seamCol = dark ? P.seamNight : P.seamDay;
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      const x = b.x + col * u;
      const y = b.y + row * u;
      const tile = slabs[row * 6 + col];
      r.rect(x + 0.5, y + 0.5, u - 1, u - 1, seamCol, optR2);
      // Bevelled chamfer lip
      r.line(x + 2, y + 2, x + u - 2.5, y + 2, 1.8, bevHi);
      r.line(x + 2, y + 2, x + 2, y + u - 2.5, 1.8, bevHi);
      r.line(x + 2.5, y + u - 2, x + u - 2, y + u - 2, 1.8, bevLo);
      r.line(x + u - 2, y + 2.5, x + u - 2, y + u - 2, 1.8, bevLo);
      r.rect(x + 2.2, y + 2.2, u - 4.4, u - 4.4, tile, optR2);
      // Thin diagonal slate vein
      const sKey = row * 19 + col * 11 + 3;
      const vx0 = x + 6 + hash2(sKey, 1.1) * (u * 0.35);
      const vy0 = y + 8 + hash2(sKey, 2.3) * (u * 0.55);
      const vx1 = vx0 + u * (0.24 + hash2(sKey, 3.7) * 0.28);
      const vy1 = vy0 + u * ((hash2(sKey, 4.9) - 0.35) * 0.36);
      r.line(vx0, vy0, vx1, vy1, 0.9, veinCol);
      // Subtle mineral grain flecks
      for (let g = 0; g < 3; g++) {
        const gx = x + 6 + hash2(sKey + g * 5, 6.1) * (u - 12);
        const gy = y + 6 + hash2(sKey + g * 5, 8.3) * (u - 12);
        r.circle(gx, gy, 0.8 + hash2(sKey + g, 9.7) * 0.8, g === 0 ? veinCol : grainCol);
      }
    }
  }

  // Soft dappled cast shadows of overhanging leaves on the table rim by day
  if (!dark) {
    r.circle(b.x + 12, b.y + 18, 22, P.leafShadowDay);
    r.circle(b.x + 28, b.y + 6, 16, P.leafShadowDay);
    r.circle(b.x + 6, b.y + 42, 18, P.leafShadowDay);
    r.circle(b.x + 14, b.y + b.height - 16, 20, P.leafShadowDay);
    r.circle(b.x + 34, b.y + b.height - 4, 15, P.leafShadowDay);
  }

  // Low dry-stone walls along pen boundaries & outer rim
  if (s.puzzle && !s.making) {
    const thick = Math.max(4.6, u * 0.088);
    // Horizontal boundaries
    for (let row = 0; row <= size; row++) {
      for (let col = 0; col < size; col++) {
        const outer = row === 0 || row === size;
        const diff = !outer && s.puzzle.penOf[(row - 1) * size + col] !== s.puzzle.penOf[row * size + col];
        if (!outer && !diff) continue;
        const x0 = b.x + col * u;
        const y0 = b.y + row * u;
        drawStoneWallSeg2D(r, x0, y0, x0 + u, y0, true, outer ? thick * 1.15 : thick, mossA, mossB, row * 7 + col);
      }
    }
    // Vertical boundaries
    for (let row = 0; row < size; row++) {
      for (let col = 0; col <= size; col++) {
        const outer = col === 0 || col === size;
        const diff = !outer && s.puzzle.penOf[row * size + col - 1] !== s.puzzle.penOf[row * size + col];
        if (!outer && !diff) continue;
        const x0 = b.x + col * u;
        const y0 = b.y + row * u;
        drawStoneWallSeg2D(r, x0, y0, x0, y0 + u, false, outer ? thick * 1.15 : thick, mossA, mossB, row * 11 + col + 3);
      }
    }
  }
}

function drawToolButton(r: Renderer, id: ToolId, box: { x: number; y: number; width: number; height: number }, s: DrawState, px: number) {
  const focused = s.cursorZone === 'tool' && TOOL_IDS[s.cursorIdx] === id;
  const held = s.pressedKind === 'tool' && TOOL_IDS[s.pressedIdx] === id;
  const minPad = 8 / px;
  const avail = Math.max(12, box.width - minPad * 2);
  const minFont = 12.2 / px;
  let bsz = fontSize(box.width < 68 ? 12.2 : 12.8, px);
  const label = texts.tools[id];
  if (id === 'undo') {
    const needed = r.measureText(label, bsz, optBold) + bsz * UNDO_ARROW_AND_GAP;
    if (needed > avail) bsz = Math.max(minFont, (bsz * avail) / needed);
    drawUndo(r, box, s.canUndo ? 'ready' : 'flat', held, focused, bsz, 9, label);
    return;
  }
  const needed = r.measureText(label, bsz, optLabel);
  if (needed > avail) bsz = Math.max(minFont, (bsz * avail) / needed);
  const active = id === 'notes' && s.pencil;
  const look = active || focused ? 'strong' : 'ready';
  const midY = drawButton(r, box, look, held, focused, 9);
  const ink = look === 'strong' ? inkOf(r.theme, 'strong') : faceOf(r.theme, 'ready').ink;
  r.text(label, box.x + box.width / 2, midY, bsz, ink, optLabel);
}

export function drawOverlay(r: Renderer, layout: Layout, s: DrawState, is3D: boolean) {
  const dark = r.theme.dark;
  const { board: b } = layout;
  const size = s.size;
  const u = b.width / size;
  const px = r.pixels ?? 1;

  // Clue plaques on their own brass plate at top-left of each pen's anchor cell (never under digit or notes).
  // Larger when there is room: ~17 CSS px on 4x4 at 360 px, >= 12.2 CSS px on 6x6.
  if (s.puzzle && !s.making) {
    const minClue = 12.2 / px;
    const clueSz = Math.max(minClue, Math.min(u * 0.215, 19));
    const plateH = Math.max(17.2, clueSz * 1.28);
    const padX = 5;
    for (let pid = 0; pid < s.puzzle.pens.length; pid++) {
      const pen = s.puzzle.pens[pid];
      const row = (pen.anchor / size) | 0;
      const col = pen.anchor % size;
      const x0 = b.x + col * u + 3.5;
      const y0 = b.y + row * u + 3.5;
      const label = clueLabel(pen.target, OP_SYMBOL[pen.op]);
      const tw = r.measureText(label, clueSz, optLabel);
      const pw = Math.min(u - 7, Math.max(tw + padX * 2, plateH * 1.18));
      const done = isPenSatisfied(s.puzzle, s.values, pid);
      const isFaultPen = s.fault !== null && s.fault.penId === pid;
      const pulse = !r.reducedMotion && s.penPulse[pid] > 0 ? s.penPulse[pid] : 0;
      const fill = done || pulse > 0.15 ? P.brassDone : dark ? P.brassNight : P.brassDay;
      const rim = isFaultPen ? P.faultRim : dark ? P.brassEdgeNight : P.brassEdgeDay;
      const ink = isFaultPen ? P.brassErrInk : P.brassInk;
      if (!is3D) {
        r.rect(x0 + 0.8, y0 + 1.2, pw, plateH, P.wallShadow, optR3);
        r.rect(x0, y0, pw, plateH, fill, optR3);
        r.rect(x0, y0, pw, plateH, rim, isFaultPen ? optR4S2 : optR3S);
      } else if (isFaultPen) {
        r.rect(x0, y0, pw, plateH, rim, optR4S2);
      }
      r.text(label, x0 + pw / 2, y0 + plateH / 2 + 0.3, clueSz, ink, optLabel);
    }

    // Engraved then painted ivory digits and chalk pencil notes strictly BELOW the clue plate zone.
    const topReserve = plateH + 4.5;
    const digitZoneH = Math.max(20, u - topReserve - 1.5);
    const digitSz = Math.max(15 / px, Math.min(digitZoneH * 0.88, u * 0.56));
    const noteSz = Math.max(12.2 / px, Math.min(digitZoneH * 0.38, u * 0.2));
    const digitInk = dark ? P.digitNight : P.digitDay;
    const digitLip = dark ? P.digitLipNight : P.digitLipDay;
    const noteInk = dark ? P.noteNight : P.noteDay;

    for (let i = 0; i < size * size; i++) {
      const row = (i / size) | 0;
      const col = i % size;
      const cx = b.x + (col + 0.5) * u;
      const zoneTop = b.y + row * u + topReserve;
      const val = s.values[i];
      if (val > 0) {
        const faultHere = s.fault !== null && s.fault.cells.includes(i);
        const cy = zoneTop + digitZoneH * 0.52;
        const txt = DIGITS[val] ?? String(val);
        // Engraved recessed groove (top-left) + bottom-right bevel lip, then painted ivory fill.
        r.text(txt, cx - 0.7, cy - 0.9, digitSz, P.digitCut, optDigit);
        r.text(txt, cx + 0.7, cy + 0.85, digitSz, digitLip, optDigit);
        r.text(txt, cx, cy, digitSz, faultHere ? P.faultInk : digitInk, optDigit);
      } else if (s.notes[i] > 0) {
        const nm = s.notes[i];
        const colsN = 3;
        const rowsN = 2;
        const nw = (u - 8) / colsN;
        const nh = digitZoneH / rowsN;
        for (let d = 1; d <= size; d++) {
          if ((nm & (1 << (d - 1))) === 0) continue;
          const nc = (d - 1) % colsN;
          const nr = ((d - 1) / colsN) | 0;
          const nx = b.x + col * u + 4 + (nc + 0.5) * nw;
          const ny = zoneTop + (nr + 0.5) * nh;
          r.text(DIGITS[d] ?? String(d), nx, ny, noteSz, noteInk, optLabel);
        }
      }
    }

    // Fault outline: double border + non-colour corner '!' badge (never colour alone)
    if (s.fault) {
      for (let k = 0; k < s.fault.cells.length; k++) {
        const cell = s.fault.cells[k];
        const r0 = (cell / size) | 0;
        const c0 = cell % size;
        const fx = b.x + c0 * u;
        const fy = b.y + r0 * u;
        r.rect(fx + 1.5, fy + 1.5, u - 3, u - 3, P.faultRim, optR4S3);
        r.rect(fx + 4.5, fy + 4.5, u - 9, u - 9, P.selectHalo, optR3S);
        const bx = fx + u - 9.5;
        const by = fy + 9.5;
        r.circle(bx, by, 5.8, P.selectHalo);
        r.circle(bx, by, 4.7, P.faultRim);
        r.line(bx, by - 2.5, bx, by + 0.5, 1.8, P.faultBadgeInk);
        r.circle(bx, by + 2.5, 1.0, P.faultBadgeInk);
      }
    }

    // Hint highlight frame
    if (s.hint) {
      const hCol = s.hint.isError ? P.hintErr : P.hintGood;
      for (let k = 0; k < s.hint.whyCells.length; k++) {
        const wc = s.hint.whyCells[k];
        const r0 = (wc / size) | 0;
        const c0 = wc % size;
        drawCornerBrackets(r, b.x + c0 * u + 4, b.y + r0 * u + 4, u - 8, u - 8, u * 0.2, 2.2, hCol);
      }
      const hr = (s.hint.cell / size) | 0;
      const hc = s.hint.cell % size;
      r.rect(b.x + hc * u + 2, b.y + hr * u + 2, u - 4, u - 4, P.selectHalo, optR6S4);
      r.rect(b.x + hc * u + 2, b.y + hr * u + 2, u - 4, u - 4, hCol, optR6S2);
    }

    // Selected cell brass corner brackets
    if (s.selected >= 0 && !s.won) {
      const sr = (s.selected / size) | 0;
      const sc = s.selected % size;
      const sx = b.x + sc * u + 3;
      const sy = b.y + sr * u + 3;
      drawCornerBrackets(r, sx, sy, u - 6, u - 6, u * 0.24, 4.2, P.selectHalo);
      drawCornerBrackets(r, sx, sy, u - 6, u - 6, u * 0.24, 2.4, P.selectBrass);
    }

    // Keyboard cursor outline (only when navigating the board)
    if (s.cursorZone === 'board' && s.cursorIdx >= 0 && !s.won) {
      const cr = (s.cursorIdx / size) | 0;
      const cc = s.cursorIdx % size;
      r.rect(b.x + cc * u + 1.5, b.y + cr * u + 1.5, u - 3, u - 3, P.selectHalo, optR6S4);
      r.rect(b.x + cc * u + 1.5, b.y + cr * u + 1.5, u - 3, u - 3, P.cursorGold, optR6S2);
    }
  }

  // Optional wide info tray
  if (layout.tray) {
    const tr = layout.tray;
    r.rect(tr.x, tr.y, tr.width, tr.height, dark ? P.panelNight : P.panelDay, optR8);
    r.rect(tr.x, tr.y, tr.width, tr.height, dark ? P.panelEdgeNight : P.panelEdgeDay, optR8S);
    const sz = fontSize(12.2, px);
    const sub = dark ? P.panelSubNight : P.panelSubDay;
    const ink = dark ? P.panelInkNight : P.panelInkDay;
    const cx = tr.x + tr.width / 2;
    r.text(puzzleHudText(s), cx, tr.y + 18, sz, sub, optLabel);
    const stars = starsForHints(MAX_HINTS - s.hintsLeft);
    for (let k = 0; k < 3; k++) drawStar(r, cx + (k - 1) * 18, tr.y + tr.height * 0.54, 5.5, k < stars);
    r.text(timeHudText(s.elapsedMs), cx, tr.y + tr.height - 14, sz, ink, optLabel);
  }

  // Digit key bar (1..N)
  const digitBoxes = layout.digits(size);
  const dSz = fontSize(17, px);
  for (let i = 0; i < digitBoxes.length; i++) {
    const d = i + 1;
    const box = digitBoxes[i];
    const focused = s.cursorZone === 'digit' && s.cursorIdx === i;
    const held = s.pressedKind === 'digit' && s.pressedIdx === i;
    const active = d === s.activeDigit;
    const look = focused || active ? 'strong' : 'ready';
    const midY = drawButton(r, box, look, held, focused, 9);
    const ink = look === 'strong' ? inkOf(r.theme, 'strong') : faceOf(r.theme, 'ready').ink;
    r.text(DIGITS[d] ?? String(d), box.x + box.width / 2, midY, dSz, ink, optDigit);
  }

  // Tool keys: Notes, Effacer, Annuler (drawUndo), Indice, Vider
  for (let i = 0; i < TOOL_IDS.length; i++) {
    const id = TOOL_IDS[i];
    drawToolButton(r, id, layout.tools[id], s, px);
  }
}
