/** The 2D sheet: the plan of the town, with its houses seen from in front, and the birds at the ends of the streets. */
import { hex } from '../../gl/color';
import { roundOf } from '../../gl/options';
import type { Color, Renderer } from '../../gl/types';
import { woodsOf } from '../../gl/wood';
import type { Sheet } from '../../grids/game';
import { boardOf, type Board, cellRect } from '../../grids/layout';
import { bit } from '../../grids/logic';
import { drawFlatMarks, WRONG } from '../../grids/marks';
import { BIRDS, drawBird, drawHouse, GLOW, GOLD, INK, isLit, perchOf, SHADE, WALLS, WHITE } from './houses';
import { birdPart, type Town } from './rules';

export const boardFor = ({ columns, rows }: Pick<Town, 'columns' | 'rows'>): Board => boardOf(columns, rows, 1.02, 0.86);

const DAY = { ground: hex(0xdfe7ee), line: hex(0xd0dae4), town: hex(0xb9c3d2), plot: hex(0xeef3ea), other: hex(0xe3ebdf), note: hex(0x4a4a68), rim: hex(0x97a3b8) };
const EVENING: typeof DAY = { ground: hex(0x23264a), line: hex(0x2b2f56), town: hex(0x3a3f68), plot: hex(0x4b5380), other: hex(0x444b76), note: hex(0xe9e6ff), rim: hex(0x171a36) };
export const BOLD = { weight: 'bold' } as const;

export function drawBrush(r: Renderer, value: number, x: number, y: number, size: number): void {
  drawHouse(r, value, x - size * 0.16, y + size * 0.46, size * 0.94, false);
  r.text(String(value + 1), x + size * 0.34, y + size * 0.2, size * 0.52, INK, BOLD);
}

/** From one height to the next in a row of three, in shares of the cell. */
export const NOTE_STEP = 0.29;

/** What the sign of a bird says of its street. */
export function signOf({ puzzle: { columns }, right, wrong, hint }: Sheet<Town>, bird: number): 'right' | 'wrong' | 'shown' | null {
  const part = birdPart(columns, bird);
  if (wrong?.parts?.includes(part)) return 'wrong';
  if (hint?.parts?.includes(part)) return 'shown';
  return right[bird >> 1] >= 0 ? 'right' : null;
}
/** The number of a bird: a disc, with a mark of its own when something is to be told. */
export function drawSign(r: Renderer, says: ReturnType<typeof signOf>, count: number, x: number, y: number, reach: number): void {
  const { mark, markRim } = woodsOf(r.theme);
  if (says === 'shown') {
    r.circle(x, y, reach * 1.42, markRim);
    r.circle(x, y, reach * 1.3, mark);
  }
  r.circle(x, y, reach * 1.1, INK);
  r.circle(x, y, reach * 0.96, says === 'wrong' ? WRONG : says === 'right' ? GOLD : WHITE);
  r.text(String(count), x, y + reach * 0.04, reach * 1.55, says === 'wrong' ? WHITE : INK, BOLD);
  if (says !== 'right' && says !== 'wrong') return;
  // A hook or a cross beside it: the colour is not alone to tell it.
  const [left, top] = [x + reach * 0.95, y - reach * 0.85];
  r.circle(left, top, reach * 0.62, INK);
  if (says === 'wrong') {
    for (const way of [-1, 1]) r.line(left - reach * 0.24, top - way * reach * 0.24, left + reach * 0.24, top + way * reach * 0.24, reach * 0.17, WHITE);
    return;
  }
  r.line(left - reach * 0.3, top, left - reach * 0.08, top + reach * 0.24, reach * 0.17, WHITE);
  r.line(left - reach * 0.08, top + reach * 0.24, left + reach * 0.32, top - reach * 0.24, reach * 0.17, WHITE);
}
/** A jump each, one after the other. */
export const hopOf = (finish: number, index: number, calm: boolean): number => {
  const time = calm || finish < 0 ? 0 : finish * 1.6 - (index % 7) * 0.13;
  return time > 0 && time < 3 ? Math.abs(Math.sin(time * Math.PI)) : 0;
};

