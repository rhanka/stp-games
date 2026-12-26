/**
 * The cards of the look for adults: faces, figures and back of our own, drawn as the printers do, with a few flat inks on a linen paper. A card
 * is 48 units wide and 70 high, as a true one of 63 mm by 92, its middle at 0. No renderer here, only what draws with a pen: the same on a page and on a card in 3D.
 */
import { hex, mix } from '../gl/color';
import type { Color } from '../gl/types';
import type { Print } from '../gl3d/cards/print';
import type { Suit } from './cards';
import { SALON } from './salon';

export type Pen = Pick<Print<null>, 'circle' | 'rect' | 'line' | 'poly' | 'word' | 'measure'>;

/** Outlines of the ranks: Liberation Serif Bold made narrower, SIL Open Font License 1.1 (docs/design/fonts/liberation-serif-LICENSE.txt). */
export const RANKS: Readonly<Record<string, string>> = {
  A: 'Q6>6;+;+>-?;sCsP?S>S;B;B>G?CM5M1? <k6RBR',
  '2': 'JI;-;-C2J7O:T=[>e>j=m;o8o5o3m1e.e.r3s9t?sDpGkHeG]CV?Q9K3DID',
  '3': 'JIJHCE>@;9:-<-I0I1@4?7>;?=B?E@J?O>R<T8U4U4Z8[:[<^=a>f=j<m:o7o4o2m1e.e.r4s9t?sDpFlGfGaE]BY>XDVHQ',
  '4': 'JFFF;=;=F+F+M?sFsFNJNJF =`=h0N=N',
  '5': 'J:]A[EXHRIKHDE?@;9:-<-I0I1@5?8><@?D?K?Q>T;W7W3V2V/V/sFsFj3j3Z',
  '6': 'JJLIDF?B;<:7;3=0A.G-N,V-_.f1l4p8s=tGrGeDeCm@o>o;n8j7d6[=]B[FXIS <>>??B@F@K@P?T=W;W6V6L7D9@',
  '7': 'J1c.c.sJsJp9;1;Dj2j',
  '8': 'JHeHaG^DZBXEVGSIOIJHCF>A;;:4;0>-C,J-O.S1V4X1Z/^.a-f.l1p5s;tAsEpGk @J@O?S=U;V8U7S6O6J6D7A8?;>=??A@E ?e?j>m=o;p9o8m7j7e7a8^9[;Z=[>^?a',
  '9': 'J,b-j0o4r:t?sCqFmHgI`IWINGGEAA==;8:.<.H0H2@5?8>;@=C?I?R9P3Q/U-Z 5b6[8W;U@V@W?b>i=n:o8n6j',
  '1': '@:@???;.;.?3@3j.g.j6s:s',
  '0': '@@W?L>D<?9;6:3;0=.A,J,W,d.m0q3s6t9s;q=m?d 9W9c8j7n6p4n3j3c3W3K3D4@6>7@8D9K',
  V: 'OPsPpMo?:<:-o+p+s:s:p6o@JIoFpFs',
  D: 'PFVFbCi@m:n8n8@=?@@BBDEEIFO <sBrGpKlMgO`OWONMGKBG>C<=;1;+;+>0?0o+p+s',
  R: 'O8R8?<><;+;+>/?/o+p+s<sCrGoJjKdJ]HWDSM?Q>Q;F;<R CdCiAl?n;n8n8W<W?WAYC^',
  J: 'L<o6p6sLsLpGoGMFEC?=;6:1;-;-H0H1A3?6?8?:@;C<F',
  Q: 'Q-W-b/j3o8r>tDsHpKmNgO`PWOMNFK@F<H:K4N2P3P/O/N.J-G.D0B3@6>:9;4=1B/G-N 5W5O6H7D:@>>B@EDGHGOHWG_GfEjBn>o:n7j6f5_',
  K: 'ONsNpJo?_N?Q>Q;F;:U7Q7?<><;+;+>/?/o+p+s;s;p7o7XFoCpCs',
};

