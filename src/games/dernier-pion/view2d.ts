/** The board of pegs seen from above, and what both views share. */
import { hex, mix } from '../../gl/color';
import type { Color, Renderer } from '../../gl/types';
import type { Shown } from '../../tiles/game';
import type { Grid, Room } from '../../tiles/layout';
import type { Board } from '../../tiles/rules';
import { drawStar } from '../../tiles/ui';
import { BEYOND, ease } from '../../tiles/numbers';
import { isPeg, type Jump, type Pegs } from './rules';

export const C = {
  cloth: hex(0xf3e7d3), check: hex(0xd9584c), night: hex(0x5b3b46), nightCheck: hex(0x8a3440),
  board: hex(0x7d4a2b), light: hex(0xa9693f), edge: hex(0x55301b), hole: hex(0x2f1a10), star: hex(0xffc93c), starEdge: hex(0x99610d),
  face: hex(0xf6cfa2), eye: hex(0x2a1a16), cheek: hex(0xee9a7c), gold: hex(0xffc83a), goldDark: hex(0xa66a0c), ring: hex(0xfff6dc),
  /** Of a peg, by its place: a jump of two tiles never changes it. */
  pegs: [hex(0xe2483d), hex(0x2f7fc4), hex(0xf0b32e), hex(0x3d9a5c)], dark: [hex(0x8c211b), hex(0x17466f), hex(0x8d5f0a), hex(0x1c5733)],
};
export const colorOf = (cell: number, width: number): number => (cell % width) % 2 + 2 * (Math.floor(cell / width) % 2);

/** The jump between two positions, or null. */
export function jumpOf(from: string, to: string, board: Board): Jump | null {
  if (from === to) return null;
  const gone: number[] = [];
  let end = -1;
  for (let cell = 0; cell < board.tiles.length; cell++) {
    if (isPeg(from, cell) && !isPeg(to, cell)) gone.push(cell);
    else if (!isPeg(from, cell) && isPeg(to, cell)) end = cell;
  }
  if (gone.length !== 2 || end < 0) return null;
  const over = gone.find((cell) => gone.includes(2 * cell - end))!;
  return { from: 2 * over - end, over, to: end };
}

export function drawCloth(r: Renderer, _: Shown, rooms: readonly Room[] | null) {
  const { dark } = r.theme;
  r.clear(dark ? C.night : C.cloth);
  const step = 60;
  const check: Color = [...(dark ? C.nightCheck : C.check).slice(0, 3), dark ? 0.5 : 0.42] as unknown as Color;
  for (let x = -step; x < r.width + step; x += step) r.rect(x, -BEYOND, step / 2, r.height + 2 * BEYOND, check);
  for (let y = -240; y < r.height + BEYOND; y += step) r.rect(-BEYOND, y, r.width + 2 * BEYOND, step / 2, check, { radius: 0.1 });
  // Cups, and biscuits on a plate, above and below the board; two of them beside the head, where the smallest phone shows them whole.
  const table = rooms ? rooms.map(({ x, y, size }, i) => [x, y, 1 - i, size / 80]) : [[36, 20, 1, 0.64], [324, 20, 0, 0.64], [84, -92, 0, 1], [280, -96, 1, 1], [292, 596, 1, 1], [80, 604, 0, 1]];
  for (const [x, y, isCup, k] of table) {
    r.circle(x, y + 3 * k, 36 * k, [0, 0, 0, 0.2]);
    r.circle(x, y, 35 * k, C.ring);
    r.circle(x, y, 30 * k, C.pegs[1], { stroke: 2 * k });
    if (isCup) {
      r.rect(x + 14 * k, y - 4 * k, 20 * k, 8 * k, C.ring, { radius: 4 * k });
      r.circle(x, y, 20 * k, C.pegs[1]);
      r.circle(x, y, 18 * k, C.ring);
      r.circle(x, y, 15 * k, C.light);
    } else for (const [dx, dy] of [[-11, -7], [11, -6], [0, 11]]) {
      r.circle(x + dx * k, y + dy * k, 11 * k, C.board);
      r.circle(x + dx * k, y + dy * k, 9.5 * k, C.star);
      for (const at of [-4, 3]) r.circle(x + (dx + at) * k, y + (dy + at / 2) * k, 1.6 * k, C.board);
    }
  }
}

