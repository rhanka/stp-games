/** The 2D sheet: the same tiles on the workbench, seen from above. */
import { hex, withAlpha } from '../../gl/color';
import { roundOf } from '../../gl/options';
import type { Color, Renderer } from '../../gl/types';
import { drawFrame, drawTable, woodsOf } from '../../gl/wood';
import type { Sheet } from '../../grids/game';
import { boardOf, type Board, cellRect } from '../../grids/layout';
import { drawFlatMarks, WRONG } from '../../grids/marks';
import { OUT, type Picture, TILE } from './rules';
import { BRUSH, drawPicture, FLYING, FLYING_TONES, flyingAt, glazeOf, shineOf, shownPicture, toneOf, turnOf } from './tones';

export const MORTAR: readonly [Color, Color] = [hex(0xd3c09a), hex(0xbca67c)];
export const JOINT = hex(0x8f7850);
export const INK = hex(0x2c1a0f);
export const PLATE = hex(0xf6ead0);
export const GOLD = hex(0xf2bf4c);
const CROSS = hex(0x5d4526);
const [SHADE, SOFT, EDGE]: readonly Color[] = [withAlpha(INK, 0.45), withAlpha(INK, 0.5), withAlpha(INK, 0.25)];
const SHINE: Color = [1, 1, 1, 0.34];
const GLEAM: Color = [1, 1, 0.92, 0.5];
const BOLD = { weight: 'bold' } as const;

/** Room for the numbers before the first cell, in cells. */
export const roomFor = (columns: number): number => (columns > 5 ? 2.72 : 1.62);
export const boardFor = ({ columns, rows }: Pick<Picture, 'columns' | 'rows'>): Board => boardOf(columns, rows, roomFor(columns), 0.28);

/** Every fifth line is counted at a glance: blocks of two tones. */
export const blockOf = (columns: number, at: number): 0 | 1 => (((Math.floor((at % columns) / 5) + Math.floor(at / columns / 5)) % 2) as 0 | 1);
/** Size and step of the numbers of a line, in logical units. Many of them are nearer to each other: they stay on their plate. */
export const numbersOf = (columns: number, count: number) => (columns > 5 ? { size: 16, step: count > 3 ? 15.8 : 16.4 } : { size: 21, step: count > 2 ? 18.5 : 24 });

/** Of a line that follows its numbers: a hook on the wood, at the end of its plate. The gold is not alone to tell it. */
export const HOOK = [[-0.42, 0, -0.1, 0.32], [-0.1, 0.32, 0.46, -0.36]] as const;
function drawHook(r: Renderer, x: number, y: number, size: number): void {
  for (const [x1, y1, x2, y2] of HOOK) r.line(x + x1 * size, y + y1 * size, x + x2 * size, y + y2 * size, size * 0.27, PLATE);
}

/** The sign of a brush: a tile, or a cross. */
export function drawBrush(r: Renderer, value: number, x: number, y: number, size: number): void {
  if (value === TILE) {
    const side = size * 0.72;
    r.rect(x - side / 2, y - side / 2 + 1.5, side, side, SOFT, roundOf(3));
    r.rect(x - side / 2, y - side / 2, side, side, BRUSH, roundOf(3));
    r.rect(x - side / 2 + 2.5, y - side / 2 + 2, side - 5, 2.4, SHINE, roundOf(1.2));
  } else drawCross(r, x, y, size * 0.24, INK);
}
function drawCross(r: Renderer, x: number, y: number, reach: number, color: Color): void {
  const wide = Math.max(1.8, reach * 0.42);
  r.line(x - reach, y - reach, x + reach, y + reach, wide, color);
  r.line(x + reach, y - reach, x - reach, y + reach, wide, color);
}

