/** The 2D sheet: the beach seen from the sky, the rows of shells, and a plank of driftwood where the sea answers. */
import { hex, mix, withAlpha } from '../../gl/color';
import { roundOf } from '../../gl/options';
import type { Color, Renderer } from '../../gl/types';
import { bit, countOf } from '../../grids/logic';
import type { Sheet } from '../../grids/game';
import { boardOf, type Board } from '../../grids/layout';
import { drawFlatMarks } from '../../grids/marks';
import { answerOf, type Code, lastRow, rowOf } from './rules';
import { drawShell, INK, PEARL, PEBBLE } from './shells';

/** Cells that the plank takes, and the gap before it. */
const GAP = 0.24;
export const plankOf = (columns: number) => 0.36 + columns * 0.42;
export const boardFor = ({ columns, rows }: Pick<Code, 'columns' | 'rows'>): Board => boardOf(columns, rows, 0.24, 0.24, undefined, GAP * 2 + plankOf(columns));
/** Of a pearl on the plank, in cells from the last column of shells. */
export const pearlAt = (index: number) => GAP + 0.39 + index * 0.42;

const DAY = { beach: hex(0xf0d9a8), line: hex(0xe6ca92), sea: hex(0x4fb3bf), wave: hex(0x9fdde0), deepSea: withAlpha(hex(0x14607c), 0.09), damp: hex(0xd6b67f), foam: hex(0xf6fbf6), grass: hex(0x7d9a4c), blade: hex(0x9fb765), bed: hex(0xe2c48b), wet: hex(0xb98f5c), hollow: hex(0xcba870), faint: hex(0xd9b97f), deep: hex(0x9c7445), rim: hex(0xcaa569), wood: hex(0xb3a18a), grain: hex(0x93816b), hole: hex(0x6b5a48), ink: hex(0x4c3622) };
const EVENING: typeof DAY = { beach: hex(0x3a3a4e), line: hex(0x343448), sea: hex(0x1d4257), wave: hex(0x4d7f95), deepSea: withAlpha(hex(0x08182a), 0.09), damp: hex(0x33323f), foam: hex(0x9db7c6), grass: hex(0x42574a), blade: hex(0x556b57), bed: hex(0x4c485a), wet: hex(0x776150), hollow: hex(0x5d5768), faint: hex(0x534e61), deep: hex(0x564334), rim: hex(0x2c2b3b), wood: hex(0x7a6f66), grain: hex(0x625850), hole: hex(0x322b2a), ink: hex(0xf0e2c8) };
const WAVE = [[0, 3, 9, 0], [9, 0, 18, 3], [18, 3, 27, 0], [27, 0, 36, 3]] as const;
/** The edge of the water and of the wet sand, from -1 to 1: never a straight line. */
export const edgeOf = (x: number, shift: number) => Math.sin(x * 1.1 + shift) * 0.55 + Math.sin(x * 2.3 - shift * 1.7) * 0.3 + Math.sin(x * 4.1 + shift) * 0.15;
/** Seconds since a row of the player is full. */
export function agoOf({ puzzle: { columns }, since }: Sheet<Code>, row: number): number {
  let ago = Infinity;
  for (let i = 0; i < columns; i++) ago = Math.min(ago, since[row * columns + i]);
  return ago;
}
/** The wave that brings an answer comes up the sand and goes back, from 0 to 1. */
export function waveOf(sheet: Sheet<Code>): number {
  const row = lastRow(sheet.puzzle, sheet.values);
  const ago = row < 0 ? 9 : agoOf(sheet, row);
  return ago < 1.8 ? Math.sin((ago / 1.8) * Math.PI) ** 2 : 0;
}
const SHADE = withAlpha(INK, 0.24);
const GLOW = withAlpha(hex(0xffe9a8), 0.55);
const RED = hex(0xb52a1e);

export function drawBrush(r: Renderer, value: number, x: number, y: number, size: number, { cursor, without }: Sheet<Code>): void {
  const out = cursor >= 0 && (without[cursor] & bit(value)) !== 0;
  if (out) r.opacity(0.45);
  drawShell(r, value, x, y, size);
  if (!out) return;
  r.opacity(1);
  for (const way of [-1, 1]) r.line(x - size * 0.34, y - way * size * 0.34, x + size * 0.34, y + way * size * 0.34, size * 0.1, RED);
}

/** The shells of the code, as they are found: two rows when there are four. */
export function drawCode(r: Renderer, { code }: Code, x: number, y: number, size: number): void {
  const own = size * 0.5;
  code.forEach((kind, i) => {
    const alone = code.length === 3 && i === 2;
    drawShell(r, kind, x + (alone ? size / 2 : own * (0.5 + (i % 2))), y + own * (0.5 + Math.floor(i / 2)), own);
  });
}