/** Four marks on the hats, so that the pegs differ without their colours. */
function drawMark(r: Renderer, x: number, y: number, size: number, kind: number) {
  if (kind === 0) r.circle(x, y, size * 0.09, C.ring);
  else if (kind === 1) r.rect(x - size * 0.13, y - size * 0.035, size * 0.26, size * 0.07, C.ring);
  else if (kind === 2) r.circle(x, y, size * 0.1, C.ring, { stroke: size * 0.045 });
  else {
    r.rect(x - size * 0.12, y - size * 0.03, size * 0.24, size * 0.06, C.ring);
    r.rect(x - size * 0.03, y - size * 0.12, size * 0.06, size * 0.24, C.ring);
  }
}
function drawPeg(r: Renderer, x: number, y: number, size: number, kind: number, lift = 0) {
  r.circle(x + size * lift * 0.3, y + size * (0.05 + lift * 0.5), size * 0.35, [0, 0, 0, 0.3]);
  r.circle(x, y - lift * size * 0.2, size * 0.35, C.dark[kind]);
  r.circle(x, y - lift * size * 0.2 - size * 0.02, size * 0.31, C.pegs[kind]);
  r.circle(x - size * 0.1, y - lift * size * 0.2 - size * 0.13, size * 0.07, mix(C.pegs[kind], C.ring, 0.55));
  drawMark(r, x, y - lift * size * 0.2, size, kind);
}

export function drawFlat(r: Renderer, s: Shown, { x: left, y: top, size }: Grid, board: Board, rules: Pegs) {
  const { width, height, tiles } = board;
  const rim = size * 0.3;
  r.rect(left - rim, top - rim + 5, width * size + 2 * rim, height * size + 2 * rim, [0, 0, 0, 0.3], { radius: size * 0.6 });
  r.rect(left - rim, top - rim, width * size + 2 * rim, height * size + 2 * rim, C.edge, { radius: size * 0.6 });
  r.rect(left - rim + 4, top - rim + 4, width * size + 2 * rim - 8, height * size + 2 * rim - 8, C.board, { radius: size * 0.55 });
  const at = (cell: number) => [left + ((cell % width) + 0.5) * size, top + (Math.floor(cell / width) + 0.5) * size] as const;
  for (let cell = 0; cell < tiles.length; cell++) {
    if (!rules.isHole(cell)) continue;
    const [x, y] = at(cell);
    r.rect(x - size * 0.47, y - size * 0.47, size * 0.94, size * 0.94, C.light, { radius: size * 0.2 });
    if ('xO'.includes(tiles[cell])) {
      drawStar(r, x, y, size * 0.47, C.starEdge);
      drawStar(r, x, y, size * 0.41, C.star);
    }
    r.circle(x, y, size * 0.17, C.hole);
  }
  if (s.chosen >= 0 && isPeg(s.to, s.chosen)) {
    const [x, y] = at(s.chosen);
    r.circle(x, y, size * 0.44, C.hole);
    r.circle(x, y, size * 0.41, C.ring);
    for (const { to } of rules.jumps(s.to, s.chosen)) {
      const [tx, ty] = at(to);
      r.circle(tx, ty, size * 0.31, C.hole, { stroke: 6 });
      r.circle(tx, ty, size * 0.31, C.ring, { stroke: 3 });
    }
  }
  const t = r.reducedMotion ? 1 : ease(s.t);
  const jump = t < 1 ? jumpOf(s.from, s.to, board) : null;
  for (let cell = 0; cell < tiles.length; cell++) {
    if (!isPeg(s.to, cell) || cell === jump?.to) continue;
    const [x, y] = at(cell);
    drawPeg(r, x, y, size, colorOf(cell, width));
    if (s.joy >= 0) drawCrown(r, x, y, size * 0.3, true);
  }
  if (!jump) return;
  const [[ax, ay], [bx, by], [ox, oy]] = [at(jump.from), at(jump.to), at(jump.over)];
  if (t < 0.85) drawPeg(r, ox, oy, size * (1 - Math.max(0, t - 0.45) * 2), colorOf(jump.over, width));
  drawPeg(r, ax + (bx - ax) * t, ay + (by - ay) * t, size * (1 + 0.2 * Math.sin(Math.PI * t)), colorOf(jump.to, width), Math.sin(Math.PI * t));
}

/** The crown of the last peg, for a stage of the path. */
export function drawCrown(r: Renderer, x: number, y: number, size: number, won: boolean) {
  const [edge, gold]: Color[] = won ? [C.goldDark, C.gold] : [[0.62, 0.55, 0.45, 1], [0.8, 0.74, 0.64, 1]];
  for (const [color, more] of [[edge, 1], [gold, 0.82]] as const) {
    r.rect(x - size * 0.75 * more, y + size * 0.1, size * 1.5 * more, size * 0.55 * more, color, { radius: 2 });
    for (const side of [-0.52, 0, 0.52]) r.poly([x + side * size * more - size * 0.3 * more, y + size * 0.3, x + side * size * more, y - size * 0.75 * more, x + side * size * more + size * 0.3 * more, y + size * 0.3], color);
  }
  if (won) for (const side of [-0.42, 0, 0.42]) r.circle(x + side * size, y + size * 0.34, size * 0.11, C.pegs[side === 0 ? 0 : 1]);
}