const { back: NAVY, card: { paper: PAPER, thread, worn }, ink: { black: BLACK, red: RED } } = SALON;
/** The other colours of the figures: an illustration, not a theme. */
const GOLD = hex(0xb07a1c);
const SKIN = hex(0xecc9a0);
const BLUSH = hex(0xd59a78);

export const inkOf = (suit: Suit): Color => (suit === 1 || suit === 3 ? RED : BLACK);

// Shapes ----------------------------------------------------------------------------------------------------------

type Point = readonly [number, number];
/** An outline that is seen whole from its middle: a pen fills a fan from the first point. */
function star(pen: Pen, cx: number, cy: number, points: readonly Point[], color: Color): void {
  pen.poly([cx, cy, ...points.flat(), ...points[0]], color);
}
/** Points of a curve through four handles. */
const curve = ([ax, ay]: Point, [bx, by]: Point, [cx, cy]: Point, [dx, dy]: Point, steps = 9): Point[] => Array.from({ length: steps }, (_, i) => {
  const t = i / steps;
  const [a, b, c, d] = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3];
  return [a * ax + b * bx + c * cx + d * dx, a * ay + b * by + c * cy + d * dy];
});
/** The right side of an outline from its top to its foot, then its image on the left. */
const both = (right: readonly Point[]): Point[] => [...right, ...[...right].reverse().map(([x, y]): Point => [-x, y])];
const oval = (cx: number, cy: number, rx: number, ry: number, sides = 22): Point[] =>
  Array.from({ length: sides }, (_, i) => [cx + rx * Math.cos((i / sides) * 2 * Math.PI), cy + ry * Math.sin((i / sides) * 2 * Math.PI)]);

const HEART = both([...curve([0, -0.27], [0.06, -0.5], [0.46, -0.56], [0.46, -0.2]), ...curve([0.46, -0.2], [0.46, 0.06], [0.14, 0.22], [0, 0.5]), [0, 0.5]]);
const SPADE = both([...curve([0, -0.52], [0.1, -0.3], [0.45, -0.1], [0.45, 0.13]), ...curve([0.45, 0.13], [0.45, 0.4], [0.12, 0.4], [0.045, 0.2]), [0, 0.2]]);
const DIAMOND = both([...curve([0, -0.54], [0.1, -0.3], [0.24, -0.12], [0.39, 0]), ...curve([0.39, 0], [0.24, 0.12], [0.1, 0.3], [0, 0.54]), [0, 0.54]]);
const FOOT = both([[0.03, 0.05], ...curve([0.03, 0.2], [0.04, 0.38], [0.1, 0.46], [0.2, 0.5], 5), [0.2, 0.5]]);

/** `size` is its height; `turned` puts it head down. */
export function drawPip(pen: Pen, suit: Suit, cx: number, cy: number, size: number, color: Color, turned = false): void {
  const by = turned ? -size : size;
  const at = (points: readonly Point[]) => points.map(([x, y]): Point => [cx + x * by, cy + y * by]);
  if (suit === 1) return star(pen, cx, cy - 0.1 * by, at(HEART), color);
  if (suit === 3) return star(pen, cx, cy, at(DIAMOND), color);
  star(pen, cx, cy + 0.3 * by, at(FOOT), color);
  if (suit === 0) return star(pen, cx, cy + 0.1 * by, at(SPADE), color);
  for (const [x, y] of [[0, -0.27], [-0.235, 0.1], [0.235, 0.1]]) pen.circle(cx + x * by, cy + y * by, 0.225 * size, color);
  pen.circle(cx, cy, 0.1 * size, color);
}

// The paper --------------------------------------------------------------------------------------------------------

/** Linen: a thread every so many units, across and down, a little darker than the paper. Then the edge, that hands have worn. */
export function drawPaper(pen: Pen): void {
  pen.rect(-24, -35, 48, 70, worn, { radius: 3.6 });
  pen.rect(-23.55, -34.55, 47.1, 69.1, PAPER, { radius: 3.2 });
}
export function drawLinen(pen: Pen, color: Color = thread): void {
  for (let x = -22.5; x <= 22.5; x += 1.5) pen.rect(x - 0.17, -33, 0.34, 66, color);
  for (let y = -33; y <= 33; y += 1.5) pen.rect(-22.5, y - 0.17, 45, 0.34, color);
}

