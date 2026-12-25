/** The garden seen from above, and what both views share. */
import { hex, mix, withAlpha } from '../../gl/color';
import type { Color, Renderer } from '../../gl/types';
import type { Shown } from '../../tiles/game';
import type { Grid, Room } from '../../tiles/layout';
import type { Board } from '../../tiles/rules';
import { BEYOND, ease, hash } from '../../tiles/numbers';
import { blockOf, type Garden } from './rules';

export const C = {
  grass: hex(0x5d9a46), grassLight: hex(0x74b055), grassNight: hex(0x23492f), blade: hex(0x3d7434),
  slab: [hex(0xe4dccb), hex(0xd8cfbb), hex(0xece5d6)], slabEdge: hex(0x9c9482), stem: hex(0xa79f8e),
  clay: hex(0xcf7a4a), clayEdge: hex(0x8f4526), crack: hex(0x7a3a20),
  red: hex(0xd23c32), redDark: hex(0x8d211c), hinge: hex(0x4a4f57),
  wood: hex(0xe0a75c), woodDark: hex(0x9a6328), end: hex(0x2c6fb3), endDark: hex(0x1a4a7d), dot: hex(0xfff3d6),
  pot: hex(0xf2b233), potDark: hex(0xa66a0c), hole: hex(0x2a1c16),
  planter: hex(0x9b6a3f), soil: hex(0x6b4630), petal: [hex(0xf6d04d), hex(0xf08bb0), hex(0xffffff), hex(0xb592e0)], heart: hex(0x8a4b17), leaf: hex(0x3f8f3f),
  bird: hex(0x7a5a45), breast: hex(0xe8643a), beak: hex(0xf0b030), eye: hex(0x1f1816), sky: hex(0xa9d8e8), night: hex(0x142a3a),
};
/** The slab of a tile: a light one, chosen by its place. */
export const slabOf = (cell: number): Color => C.slab[Math.floor(hash(cell + 7) * 3)];

export function drawFlower(r: Renderer, x: number, y: number, size: number, color: Color) {
  // 1.257: a fifth of a turn.
  for (let i = 0; i < 5; i++) r.circle(x + Math.sin(i * 1.257) * size * 0.55, y - Math.cos(i * 1.257) * size * 0.55, size * 0.42, color);
  r.circle(x, y, size * 0.34, C.heart);
}

/** A bed of flowers between its planks, `columns` by two. */
function drawBed(r: Renderer, x: number, y: number, width: number, height: number, columns: number, first: number) {
  r.rect(x, y, width, height, C.planter, { radius: 6 });
  r.rect(x + 5, y + 5, width - 10, height - 10, C.soil, { radius: 4 });
  for (let k = 0; k < 2 * columns; k++) {
    drawFlower(r, x + ((k % columns) + 0.5) * ((width - 10) / columns) + 5, y + height * (k < columns ? 0.32 : 0.7), Math.min(9, height * 0.16), mix(C.petal[(k + first) % 4], C.night, r.theme.dark ? 0.35 : 0));
  }
}

export function drawGround(r: Renderer, _: Shown, rooms: readonly Room[] | null) {
  const { dark } = r.theme;
  r.clear(dark ? C.grassNight : C.grass);
  if (rooms) rooms.forEach(({ x, y, size }, i) => {
    for (const side of [-1, 1]) drawBed(r, x - size / 2, y + side * size * 0.27 - size * 0.21, size, size * 0.42, 3, i + side + 1);
  });
  // A path above, and beds of flowers above and below; two of them beside the head, where the smallest phone shows them whole.
  else {
    r.rect(-BEYOND, -38, r.width + 2 * BEYOND, 26, mix(C.slab[1], C.night, dark ? 0.6 : 0), { radius: 1 });
    for (const [y, first] of [[-128, 0], [566, 1]]) for (let i = 0; i < 2; i++) drawBed(r, 14 + (i * r.width) / 2, y, r.width / 2 - 28, 62, 4, i + first);
    for (const [i, x] of [6, 292].entries()) drawBed(r, x, -2, 62, 40, 3, i + 2);
  }
  for (let i = 0; i < 40; i++) {
    const [x, y] = [hash(i + 3) * r.width, hash(i + 90) * (r.height + 60) - 30];
    if (i % 4 === 0) drawFlower(r, x, y, 7, mix(C.petal[i % 3], C.night, dark ? 0.45 : 0));
    else for (const lean of [-3, 0, 3]) r.line(x, y, x + lean, y - 7, 1.5, withAlpha(C.blade, 0.7));
  }
}

function drawSlab(r: Renderer, x: number, y: number, size: number, color: Color, edge: Color, low = 0.06) {
  const [at, side] = [size * 0.03, size * 0.94];
  r.rect(x + at, y + at + size * low, side, side, edge, { radius: size * 0.12 });
  r.rect(x + at, y + at, side, side, color, { radius: size * 0.12 });
}

