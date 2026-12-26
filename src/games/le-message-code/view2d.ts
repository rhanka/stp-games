import { drawButton, drawUndo, faceOf, inkOf } from '../../gl/ivory';
import type { Color, Renderer } from '../../gl/types';
import { drawGlyph2D } from './glyphs';
import { BUTTON_IDS, type ButtonId, cellMetrics, type Layout, SPACE_UNIT } from './layout';
import {
  ALPHA_SIZE, type FreqEntry, letterChar, LEVELS, MESSAGES_PER_ROUND, type RoundState, type WrappedRow,
} from './rules';
import { formatTime, texts } from './texts';

export const hex = (v: number): Color => [(v >> 16) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255, 1];
const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
export const lum = (c: Color) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
export const contrast = (a: Color, b: Color): number => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
export const fontSize = (wanted: number, pixels = 1): number => Math.max(wanted, 12.2 / pixels);

export const P = {
  deskNight: hex(0x16221d), deskDay: hex(0x4c6056),
  woodNight: hex(0x281b12), woodDay: hex(0x6b4a31),
  woodGrainNight: [0.06, 0.04, 0.02, 0.25] as Color, woodGrainDay: [0.24, 0.14, 0.08, 0.2] as Color,
  baizeNight: hex(0x142c21), baizeDay: hex(0x204d37),
  leatherRimNight: hex(0x0c1b14), leatherRimDay: hex(0x163626),
  leatherCornerNight: hex(0x231912), leatherCornerDay: hex(0x3a2a1c),
  leatherPatchNight: [0.02, 0.06, 0.04, 0.2] as Color, leatherPatchDay: [0.05, 0.16, 0.1, 0.16] as Color,
  leatherSheen: [0.85, 0.96, 0.88, 0.06] as Color,
  stitchNight: hex(0x998356), stitchDay: hex(0xcab27d),
  paperNight: hex(0xefe2c4), paperDay: hex(0xfaf2e0),
  paperEdgeNight: hex(0xb39a6b), paperEdgeDay: hex(0xc5ad7f),
  paperGrainNight: [0.42, 0.34, 0.2, 0.08] as Color, paperGrainDay: [0.56, 0.46, 0.3, 0.08] as Color,
  paperFiberHi: [1, 1, 0.96, 0.28] as Color,
  paperRuleNight: hex(0xdcd0b2), paperRuleDay: hex(0xe7ddc5),
  paperLitNight: hex(0xf6d98a), paperLitDay: hex(0xfbe29b),
  paperFixedNight: hex(0xe3d6b8), paperFixedDay: hex(0xede3cd),
  paperShadowSoft: [0.04, 0.03, 0.02, 0.16] as Color,
  paperShadow: [0.05, 0.04, 0.03, 0.34] as Color,
  inkSignNight: hex(0x181c23), inkSignDay: hex(0x191d25),
  inkPressNight: [1, 0.98, 0.92, 0.62] as Color, inkPressDay: [1, 1, 0.96, 0.72] as Color,
  inkHandNight: hex(0x152c4a), inkHandDay: hex(0x162f4f),
  inkWrong: hex(0x9b221e),
  inkWrongTint: [0.65, 0.14, 0.12, 0.14] as Color,
  brass: hex(0xb89143), brassDark: hex(0x644a1f), brassHi: hex(0xe6c87c),
  lacquer: hex(0x14171a), lacquerRim: hex(0x2d343a), lacquerHi: hex(0x414a52),
  ivoryNight: hex(0xf1e2c4), ivoryDay: hex(0xfaf4e6),
  ivoryUsedNight: hex(0xd4c4a4), ivoryUsedDay: hex(0xe1d5bc),
  ivoryRim: hex(0xbca070),
  ivoryEdge: hex(0x8e6f3a),
  ivoryShine: [1, 1, 0.97, 0.56] as Color,
  ivoryInk: hex(0x231910),
  ivoryInkUsed: hex(0x4f4030),
  lampShadeNight: hex(0x1b6642), lampShadeDay: hex(0x257d52),
  lampShadeDark: hex(0x114029),
  lampRim: hex(0x4ec082),
  lampBulb: hex(0xfff1be),
  lampBulbSoft: [1.0, 0.92, 0.64, 0.3] as Color,
  lampPoolNight: [1.0, 0.92, 0.68, 0.17] as Color, lampPoolDay: [1.0, 0.96, 0.82, 0.14] as Color,
  winRibbon: [1.0, 0.91, 0.58, 0.36] as Color,
  focusDark: hex(0x1e160d), focusLight: hex(0xfff5d6),
  panelNight: hex(0xefe2c6), panelDay: hex(0xf8f0dc),
  panelInk: hex(0x24180d), panelSub: hex(0x523f2a),
};

export type FocusZone = 'msg' | 'key' | 'btn';

export interface DrawState {
  round: RoundState;
  rows: readonly WrappedRow[];
  maxRowLen: number;
  freq: readonly FreqEntry[];
  selectedSym: number;
  focusZone: FocusZone;
  msgCursor: number;
  keyCursor: number;
  btnCursor: number;
  pressedKey: number;
  pressedBtn: ButtonId | null;
  pressedNext: boolean;
  wheelAngle: number;
  glideT: number;
  elapsedMs: number;
  canUndo: boolean;
}