// Half of a face, for the pen: the other half is the same, turned -------------------------------------------------

/** Large print: the rank and its suit side by side at the top of the card, as large as on the cards for children, and the picture under them. */
const RANK_SIZE = 27;
const RANK_MOST = 24.5;
/** The letters are a little wider than their font makes them: read from further. */
const RANK_WIDE = 1.2;
/** The figures of a ten have a narrower outline than the others. */
const TEN_WIDE = 1.46;
/** What each figure of a ten gives up of the white around it. */
const TEN = 1;
export const INDEX = { left: -22.2, y: -23.3, suit: 12.2, size: 18 } as const;

/** The rank, from its left edge, its middle at the height 0. The result: how much to widen or to squeeze it. */
export function drawRank(pen: Pen, label: string, color: Color): number {
  const y = 0.08 * RANK_SIZE;
  let wide = pen.measure(label, RANK_SIZE);
  if (label.length === 1) pen.word(label, wide / 2, y, RANK_SIZE, color);
  else {
    // Close together, and wider: as black as the other ranks.
    const one = wide / label.length;
    [...label].forEach((letter, i) => pen.word(letter, (i + 0.5) * (one - TEN) - TEN / 2, y, RANK_SIZE, color));
    wide -= 2.4 * TEN;
  }
  return Math.min(label.length === 1 ? RANK_WIDE : TEN_WIDE, RANK_MOST / wide);
}
/** Next to the rank, or under it when the next card of a fan covers the right side. */
export const indexPip = (isSide: boolean): Pip => (isSide ? { x: -12.4, y: -4, size: 16.5 } : { x: INDEX.suit, y: INDEX.y, size: INDEX.size });

/** A suit on a card, from its middle. */
export interface Pip { readonly x: number; readonly y: number; readonly size: number; readonly turned?: boolean; readonly paper?: boolean }

/** The picture has the lower part of the card. */
export const PICTURE = { y: 11.2, person: { foot: 32.4, size: 1.42 } } as const;
const [SIDE, ROW] = [11.4, 15.8];
const COLUMNS: Readonly<Record<number, readonly number[]>> = { 4: [-1, 1], 5: [-1, 1], 6: [-1, 0, 1], 7: [-1, 0, 1], 8: [-1, 0, 1], 9: [-1, -1 / 3, 1 / 3, 1], 10: [-1, -1 / 3, 1 / 3, 1] };
/** Rows of the middle column. */
const MIDDLE: Readonly<Record<number, readonly number[]>> = { 1: [0], 2: [-1, 1], 3: [-1, 0, 1], 5: [0], 7: [-0.5], 8: [-0.5, 0.5], 9: [0], 10: [-2 / 3, 2 / 3] };

/** All the suits of a card from the ace to the ten, at their usual places. The ace has an eye of paper with a leaf in it. */
export function pipsOf(rank: number, suit: Suit): Pip[] {
  const eye = suit === 1 ? -1 : 0.6;
  if (rank === 1) return [{ x: 0, y: PICTURE.y, size: 31 }, { x: 0, y: PICTURE.y + eye, size: 14, paper: true }, { x: 0, y: PICTURE.y + eye, size: 10.4 }];
  const size = rank > 8 ? 9.8 : 11.4;
  const at = (x: number) => (row: number): Pip => ({ x, y: PICTURE.y + row * ROW, size, turned: row > 0 });
  const sides = COLUMNS[rank] ?? [];
  return [...sides.map(at(-SIDE)), ...sides.map(at(SIDE)), ...(MIDDLE[rank] ?? []).map(at(0))];
}

// The figures ------------------------------------------------------------------------------------------------------

export const FRAME = { x: 11.9, y: 30.4 } as const;
/** Two inks for the clothes, the colour of the hair: another person for each suit. */
const PEOPLE = [
  { robe: NAVY, coat: RED, hair: hex(0x3a2417) },
  { robe: RED, coat: NAVY, hair: hex(0xb87b2b) },
  { robe: BLACK, coat: GOLD, hair: hex(0x6b3519) },
  { robe: RED, coat: BLACK, hair: hex(0x9a8f80) },
] as const;