export function drawFlat(r: Renderer, sheet: Sheet<Picture>): void {
  const { board, puzzle, values, since, right, wrong, hint, cursor } = sheet;
  const { columns, rows, lines, clues } = puzzle;
  const { pitch, left, top, tray } = board;
  const woods = woodsOf(r.theme);
  const calm = r.reducedMotion;
  drawTable(r);
  drawFrame(r, tray.x + 5, tray.y + 5, tray.width - 10, tray.height - 10, woods.frame, 5, 8);
  r.rect(tray.x + 5, tray.y + 5, tray.width - 10, tray.height - 10, woods.frame.edge, roundOf(4));
  r.rect(left - 1.5, top - 1.5, columns * pitch + 3, rows * pitch + 3, JOINT, roundOf(3));

  // In the corner of the numbers: the last picture found.
  const corner = Math.min(left - tray.x, top - tray.y) - 14;
  r.rect(tray.x + 7, tray.y + 7, corner + 4, corner + 4, woods.maple, roundOf(4));
  drawPicture(r, shownPicture(sheet), tray.x + 9, tray.y + 9, corner);
  for (let line = 0; line < lines.length; line++) {
    const row = line < rows;
    const place = row ? line : line - rows;
    const long = row ? left - tray.x - 9 : top - tray.y - 9;
    const [x, y] = row ? [tray.x + 7, top + place * pitch + 1] : [left + place * pitch + 1, tray.y + 7];
    const [wide, tall] = row ? [long, pitch - 2] : [pitch - 2, long];
    const done = right[line] >= 0;
    const lit = cursor >= 0 && lines[line].includes(cursor);
    r.rect(x, y, wide, tall, done ? GOLD : PLATE, roundOf(4));
    r.rect(x, y + tall - 2, wide, 2, EDGE, roundOf(1));
    if (wrong?.parts?.includes(line)) r.rect(x, y, wide, tall, WRONG, roundOf(4, 3));
    else if (hint?.parts?.includes(line) || lit) r.rect(x, y, wide, tall, woods.mark, roundOf(4, 2.5));
    if (done) drawHook(r, row ? tray.x + 3 : x + wide / 2, row ? y + tall / 2 : tray.y + 3, 8);
    const numbers = clues[line];
    const count = Math.max(1, numbers.length);
    const { size, step } = numbersOf(columns, count);
    for (let i = 0; i < count; i++) {
      const back = (count - 1 - i) * step + step * 0.62;
      r.text(String(numbers[i] ?? 0), row ? x + wide - back : x + wide / 2, row ? y + tall / 2 : y + tall - back, size, INK, BOLD);
    }
  }

  for (let at = 0; at < values.length; at++) {
    const { x, y } = cellRect(board, at);
    const middle = [x + pitch / 2, y + pitch / 2] as const;
    r.rect(x + 0.6, y + 0.6, pitch - 1.2, pitch - 1.2, MORTAR[blockOf(columns, at)], roundOf(1.5));
    const turn = turnOf(sheet, at, calm);
    if (turn > 0) {
      // It turns over: thin in the middle of the way, then with its own colour.
      const wide = (pitch - 1.6) * Math.abs(Math.cos(Math.PI * turn));
      const color = turn > 0.5 ? toneOf(puzzle, at) : values[at] === TILE ? glazeOf(puzzle, at) : MORTAR[blockOf(columns, at)];
      r.rect(middle[0] - wide / 2, y + 0.8, wide, pitch - 1.6, color, roundOf(2));
      if (turn === 1) r.rect(x + 3, y + 2.2, pitch - 6, pitch * 0.09, SHINE, roundOf(1));
      const shine = shineOf(sheet, at, calm);
      if (shine > 0) {
        const reach = (pitch - 1.6) * Math.min(1, 0.4 + shine);
        r.rect(middle[0] - reach / 2, middle[1] - reach / 2, reach, reach, GLEAM, roundOf(3));
      }
      continue;
    }
    if (values[at] === TILE) {
      const grown = calm ? 1 : Math.min(1, 0.55 + since[at] * 3.6);
      const side = (pitch - 2) * grown;
      r.rect(middle[0] - side / 2 + 0.6, middle[1] - side / 2 + 1.8, side, side, SHADE, roundOf(3));
      r.rect(middle[0] - side / 2, middle[1] - side / 2, side, side, glazeOf(puzzle, at), roundOf(3));
      r.rect(middle[0] - side / 2 + 3, middle[1] - side / 2 + 2, side - 6, pitch * 0.09, SHINE, roundOf(1));
    } else if (values[at] === OUT) drawCross(r, ...middle, pitch * 0.17, CROSS);
  }
  if (sheet.finish >= 0 && !calm) for (let i = 0; i < FLYING; i++) {
    const { x, z, up, size: own } = flyingAt(sheet.finish, i, columns);
    if (own > 0) r.rect(left + (columns / 2 + x - own / 2) * pitch, top + (rows / 2 + z - up * 0.5 - own / 2) * pitch, own * pitch, own * pitch, FLYING_TONES[i % FLYING_TONES.length], roundOf(2));
  }
  drawFlatMarks(r, sheet);
}

