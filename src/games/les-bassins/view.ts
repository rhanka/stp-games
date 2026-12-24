/** The 2D sheet: the garden cut open, as on a plan. Walls around the basins, and the water at its level. */
import { hex, mix, withAlpha } from '../../gl/color';
import { roundOf } from '../../gl/options';
import type { Color, Renderer } from '../../gl/types';
import type { Sheet } from '../../grids/game';
import { boardOf, type Board } from '../../grids/layout';
import { drawFlatMarks } from '../../grids/marks';
import { type Border, bordersOf, keptFor } from '../../grids/zones';
import { DRY, type Ponds, WATER } from './rules';

/** In front of the rows and above the columns: the numbers. */
export const EDGE = 1.25;
export const boardFor = ({ columns, rows }: Pick<Ponds, 'columns' | 'rows'>): Board => boardOf(columns, rows, EDGE, 0.3, undefined, 0.14);
/** The walls, around the grid too. */
export const wallsOf = keptFor<Ponds, Border[]>(({ columns, rows, basin }) => bordersOf(columns, rows, (a, b) => (a < 0 ? -1 : basin[a]) !== (b < 0 ? -1 : basin[b])));

export const BOLD = { weight: 'bold' } as const;
export const INK = hex(0x1d2f38);
export const PLATE = hex(0xf5efdf);
export const LIT = hex(0xffd873);
export const RED = hex(0xb3261c);
const WHITE = hex(0xffffff);
export const [DEEP, MIDDLE, LIGHT] = [hex(0x1b6f92), hex(0x2f97b8), hex(0x9fe0e8)];

const DAY = { lawn: hex(0x86ad58), blade: hex(0x74994b), bed: hex(0xe4d8bc), joint: hex(0xd3c4a2), wall: hex(0x6d665c), cap: hex(0x958c7e), dry: hex(0xa08c68), soil: hex(0x7a5a3e), shade: withAlpha(INK, 0.22) };
const EVENING: typeof DAY = { lawn: hex(0x2c4340), blade: hex(0x355049), bed: hex(0x6a6a68), joint: hex(0x5c5c5c), wall: hex(0x23262d), cap: hex(0x3c414a), dry: hex(0xb7ab8e), soil: hex(0x3a322e), shade: withAlpha(hex(0x050a10), 0.4) };

export type Told = 'right' | 'wrong' | 'shown' | null;
/** Four petals and a heart. */
function drawDaisy(r: Renderer, x: number, y: number, size: number, kind: number, leaf: Color): void {
  r.circle(x, y + size * 0.7, size * 1.3, leaf);
  for (const [across, down] of PETALS_AT) r.circle(x + across * size, y + down * size, size * 0.72, PETALS[kind % 3]);
  r.circle(x, y, size * 0.5, kind % 3 === 2 ? WHITE : LIT);
}
const PETALS_AT = [[-0.7, 0], [0.7, 0], [0, -0.7], [0, 0.7]] as const;
export const PETALS = [hex(0xf39ab5), hex(0xfff3f0), hex(0xf6c445)];

/** What the number of a line says besides its value. */
export function toldOf({ right, wrong, hint }: Sheet<Ponds>, part: number): Told {
  if (wrong?.parts?.includes(part)) return 'wrong';
  if (hint?.parts?.includes(part)) return 'shown';
  return right[part] >= 0 ? 'right' : null;
}

/** A number on its plate. When it is right, a flame and a hook; when it is wrong, a red plate and a cross: each has its shape. */
export function drawNumber(r: Renderer, told: Told, value: number, x: number, y: number, reach: number, least = 0): void {
  r.circle(x, y, reach, INK);
  r.circle(x, y, reach * 0.88, told === 'right' ? LIT : told === 'wrong' ? RED : told === 'shown' ? WHITE : PLATE);
  if (told === 'shown') r.circle(x, y, reach * 0.74, LIT);
  r.text(String(value), x, y + reach * 0.04, Math.max(least, reach * 1.25), told === 'wrong' ? WHITE : INK, BOLD);
  const [mx, my, m] = [x + reach * 0.82, y - reach * 0.72, reach * 0.3];
  if (told !== 'right' && told !== 'wrong') return;
  r.circle(mx, my, m * 1.5, INK);
  if (told === 'right') {
    r.line(mx - m * 0.8, my, mx - m * 0.15, my + m * 0.65, reach * 0.13, LIT);
    r.line(mx - m * 0.15, my + m * 0.65, mx + m * 0.85, my - m * 0.65, reach * 0.13, LIT);
  } else for (const way of [-1, 1]) r.line(mx - m * 0.65, my - way * m * 0.65, mx + m * 0.65, my + way * m * 0.65, reach * 0.13, WHITE);
}