export function drawFlat(r: Renderer, s: Shown, { x: left, y: top, size }: Grid, { width, height, tiles }: Board, rules: Garden) {
  const t = r.reducedMotion ? 1 : ease(s.t);
  const [from, to] = [blockOf(s.from), blockOf(s.to)];
  const rim = size * 0.3;
  r.rect(left - rim, top - rim + 5, width * size + 2 * rim, height * size + 2 * rim, [0, 0, 0, 0.25], { radius: rim });
  r.rect(left - rim, top - rim, width * size + 2 * rim, height * size + 2 * rim, C.planter, { radius: rim });
  r.rect(left - rim * 0.45, top - rim * 0.45, width * size + rim * 0.9, height * size + rim * 0.9, r.theme.dark ? C.blade : C.leaf, { radius: rim * 0.6 });
  for (let cell = 0; cell < tiles.length; cell++) {
    const [x, y] = [left + (cell % width) * size, top + Math.floor(cell / width) * size];
    const [cx, cy] = [x + size / 2, y + size / 2];
    const tile = tiles[cell];
    if (tile === '_') {
      if (hash(cell + 21) < 0.55) drawFlower(r, cx + (hash(cell) - 0.5) * size * 0.4, cy + (hash(cell + 50) - 0.5) * size * 0.4, size * 0.13, C.petal[cell % 4]);
      continue;
    }
    if (tile === 'o' || tile === 'O') {
      const isOpen = (turned: boolean) => rules.isOpen(cell, turned) ? 1 : 0;
      const open = isOpen(from.turned) + (isOpen(to.turned) - isOpen(from.turned)) * t;
      // Folded, only its frame is left: it is never taken for a slab.
      r.rect(x + size * 0.06, y + size * 0.06, size * 0.88, size * 0.88, C.redDark, { radius: size * 0.08, stroke: 2 });
      for (const side of [0.06, 0.94]) for (const foot of [0.06, 0.94]) r.circle(x + side * size, y + foot * size, size * 0.06, C.hinge);
      if (open > 0.02) for (let i = 0; i < 4; i++) r.rect(x + size * 0.08, y + size * (0.08 + i * 0.215), size * 0.84 * open, size * 0.19, C.red, { radius: 2 });
      continue;
    }
    if (tile === '~') {
      drawSlab(r, x, y, size, C.clay, C.clayEdge);
      const points = [0.2, 0.15, 0.42, 0.38, 0.3, 0.6, 0.55, 0.85];
      for (let i = 0; i < 6; i += 2) r.line(x + points[i] * size, y + points[i + 1] * size, x + points[i + 2] * size, y + points[i + 3] * size, 2, C.crack);
      r.line(x + 0.42 * size, y + 0.38 * size, x + 0.82 * size, y + 0.3 * size, 2, C.crack);
      continue;
    }
    drawSlab(r, x, y, size, slabOf(cell), C.slabEdge);
    if (tile === 's') {
      const isDown = rules.under(t > 0.6 ? s.to : s.from).includes(cell);
      r.circle(cx, cy, size * 0.33, C.hinge);
      r.circle(cx, cy - (isDown ? 0 : size * 0.05), size * 0.26, isDown ? C.redDark : C.red);
    }
    if (tile === 'x') {
      r.rect(x + size * 0.1, y + size * 0.1, size * 0.8, size * 0.8, C.potDark, { radius: size * 0.1 });
      r.rect(x + size * 0.14, y + size * 0.14, size * 0.72, size * 0.72, C.pot, { radius: size * 0.08 });
      r.rect(x + size * 0.25, y + size * 0.25, size * 0.5, size * 0.5, C.hole, { radius: size * 0.05 });
    }
  }

  const boxOf = ({ cell, pose }: typeof from) => [cell % width, Math.floor(cell / width), pose === 'h' ? 2 : 1, pose === 'v' ? 2 : 1] as const;
  const [a, b] = [boxOf(from), boxOf(to)];
  const at = (i: 0 | 1 | 2 | 3) => a[i] + (b[i] - a[i]) * t;
  const { pose } = t < 0.5 ? from : to;
  const sink = s.joy < 0 ? 0 : r.reducedMotion ? 1 : Math.min(1, s.joy * 2);
  const gap = size * (0.07 + 0.18 * sink);
  const [x, y, w, h] = [left + at(0) * size + gap, top + at(1) * size + gap, at(2) * size - 2 * gap, at(3) * size - 2 * gap];
  if (sink === 1) {
    const grow = r.reducedMotion ? 1 : Math.min(1, s.joy * 2 - 1);
    drawFlower(r, x + w / 2, y + h / 2, size * (0.2 + 0.4 * grow), C.petal[0]);
    return;
  }
  const high = (pose === 's' ? 0.16 : 0.08) * (1 - sink);
  r.rect(x + size * high * 0.6, y + size * high, w, h, [0, 0, 0, 0.32], { radius: size * 0.12 });
  if (pose === 's') {
    r.rect(x, y, w, h, C.endDark, { radius: size * 0.12 });
    r.rect(x + 2, y + 2, w - 4, h - 4, C.end, { radius: size * 0.1 });
    r.circle(x + w / 2, y + h / 2, size * 0.17 * (1 - sink * 0.5), C.dot);
    return;
  }
  r.rect(x, y, w, h, C.woodDark, { radius: size * 0.12 });
  r.rect(x + 2, y + 2, w - 4, h - 4, C.wood, { radius: size * 0.1 });
  const band = size * 0.24;
  const isWide = pose === 'h';
  for (const far of [0, 1]) r.rect(isWide ? x + 2 + far * (w - 4 - band) : x + 2, isWide ? y + 2 : y + 2 + far * (h - 4 - band), isWide ? band : w - 4, isWide ? h - 4 : band, C.end, { radius: size * 0.08 });
  if (isWide) r.line(x + w / 2, y + 5, x + w / 2, y + h - 5, 2, C.woodDark);
  else r.line(x + 5, y + h / 2, x + w - 5, y + h / 2, 2, C.woodDark);
}

/** A flower of the garden, for a stage of the path. */
export function drawBloom(r: Renderer, x: number, y: number, size: number, won: boolean) {
  const pale: Color = [0.62, 0.55, 0.45, 1];
  r.line(x, y, x, y + size, 3, won ? C.leaf : pale);
  if (won) {
    r.line(x, y + size * 0.7, x + size * 0.45, y + size * 0.4, 4, C.leaf);
    drawFlower(r, x, y - size * 0.25, size * 0.75, C.petal[1]);
  } else r.circle(x, y - size * 0.25, size * 0.42, pale, { stroke: 2 });
}
