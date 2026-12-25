/** The meadow in spring, seen from above: two green hills under the cards, a path that comes into flower, and a marmot in the valley. */
import { hex, mix, withAlpha } from '../../gl/color';
import { readable } from '../../gl/readable';
import type { Color, Renderer } from '../../gl/types';
import type { Mark } from '../../patience/figures';
import { rankLabel } from '../../patience/names';
import type { State } from '../../patience/rules';
import { PITCH, type Plan } from '../../patience/table';
import type { Look, Scene } from '../../patience/view';
import { neighboursOf, OPEN } from './rules';
import { texts } from './texts';

export const C = {
  meadow: hex(0x8fbf5a), meadowDark: hex(0x6fa246), night: hex(0x1c2c4c),
  lawn: hex(0x2c6638), hill: hex(0x3b7a42), hillTop: hex(0x4a8b4a), edge: hex(0xe9d9a6),
  path: hex(0xd8bf87), bud: hex(0x8fc45e), white: hex(0xfff8e8), heart: hex(0xf3b62e),
  petals: [hex(0xf26d6d), hex(0xf7a13d), hex(0xc583e6), hex(0x6fb4f2), hex(0xf587b5)],
  fur: hex(0xa9743f), furDark: hex(0x7c5029), belly: hex(0xe3bd84), ink: hex(0x2b1a12), soil: hex(0x4a3222), mound: hex(0x8c6238),
  board: hex(0xf3dfae), post: hex(0x8a6038), leaf: [hex(0x4f8f43), hex(0x67a850)], trunk: hex(0x7d5836),
} as const;

/** In units of the plan. No card ever lies there: the valley between the hills, and the foot of the table. */
export const MARMOT = { x: 180, y: 80 } as const;
export const SIGN = { x: 266, y: 264 } as const;
/** The path goes to the right, then comes back. */
export const PATH = Array.from({ length: 14 }, (_, i) => {
  const along = i < 7 ? i : 13 - i;
  return { x: 36 + along * 48, y: (i < 7 ? 336 : 393) + (i % 2 ? 6 : -4) };
});
export const HILL_X = [103.5, 256.5] as const;
const FOOT = 431;

/** How far the marmot is out: one hill clear, then both. */
export const outOf = ({ piles }: State) => [0, 1].filter((summit) => piles[summit].length === 0).length;
/** What a spot of the path shows: a flower of this row, a daisy of the best one, or a bud. */
export const grown = (i: number, { row: { now, best } }: Scene): 'flower' | 'daisy' | 'bud' => (i < now ? 'flower' : i < best ? 'daisy' : 'bud');
export const wanted = (state: State): string => neighboursOf(state).map(rankLabel).reduce(texts.or);

/** A card comes here from the stock at its left. */
export const drawOpened: Mark = (pen, cx, cy, color) => {
  pen.line(cx - 13, cy, cx + 3, cy, 5, color);
  pen.poly([cx + 1, cy - 11, cx + 14, cy, cx + 1, cy + 11], color);
};

/** The two values to look for, on a board: the same drawing over the 3D view. */
export function drawBoard(r: Renderer, x: number, y: number, { state, level, won }: Scene): void {
  if (level !== 0 || won !== null || state.piles[OPEN].length === 0) return;
  const text = wanted(state);
  const size = Math.max(readable(r, 13), 21);
  const half = r.measureText(text, size, { weight: 'bold' }) / 2 + 11;
  r.rect(x - 3.5, y, 7, 34, C.post, { radius: 2 });
  r.rect(x - half + 1, y - 17, 2 * half, 38, withAlpha(C.night, 0.35), { radius: 8 });
  r.rect(x - half, y - 20, 2 * half, 38, C.post, { radius: 8 });
  r.rect(x - half + 2.5, y - 17.5, 2 * half - 5, 33, C.board, { radius: 6 });
  r.text(text, x, y - 1, size, C.ink, { weight: 'bold' });
}

