/** 2D walnut board with brass inlays, enamel dais, stone corner gates and distinct shield/crown pieces. */
import type { Layout } from '../../boards/types';
import { drawPanel } from '../../boards/view';
import { hex } from '../../gl/color';
import { roundOf } from '../../gl/options';
import type { Color, Renderer } from '../../gl/types';
import { BESIEGER, CORNERS, GUARD, MIDDLE, SIZE } from './rules';

export const WALNUT_A: Color = hex(0x8f6441);
export const WALNUT_B: Color = hex(0x865d3c);
export const WALNUT_GRAIN: Color = [0.46, 0.31, 0.19, 0.2];
export const WALNUT_FRAME: Color = hex(0x52311d);
export const BRASS: Color = hex(0xd4b05c);
export const BRASS_DARK: Color = hex(0x9a7a34);
export const ENAMEL: Color = hex(0x20272e);
export const STONE: Color = hex(0xd8d2c6);
export const STONE_SHADE: Color = hex(0xada495);
export const GATE_ARCH: Color = hex(0x241f1c);
export const EBONY: Color = hex(0x181310);
export const EBONY_TOP: Color = hex(0x2b231e);
export const IVORY: Color = hex(0xf6eedf);
export const IVORY_SHADE: Color = hex(0xd8ccb5);
export const CLOTH_DAY: Color = hex(0x363e46);
export const CLOTH_DAY_EDGE: Color = hex(0x293037);
export const CLOTH_NIGHT: Color = hex(0x1c4434);
export const CLOTH_NIGHT_EDGE: Color = hex(0x122d22);

const SHADOW: Color = [0, 0, 0, 0.3];
const BOARD_SHADOW: Color = [0, 0, 0, 0.35];
const STONE_ROUND = roundOf(2);
const RING_THIN = roundOf(0, 1.4);
const RING_MED = roundOf(0, 2);
const RING_BOLD = roundOf(0, 2.6);

// Preallocated polygon buffers: zero allocation per frame.
const octPts = new Array<number>(16);
const diamondPts = new Array<number>(8);
const triPts = new Array<number>(6);
const OCT_COS = [0.9239, 0.3827, -0.3827, -0.9239, -0.9239, -0.3827, 0.3827, 0.9239];
const OCT_SIN = [0.3827, 0.9239, 0.9239, 0.3827, -0.3827, -0.9239, -0.9239, -0.3827];

function fillOctagon(r: Renderer, cx: number, cy: number, rad: number, color: Color): void {
  for (let i = 0; i < 8; i++) {
    octPts[i * 2] = cx + OCT_COS[i] * rad;
    octPts[i * 2 + 1] = cy + OCT_SIN[i] * rad;
  }
  r.poly(octPts, color);
}

function fillDiamond(r: Renderer, cx: number, cy: number, rad: number, color: Color): void {
  diamondPts[0] = cx;
  diamondPts[1] = cy - rad;
  diamondPts[2] = cx + rad;
  diamondPts[3] = cy;
  diamondPts[4] = cx;
  diamondPts[5] = cy + rad;
  diamondPts[6] = cx - rad;
  diamondPts[7] = cy;
  r.poly(diamondPts, color);
}

function fillTri(r: Renderer, x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, color: Color): void {
  triPts[0] = x0;
  triPts[1] = y0;
  triPts[2] = x1;
  triPts[3] = y1;
  triPts[4] = x2;
  triPts[5] = y2;
  r.poly(triPts, color);
}