/** Where a small shell stands in a cell when only some can still go there: shares of the cell from its middle. */
export const smallAt = (index: number, count: number): readonly [number, number] => PLACES[count > 4 ? 1 : 0][index];
const PLACES = [
  [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]],
  [[-0.29, -0.2], [0, -0.2], [0.29, -0.2], [-0.29, 0.2], [0, 0.2], [0.29, 0.2]],
] as const;
/** One after the other, at the end. */
export const jumpOf = (finish: number, column: number, calm: boolean) => {
  if (finish < 0 || calm) return 0;
  const time = finish * 1.5 - column * 0.22;
  return time > 0 && time < 2 ? Math.abs(Math.sin(time * Math.PI)) * (1 - time / 2.4) : 0;
};

export function drawFlat(r: Renderer, sheet: Sheet<Code>): void {
  const { board, puzzle, values, without, since, right, finish, cursor } = sheet;
  const { columns, rows, tries, kinds } = puzzle;
  const { pitch, tray, left, top } = board;
  const calm = r.reducedMotion;
  const tone = r.theme.dark ? EVENING : DAY;
  // Further than the view: the page shows it on the whole screen, which is hardly wider than an upright view.
  const [from, to] = r.width > r.height ? [-900, 1260] : [-220, 580];
  r.rect(-900, -400, 2160, 1400, tone.beach);
  for (let i = -1; i < 28; i++) for (let k = Math.floor(from / 150); k * 150 < to; k++) r.line(k * 150 + (i % 2) * 70, i * 34, k * 150 + 80 + (i % 2) * 70, i * 34 + (k % 2 ? 5 : -5), 2.5, tone.line);
  // The water only moves to bring an answer: a sheet that stays the same is not painted again, and the battery lasts.
  const wave = calm ? 0 : waveOf(sheet);
  const tide = wave * 15;
  r.rect(-900, -412, 2160, 374, tone.sea);
  // Waves that come in, one row behind the other.
  for (let row = 0; row < 9; row++) {
    if (row > 3) r.rect(-900, -900 + (9 - row) * 34, 2160, 560, tone.deepSea);
    for (let i = Math.floor(from / 74); i * 74 < to && (row < 6 || r.width > r.height); i++) {
      const [wx, wy] = [i * 74 + (row % 2) * 37 + Math.sin(row + wave) * 7, -58 - row * 34 + tide];
      for (const [ax, ay, bx, by] of WAVE) r.line(wx + ax, wy + ay, wx + bx, wy + by, 2.4, tone.wave);
    }
  }
  // The sand that the last wave has left wet, then the foam: one line that goes up and down.
  for (let i = Math.floor(from / 12); i * 12 < to; i++) {
    const [here, next] = [-1 + edgeOf(i * 0.35, 2) * 9, -1 + edgeOf(i * 0.35 + 0.35, 2) * 9];
    r.rect(i * 12, -34, 12.5, 34 + Math.min(here, next), tone.damp);
    r.line(i * 12, here - 2, i * 12 + 12, next - 2, 6, tone.damp);
  }
  const drift = wave * 0.6;
  for (const [lift, color] of [[0, tone.foam], [7, tone.sea]] as const) for (let i = Math.floor(from / 12); i * 12 < to; i++) {
    const [here, next] = [-15 - lift + tide + edgeOf(i * 0.35, drift) * 7, -15 - lift + tide + edgeOf(i * 0.35 + 0.35, drift) * 7];
    if (lift) r.rect(i * 12, -44, 12.5, 44 + Math.min(here, next), color);
    r.line(i * 12, here - 3, i * 12 + 12, next - 3, 8, color);
  }

  drawGround(r, tone);
  r.rect(tray.x + 1, tray.y + 4, tray.width - 2, tray.height - 4, SHADE, roundOf(12));
  r.rect(tray.x + 1, tray.y + 1, tray.width - 2, tray.height - 4, tone.rim, roundOf(12));
  r.rect(tray.x + 3, tray.y + 3, tray.width - 6, tray.height - 8, tone.bed, roundOf(10));

  const now = finish >= 0 ? lastRow(puzzle, values) : rowOf(puzzle, values);
  const plankX = left + (columns + GAP) * pitch;
  const plankWide = plankOf(columns) * pitch;
  r.rect(plankX, top - pitch * 0.1 + 2, plankWide, (rows + 0.2) * pitch, SHADE, roundOf(8));
  r.rect(plankX, top - pitch * 0.1, plankWide, (rows + 0.2) * pitch, tone.wood, roundOf(8));
  for (let i = 0; i < 3; i++) r.line(plankX + plankWide * (0.12 + i * 0.38), top + pitch * 0.1, plankX + plankWide * (0.14 + i * 0.36), top + (rows - 0.1) * pitch, 1.4, tone.grain);

  for (let row = 0; row < rows; row++) {
    const y = top + row * pitch;
    const own = row === now;
    if (right[row] >= 0) r.rect(left - 3, y + 1, tray.x + tray.width - left - 1, pitch - 2, GLOW, roundOf(10));
    if (own) r.rect(left - 2, y + 1, columns * pitch + 4, pitch - 2, tone.wet, roundOf(9));
    // A line of rope between what the sea has given and what is for the player.
    if (row === tries) for (let i = 0; i < columns * 4; i++) r.line(left + (i + 0.15) * pitch / 4, y + 1.2, left + (i + 0.85) * pitch / 4, y - 1.2, 2.4, tone.grain);
    const later = row > now && now >= 0;
    for (let i = 0; i < columns; i++) {
      const at = row * columns + i;
      const [cx, cy] = [left + (i + 0.5) * pitch, y + pitch / 2];
      const value = values[at];
      // The cell to fill: a ring of light, as round as its hollow.
      if (at === cursor && !sheet.hint && finish < 0) {
        r.circle(cx, cy, pitch * 0.5, RING_SHADE);
        r.circle(cx, cy, pitch * 0.47, RING);
      }
      if (value < 0) {
        r.circle(cx, cy, pitch * 0.38, own ? tone.deep : later ? tone.faint : tone.hollow);
        if (own && without[at]) {
          const open = ((1 << kinds) - 1) & ~without[at];
          const count = countOf(open);
          for (let kind = 0, index = 0; kind < kinds; kind++) if (open & bit(kind)) {
            const [sx, sy] = smallAt(index++, count);
            drawShell(r, kind, cx + sx * pitch, cy + sy * pitch, pitch * (count > 4 ? 0.29 : 0.36));
          }
        }
        continue;
      }
      const grown = calm ? 1 : Math.min(1, 0.6 + since[at] * 3);
      const up = own && finish >= 0 ? jumpOf(finish, i, calm) * pitch * 0.4 : 0;
      r.circle(cx, cy + pitch * 0.05, pitch * 0.4, SHADE);
      drawShell(r, value, cx, cy - up, pitch * 0.86 * grown);
    }
    const answer = answerOf(puzzle, values, row);
    for (let i = 0; i < columns; i++) {
      const [cx, cy] = [left + (columns + pearlAt(i)) * pitch, y + pitch / 2];
      const what = !answer ? 0 : i < answer.pearls ? 1 : i < answer.pearls + answer.pebbles ? 2 : 0;
      const reach = pitch * 0.16;
      r.circle(cx, cy, reach * (what === 1 ? 1.12 : 0.62), later ? tone.grain : tone.hole);
      if (what === 1) {
        r.circle(cx, cy, reach, PEARL);
        r.circle(cx + reach * 0.16, cy + reach * 0.2, reach * 0.66, PINK);
        r.circle(cx - reach * 0.3, cy - reach * 0.32, reach * 0.26, WHITE);
      } else if (what === 2) {
        // Not round: a pebble is known without its colour.
        r.rect(cx - reach * 1.18, cy - reach * 0.62, reach * 2.36, reach * 1.24, PEBBLE, roundOf(reach * 0.6));
        r.line(cx - reach * 0.7, cy - reach * 0.12, cx + reach * 0.6, cy - reach * 0.2, reach * 0.2, VEIN);
      }
    }
  }
  drawFlatMarks(r, sheet, -1);
}
/** Somebody has walked by, and grass holds the sand: around the tray, on every shape of screen. */
function drawGround(r: Renderer, tone: typeof DAY): void {
  for (let i = -9; i < 20; i++) {
    const [x, y] = [i * 46 + 10, 512 + Math.sin(i * 0.7) * 16 + (i & 1 ? 13 : 0)];
    r.rect(x, y, 19, 9, tone.hollow, roundOf(5));
    r.rect(x + 21, y + 1, 7, 7, tone.hollow, roundOf(4));
  }
  for (let i = 0; i < 14; i++) {
    const [x, y] = [i < 7 ? -60 - i * 74 : 420 + (i - 7) * 74, 40 + ((i * 137) % 400)];
    for (let k = -3; k <= 3; k++) r.line(x + k * 2, y, x + k * 6, y - 22 + Math.abs(k) * 4, 2.4, k % 2 ? tone.grass : tone.blade);
  }
}
export const RING = hex(0xffe48a);
const RING_SHADE = withAlpha(INK, 0.5);
const PINK: Color = mix(PEARL, hex(0xf0b8c8), 0.35);
const WHITE = hex(0xffffff);
const VEIN = mix(PEBBLE, WHITE, 0.4);
