/** The houses and the birds of the town: their colours, and how they are drawn flat. The round ones are in view3d.ts. */
import { hex, mix, withAlpha } from '../../gl/color';
import { roundOf } from '../../gl/options';
import type { Color, Renderer } from '../../gl/types';
import type { Sheet } from '../../grids/game';
import type { Town } from './rules';

export const INK = hex(0x2b2740);
/** From one floor to six: the colour goes with the height. */
export const WALLS: readonly Color[] = [hex(0xf08a6c), hex(0xf4c04e), hex(0x8fc06e), hex(0x55b3b4), hex(0x6a8fdc), hex(0xa57ad0)];
export const TRIMS: readonly Color[] = WALLS.map((wall) => mix(wall, INK, 0.4));
export const TERRACE = hex(0xfbf0dc);
export const PANE = hex(0x4d6d8c);
export const LIT = hex(0xffd76e);
export const DOOR = hex(0x6b3f3a);
export const WHITE = hex(0xfffaf0);
export const GOLD = hex(0xf7c53d);

export interface Feather { readonly back: Color; readonly chest: Color; readonly beak: Color }
/** A pigeon, a robin, a blue tit, a canary, a dove and a greenfinch. */
export const BIRDS: readonly Feather[] = [
  { back: hex(0x8a93a8), chest: hex(0xc3a9c4), beak: hex(0xe08a5a) }, { back: hex(0x8b6a4c), chest: hex(0xe8643c), beak: hex(0x4b3a30) },
  { back: hex(0x4f8fd0), chest: hex(0xf5dc6a), beak: hex(0x2f3444) }, { back: hex(0xf3c93c), chest: hex(0xfae58c), beak: hex(0xe88a3a) },
  { back: hex(0xf4f0ea), chest: hex(0xffffff), beak: hex(0xe8a04c) }, { back: hex(0x7a9a4a), chest: hex(0xc9d46a), beak: hex(0xd9a27a) },
];

export const isLit = ({ right, puzzle: { columns } }: Sheet<Town>, at: number): boolean => right[Math.floor(at / columns)] >= 0 || right[columns + (at % columns)] >= 0;
/** Where a bird stands, in cells from the middle of the first one, and the way it looks: 0 to the right, then clockwise. */
export function perchOf(columns: number, bird: number): readonly [column: number, row: number, way: number] {
  return (PERCHES[columns] ??= Array.from({ length: 4 * columns }, (_, i) => {
    const line = i >> 1, end = i & 1;
    const far = end ? columns - 1 + AWAY : -AWAY;
    return line < columns ? [far, line, end ? 2 : 0] as const : [line - columns, far, end ? 3 : 1] as const;
  }))[bird];
}
const AWAY = 1;
const PERCHES: (readonly (readonly [number, number, number])[])[] = [];

/** Seen from in front. `x`, `y`: the middle of its foot; `size`: the height of six floors and their roof. `grown`: from 0 to 1. */
export function drawHouse(r: Renderer, height: number, x: number, y: number, size: number, lit: boolean, grown = 1): void {
  const floor = size * 0.142 * grown;
  const wide = size * 0.6;
  const tall = floor * (height + 1);
  const [wall, trim] = [WALLS[height], TRIMS[height]];
  r.rect(x - wide / 2 - 1, y - tall - 1, wide + 2, tall + 1, trim);
  r.rect(x - wide / 2, y - tall, wide, tall, wall);
  const roof = size * 0.13;
  // Low roofs are pointed, tall houses have a terrace: the outline helps to tell them apart.
  if (height < 3) r.poly([x - wide * 0.62, y - tall, x + wide * 0.62, y - tall, x, y - tall - roof * 1.25], trim);
  else {
    r.rect(x - wide * 0.58, y - tall - roof * 0.4, wide * 1.16, roof * 0.5, trim);
    r.rect(x + wide * 0.12, y - tall - roof, wide * 0.2, roof * 0.7, trim);
  }
  const pane = lit ? LIT : PANE;
  for (let i = 0; i <= height; i++) {
    const top = y - floor * (i + 1) + floor * 0.24;
    r.rect(x - wide * 0.34, top, wide * 0.22, floor * 0.52, pane);
    r.rect(x + wide * 0.12, top, wide * 0.22, floor * 0.52, pane);
  }
  r.rect(x - wide * 0.07, y - floor * 0.72, wide * 0.14, floor * 0.72, DOOR);
}

/** On its perch: `way` as in `perchOf`. */
export function drawBird(r: Renderer, { back, chest, beak }: Feather, x: number, y: number, size: number, way: number): void {
  const side = way === 2 ? -1 : 1;
  r.poly([x - side * size * 0.3, y - size * 0.06, x - side * size * 0.72, y - size * 0.2, x - side * size * 0.62, y + size * 0.1], back);
  r.circle(x, y, size * 0.38, INK);
  r.circle(x, y, size * 0.34, back);
  r.circle(x + side * size * 0.1, y + size * 0.08, size * 0.24, chest);
  r.circle(x + side * size * 0.2, y - size * 0.32, size * 0.27, INK);
  r.circle(x + side * size * 0.2, y - size * 0.32, size * 0.23, back);
  r.poly([x + side * size * 0.4, y - size * 0.42, x + side * size * 0.66, y - size * 0.3, x + side * size * 0.4, y - size * 0.22], beak);
  r.circle(x + side * size * 0.28, y - size * 0.36, size * 0.06, INK);
}

/** The first street of a town, on its stone. */
export function drawStreet(r: Renderer, { columns, solution }: Town, x: number, y: number, size: number): void {
  const wide = size / columns;
  const foot = y + size * 0.92;
  for (let i = 0; i < columns; i++) {
    const tall = size * (0.2 + (0.62 * (solution[i] + 1)) / columns);
    const left = x + i * wide;
    r.rect(left + 0.5, foot - tall, wide - 1, tall, TRIMS[solution[i]], roundOf(1.5));
    r.rect(left + 1.2, foot - tall + 1.4, wide - 2.4, tall - 1.4, WALLS[solution[i]]);
    r.rect(left + wide * 0.32, foot - tall + wide * 0.4, wide * 0.36, wide * 0.36, LIT);
  }
}

export const SHADE = withAlpha(INK, 0.22);
export const GLOW = withAlpha(LIT, 0.4);