function drawFlower(r: Renderer, x: number, y: number, size: number, petal: Color): void {
  for (let i = 0; i < 6; i++) r.circle(x + Math.cos(i * 1.047) * size * 0.6, y + Math.sin(i * 1.047) * size * 0.6, size * 0.42, petal);
  r.circle(x, y, size * 0.38, C.heart);
}
function drawTree(r: Renderer, x: number, y: number, size: number, shade: number): void {
  r.circle(x + size * 0.14, y + size * 0.18, size, withAlpha(C.night, 0.2));
  r.circle(x, y, size, mix(C.leaf[0], C.night, shade));
  for (let i = 0; i < 5; i++) r.circle(x + Math.cos(i * 1.26 + size) * size * 0.45, y + Math.sin(i * 1.26 + size) * size * 0.45, size * 0.4, mix(C.leaf[1], C.night, shade));
}
/** It looks out of its burrow, then stands on it. */
function drawMarmot(r: Renderer, x: number, y: number, out: number, hop: number): void {
  const oval = (cx: number, cy: number, wide: number, high: number, color: Color) => r.rect(cx - wide, cy - high, 2 * wide, 2 * high, color, { radius: Math.min(wide, high) });
  oval(x, y + 12, 25, 12, C.mound);
  oval(x, y + 11, 20, 8, C.soil);
  if (out === 0) {
    for (const side of [-1, 1]) r.circle(x + side * 6, y + 10, 2.2, C.white);
    return;
  }
  const top = y - (out === 1 ? 4 : 28) - hop;
  if (out === 2) for (const side of [-1, 1]) oval(x + side * 8, y + 11 - hop, 6, 3.5, C.furDark);
  r.rect(x - 14, top + 4, 28, y + 9 - hop - top, C.fur, { radius: 12 });
  if (out === 2) {
    oval(x, y - 4 - hop, 8.5, 12, C.belly);
    for (const side of [-1, 1]) oval(x + side * 12, y - 9 - hop, 4, 7, C.furDark);
  }
  for (const side of [-1, 1]) r.circle(x + side * 11, top - 9, 4.5, C.furDark);
  oval(x, top, 15, 13, C.fur);
  oval(x, top + 5, 9, 6.5, C.belly);
  for (const side of [-1, 1]) r.circle(x + side * 6, top - 3, 2.3, C.ink);
  oval(x, top + 1.5, 3, 2, C.ink);
  r.rect(x - 2.5, top + 7, 5, 4.5, C.white, { radius: 1 });
}

function ground2d(r: Renderer, { width, middle, stretch }: Plan, won: number | null, _: number, scene: Scene): void {
  const { height } = r;
  const shade = r.theme.dark ? 0.6 : 0;
  const lit = (color: Color, less = 1) => mix(color, C.night, shade * less);
  r.clear(lit(C.meadow));
  for (let i = 0; i < 60; i++) {
    // Whole steps over two primes: no place comes twice before all have come.
    const [x, y] = [(((i * 137) % 101) / 101) * width, (((i * 61) % 97) / 97) * (height + 280) - 140];
    if (i % 4) r.poly([x - 5, y, x - 2, y - 9, x, y, x + 2, y - 11, x + 5, y], lit(C.meadowDark));
    else drawFlower(r, x, y, 5, lit(i % 8 ? C.white : C.petals[(i / 4) % 5]));
  }
  const half = 3.5 * PITCH * stretch + 2;
  const beside = middle - half;
  if (beside > 60) for (const [x, y, size] of [[0.4, 0.42, 30], [0.68, 0.6, 24], [0.3, 0.72, 20]]) {
    drawTree(r, beside * x, height * y, size, shade);
    drawTree(r, width - beside * x, height * (y + 0.04), size * 0.9, shade);
  } else for (const [x, y, size] of [[36, -64, 34], [94, -84, 26], [312, -70, 36], [250, -92, 22], [30, 556, 28], [330, 548, 32]]) drawTree(r, x, y, size, shade);
  // The lawn, with a border of sand.
  r.rect(middle - half + 2, 0, 2 * half, FOOT + 5, withAlpha(C.night, 0.25), { radius: 14 });
  r.rect(middle - half, -3, 2 * half, FOOT + 4, lit(C.edge, 0.7), { radius: 13 });
  r.rect(middle - half + 3, 0, 2 * half - 6, FOOT - 2, lit(C.lawn, 0.5), { radius: 11 });
  const at = (x: number) => middle + (x - 180) * stretch;
  for (const summit of HILL_X) for (const [k, color] of [[1, C.hill], [0.62, C.hillTop]] as const) {
    const points: number[] = [];
    for (let i = 0; i <= 20; i++) points.push(at(summit + (i - 10) * 7.5 * k), 230 - (230 - 8) * k * Math.cos(((i - 10) / 10) * (Math.PI / 2)) ** 0.6);
    r.poly(points, lit(color, 0.5));
  }
  PATH.forEach(({ x, y }, i) => {
    const next = PATH[i + 1];
    if (next) r.line(at(x), y, at(next.x), next.y, 17, lit(C.path, 0.6));
    r.circle(at(x), y, 8.5, lit(C.path, 0.6));
  });
  const calm = r.reducedMotion;
  PATH.forEach(({ x, y }, i) => {
    const kind = grown(i, scene);
    if (kind === 'flower') drawFlower(r, at(x), y - (won === null || calm ? 0 : 3 * Math.abs(Math.sin(won * 5 + i))), 14, C.petals[i % 5]);
    else if (kind === 'daisy') drawFlower(r, at(x), y, 8, C.white);
    else r.circle(at(x), y, 3.6, lit(C.leaf[0], 0.4));
  });
  drawMarmot(r, at(MARMOT.x), MARMOT.y, won === null ? outOf(scene.state) : 2, won === null || calm ? 0 : 9 * Math.abs(Math.sin(won * 6)));
  drawBoard(r, at(SIGN.x), SIGN.y, scene);
}

export const look: Look = { cloth: C.lawn, line: C.edge, back: { ground: hex(0x2d5f8f), line: hex(0xf5dc8a) }, ground2d };