/** The place of a number: before its row, or above its column. In cells. */
export const numberAt = ({ rows }: Ponds, part: number): readonly [column: number, row: number] => (part < rows ? [-1.18, part] : [part - rows, -1.18]);

export function drawBrush(r: Renderer, value: number, x: number, y: number, size: number): void {
  const reach = size * 0.42;
  if (value === WATER) {
    r.poly([x, y - reach * 1.15, x + reach * 0.62, y - reach * 0.1, x - reach * 0.62, y - reach * 0.1], DEEP);
    r.circle(x, y + reach * 0.25, reach * 0.72, DEEP);
    r.circle(x, y + reach * 0.25, reach * 0.54, MIDDLE);
    r.circle(x - reach * 0.2, y + reach * 0.2, reach * 0.16, LIGHT);
    return;
  }
  r.rect(x - reach, y - reach, reach * 2, reach * 2, INK, roundOf(size * 0.12));
  r.rect(x - reach * 0.86, y - reach * 0.86, reach * 1.72, reach * 1.72, DAY.bed, roundOf(size * 0.1));
  drawDry(r, x, y, size * 0.9, INK);
}
/** Two crossed twigs: nothing will come here. */
function drawDry(r: Renderer, x: number, y: number, size: number, color: Color): void {
  for (const way of [-1, 1]) r.line(x - size * 0.2, y - way * size * 0.2, x + size * 0.2, y + way * size * 0.2, Math.max(1.6, size * 0.09), color);
}

/** The finished garden, on its stone of the path. */
export function drawPlan(r: Renderer, ponds: Ponds, x: number, y: number, size: number): void {
  const { columns, solution } = ponds;
  const side = size / columns;
  r.rect(x, y, size, size, DAY.bed, roundOf(size * 0.08));
  solution.forEach((value, at) => { if (value === WATER) r.rect(x + (at % columns) * side, y + Math.floor(at / columns) * side, side + 0.3, side + 0.3, MIDDLE); });
  for (const { column, row, long, across } of wallsOf(ponds)) r.line(x + column * side, y + row * side, x + (column + (across ? long : 0)) * side, y + (row + (across ? 0 : long)) * side, 1.6, DAY.wall);
}

/** The end: a wave of light that goes up from row to row. */
export const shineOf = (finish: number, row: number, rows: number, calm: boolean): number => {
  if (finish < 0) return 0;
  if (calm) return 1;
  const time = finish * 2.4 - (rows - 1 - row) * 0.42;
  return Math.max(0, Math.min(1, time));
};