/** Flush stone castle gate icon readable in greyscale. */
function drawFlatGate(r: Renderer, x: number, y: number, cell: number): void {
  const pad = cell * 0.06;
  const s = cell - pad * 2;
  const gx = x + pad;
  const gy = y + pad;
  r.rect(gx, gy, s, s, STONE, STONE_ROUND);
  r.rect(gx, gy, s, s, STONE_SHADE, RING_THIN);
  const wallY = gy + s * 0.24;
  const wallH = s * 0.54;
  const wallW = s * 0.68;
  const wallX = x + (cell - wallW) / 2;
  r.rect(wallX, wallY, wallW, wallH, STONE_SHADE, STONE_ROUND);
  const mw = wallW * 0.22;
  const mh = s * 0.14;
  r.rect(wallX, wallY - mh + 1, mw, mh, STONE_SHADE);
  r.rect(wallX + (wallW - mw) / 2, wallY - mh + 1, mw, mh, STONE_SHADE);
  r.rect(wallX + wallW - mw, wallY - mh + 1, mw, mh, STONE_SHADE);
  const aw = wallW * 0.48;
  const ax = x + (cell - aw) / 2;
  const ay = wallY + wallH * 0.34;
  const ah = wallH * 0.66;
  r.circle(x + cell / 2, ay + aw * 0.06, aw / 2, GATE_ARCH);
  r.rect(ax, ay + aw * 0.06, aw, ah - aw * 0.06, GATE_ARCH);
  const bar = Math.max(1, s * 0.035);
  r.line(x + cell / 2, ay - aw * 0.36, x + cell / 2, ay + ah - bar, bar, STONE_SHADE);
  r.line(ax + bar, ay + ah * 0.38, ax + aw - bar, ay + ah * 0.38, bar, STONE_SHADE);
}

/** Dark enamel round dais with inlaid brass rings and centre diamond. */
function drawFlatDais(r: Renderer, cx: number, cy: number, cell: number): void {
  const rad = cell * 0.42;
  r.circle(cx, cy, rad + 1.5, BRASS_DARK);
  r.circle(cx, cy, rad, ENAMEL);
  r.circle(cx, cy, rad - 1, BRASS, cell < 42 ? RING_MED : RING_BOLD);
  r.circle(cx, cy, rad * 0.64, BRASS, RING_THIN);
  fillDiamond(r, cx, cy, rad * 0.24, BRASS);
}

/** Besieger = octagonal ebony shield + brass boss; guard = round ivory shield + ebony cross; king = ivory & brass + 4-point crown. */
export function drawFlatPiece(r: Renderer, x: number, y: number, radius: number, piece: number): void {
  r.circle(x, y + radius * 0.14, radius * 0.96, SHADOW);
  if (piece === BESIEGER) {
    fillOctagon(r, x, y, radius, EBONY);
    fillOctagon(r, x, y - radius * 0.04, radius * 0.78, BRASS_DARK);
    fillOctagon(r, x, y - radius * 0.04, radius * 0.68, EBONY_TOP);
    r.circle(x, y - radius * 0.04, radius * 0.36, BRASS_DARK);
    r.circle(x, y - radius * 0.06, radius * 0.28, BRASS);
    r.circle(x - radius * 0.06, y - radius * 0.11, radius * 0.08, IVORY);
    return;
  }
  if (piece === GUARD) {
    r.circle(x, y, radius, EBONY);
    r.circle(x, y - radius * 0.02, radius * 0.86, IVORY_SHADE);
    r.circle(x, y - radius * 0.04, radius * 0.78, IVORY);
    const arm = radius * 0.62;
    const stroke = Math.max(1.8, radius * 0.22);
    r.line(x - arm, y - radius * 0.04, x + arm, y - radius * 0.04, stroke, EBONY);
    r.line(x, y - radius * 0.04 - arm, x, y - radius * 0.04 + arm, stroke, EBONY);
    r.circle(x, y - radius * 0.04, Math.max(1.2, radius * 0.13), BRASS);
    return;
  }
  // King: taller ivory shield base with brass collar and bold plain four-point crown readable at 24 px in grey.
  r.circle(x, y, radius, EBONY);
  r.circle(x, y - radius * 0.02, radius * 0.87, IVORY_SHADE);
  r.circle(x, y - radius * 0.04, radius * 0.79, IVORY);
  r.circle(x, y - radius * 0.04, radius * 0.74, BRASS_DARK, RING_THIN);
  const cw = radius * 1.18;
  const baseY = y + radius * 0.30;
  const bandH = radius * 0.20;
  const topY = baseY - bandH;
  const left = x - cw / 2;
  const tipH = radius * 0.52;
  r.rect(left - 1, topY - 1, cw + 2, bandH + 2.5, EBONY);
  const step = cw / 4;
  for (let i = 0; i < 4; i++) {
    const lx = left + i * step;
    const tipY = topY - tipH * (i === 1 || i === 2 ? 1.06 : 0.88);
    fillTri(r, lx - 0.8, topY + 0.5, lx + step + 0.8, topY + 0.5, lx + step * 0.5, tipY - 1.2, EBONY);
  }
  r.rect(left, topY, cw, bandH, BRASS);
  for (let i = 0; i < 4; i++) {
    const lx = left + i * step;
    const tipY = topY - tipH * (i === 1 || i === 2 ? 1.06 : 0.88);
    fillTri(r, lx, topY + 0.5, lx + step, topY + 0.5, lx + step * 0.5, tipY, BRASS);
    r.circle(lx + step * 0.5, tipY + 0.6, Math.max(0.9, radius * 0.07), IVORY);
  }
  r.line(left + 1, baseY - bandH * 0.48, left + cw - 1, baseY - bandH * 0.48, Math.max(1, radius * 0.07), EBONY);
}