/** A lantern keeper, a gardener and a clockmaker: the jack, the queen and the king of our own pack. The upper half, down to y = 0. */
export function drawFigure(pen: Pen, rank: number, suit: Suit): void {
  const { robe, coat, hair } = PEOPLE[suit];
  const line = (x1: number, y1: number, x2: number, y2: number, width = 0.42, color: Color = BLACK) => pen.line(x1, y1, x2, y2, width, color);
  const shape = (points: readonly Point[], color: Color) => pen.poly(points.flat(), color);
  /** With a line of black around it, as on a wood block. */
  const cut = (cx: number, cy: number, points: readonly Point[], color: Color, edge = 0.42) => {
    star(pen, cx, cy, points.map(([x, y]): Point => { const far = Math.hypot(x - cx, y - cy) || 1; return [x + ((x - cx) / far) * edge, y + ((y - cy) / far) * edge]; }), BLACK);
    star(pen, cx, cy, points, color);
  };
  const head = { x: 0, y: -16.6 };

  // Behind the head.
  if (rank === 12) {
    cut(0, -14, [...curve([0, -24], [5.4, -24], [6.6, -19], [6.3, -14]), ...curve([6.3, -14], [6.2, -10], [8.2, -8.6], [7.4, -5.6]), [0, -5], ...curve([-7.4, -5.6], [-8.2, -8.6], [-6.2, -10], [-6.3, -14]), ...curve([-6.3, -14], [-6.6, -19], [-5.4, -24], [0, -24])], hair);
  } else if (rank === 11) {
    cut(0, -16, [...curve([0, -23], [5.6, -23], [6, -17], [5.9, -12.4]), [4, -10.8], [-4, -10.8], ...curve([-5.9, -12.4], [-6, -17], [-5.6, -23], [0, -23])], hair);
  } else {
    for (const side of [-1, 1]) for (let i = 0; i < 4; i++) cut(side * (4.9 + 0.25 * i), -18.5 + 2.5 * i, oval(side * (4.9 + 0.25 * i), -18.5 + 2.5 * i, 1.7, 1.6, 12), hair, 0.3);
  }

  // The coat, its two sides, and the robe between them.
  cut(0, -3, [[-3, -10.4], [3, -10.4], ...curve([3, -10.4], [8, -9.8], [11, -8], [11.6, 0]), [11.6, 0], [-11.6, 0], ...curve([-11.6, 0], [-11, -8], [-8, -9.8], [-3, -10.4])], coat, 0.3);
  for (const side of [-1, 1]) {
    // Folds of the sleeves, in gold, then a border.
    for (const [from, to, foot] of [[6.3, 7.4, 0], [8.4, 10, 0]]) for (const [a, b] of pairs(curve([side * (from - 1.2), -9.1 + (from - 6) * 0.5], [side * from, -7], [side * to, -4], [side * to, foot], 5), [side * to, foot])) line(...a, ...b, 0.55, GOLD);
    for (let i = 0; i < 3; i++) pen.circle(side * (7.7 + 0.45 * i), -6.6 + 2.6 * i, 0.55, PAPER);
  }
  shape([[-4.2, -10.2], [4.2, -10.2], [5, 0], [-5, 0]], GOLD);
  shape([[-3.5, -10.2], [3.5, -10.2], [4.2, 0], [-4.2, 0]], robe);
  drawPip(pen, suit, 0, -3.4, 5.2, PAPER);
  if (coat === GOLD) for (const side of [-1, 1]) line(side * 4.6, -10, side * 5.2, 0, 0.5);

  // The neck and the collar.
  shape([[-2.1, -12.6], [2.1, -12.6], [2.3, -8.6], [-2.3, -8.6]], BLUSH);
  if (rank === 13) {
    // Fur, with its black tails.
    cut(0, -8.6, [[-6.6, -10.7], [-2.4, -10.4], [0, -8.4], [2.4, -10.4], [6.6, -10.7], [6, -7.8], [2.4, -6.4], [0, -6], [-2.4, -6.4], [-6, -7.8]], PAPER, 0.35);
    for (const [x, y] of [[-5, -9.3], [-3, -8.2], [-0.9, -7.2], [1.2, -7.2], [3.2, -8.2], [5, -9.3]]) line(x, y - 0.35, x, y + 0.45, 0.6);
  } else if (rank === 12) {
    for (const side of [-1, 1]) cut(side * 3, -9.4, [[side * 0.2, -8.2], [side * 2, -11.4], [side * 5.8, -10.8], [side * 5.2, -8.4], [side * 2.4, -7.4]], PAPER, 0.35);
    pen.circle(0, -7.7, 1.25, BLACK);
    pen.circle(0, -7.7, 0.9, GOLD);
  } else {
    for (let i = -3; i <= 3; i++) cut(i * 1.45, -9.4 + 0.12 * i * i * -1, oval(i * 1.45, -9.4 - 0.12 * i * i, 0.95, 1.5, 10), PAPER, 0.28);
  }

  // The face, turned a little to the light.
  cut(head.x, head.y, oval(head.x, head.y, 4, 5.3), SKIN);
  shape([[1.6, -20.8], [3.5, -18.8], [3.9, -16.2], [3, -13.4], [1.4, -11.8], [2.2, -15]], BLUSH);
  for (const side of [-1, 1]) {
    const x = side * 1.75 - 0.15;
    line(x - 1.1, -18.5 + (side > 0 ? 0.05 : 0.25), x + 1.1, -18.5 + (side > 0 ? 0.25 : 0.05), rank === 12 ? 0.32 : 0.55, rank === 13 ? hair : BLACK);
    star(pen, x, -17.1, [[x - 1.15, -17], [x, -17.75], [x + 1.15, -17], [x, -16.55]], PAPER);
    pen.circle(x + 0.12, -17.12, 0.52, BLACK);
    line(x - 1.15, -17.1, x, -17.75, 0.3);
    line(x, -17.75, x + 1.15, -17.1, 0.3);
  }
  line(-0.35, -17.6, -0.75, -14.9, 0.34);
  line(-0.75, -14.9, 0.4, -14.7, 0.34);
  if (rank !== 13) {
    star(pen, -0.1, -13.3, [[-1.3, -13.4], [-0.5, -13.85], [-0.1, -13.65], [0.3, -13.85], [1.1, -13.4], [-0.1, -12.7]], RED);
    line(-1.3, -13.4, 1.1, -13.4, 0.22);
  } else {
    cut(0, -11.6, [[-4, -15], [-2.4, -14.2], [0, -14.3], [2.4, -14.2], [4, -15], [3.7, -11.4], ...curve([3.2, -10], [2.4, -8], [1.2, -7], [0, -6.4], 4), ...curve([0, -6.4], [-1.2, -7], [-2.4, -8], [-3.2, -10], 4), [-3.7, -11.4]], hair, 0.3);
    line(-1.1, -13.1, 1, -13.1, 0.6, RED);
    for (const side of [-1, 1]) {
      line(0, -14.1, side * 2.6, -13.2, 0.75, mix(hair, PAPER, 0.35));
      for (const [x, y] of [[0.6, -8.4], [1.7, -9.2]]) line(side * x, -11.8, side * x * 0.8, y, 0.24);
    }
  }

  // What each one wears on the head, and holds.
  if (rank === 13) {
    cut(0, -24, [[-4.6, -21], [-6.2, -26.2], [-3, -24], [-2.6, -27], [0, -24.6], [2.6, -27], [3, -24], [6.2, -26.2], [4.6, -21]], GOLD, 0.38);
    shape([[-4.7, -21.8], [4.7, -21.8], [4.5, -20], [-4.5, -20]], BLACK);
    shape([[-4.4, -21.5], [4.4, -21.5], [4.3, -20.3], [-4.3, -20.3]], RED);
    for (const x of [-2.9, 0, 2.9]) pen.circle(x, -20.9, 0.5, PAPER);
    for (const [x, y] of [[-6.2, -26.4], [-2.6, -27.2], [2.6, -27.2], [6.2, -26.4]]) pen.circle(x, y, 0.75, BLACK), pen.circle(x, y, 0.48, PAPER);
    // The key of the clock.
    line(9.3, -22.4, 9.3, -2, 1.5);
    line(9.3, -22.4, 9.3, -2, 0.85, GOLD);
    pen.circle(9.3, -24.2, 2.5, BLACK);
    pen.circle(9.3, -24.2, 2.05, GOLD);
    pen.circle(9.3, -24.2, 1.05, PAPER);
    hand(9.3, -5.4);
  } else if (rank === 12) {
    cut(0, -22.6, [[-4.4, -20.6], [-4.9, -23.6], [-2.4, -22.7], [0, -26.4], [2.4, -22.7], [4.9, -23.6], [4.4, -20.6], [0, -21.8]], GOLD, 0.38);
    for (const [x, y] of [[-4.9, -23.8], [0, -26.6], [4.9, -23.8]]) pen.circle(x, y, 0.8, BLACK), pen.circle(x, y, 0.52, RED);
    for (const side of [-1, 1]) for (let i = 0; i < 3; i++) line(side * (5 + 0.35 * i), -17 + 3 * i, side * (5.5 + 0.5 * i), -14.8 + 3 * i, 0.3, mix(hair, PAPER, 0.4));
    // A branch with its flower.
    line(-9.2, -18, -9, -2, 0.7, hex(0x2e5130));
    for (const [y, side] of [[-13.6, -1], [-11, 1], [-8.8, -1]]) star(pen, -9.1 + side * 1.1, y, oval(-9.1 + side * 1.1, y, 1.2, 0.65, 10), hex(0x2e5130));
    for (let i = 0; i < 6; i++) pen.circle(-9.2 + 1.75 * Math.cos((i * Math.PI) / 3), -20 + 1.75 * Math.sin((i * Math.PI) / 3), 1.45, BLACK);
    for (let i = 0; i < 6; i++) pen.circle(-9.2 + 1.75 * Math.cos((i * Math.PI) / 3), -20 + 1.75 * Math.sin((i * Math.PI) / 3), 1.12, i % 2 ? RED : mix(RED, PAPER, 0.35));
    pen.circle(-9.2, -20, 1.1, GOLD);
    hand(-9.1, -5);
  } else {
    // A soft cap, with a long feather.
    cut(0, -22.4, [...curve([-5.6, -20.6], [-7, -24.6], [-2, -27], [2.4, -25.8], 7), ...curve([2.4, -25.8], [5.6, -25], [6, -22.6], [5.2, -20.6], 6), [5.2, -20.6], [0, -21.4]], coat === GOLD ? NAVY : coat, 0.38);
    shape([[-5.4, -21.4], [0, -22.4], [5.2, -21.4], [5, -20.2], [0, -21.1], [-5.2, -20.2]], GOLD);
    for (const [a, b] of pairs(curve([4.2, -22.6], [6.6, -27.6], [9.4, -27.2], [11, -22.6], 7), [11, -22.6])) line(...a, ...b, 2.3), line(...a, ...b, 1.6, PAPER), line(...a, ...b, 0.24);
    // A lantern on its staff.
    line(-9.2, -24, -9.2, -2, 1.3);
    line(-9.2, -24, -9.2, -2, 0.7, hex(0x7a4b22));
    cut(-9.2, -18.6, [[-10.9, -20.6], [-9.2, -22.6], [-7.5, -20.6], [-7.7, -16.4], [-10.7, -16.4]], GOLD, 0.38);
    shape([[-10.2, -20], [-8.2, -20], [-8.3, -17.2], [-10.1, -17.2]], PAPER);
    pen.circle(-9.2, -18.3, 0.62, RED);
    hand(-9.2, -5);
  }

  function hand(x: number, y: number): void {
    cut(x, y, oval(x, y, 1.8, 1.55, 12), SKIN, 0.36);
    for (const dy of [-0.5, 0.35]) line(x - 1.2, y + dy, x + 0.7, y + dy, 0.26);
    const inward = x > 0 ? 1 : -1;
    shape([[x - 2, y + 1.6], [x + 2, y + 1.6], [x + 1.6 - inward * 0.4, y + 3.2], [x - 1.6 - inward * 0.4, y + 3.2]], PAPER);
  }
}
/** The steps of a line that is bent. */
const pairs = (points: readonly Point[], last: Point): [Point, Point][] => points.map((point, i) => [point, points[i + 1] ?? last]);