export function drawFlat(r: Renderer, sheet: Sheet<Town>): void {
  const { board, puzzle, values, without, since, right, finish, time } = sheet;
  const { columns, birds } = puzzle;
  const { pitch, left, top } = board;
  const calm = r.reducedMotion;
  const tone = r.theme.dark ? EVENING : DAY;
  // Further than the view: the page shows it on the whole screen. Paving, one row shifted from the next.
  r.rect(-900, -400, 2160, 1400, tone.ground);
  for (let i = -11; i < 28; i++) {
    r.line(-900, i * 36, 1260, i * 36, 1.6, tone.line);
    for (let k = -4; k < 9; k++) r.line(k * 72 + (i & 1) * 36, i * 36, k * 72 + (i & 1) * 36, (i + 1) * 36, 1.6, tone.line);
  }
  const wide = columns * pitch;
  r.rect(left - 5, top - 3, wide + 10, wide + 10, SHADE, roundOf(8));
  r.rect(left - 5, top - 5, wide + 10, wide + 10, tone.rim, roundOf(8));
  r.rect(left - 3, top - 3, wide + 6, wide + 6, tone.town, roundOf(6));
  for (let at = 0; at < values.length; at++) {
    const { x, y } = cellRect(board, at);
    const lit = isLit(sheet, at);
    r.rect(x + 1.5, y + 1.5, pitch - 3, pitch - 3, (at + Math.floor(at / columns) * (columns + 1)) % 2 ? tone.plot : tone.other, roundOf(5));
    if (lit) r.rect(x + 1.5, y + 1.5, pitch - 3, pitch - 3, GLOW, roundOf(5));
    const value = values[at];
    if (value >= 0) {
      const grown = calm ? 1 : Math.min(1, 0.3 + since[at] * 3.2);
      const up = hopOf(finish, (at % columns) + Math.floor(at / columns), calm) * pitch * 0.08;
      drawHouse(r, value, x + pitch * 0.4, y + pitch * 0.93 - up, pitch * 0.9, lit, grown);
      r.circle(x + pitch * 0.8, y + pitch * 0.76, pitch * 0.185, WALLS[value]);
      r.circle(x + pitch * 0.8, y + pitch * 0.76, pitch * 0.16, WHITE);
      r.text(String(value + 1), x + pitch * 0.8, y + pitch * 0.77, pitch * 0.33, INK, BOLD);
    } else if (without[at]) drawNotes(r, without[at], columns, x + pitch / 2, y + pitch * 0.17, y + pitch * 0.85, pitch * NOTE_STEP, pitch * 0.34, tone.note);
  }
  for (let bird = 0; bird < birds.length; bird++) {
    if (!birds[bird]) continue;
    const [column, row, way] = perchOf(columns, bird);
    const [x, y] = [left + (column + 0.5) * pitch, top + (row + 0.5) * pitch];
    const says = signOf(sheet, bird);
    const glad = right[bird >> 1];
    const hop = calm ? 0 : finish >= 0 ? hopOf(finish, bird, calm) : glad >= 0 && glad < 1 ? Math.abs(Math.sin(glad * 9)) * (1 - glad) : Math.max(0, Math.sin(time * 1.3 + bird * 2.1) - 0.93);
    drawBird(r, BIRDS[bird % BIRDS.length], x, y - pitch * (0.26 + hop * 0.2), pitch * 0.42, way);
    drawSign(r, says, birds[bird], x, y + pitch * 0.14, pitch * 0.2);
  }
  drawFlatMarks(r, sheet);
}

/** The heights that are left, each always in the same place: two rows of three, between `top` and `bottom`. */
export function drawNotes(r: Renderer, without: number, count: number, x: number, top: number, bottom: number, step: number, size: number, color: Color): void {
  for (let height = 0; height < count; height++) {
    if (without & bit(height)) continue;
    r.text(String(height + 1), x + ((height % 3) - 1) * step, top + (bottom - top) * (height < 3 ? 0.21 : 0.79), size, color, BOLD);
  }
}