/** Table cloth around the 2D board: dark slate by day, deep green in the evening. */
export function drawFlatGround(r: Renderer, layout: Layout): void {
  const dark = r.theme.dark;
  r.clear(dark ? CLOTH_NIGHT : CLOTH_DAY);
  const edge = dark ? CLOTH_NIGHT_EDGE : CLOTH_DAY_EDGE;
  const band = Math.max(10, Math.min(r.width, r.height) * 0.035);
  r.rect(0, 0, r.width, band, edge);
  r.rect(0, r.height - band, r.width, band, edge);
  r.rect(0, 0, band, r.height, edge);
  r.rect(r.width - band, 0, band, r.height, edge);
  const span = layout.cell * 7;
  r.rect(layout.x - layout.cell / 2 - 11, layout.y - layout.cell / 2 - 7, span + 22, span + 22, BOARD_SHADOW, roundOf(5));
}

export function drawFlat(r: Renderer, layout: Layout): void {
  const { cell } = layout;
  const left = layout.x - cell / 2;
  const top = layout.y - cell / 2;
  const span = cell * 7;
  drawPanel(r, SIZE, layout, WALNUT_FRAME, 2);
  for (let row = 0; row < 7; row++) {
    for (let col = 0; col < 7; col++) {
      const x = left + col * cell;
      const y = top + row * cell;
      r.rect(x, y, cell, cell, (row + col) % 2 === 0 ? WALNUT_A : WALNUT_B);
      r.rect(x + cell * 0.18, y, Math.max(1, cell * 0.06), cell, WALNUT_GRAIN);
      r.rect(x + cell * 0.64, y, Math.max(1, cell * 0.04), cell, WALNUT_GRAIN);
    }
  }
  const lineW = Math.max(1.2, cell * 0.036);
  for (let i = 0; i <= 7; i++) {
    const off = i * cell;
    r.line(left + off, top, left + off, top + span, i === 0 || i === 7 ? lineW * 1.35 : lineW, BRASS);
    r.line(left, top + off, left + span, top + off, i === 0 || i === 7 ? lineW * 1.35 : lineW, BRASS);
  }
  for (const corner of CORNERS) {
    const cx = left + (corner % 7) * cell;
    const cy = top + ((corner / 7) | 0) * cell;
    drawFlatGate(r, cx, cy, cell);
  }
  drawFlatDais(r, left + (MIDDLE % 7) * cell + cell / 2, top + ((MIDDLE / 7) | 0) * cell + cell / 2, cell);
}
