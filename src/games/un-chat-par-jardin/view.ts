/** The 2D sheet: the village seen from the sky, with the faces of its cats. */
import { hex, luminance, mix, withAlpha } from '../../gl/color';
import { roundOf } from '../../gl/options';
import type { Color, Renderer } from '../../gl/types';
import { woodsOf } from '../../gl/wood';
import type { Sheet } from '../../grids/game';
import { boardOf, type Board, cellRect } from '../../grids/layout';
import { drawFlatMarks, WRONG } from '../../grids/marks';
import type { Border } from '../../grids/zones';
import { type Coat, COATS, EYE, GARDENS, drawHeart, HEDGE, hedgesOf, hopOf, lanternsOf, LIT, type Mood, moodOf, NOSE, outlinesOf, PAW, POST, stepsIn, TWIG, UNLIT } from './gardens';
import { CAT, NONE, type Village } from './rules';

export const boardFor = ({ columns, rows }: Pick<Village, 'columns' | 'rows'>): Board => boardOf(columns, rows, 0.34, 0.34);

const MEADOW = { day: [hex(0x9cc46a), hex(0x8fb95e)], evening: [hex(0x2f4a35), hex(0x294230)] } as const;
const WALL = hex(0xb9ab95);
const WALL_DARK = hex(0x85775f);
const DEEP = GARDENS.map(({ ground }) => mix(ground, EYE, 0.12));
const [SHADE, STEP, GLOW, NIGHT]: readonly Color[] = [withAlpha(EYE, 0.28), withAlpha(PAW, 0.62), withAlpha(LIT, 0.45), [0.05, 0.07, 0.2, 0.3]];
const HEDGE_LIGHT = mix(HEDGE, hex(0xd8f0a0), 0.35);

/** A face of about 2 x `reach`. */
export function drawFace(r: Renderer, { fur, chest, mark, eyes }: Coat, x: number, y: number, reach: number, face: Mood['face'] = 'calm'): void {
  if (face === 'cross') {
    // Its ears lie flat, to the sides.
    for (const side of [-1, 1]) {
      r.poly([x + side * reach * 1.42, y - reach * 0.62, x + side * reach * 0.3, y - reach * 0.94, x + side * reach * 0.94, y - reach * 0.02], EYE);
      r.poly([x + side * reach * 1.26, y - reach * 0.57, x + side * reach * 0.4, y - reach * 0.8, x + side * reach * 0.9, y - reach * 0.12], fur);
    }
  } else
  for (const side of [-1, 1]) {
    // First their edge.
    r.poly([x + side * reach * 0.98, y - reach * 1.12, x + side * reach * 0.12, y - reach * 0.72, x + side * reach * 1.02, y - reach * 0.06], EYE);
    r.poly([x + side * reach * 0.88, y - reach * 0.96, x + side * reach * 0.22, y - reach * 0.66, x + side * reach * 0.9, y - reach * 0.1], fur);
    r.poly([x + side * reach * 0.78, y - reach * 0.78, x + side * reach * 0.42, y - reach * 0.6, x + side * reach * 0.78, y - reach * 0.32], NOSE);
  }
  r.circle(x, y, reach, EYE);
  r.circle(x, y, reach * 0.9, fur);
  for (const way of [-1, 0, 1]) r.line(x + way * reach * 0.24, y - reach * 0.76, x + way * reach * 0.16, y - reach * 0.44, reach * 0.12, mark);
  r.circle(x - reach * 0.2, y + reach * 0.4, reach * 0.3, chest);
  r.circle(x + reach * 0.2, y + reach * 0.4, reach * 0.3, chest);
  for (const side of [-1, 1]) {
    const [ex, ey] = [x + side * reach * 0.4, y - reach * 0.06];
    if (face === 'happy') {
      // Closed, as two small roofs.
      const line = luminance(fur) < 0.1 ? chest === fur ? eyes : LIGHT : EYE;
      r.line(ex - reach * 0.2, ey + reach * 0.08, ex, ey - reach * 0.12, reach * 0.11, line);
      r.line(ex + reach * 0.2, ey + reach * 0.08, ex, ey - reach * 0.12, reach * 0.11, line);
    } else {
      r.circle(ex, ey, reach * 0.24, EYE);
      r.circle(ex, ey, reach * 0.19, eyes);
      r.circle(ex, ey, reach * 0.1, EYE);
      if (face === 'cross') {
        r.line(ex + side * reach * 0.26, ey - reach * 0.34, ex - side * reach * 0.24, ey - reach * 0.12, reach * 0.17, fur);
        r.line(ex + side * reach * 0.24, ey - reach * 0.28, ex - side * reach * 0.22, ey - reach * 0.08, reach * 0.08, EYE);
      }
    }
    r.line(x + side * reach * 0.52, y + reach * 0.36, x + side * reach * 1.12, y + reach * 0.26, reach * 0.06, EYE);
    r.line(x + side * reach * 0.52, y + reach * 0.48, x + side * reach * 1.08, y + reach * 0.56, reach * 0.06, EYE);
  }
  r.circle(x, y + reach * 0.24, reach * 0.12, NOSE);
}