const optR2 = { radius: 2 }, optR4 = { radius: 4 }, optR6 = { radius: 6 }, optR8 = { radius: 8 };
const optR10 = { radius: 10 }, optR12 = { radius: 12 };
const optR6S2 = { radius: 6, stroke: 2 }, optR4S2 = { radius: 4, stroke: 2 };
const optR10S2 = { radius: 10, stroke: 2 }, optR12S2 = { radius: 12, stroke: 2 };
const optR4S15 = { radius: 4, stroke: 1.5 };
const optS15 = { stroke: 1.5 }, optS2 = { stroke: 2 }, optS25 = { stroke: 2.5 }, optS3 = { stroke: 3 };
const optHalo = { halo: true as const };
const optCenter = { align: 'center' as const, baseline: 'middle' as const, weight: 'label' as const };
const optBold = { align: 'center' as const, baseline: 'middle' as const, weight: 'bold' as const };
const optLeft = { align: 'left' as const, baseline: 'middle' as const, weight: 'label' as const };

const LETTERS: readonly string[] = Array.from({ length: ALPHA_SIZE }, (_, i) => letterChar(i));
const WHEEL_GLYPHS = 12;
const GEAR_TEETH = 16;
const poly6 = [0, 0, 0, 0, 0, 0];
const poly8 = [0, 0, 0, 0, 0, 0, 0, 0];