/** Around a figure, down to y = 0: two thin lines. */
export function drawFrame(pen: Pen): void {
  const { x, y } = FRAME;
  pen.rect(-x - 0.7, -y - 0.7, 2 * x + 1.4, y + 1.4, NAVY, { stroke: 0.42 });
  pen.rect(-x, -y, 2 * x, y, GOLD, { stroke: 0.3 });
}
/** At the foot of a figure. */
export function drawBelt(pen: Pen): void {
  pen.rect(-FRAME.x + 0.3, -0.75, 2 * FRAME.x - 0.6, 1.5, BLACK);
  pen.rect(-FRAME.x + 0.3, -0.45, 2 * FRAME.x - 0.6, 0.9, GOLD);
  for (let x = -10.5; x <= 10.5; x += 3) pen.circle(x, 0, 0.42, BLACK);
}

// The back ---------------------------------------------------------------------------------------------------------

const PALE = mix(NAVY, PAPER, 0.72);

/** A trellis with a small flower in each of its meshes, and a compass rose in the middle: the same whichever way it lies. */
export function drawBackPrint(pen: Pen): void {
  const [x, y] = [20.4, 31.4];
  pen.rect(-x, -y, 2 * x, 2 * y, NAVY, { radius: 1.8 });
  pen.rect(-x + 1, -y + 1, 2 * x - 2, 2 * y - 2, PALE, { radius: 1.2, stroke: 0.42 });
  const [wide, high] = [18.4, 29.4];
  const step = 4.6;
  // Each thread of the trellis stops at the border, with square ends: a round one, that nobody sees, costs twice the thread. Half its width, along x and y.
  const half = 0.18 * Math.SQRT1_2;
  for (const way of [-1, 1]) {
    for (let c = -Math.ceil((wide + high) / step); c * step < wide + high; c++) {
      const at = (c + 0.5) * step;
      const [low, top] = [Math.max(-wide, at - high), Math.min(wide, at + high)];
      if (top - low > 0.5) pen.poly([low - 2 * half, way * (at - low), low, way * (at - low + 2 * half), top + 2 * half, way * (at - top), top, way * (at - top - 2 * half)], PALE);
    }
  }
  for (let i = -8; i <= 8; i++) {
    for (let j = -13; j <= 13; j++) {
      const [cx, cy] = [(i * step) / 2, (j * step) / 2];
      // The middle of a mesh, away from the rose.
      if ((i + j) % 2 !== 0 || Math.abs(cx) > wide - 1.4 || Math.abs(cy) > high - 1.4 || Math.hypot(cx, cy) < 10.6) continue;
      // Four petals: two crossed lozenges, half the triangles of their outline. The whole pack shows its back at once when the cards are dealt.
      for (const [x, y] of [[1.12, 0.306], [0.306, 1.12]]) pen.poly([cx - x, cy, cx, cy - y, cx + x, cy, cx, cy + y], PALE);
    }
  }
  pen.circle(0, 0, 10.4, PALE);
  pen.circle(0, 0, 9.9, NAVY);
  pen.circle(0, 0, 9.1, PALE, { stroke: 0.36 });
  const rose = (points: number, far: number, near: number, turn: number, color: Color) =>
    star(pen, 0, 0, Array.from({ length: 2 * points }, (_, k): Point => { const reach = k % 2 ? near : far; const angle = turn + (k * Math.PI) / points; return [reach * Math.cos(angle), reach * Math.sin(angle)]; }), color);
  rose(8, 8.4, 3.4, Math.PI / 8, mix(NAVY, PAPER, 0.4));
  rose(8, 8.4, 2.9, 0, PALE);
  rose(4, 8.4, 2, 0, PAPER);
  pen.circle(0, 0, 2.5, NAVY);
  pen.circle(0, 0, 1.5, PAPER);
}