function drawCross(r: Renderer, x: number, y: number, reach: number, wide: number, color: Color): void {
  r.line(x - reach, y - reach, x + reach, y + reach, wide, color);
  r.line(x + reach, y - reach, x - reach, y + reach, wide, color);
}
export function drawSteps(r: Renderer, x: number, y: number, size: number, color: Color): void {
  r.circle(x, y + size * 0.1, size * 0.13, color);
  for (const way of [-1, 0, 1]) r.circle(x + way * size * 0.14, y - size * (way ? 0.06 : 0.12), size * 0.062, color);
}

export function drawBrush(r: Renderer, value: number, x: number, y: number, size: number): void {
  if (value === CAT) drawFace(r, COATS[0], x, y + size * 0.05, size * 0.42);
  else drawCross(r, x, y, size * 0.24, size * 0.1, TWIG);
}

/** What grows in a cell, near its corners: the middle is for the cat. `x`, `y`: its first corner. */
function drawPlant(r: Renderer, own: number, at: number, x: number, y: number, s: number): void {
  const { plant, tint, heart } = GARDENS[own];
  const flip = at % 2 === 0;
  for (let i = 0; i < 2; i++) {
    const px = x + s * (i === 0 ? 0.17 : 0.83), py = y + s * ((i === 0) === flip ? 0.2 : 0.8);
    if (plant === 'daisies') {
      // 1.257: a fifth of a turn.
      for (let petal = 0; petal < 5; petal++) r.circle(px + Math.cos(petal * 1.257) * s * 0.055, py + Math.sin(petal * 1.257) * s * 0.055, s * 0.038, tint);
      r.circle(px, py, s * 0.036, heart);
    } else if (plant === 'lavender') {
      for (const way of [-1, 0, 1]) r.line(px + way * s * 0.06, py + s * 0.08, px + way * s * 0.075, py - s * 0.08, s * 0.045, tint);
    } else if (plant === 'pebbles') {
      r.circle(px, py, s * 0.07, tint);
      r.circle(px + s * 0.09 * (i ? -1 : 1), py + s * 0.05, s * 0.045, tint);
      r.circle(px, py - s * 0.012, s * 0.045, heart);
    } else if (plant === 'roses') {
      r.circle(px, py, s * 0.1, heart);
      r.circle(px - s * 0.03, py - s * 0.03, s * 0.045, tint);
      r.circle(px + s * 0.04, py + s * 0.02, s * 0.045, tint);
    } else if (plant === 'slabs') {
      r.rect(px - s * 0.1, py - s * 0.09, s * 0.2, s * 0.18, tint, roundOf(2, 1.4));
    } else if (plant === 'pumpkins') {
      r.circle(px - s * 0.04, py, s * 0.07, tint);
      r.circle(px + s * 0.04, py, s * 0.07, tint);
      r.line(px, py - s * 0.05, px + s * 0.03, py - s * 0.11, s * 0.035, heart);
    } else if (plant === 'lettuces') {
      r.circle(px, py, s * 0.095, tint);
      r.circle(px, py, s * 0.05, heart);
    } else {
      r.line(px - s * 0.09, py, px + s * 0.09, py, s * 0.028, tint);
      r.line(px - s * 0.045, py - s * 0.078, px + s * 0.045, py + s * 0.078, s * 0.028, tint);
      r.line(px + s * 0.045, py - s * 0.078, px - s * 0.045, py + s * 0.078, s * 0.028, tint);
    }
  }
}

function drawBorders(r: Renderer, { left, top, pitch }: Board, borders: readonly Border[], wide: number, color: Color, shift = 0): void {
  for (const { column, row, long, across } of borders) {
    const [x, y] = [left + column * pitch, top + row * pitch + shift];
    r.line(x, y, across ? x + long * pitch : x, across ? y : y + long * pitch, wide, color);
  }
}