const hash = (a: number, b: number): number => {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

export function drawBrassClip(r: Renderer, x: number, y: number, w: number, h: number) {
  // Soft layered drop shadow cast onto the paper.
  r.rect(x + 1.5, y + 3, w, h + 1, P.paperShadowSoft, optR4);
  r.rect(x + 0.8, y + 1.6, w, h, P.paperShadow, optR4);
  // Twin curved wire handles rising from the top edge.
  const lx = x + w * 0.3;
  const rx = x + w * 0.7;
  r.line(lx, y + 1, lx + 1.5, y - 5, 2, P.brassDark);
  r.line(rx, y + 1, rx - 1.5, y - 5, 2, P.brassDark);
  r.line(lx + 1.5, y - 5, rx - 1.5, y - 5, 2.2, P.brass);
  r.line(lx + 2, y - 5.6, rx - 2, y - 5.6, 1, P.brassHi);
  // Stepped brushed brass clamp body.
  r.rect(x, y, w, h, P.brassDark, optR4);
  r.rect(x + 1, y + 0.8, w - 2, h - 2.6, P.brass, optR4);
  r.rect(x + 2, y + h - 3.6, w - 4, 2, P.brassDark, optR2);
  r.line(x + 2.5, y + 2.4, x + w - 2.5, y + 2.4, 1.8, P.brassHi);
  // Raised knurled center rivet pin.
  const rcx = x + w / 2;
  const rcy = y + h * 0.5;
  const rr = Math.min(w, h) * 0.23;
  r.circle(rcx, rcy + 0.6, rr, P.brassDark);
  r.circle(rcx, rcy, rr * 0.86, P.brass);
  r.circle(rcx - rr * 0.24, rcy - rr * 0.24, rr * 0.42, P.brassHi);
}

function drawEngravedWheelSigns(r: Renderer, cx: number, cy: number, rad: number, angle: number) {
  const ringR = rad * 0.76;
  const glyphSz = Math.max(4.5, rad * 0.22);
  for (let i = 0; i < WHEEL_GLYPHS; i++) {
    const a = angle + (i * Math.PI * 2) / WHEEL_GLYPHS;
    const gx = cx + Math.cos(a) * ringR;
    const gy = cy + Math.sin(a) * ringR;
    drawGlyph2D(r, (i * 2) % ALPHA_SIZE, gx, gy, glyphSz, P.brassDark, P.brassHi);
  }
  // Fixed triangular brass pointer at 12 o'clock.
  poly6[0] = cx; poly6[1] = cy - rad + 2;
  poly6[2] = cx - 4; poly6[3] = cy - rad - 5;
  poly6[4] = cx + 4; poly6[5] = cy - rad - 5;
  r.poly(poly6, P.brassHi);
  r.line(cx - 4, cy - rad - 5, cx + 4, cy - rad - 5, 1.2, P.brassDark);
}

export function drawWheel2D(r: Renderer, cx: number, cy: number, rad: number, angle: number) {
  // Soft contact shadow onto the lacquer plate.
  r.circle(cx + 0.8, cy + 2, rad + 2.6, P.paperShadow);
  // Sixteen trapezoidal brass gear teeth rotating with wheel angle.
  const toothHalfIn = (Math.PI / GEAR_TEETH) * 0.56;
  const toothHalfOut = (Math.PI / GEAR_TEETH) * 0.34;
  const rIn = rad - 1.2;
  const rOut = rad + 2.4;
  for (let i = 0; i < GEAR_TEETH; i++) {
    const a = angle + (i * Math.PI * 2) / GEAR_TEETH;
    const shade = Math.sin(a + 0.7) < 0 ? P.brassHi : P.brassDark;
    poly8[0] = cx + Math.cos(a - toothHalfIn) * rIn; poly8[1] = cy + Math.sin(a - toothHalfIn) * rIn;
    poly8[2] = cx + Math.cos(a - toothHalfOut) * rOut; poly8[3] = cy + Math.sin(a - toothHalfOut) * rOut;
    poly8[4] = cx + Math.cos(a + toothHalfOut) * rOut; poly8[5] = cy + Math.sin(a + toothHalfOut) * rOut;
    poly8[6] = cx + Math.cos(a + toothHalfIn) * rIn; poly8[7] = cy + Math.sin(a + toothHalfIn) * rIn;
    r.poly(poly8, shade);
  }
  // Stepped brushed brass bezel ring.
  r.circle(cx, cy, rad + 0.4, P.brassDark);
  r.circle(cx, cy, rad - 0.8, P.brass);
  r.circle(cx, cy, rad * 0.94, P.brassHi, optS15);
  // Recessed dark lacquer inner drum with radial brass spokes.
  r.circle(cx, cy, rad * 0.58, P.brassDark);
  r.circle(cx, cy, rad * 0.52, P.lacquer);
  for (let i = 0; i < 4; i++) {
    const a = angle + (i * Math.PI) / 2;
    r.line(
      cx - Math.cos(a) * rad * 0.5, cy - Math.sin(a) * rad * 0.5,
      cx + Math.cos(a) * rad * 0.5, cy + Math.sin(a) * rad * 0.5,
      1.8, P.brass,
    );
  }
  r.circle(cx, cy, rad * 0.22, P.brassDark);
  r.circle(cx, cy, rad * 0.17, P.brassHi);
  r.line(cx - rad * 0.11, cy, cx + rad * 0.11, cy, 1, P.brassDark);
  drawEngravedWheelSigns(r, cx, cy, rad, angle);
}

function drawLeatherBlotter2D(r: Renderer, layout: Layout) {
  const dark = r.theme.dark;
  const W = layout.width;
  const H = layout.height;
  // Walnut desk frame with subtle wood grain bands.
  r.clear(dark ? P.woodNight : P.woodDay);
  const grainCol = dark ? P.woodGrainNight : P.woodGrainDay;
  for (let i = 0; i < 8; i++) {
    const gy = (i + 0.5) * (H / 8);
    r.line(0, gy, W, gy + (hash(i, 3) - 0.5) * 4, 2.2, grainCol);
  }
  // Leather blotter shadow, beveled dark rim, and mottled forest-green leather surface.
  const bx = 4;
  const by = 4;
  const bw = W - 8;
  const bh = H - 8;
  r.rect(bx + 1, by + 2, bw, bh, P.paperShadow, optR10);
  r.rect(bx, by, bw, bh, dark ? P.leatherRimNight : P.leatherRimDay, optR10);
  r.rect(bx + 2.5, by + 2.5, bw - 5, bh - 5, dark ? P.baizeNight : P.baizeDay, optR8);
  const patchCol = dark ? P.leatherPatchNight : P.leatherPatchDay;
  for (let i = 0; i < 16; i++) {
    const px = bx + 20 + hash(i, 11) * (bw - 40);
    const py = by + 20 + hash(i, 17) * (bh - 40);
    const pr = 22 + hash(i, 23) * 34;
    r.circle(px, py, pr, i % 3 === 0 ? P.leatherSheen : patchCol, optHalo);
  }
  // Fine ochre/cream stitched border inside the leather edge.
  const sx0 = bx + 8;
  const sy0 = by + 8;
  const sx1 = bx + bw - 8;
  const sy1 = by + bh - 8;
  const stitch = dark ? P.stitchNight : P.stitchDay;
  const step = 9;
  const dash = 4.6;
  for (let x = sx0 + 4; x < sx1 - 4; x += step) {
    const xEnd = Math.min(x + dash, sx1 - 4);
    r.line(x, sy0, xEnd, sy0, 1.1, stitch);
    r.line(x, sy1, xEnd, sy1, 1.1, stitch);
  }
  for (let y = sy0 + 4; y < sy1 - 4; y += step) {
    const yEnd = Math.min(y + dash, sy1 - 4);
    r.line(sx0, y, sx0, yEnd, 1.1, stitch);
    r.line(sx1, y, sx1, yEnd, 1.1, stitch);
  }
  // Small triangular leather corner guards with tiny brass rivets.
  const cornerCol = dark ? P.leatherCornerNight : P.leatherCornerDay;
  const cs = 18;
  // Top-left
  poly6[0] = bx + 2; poly6[1] = by + 2; poly6[2] = bx + cs; poly6[3] = by + 2; poly6[4] = bx + 2; poly6[5] = by + cs;
  r.poly(poly6, cornerCol); r.circle(bx + 7, by + 7, 1.6, P.brass);
  // Top-right
  poly6[0] = bx + bw - 2; poly6[1] = by + 2; poly6[2] = bx + bw - cs; poly6[3] = by + 2; poly6[4] = bx + bw - 2; poly6[5] = by + cs;
  r.poly(poly6, cornerCol); r.circle(bx + bw - 7, by + 7, 1.6, P.brass);
  // Bottom-left
  poly6[0] = bx + 2; poly6[1] = by + bh - 2; poly6[2] = bx + cs; poly6[3] = by + bh - 2; poly6[4] = bx + 2; poly6[5] = by + bh - cs;
  r.poly(poly6, cornerCol); r.circle(bx + 7, by + bh - 7, 1.6, P.brass);
  // Bottom-right
  poly6[0] = bx + bw - 2; poly6[1] = by + bh - 2; poly6[2] = bx + bw - cs; poly6[3] = by + bh - 2; poly6[4] = bx + bw - 2; poly6[5] = by + bh - cs;
  r.poly(poly6, cornerCol); r.circle(bx + bw - 7, by + bh - 7, 1.6, P.brass);
}

function drawBankerLamp2D(r: Renderer, layout: Layout) {
  const dark = r.theme.dark;
  const shade = dark ? P.lampShadeNight : P.lampShadeDay;
  if (!layout.wide) {
    // Upright: rounded green shade peeking down from the top edge, partly out of the stage.
    const cx = layout.width / 2;
    const sw = 128;
    const sx = cx - sw / 2;
    // Soft shadow beneath shade on the blotter.
    r.rect(sx + 2, 18, sw - 4, 14, P.paperShadow, optR8);
    // Brass yoke arms extending up out of the stage.
    r.line(cx - 58, -12, cx - 58, 12, 4.5, P.brassDark);
    r.line(cx + 58, -12, cx + 58, 12, 4.5, P.brassDark);
    r.line(cx - 59, -12, cx - 59, 11, 2, P.brassHi);
    r.line(cx + 57, -12, cx + 57, 11, 2, P.brassHi);
    // Brass end brackets capping the curved glass shade.
    r.rect(sx - 6, 3, 10, 22, P.brassDark, optR4);
    r.rect(sx + sw - 4, 3, 10, 22, P.brassDark, optR4);
    r.rect(sx - 5, 5, 7, 16, P.brass, optR4);
    r.rect(sx + sw - 2, 5, 7, 16, P.brass, optR4);
    // Curved emerald glass shade shell with dark rim, glossy top ridge, and glowing inner bulb lip.
    r.rect(sx, -4, sw, 31, P.lampShadeDark, optR10);
    r.rect(sx + 2, -2, sw - 4, 26, shade, optR10);
    r.line(sx + 14, 4, sx + sw - 14, 4, 3.5, P.lampRim);
    r.line(sx + 24, 2.5, sx + sw - 24, 2.5, 1.5, P.lampBulbSoft);
    // Warm lit bulb rim peeking along the lower opening.
    r.rect(sx + 10, 20, sw - 20, 6, P.lampBulb, optR4);
    r.line(sx + 14, 26, sx + sw - 14, 26, 2.5, P.lampBulbSoft);
    return;
  }

  if (layout.strip.x < 148) return;
  // Wide: banker's lamp standing on the left blotter strictly between the message band and the buttons.
  const isBigLeft = layout.strip.x >= 220;
  const cx = isBigLeft ? 108 : 74;
  const footY = isBigLeft ? 225 : 176;
  const shadeW = isBigLeft ? 74 : 68;
  const shadeH = isBigLeft ? 21 : 22;
  const shadeX = cx - shadeW / 2 + 8;
  const shadeY = isBigLeft ? 186 : 119;

  // Ground shadow under the brass foot.
  r.rect(cx - 26, footY - 2, 54, 10, P.paperShadow, optR6);
  // Curved brass gooseneck arm behind the shade.
  const armX = cx - 12;
  r.line(armX, footY - 4, armX - 10, (footY + shadeY) * 0.52, 5.5, P.brassDark);
  r.line(armX - 10, (footY + shadeY) * 0.52, shadeX + 10, shadeY + 8, 5, P.brassDark);
  r.line(armX - 1, footY - 4, armX - 11, (footY + shadeY) * 0.52, 2.8, P.brass);
  r.line(armX - 11, (footY + shadeY) * 0.52, shadeX + 10, shadeY + 7, 2.6, P.brassHi);
  // Stepped turned brass foot.
  r.rect(cx - 24, footY - 4, 48, 8, P.brassDark, optR4);
  r.rect(cx - 22, footY - 6, 44, 6, P.brass, optR4);
  r.rect(cx - 12, footY - 10, 24, 5, P.brassHi, optR4);
  r.line(cx - 18, footY - 4.5, cx + 14, footY - 4.5, 1.5, P.brassHi);
  // Warm light cone glowing beneath the shade toward the paper.
  r.circle(shadeX + shadeW * 0.58, shadeY + shadeH + 14, isBigLeft ? 34 : 38, dark ? P.lampPoolNight : P.lampPoolDay, optHalo);
  // Rounded green glass shade with brass end-caps and glowing bulb slit.
  r.rect(shadeX - 5, shadeY + 3, 8, shadeH - 4, P.brassDark, optR4);
  r.rect(shadeX + shadeW - 3, shadeY + 3, 8, shadeH - 4, P.brassDark, optR4);
  r.rect(shadeX - 4, shadeY + 4, 6, shadeH - 7, P.brass, optR4);
  r.rect(shadeX + shadeW - 2, shadeY + 4, 6, shadeH - 7, P.brass, optR4);
  r.rect(shadeX, shadeY, shadeW, shadeH, P.lampShadeDark, optR8);
  r.rect(shadeX + 1.5, shadeY + 1.5, shadeW - 3, shadeH - 4, shade, optR8);
  r.line(shadeX + 9, shadeY + 5, shadeX + shadeW - 9, shadeY + 5, 2.8, P.lampRim);
  r.rect(shadeX + 8, shadeY + shadeH - 5, shadeW - 16, 4.5, P.lampBulb, optR2);
  r.line(shadeX + 10, shadeY + shadeH - 0.5, shadeX + shadeW - 10, shadeY + shadeH - 0.5, 1.6, P.lampBulbSoft);
}

function drawPaperStrip2D(r: Renderer, layout: Layout) {
  const dark = r.theme.dark;
  const st = layout.strip;
  // Soft layered contact shadow on the leather blotter.
  r.rect(st.x + 3, st.y + 5, st.width, st.height, P.paperShadowSoft, optR6);
  r.rect(st.x + 1.5, st.y + 2.5, st.width, st.height, P.paperShadow, optR6);
  // Bottom paper-thickness lip.
  r.rect(st.x, st.y + 2, st.width, st.height, dark ? P.paperEdgeNight : P.paperEdgeDay, optR6);
  // Cream cotton sheet and crisp edge border.
  r.rect(st.x, st.y, st.width, st.height, dark ? P.paperNight : P.paperDay, optR6);
  r.rect(st.x, st.y, st.width, st.height, dark ? P.paperEdgeNight : P.paperEdgeDay, optR6S2);
  // Subtle laid cotton grain fibers (zero allocations, deterministic).
  const grainCol = dark ? P.paperGrainNight : P.paperGrainDay;
  for (let i = 0; i < 24; i++) {
    const gx = st.x + 8 + hash(i, 5) * (st.width - 28);
    const gy = st.y + 8 + hash(i, 13) * (st.height - 16);
    const gl = 10 + hash(i, 19) * 18;
    r.line(gx, gy, gx + gl, gy + (hash(i, 29) - 0.5) * 0.8, 0.9, i % 4 === 0 ? P.paperFiberHi : grainCol);
  }
  // Soft warm pool of light from the banker's lamp falling over the paper (under the ink).
  const poolCol = dark ? P.lampPoolNight : P.lampPoolDay;
  if (!layout.wide) {
    r.circle(st.x + st.width * 0.5, st.y + st.height * 0.24, st.width * 0.42, poolCol, optHalo);
    r.circle(st.x + st.width * 0.5, st.y + st.height * 0.12, st.width * 0.28, poolCol, optHalo);
  } else {
    r.circle(st.x + st.width * 0.18, st.y + st.height * 0.48, st.height * 0.72, poolCol, optHalo);
  }
  // Two sculpted brass clips pinning the paper strip clear of the upright lamp.
  const clipOff = layout.wide ? 22 : 18;
  drawBrassClip(r, st.x + clipOff, st.y - 5, 22, 12);
  drawBrassClip(r, st.x + st.width - clipOff - 22, st.y - 5, 22, 12);
}

/** Full 2D clerk's desk background (used only in 2D mode; 3D replaces it with `view3d.ts`). */
export function drawDesk2D(r: Renderer, layout: Layout, s: DrawState) {
  const dark = r.theme.dark;
  drawLeatherBlotter2D(r, layout);
  drawBankerLamp2D(r, layout);
  drawPaperStrip2D(r, layout);

  // Black lacquer keyboard plate with chamfered rim and four brass corner screws.
  const kb = layout.kbd;
  r.rect(kb.x + 2, kb.y + 4, kb.width, kb.height, P.paperShadowSoft, optR12);
  r.rect(kb.x + 1, kb.y + 2.5, kb.width, kb.height, P.paperShadow, optR12);
  r.rect(kb.x, kb.y, kb.width, kb.height, P.lacquer, optR12);
  r.rect(kb.x, kb.y, kb.width, kb.height, P.lacquerRim, optR12S2);
  r.line(kb.x + 12, kb.y + 1.5, kb.x + kb.width - 12, kb.y + 1.5, 1.3, P.lacquerHi);
  r.circle(kb.x + 8, kb.y + 8, 2.3, P.brassDark);
  r.circle(kb.x + 7.7, kb.y + 7.7, 1.6, P.brassHi);
  r.circle(kb.x + kb.width - 8, kb.y + 8, 2.3, P.brassDark);
  r.circle(kb.x + kb.width - 8.3, kb.y + 7.7, 1.6, P.brassHi);
  r.circle(kb.x + 8, kb.y + kb.height - 8, 2.3, P.brassDark);
  r.circle(kb.x + 7.7, kb.y + kb.height - 8.3, 1.6, P.brassHi);
  r.circle(kb.x + kb.width - 8, kb.y + kb.height - 8, 2.3, P.brassDark);
  r.circle(kb.x + kb.width - 8.3, kb.y + kb.height - 8.3, 1.6, P.brassHi);

  // Sculpted brass rings and rounded ivory keycaps with shadow and shine.
  for (let i = 0; i < ALPHA_SIZE; i++) {
    const k = layout.keys[i];
    const cx = k.x + k.width / 2;
    const cy = k.y + k.height / 2;
    const rad = Math.min(k.width, k.height) * 0.45;
    const down = s.pressedKey === i;
    const used = s.round.pairs.includes(i);
    // Drop shadow onto the lacquer plate.
    r.circle(cx + 0.6, cy + 2.6, rad + 1.8, P.paperShadow);
    // Brushed brass bezel ring with specular highlight rim.
    r.circle(cx, cy + 1.2, rad + 1.6, P.brassDark);
    r.circle(cx, cy, rad + 1.4, P.brass);
    r.circle(cx - 0.3, cy - 0.5, rad + 0.9, P.brassHi, optS15);
    // Dark socket gap inside the bezel.
    r.circle(cx, cy, rad - 0.2, P.lacquer);
    // Ivory cap with vertical side skirt that collapses when pressed.
    const capR = rad - 1.2;
    const faceY = down ? cy + 1.6 : cy - 0.8;
    r.circle(cx, cy + (down ? 2.0 : 1.3), capR, P.ivoryEdge);
    r.circle(cx, faceY + 0.8, capR - 0.2, P.ivoryRim);
    r.circle(cx, faceY, capR - 0.4, used ? (dark ? P.ivoryUsedNight : P.ivoryUsedDay) : (dark ? P.ivoryNight : P.ivoryDay));
    // Soft ivory rounded-top specular shine near upper left.
    if (!down) {
      r.circle(cx - capR * 0.2, faceY - capR * 0.28, capR * 0.42, P.ivoryShine, optHalo);
    }
  }
  drawWheel2D(r, layout.wheel.cx, layout.wheel.cy, layout.wheel.r, s.wheelAngle);
}

function wrapMeasured(r: Renderer, text: string, maxW: number, size: number, opt: typeof optBold | typeof optCenter): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (let i = 0; i < words.length; i++) {
    const cand = cur ? `${cur} ${words[i]}` : words[i];
    if (cur && r.measureText(cand, size, opt) > maxW) {
      lines.push(cur);
      cur = words[i];
    } else {
      cur = cand;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

let wonSentence = '';
let wonComment = '';
let wonMaxW = -1;
let wonSolSz = -1;
let wonComSz = -1;
let wonSolLines: readonly string[] = [];
let wonComLines: readonly string[] = [];

/** Shared crisp overlay for both 2D and 3D views (never calls `r.clear`). */
export function drawOverlay(r: Renderer, layout: Layout, s: DrawState, is3D: boolean) {
  const dark = r.theme.dark;
  const px = r.pixels ?? 1;
  const st = layout.strip;
  const { round, rows, maxRowLen } = s;
  const signInk = dark ? P.inkSignNight : P.inkSignDay;
  const pressInk = dark ? P.inkPressNight : P.inkPressDay;
  const handInk = dark ? P.inkHandNight : P.inkHandDay;

  if (round.msgWon) {
    // Win reveal: gliding warm light bar, accented solution and our one-line comment.
    const glideX = st.x + st.width * Math.min(1, s.glideT);
    const bandW = st.width * 0.35;
    const gx0 = Math.max(st.x, glideX - bandW);
    if (s.glideT < 1 && !r.reducedMotion) {
      r.rect(gx0, st.y + 4, Math.min(st.x + st.width - gx0, bandW), st.height - 8, P.winRibbon, optR6);
    }
    const solSz = fontSize(layout.wide ? 14 : 14.5, px);
    const comSz = fontSize(12.2, px);
    const maxW = st.width - 28;
    if (
      round.message.sentence !== wonSentence ||
      round.message.comment !== wonComment ||
      maxW !== wonMaxW ||
      solSz !== wonSolSz ||
      comSz !== wonComSz
    ) {
      wonSentence = round.message.sentence;
      wonComment = round.message.comment;
      wonMaxW = maxW;
      wonSolSz = solSz;
      wonComSz = comSz;
      wonSolLines = wrapMeasured(r, wonSentence, maxW, solSz, optBold);
      wonComLines = wrapMeasured(r, wonComment, maxW, comSz, optCenter);
    }
    const cy0 = st.y + (layout.wide && round.msgIndex < MESSAGES_PER_ROUND - 1 ? 24 : st.height * 0.3);
    for (let i = 0; i < wonSolLines.length; i++) {
      r.text(wonSolLines[i], st.x + st.width / 2, cy0 + i * (solSz + 4), solSz, handInk, optBold);
    }
    const comY = cy0 + wonSolLines.length * (solSz + 4) + 6;
    for (let i = 0; i < Math.min(2, wonComLines.length); i++) {
      r.text(wonComLines[i], st.x + st.width / 2, comY + i * (comSz + 3), comSz, P.panelSub, optCenter);
    }
    if (round.msgIndex < MESSAGES_PER_ROUND - 1) {
      const nb = layout.nextBtn;
      const midY = drawButton(r, nb, 'strong', s.pressedNext, s.focusZone === 'btn', 10);
      r.text(texts.nextBtn, nb.x + nb.width / 2, midY, fontSize(13.5, px), inkOf(r.theme, 'strong'), optBold);
    }
  } else {
    // Active puzzle cells: stamped sign above, hand-like blue-black letter below.
    const { cellW, cellH, startY } = cellMetrics(st, rows.length, maxRowLen);
    const letterSz = fontSize(Math.min(21, cellH * 0.4, cellW * 0.62), px);
    let glyphSize = Math.max(10, Math.min(24, cellH * 0.45, cellW * 0.68));
    glyphSize = Math.max(9.5, Math.min(glyphSize, cellH - letterSz - 4.5));
    const pressDy = Math.max(0.55, glyphSize * 0.032);

    for (let rIdx = 0; rIdx < rows.length; rIdx++) {
      const row = rows[rIdx];
      let units = 0;
      for (let cIdx = 0; cIdx < row.cells.length; cIdx++) {
        units += row.cells[cIdx].ch === ' ' ? SPACE_UNIT : 1;
      }
      const rowW = units * cellW;
      let cursorX = st.x + (st.width - rowW) / 2;
      const ry = startY + rIdx * cellH;
      const gy = ry + Math.max(glyphSize * 0.5 + 1.5, cellH * 0.27);
      const ly = ry + cellH - Math.max(letterSz * 0.5 + 2.8, cellH * 0.24);

      for (let cIdx = 0; cIdx < row.cells.length; cIdx++) {
        const cell = row.cells[cIdx];
        if (cell.ch === ' ') {
          // Word gap of 0.8 cell width with nothing drawn inside.
          cursorX += SPACE_UNIT * cellW;
          continue;
        }
        const cellX = cursorX;
        const cx = cellX + cellW * 0.5;
        cursorX += cellW;

        if (cell.sym < 0) {
          // Apostrophe and comma drawn as they are, with no box and no underline.
          const py = cell.ch === ',' ? ry + cellH * 0.78 : ry + cellH * 0.56;
          r.text(cell.ch, cx, py + pressDy, letterSz, pressInk, optBold);
          r.text(cell.ch, cx, py, letterSz, signInk, optBold);
          continue;
        }

        const sym = cell.sym;
        const isLit = sym === s.selectedSym;
        const isLocked = round.locked[sym];
        const isWrong = round.wrong[sym];
        const guessed = round.pairs[sym];
        const boxX = cellX + 1;
        if (isWrong) {
          r.rect(boxX, ry + 1, cellW - 2, cellH - 2, P.inkWrongTint, optR4);
          r.rect(boxX, ry + 1, cellW - 2, cellH - 2, P.inkWrong, optR4S15);
        } else if (isLit) {
          r.rect(boxX, ry + 1, cellW - 2, cellH - 2, dark ? P.paperLitNight : P.paperLitDay, optR4);
          r.rect(boxX, ry + 1, cellW - 2, cellH - 2, P.brassDark, optR4S2);
        } else if (isLocked) {
          r.rect(boxX, ry + 1, cellW - 2, cellH - 2, dark ? P.paperFixedNight : P.paperFixedDay, optR4);
        }
        if (s.focusZone === 'msg' && sym === s.msgCursor) {
          r.rect(boxX - 1, ry, cellW, cellH, P.focusDark, optR4S2);
        }
        // Stamped-in sign (light offset pass inside drawGlyph2D gives pressed-ink look).
        drawGlyph2D(r, sym, cx, gy, glyphSize, isWrong ? P.inkWrong : signInk, pressInk);

        if (guessed >= 0) {
          // Slightly pressed-in letter highlight beneath the ink.
          r.text(LETTERS[guessed], cx, ly + pressDy, letterSz, pressInk, optBold);
          r.text(LETTERS[guessed], cx, ly, letterSz, isWrong ? P.inkWrong : handInk, optBold);
          if (isLocked) {
            // Subtle brass corner pin dot instead of an underline for fixed letters.
            r.circle(boxX + cellW - 5, ry + 4.5, 1.8, P.brassDark);
          } else if (isWrong) {
            // Shape cue besides colour for wrong letters.
            r.line(boxX + cellW - 7, ry + 3, boxX + cellW - 3, ry + 7, 1.6, P.inkWrong);
            r.line(boxX + cellW - 3, ry + 3, boxX + cellW - 7, ry + 7, 1.6, P.inkWrong);
          }
        } else {
          // Underline only under cells with a letter to find.
          r.line(
            cx - cellW * 0.3, ry + cellH - 2.6,
            cx + cellW * 0.3, ry + cellH - 2.6,
            isLit ? 2.2 : 1.5,
            isLit ? P.brassDark : P.paperEdgeNight,
          );
        }
      }
    }
  }

  // Frequency table for Difficile mode.
  if (layout.freq) {
    const fq = layout.freq;
    r.rect(fq.x, fq.y, fq.width, fq.height, dark ? P.panelNight : P.panelDay, optR6);
    r.rect(fq.x, fq.y, fq.width, fq.height, P.brassDark, optR6S2);
    const items = s.freq;
    const perRow = Math.min(9, Math.max(1, Math.ceil(items.length / 2)));
    const rowsF = items.length > perRow ? 2 : 1;
    const slotW = (fq.width - 10) / perRow;
    const slotH = (fq.height - 4) / rowsF;
    const fSz = fontSize(12.2, px);
    const fGlyph = Math.min(13, slotH - 3);
    for (let i = 0; i < Math.min(18, items.length); i++) {
      const it = items[i];
      const rI = Math.floor(i / perRow);
      const cI = i % perRow;
      const fx = fq.x + 5 + cI * slotW;
      const fy = fq.y + 2 + rI * slotH;
      const lit = it.sym === s.selectedSym;
      if (lit) r.rect(fx + 1, fy + 1, slotW - 2, slotH - 2, dark ? P.paperLitNight : P.paperLitDay, optR4);
      drawGlyph2D(r, it.sym, fx + fGlyph * 0.55 + 2, fy + slotH / 2, fGlyph, P.panelInk);
      r.text(String(it.count), fx + fGlyph + 8, fy + slotH / 2, fSz, P.panelInk, optLeft);
    }
  }

  // Letters drawn over the round ivory keys (in both 2D and 3D).
  const keySz = fontSize(layout.wide ? 14 : 15, px);
  for (let i = 0; i < ALPHA_SIZE; i++) {
    const k = layout.keys[i];
    const cx = k.x + k.width / 2;
    const cy = k.y + k.height / 2 + (s.pressedKey === i ? 1.6 : -0.8);
    const used = round.pairs.includes(i);
    if (s.focusZone === 'key' && s.keyCursor === i) {
      const rad = Math.min(k.width, k.height) * 0.48;
      r.circle(cx, k.y + k.height / 2, rad + 2.5, P.focusDark, optS3);
      r.circle(cx, k.y + k.height / 2, rad + 1, P.focusLight, optS25);
    }
    r.text(LETTERS[i], cx, cy, keySz, used ? P.ivoryInkUsed : P.ivoryInk, optBold);
    if (used) {
      // Subtle dot under used letters so colour is not the only cue.
      r.circle(cx, cy + keySz * 0.62, 1.8, P.ivoryInkUsed);
    }
  }

  // Engraved signs & pointer overlay on top of the rotating 3D gear wheel.
  if (is3D) {
    drawEngravedWheelSigns(r, layout.wheel.cx, layout.wheel.cy, layout.wheel.r, s.wheelAngle);
  }
  const b = layout.badge;
  const bSz = fontSize(12.2, px);
  r.text(`${round.msgIndex + 1}/${MESSAGES_PER_ROUND}`, b.x + b.width / 2, b.y + b.height * 0.3, bSz, P.focusLight, optBold);
  r.text(formatTime(s.elapsedMs), b.x + b.width / 2, b.y + b.height * 0.72, bSz, P.brassHi, optCenter);

  // Action buttons: Erase, Undo (shared drawUndo), Hint, Check.
  const cfg = LEVELS[round.level];
  const readyFace = faceOf(r.theme, 'ready');
  for (let i = 0; i < BUTTON_IDS.length; i++) {
    const id = BUTTON_IDS[i];
    const btn = layout.buttons[id];
    const focused = s.focusZone === 'btn' && s.btnCursor === i && !round.msgWon;
    const held = s.pressedBtn === id;
    const bFont = fontSize(btn.width < 92 ? 12.2 : 12.6, px);
    if (id === 'undo') {
      drawUndo(r, btn, s.canUndo && !round.msgWon ? 'ready' : 'flat', held, focused, bFont, 10, texts.buttons.undo);
      continue;
    }
    const disabled =
      round.msgWon ||
      (id === 'hint' && round.hintsLeft <= 0) ||
      (id === 'check' && !cfg.autoCheck && round.checksLeft <= 0);
    const look = focused ? 'strong' : disabled ? 'flat' : 'ready';
    const midY = drawButton(r, btn, look, held, focused, 10);
    const ink = focused ? inkOf(r.theme, 'strong') : disabled ? inkOf(r.theme, 'flat') : readyFace.ink;
    const label =
      id === 'hint'
        ? `${texts.buttons.hint} ${round.hintsLeft}`
        : id === 'check' && !cfg.autoCheck
          ? `${texts.buttons.check} ${round.checksLeft}`
          : texts.buttons[id];
    r.text(label, btn.x + btn.width / 2, midY, bFont, ink, optBold);
  }
}