export function drawFlat(r: Renderer, sheet: Sheet<Ponds>): void {
  const { board, puzzle, values, before, since, finish, time } = sheet;
  const { columns, rows, clues, lines } = puzzle;
  const { pitch, left, top } = board;
  const calm = r.reducedMotion;
  const tone = r.theme.dark ? EVENING : DAY;
  r.rect(-900, -400, 2160, 1400, tone.lawn);
  for (let i = 0; i < 150; i++) {
    const [x, y] = [((i * 397) % 1500) - 560, ((i * 211) % 1000) - 260];
    for (let k = -1; k <= 1; k++) r.line(x + k * 3, y, x + k * 6, y - 9, 1.8, tone.blade);
    if (i % 3 === 0) drawDaisy(r, x + 14, y - 4, 2.4, i, tone.blade);
  }
  // Beside the grid, seen on a screen held flat: a bed of flowers on each side, then a way of flat stones.
  for (const x of [-34, 374]) {
    r.rect(x, 44, 26, 276, tone.soil, roundOf(12));
    for (let i = 0; i < 12; i++) drawDaisy(r, x + 8 + (i % 2) * 10, 57 + i * 22.6, 4.6, i, tone.blade);
  }
  for (let i = 0; i < 12; i++) {
    r.circle(432 + Math.sin(i) * 9, -48 + i * 46, 17, tone.wall);
    r.circle(432 + Math.sin(i) * 9, -50 + i * 46, 16, tone.cap);
  }
  r.rect(left - 6, top - 3, columns * pitch + 12, rows * pitch + 12, tone.shade, roundOf(10));
  r.rect(left - 6, top - 6, columns * pitch + 12, rows * pitch + 12, tone.cap, roundOf(10));
  r.rect(left - 2, top - 2, columns * pitch + 4, rows * pitch + 4, tone.bed);
  // The layers: a fine line where one ends and the next begins.
  for (let row = 1; row < rows; row++) r.line(left, top + row * pitch, left + columns * pitch, top + row * pitch, 1.2, tone.joint);
  for (let column = 1; column < columns; column++) for (let i = 0; i < rows * 3; i++) r.line(left + column * pitch, top + (i + 0.3) * pitch / 3, left + column * pitch, top + (i + 0.7) * pitch / 3, 1.2, tone.joint);
  for (let at = 0; at < values.length; at++) {
    const [x, y] = [left + (at % columns) * pitch, top + Math.floor(at / columns) * pitch];
    if (values[at] === DRY) drawDry(r, x + pitch / 2, y + pitch / 2, pitch, tone.dry);
    if (values[at] !== WATER && !(before[at] === WATER && since[at] < 0.3 && !calm)) continue;
    const share = calm ? (values[at] === WATER ? 1 : 0) : values[at] === WATER ? Math.min(1, since[at] * 3.4) : 1 - since[at] / 0.3;
    if (share <= 0) continue;
    // The surface is where nothing of the basin is wet above.
    const surface = !puzzle.above[at].some((one) => one < at - (at % columns) && values[one] === WATER);
    const head = surface ? pitch * 0.14 : 0;
    const tall = (pitch - head) * share;
    r.rect(x - 0.3, y + pitch - tall, pitch + 0.6, tall + 0.3, r.theme.dark ? DEEP : MIDDLE);
    if (surface) {
      const wave = (i: number) => (calm ? 0 : Math.sin(time * 1.6 + (x + i * pitch) * 0.09) * pitch * 0.03);
      for (let i = 0; i < 4; i++) r.line(x + (i * pitch) / 4, y + pitch - tall + wave(i / 4), x + ((i + 1) * pitch) / 4, y + pitch - tall + wave((i + 1) / 4), pitch * 0.09, LIGHT);
    } else r.line(x + pitch * 0.3, y + pitch * 0.4, x + pitch * 0.52, y + pitch * 0.4, 1.8, GLINT);
    const shine = shineOf(finish, Math.floor(at / columns), rows, calm);
    if (shine > 0) for (const [sx, sy] of [[0.3, 0.62], [0.68, 0.34]]) r.circle(x + pitch * sx, y + pitch * sy, pitch * 0.07 * shine, WHITE);
  }
  for (const { column, row, long, across } of wallsOf(puzzle)) {
    const [x, y] = [left + column * pitch, top + row * pitch];
    const [toX, toY] = [x + (across ? long * pitch : 0), y + (across ? 0 : long * pitch)];
    r.line(x, y, toX, toY, 6.4, tone.wall);
  }
  for (const { column, row, long, across } of wallsOf(puzzle)) {
    const [x, y] = [left + column * pitch, top + row * pitch];
    r.line(x, y, x + (across ? long * pitch : 0), y + (across ? 0 : long * pitch), 2.4, tone.cap);
  }
  for (let part = 0; part < lines.length; part++) {
    const [column, row] = numberAt(puzzle, part);
    drawNumber(r, finish >= 0 ? 'right' : toldOf(sheet, part), clues[part], left + (column + 0.5) * pitch + (part < rows ? pitch * 0.02 : 0), top + (row + 0.5) * pitch, Math.min(15, pitch * 0.34));
  }
  drawFlatMarks(r, sheet);
}
const GLINT = mix(MIDDLE, WHITE, 0.4);