/** Over every cat: where, and since when. Emptied at each frame. */
const hearts: number[] = [];
const LIGHT = hex(0xfaf4e8);

export function drawFlat(r: Renderer, sheet: Sheet<Village>): void {
  const { board, puzzle, values, since, right, wrong, hint, finish } = sheet;
  const { columns, garden } = puzzle;
  const { pitch, tray, left, top } = board;
  const calm = r.reducedMotion;
  const meadow = r.theme.dark ? MEADOW.evening : MEADOW.day;
  // Further than the view: the page shows it on the whole screen.
  for (let i = -12; i < 28; i++) r.rect(-900, i * 30, 2160, 30.5, meadow[i & 1]);
  r.rect(tray.x + 2, tray.y + 4, tray.width - 4, tray.height - 4, SHADE, roundOf(9));
  r.rect(tray.x + 2, tray.y + 2, tray.width - 4, tray.height - 5, WALL_DARK, roundOf(9));
  r.rect(tray.x + 2, tray.y + 2, tray.width - 4, tray.height - 8, WALL, roundOf(9));

  const steps = stepsIn(sheet);
  for (let at = 0; at < values.length; at++) {
    const { x, y } = cellRect(board, at);
    const own = garden[at];
    r.rect(x, y, pitch + 0.4, pitch + 0.4, (at % columns + Math.floor(at / columns)) % 2 ? GARDENS[own].ground : DEEP[own]);
    drawPlant(r, own, at, x, y, pitch);
  }
  drawBorders(r, board, hedgesOf(puzzle), Math.max(4.5, pitch * 0.13), HEDGE);
  drawBorders(r, board, hedgesOf(puzzle), Math.max(1.6, pitch * 0.04), HEDGE_LIGHT, -1);
  r.rect(left - 2, top - 2, columns * pitch + 4, columns * pitch + 4, HEDGE, roundOf(4, 4));

  const outlines = outlinesOf(puzzle);
  const { mark, markRim } = woodsOf(r.theme);
  if (finish < 0) for (const part of wrong?.parts ?? hint?.parts ?? []) {
    drawBorders(r, board, outlines[part], 7, wrong?.parts ? COATS[2].chest : markRim);
    drawBorders(r, board, outlines[part], 4, wrong?.parts ? WRONG : mark);
  }
  if (finish >= 0) r.rect(left - 4, top - 4, columns * pitch + 8, columns * pitch + 8, NIGHT, roundOf(5));
  lanternsOf(puzzle).forEach((at, own) => {
    const { x, y } = cellRect(board, at);
    const lit = right[2 * columns + own] >= 0;
    const [lx, ly, size] = [x + pitch * 0.13, y + pitch * 0.13, pitch * 0.13];
    if (lit) r.circle(lx, ly, size * (finish >= 0 ? 2.6 : 1.7), GLOW);
    r.circle(lx, ly, size, POST);
    r.circle(lx, ly, size * 0.68, lit ? LIT : UNLIT);
  });
  for (let at = 0; at < values.length; at++) {
    const { x, y } = cellRect(board, at);
    const [cx, cy] = [x + pitch / 2, y + pitch / 2];
    if (values[at] === CAT) {
      const grown = calm ? 1 : Math.min(1, 0.5 + since[at] * 3.4);
      const { face, hop, turn, lean, side, wide, heart } = moodOf(sheet, at, calm);
      const up = (hopOf(finish, Math.floor(at / columns), calm) * 0.2 + hop * 0.5) * pitch;
      r.circle(cx, cy + pitch * 0.07, pitch * 0.38, SHADE);
      drawFace(r, COATS[garden[at]], cx + (Math.sin(turn) * 0.1 + lean * 0.4 + side) * pitch, cy + pitch * 0.06 - up, pitch * 0.36 * grown * (0.5 + wide / 2), face);
      if (heart >= 0) hearts.push(cx, cy, heart);
    } else if (values[at] === NONE) drawCross(r, cx, cy, pitch * 0.14, Math.max(2.6, pitch * 0.07), TWIG);
    else if (steps[at]) drawSteps(r, cx, cy, pitch, STEP);
  }
  drawFlatMarks(r, sheet);
  for (let i = 0; i < hearts.length; i += 3) drawHeart(r, hearts[i], hearts[i + 1], pitch, hearts[i + 2]);
  hearts.length = 0;
}
