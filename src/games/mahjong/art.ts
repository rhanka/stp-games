/**
 * The drawings on the tiles, made of three flat shapes, so that both views show the same ones: the 2D view paints them, the 3D view
 * lays them on the tile in low relief. The unit is half the width of a tile; the face goes from -1 to 1 across and from -1.28 to 1.28 down.
 */
import type { Digit, Kind } from './tiles';

export type Ink =
  | 'blue' | 'orange' | 'red' | 'teal' | 'green' | 'gold' | 'purple' | 'pink' | 'brown' | 'ink'
  /** On a coloured shape: a light part, and a dark one such as an eye. Then the colour of the tile itself. */
  | 'pale' | 'dot' | 'face';

/** Later marks lie over earlier ones. `turn` is clockwise, in radians. */
export type Mark =
  | { shape: 'disc'; x: number; y: number; r: number; ink: Ink }
  | { shape: 'bar'; x: number; y: number; w: number; h: number; ink: Ink; turn: number }
  /** Isosceles, the tip up before the turn; `x`, `y` is the middle of its height. */
  | { shape: 'tip'; x: number; y: number; w: number; h: number; ink: Ink; turn: number };

const disc = (x: number, y: number, r: number, ink: Ink): Mark => ({ shape: 'disc', x, y, r, ink });
const bar = (x: number, y: number, w: number, h: number, ink: Ink, turn = 0): Mark => ({ shape: 'bar', x, y, w, h, ink, turn });
const tip = (x: number, y: number, w: number, h: number, ink: Ink, turn = 0): Mark => ({ shape: 'tip', x, y, w, h, ink, turn });

/** Stroke between two points, a little longer so that the corners close. */
const stroke = (x1: number, y1: number, x2: number, y2: number, w: number, ink: Ink): Mark =>
  bar((x1 + x2) / 2, (y1 + y2) / 2, Math.hypot(x2 - x1, y2 - y1) + w * 0.9, w, ink, Math.atan2(y2 - y1, x2 - x1));

/** The same mark on both sides. */
const both = (make: (side: 1 | -1) => Mark): Mark[] => [make(-1), make(1)];

/** `count` marks around a centre, the first one at the top. */
const around = (count: number, make: (x: number, y: number, turn: number) => Mark, from = 0): Mark[] =>
  Array.from({ length: count }, (_, i) => {
    const turn = from + (i * 2 * Math.PI) / count;
    return make(Math.sin(turn), -Math.cos(turn), turn);
  });

const star = (x: number, y: number, r: number, ink: Ink): Mark[] => [
  ...around(5, (dx, dy, turn) => tip(x + dx * r * 0.68, y + dy * r * 0.68, r * 0.66, r * 0.64, ink, turn)),
  disc(x, y, r * 0.47, ink),
];

const eyes = (x: number, y: number, size = 0.13): Mark[] => both((side) => disc(side * x, y, size, 'dot'));

// --- The three families that count ---------------------------------------------------------------------------------------

/** Places of the pebbles and the reeds, row by row. */
const ROWS: Readonly<Record<Digit, readonly number[]>> = {
  1: [1], 2: [1, 1], 3: [1, 2], 4: [2, 2], 5: [2, 1, 2], 6: [3, 3], 7: [2, 3, 2], 8: [3, 2, 3], 9: [3, 3, 3],
};

function places(count: Digit, across: number, down: number): { x: number; y: number }[] {
  const rows = ROWS[count];
  return rows.flatMap((length, row) => Array.from({ length }, (_, i) => ({
    x: (i - (length - 1) / 2) * across,
    y: (row - (rows.length - 1) / 2) * down,
  })));
}

function pebbles(count: Digit): Mark[] {
  if (count === 1) return [disc(0, 0, 0.72, 'blue'), disc(0, 0, 0.5, 'pale'), disc(0, 0, 0.28, 'red')];
  const r = count <= 4 ? 0.34 : 0.26;
  return places(count, count <= 4 ? 0.86 : 0.6, count <= 5 && ROWS[count].length === 2 ? 1.05 : 0.76).flatMap(({ x, y }, i) =>
    [disc(x, y, r, i % 2 === 0 ? 'blue' : 'teal'), bar(x - r * 0.25, y - r * 0.25, r * 0.6, r * 0.6, 'pale', Math.PI / 4)]);
}

/** A reed: a green stem with a brown head near its top. */
const reed = (x: number, y: number, size: number, width: number): Mark[] => [
  bar(x, y, width * 0.36, size, 'green'),
  bar(x, y - size * 0.16, width, size * 0.42, 'brown'),
];

function reeds(count: Digit): Mark[] {
  if (count === 1) {
    return [
      tip(-0.36, 0.55, 0.3, 1.1, 'green', -0.6), tip(0.36, 0.55, 0.3, 1.1, 'green', 0.6),
      ...reed(0, 0, 1.8, 0.42),
    ];
  }
  const tall = ROWS[count].length === 2;
  return places(count, count <= 5 ? 0.8 : 0.58, tall ? 1.1 : 0.76).flatMap(({ x, y }) => reed(x, y, tall ? 0.96 : 0.66, 0.24));
}

const L = -0.42;
const R = 0.42;
const T = -0.98;
const M = -0.32;
const B = 0.36;
type Line = readonly [x1: number, y1: number, x2: number, y2: number];
const DIGITS: Readonly<Record<Digit, readonly Line[]>> = {
  1: [[-0.3, -0.68, 0.06, T], [0.06, T, 0.06, B], [-0.28, B, 0.4, B]],
  2: [[L, T, R, T], [R, T, R, M], [R, M, L, B], [L, B, R, B]],
  3: [[L, T, R, T], [R, T, R, B], [-0.2, M, R, M], [L, B, R, B]],
  4: [[0.02, T, L, 0], [L, 0, 0.5, 0], [0.22, -0.4, 0.22, B]],
  5: [[R, T, L, T], [L, T, L, M], [L, M, R, M], [R, M, R, B], [R, B, L, B]],
  6: [[R, T, L, T], [L, T, L, B], [L, B, R, B], [R, B, R, M], [R, M, L, M]],
  7: [[L, T, R, T], [R, T, -0.12, B]],
  8: [[L, T, R, T], [L, M, R, M], [L, B, R, B], [L, T, L, B], [R, T, R, B]],
  9: [[R, M, L, M], [L, M, L, T], [L, T, R, T], [R, T, R, B], [R, B, L, B]],
};

/** A written number over a little red wave, which also tells 6 from 9. */
const number = (digit: Digit): Mark[] => [
  ...DIGITS[digit].map(([x1, y1, x2, y2]) => stroke(x1, y1, x2, y2, 0.22, 'ink')),
  stroke(-0.6, 0.94, -0.3, 0.76, 0.14, 'red'), stroke(-0.3, 0.76, 0, 0.94, 0.14, 'red'),
  stroke(0, 0.94, 0.3, 0.76, 0.14, 'red'), stroke(0.3, 0.76, 0.6, 0.94, 0.14, 'red'),
];

// --- The other drawings --------------------------------------------------------------------------------------------------

/** A compass whose large needle shows where the wind goes. */
const wind = (turn: number): Mark[] => {
  const [x, y] = [Math.sin(turn), -Math.cos(turn)];
  return [
    disc(0, 0, 0.84, 'teal'), disc(0, 0, 0.68, 'face'),
    bar(-x * 0.3, -y * 0.3, 0.17, 0.62, 'ink', turn),
    tip(x * 0.24, y * 0.24, 0.72, 0.74, 'red', turn),
  ];
};

const leaf = (x: number, y: number, turn: number, size = 0.5): Mark => tip(x, y, size * 0.55, size, 'green', turn);

const OTHERS: Readonly<Record<Exclude<Kind, `${string}-${Digit}`>, readonly Mark[]>> = {
  nord: wind(0),
  est: wind(Math.PI / 2),
  sud: wind(Math.PI),
  ouest: wind(-Math.PI / 2),

  soleil: [...around(8, (x, y, turn) => tip(x * 0.72, y * 0.72, 0.3, 0.36, 'orange', turn)), disc(0, 0, 0.48, 'gold')],
  lune: [disc(-0.08, 0, 0.74, 'purple'), disc(0.24, -0.12, 0.6, 'face'), bar(0.42, -0.2, 0.24, 0.24, 'gold', Math.PI / 4)],
  etoile: star(0, 0.04, 0.88, 'gold'),

  tulipe: [
    bar(0, 0.5, 0.12, 1.1, 'green'), leaf(-0.3, 0.68, -0.55, 0.75), leaf(0.3, 0.68, 0.55, 0.75),
    tip(-0.3, -0.62, 0.42, 0.62, 'red'), tip(0.3, -0.62, 0.42, 0.62, 'red'), tip(0, -0.68, 0.46, 0.7, 'red'), disc(0, -0.2, 0.48, 'red'),
  ],
  marguerite: [
    bar(0, 0.72, 0.12, 0.8, 'green'), leaf(0.26, 0.78, 0.8),
    ...around(7, (x, y) => disc(x * 0.46, y * 0.46 - 0.26, 0.24, 'pink')), disc(0, -0.26, 0.26, 'gold'),
  ],
  coquelicot: [
    stroke(0, 0.1, 0.16, 1.02, 0.1, 'green'), leaf(-0.16, 0.8, -1),
    ...both((side) => disc(side * 0.36, -0.36, 0.42, 'orange')), disc(0, -0.62, 0.38, 'orange'), disc(0, -0.08, 0.38, 'orange'),
    disc(0, -0.34, 0.22, 'dot'),
  ],
  clochette: [
    stroke(-0.5, 1, -0.36, -0.7, 0.1, 'green'), stroke(-0.36, -0.7, 0.16, -0.86, 0.1, 'green'), leaf(-0.62, 0.42, -0.6),
    disc(0.16, -0.36, 0.34, 'purple'), tip(0.16, -0.06, 0.96, 0.84, 'purple'),
    ...[-0.16, 0.16, 0.48].map((x) => disc(x, 0.36, 0.15, 'purple')), disc(0.16, 0.56, 0.1, 'gold'),
  ],

  chat: [
    ...both((side) => tip(side * 0.44, -0.58, 0.52, 0.62, 'orange', side * 0.3)), disc(0, 0.06, 0.7, 'orange'),
    ...eyes(0.28, -0.06), tip(0, 0.24, 0.24, 0.18, 'dot', Math.PI),
    ...both((side) => bar(side * 0.62, 0.22, 0.46, 0.07, 'ink', side * 0.15)), ...both((side) => bar(side * 0.6, 0.42, 0.42, 0.07, 'ink', side * 0.35)),
  ],
  lapin: [
    ...both((side) => bar(side * 0.27, -0.66, 0.32, 0.92, 'purple', side * 0.12)), ...both((side) => bar(side * 0.27, -0.64, 0.13, 0.62, 'pale', side * 0.12)),
    disc(0, 0.32, 0.62, 'purple'), ...both((side) => disc(side * 0.17, 0.54, 0.2, 'pale')),
    ...eyes(0.27, 0.16), disc(0, 0.36, 0.1, 'dot'), bar(0, 0.76, 0.18, 0.2, 'pale'),
  ],
  ours: [
    ...both((side) => disc(side * 0.5, -0.5, 0.28, 'brown')), ...both((side) => disc(side * 0.5, -0.5, 0.13, 'pale')),
    disc(0, 0.08, 0.74, 'brown'), disc(0, 0.34, 0.34, 'pale'), ...eyes(0.3, -0.1), disc(0, 0.22, 0.14, 'dot'), bar(0, 0.42, 0.07, 0.22, 'dot'),
  ],
  poisson: [
    tip(0.6, 0, 0.8, 0.6, 'blue', -Math.PI / 2), tip(0, -0.5, 0.5, 0.4, 'blue'), disc(-0.18, 0, 0.6, 'blue'),
    bar(0.02, 0, 0.12, 0.8, 'pale'), bar(0.26, 0, 0.1, 0.5, 'pale'), disc(-0.46, -0.12, 0.15, 'pale'), disc(-0.48, -0.12, 0.09, 'dot'),
  ],
  poussin: [
    ...both((side) => bar(side * 0.22, 0.86, 0.1, 0.36, 'orange')), disc(0.06, 0.32, 0.56, 'gold'), disc(-0.1, -0.36, 0.42, 'gold'),
    tip(-0.6, -0.3, 0.3, 0.34, 'orange', -Math.PI / 2), disc(-0.2, -0.44, 0.1, 'dot'), tip(0.24, 0.3, 0.42, 0.5, 'orange', Math.PI / 2),
  ],
  grenouille: [
    ...both((side) => disc(side * 0.4, -0.48, 0.32, 'green')), disc(0, 0.16, 0.76, 'green'),
    ...both((side) => disc(side * 0.4, -0.5, 0.2, 'pale')), ...both((side) => disc(side * 0.4, -0.5, 0.11, 'dot')),
    bar(0, 0.4, 0.7, 0.1, 'dot'), ...both((side) => bar(side * 0.4, 0.32, 0.1, 0.22, 'dot', side * 0.5)),
  ],

  pomme: [
    ...both((side) => disc(side * 0.26, 0.2, 0.54, 'red')), stroke(0, -0.2, 0.08, -0.72, 0.12, 'brown'), leaf(0.36, -0.58, 1.2), disc(-0.42, 0.02, 0.13, 'pale'),
  ],
  poire: [
    disc(0, 0.38, 0.6, 'green'), disc(0, -0.2, 0.38, 'green'), bar(0, 0.06, 0.8, 0.4, 'green'),
    stroke(0, -0.5, 0.12, -0.94, 0.12, 'brown'), disc(-0.26, 0.32, 0.13, 'pale'),
  ],
  cerises: [
    stroke(-0.4, 0.4, 0.14, -0.8, 0.1, 'brown'), stroke(0.42, 0.3, 0.14, -0.8, 0.1, 'brown'), leaf(0.42, -0.78, 1.4, 0.55),
    disc(-0.4, 0.5, 0.37, 'red'), disc(0.42, 0.42, 0.37, 'red'), disc(-0.5, 0.38, 0.1, 'pale'), disc(0.32, 0.3, 0.1, 'pale'),
  ],
  banane: [
    stroke(0.48, -0.72, 0.46, -0.2, 0.36, 'gold'), stroke(0.46, -0.2, 0.18, 0.28, 0.44, 'gold'), stroke(0.18, 0.28, -0.28, 0.52, 0.42, 'gold'),
    stroke(-0.28, 0.52, -0.62, 0.52, 0.28, 'gold'), bar(0.48, -0.92, 0.2, 0.24, 'brown'), bar(-0.8, 0.52, 0.16, 0.2, 'brown'),
  ],
  raisin: [
    bar(0, -0.76, 0.12, 0.4, 'brown'), leaf(0.3, -0.76, 1.3, 0.5),
    ...[[-0.46, -0.3], [0, -0.34], [0.46, -0.3], [-0.24, 0.1], [0.24, 0.1], [0, 0.52]].map(([x, y]) => disc(x, y, 0.27, 'purple')),
    bar(-0.52, -0.38, 0.13, 0.13, 'pale'), bar(-0.3, 0.02, 0.13, 0.13, 'pale'), bar(-0.06, 0.44, 0.13, 0.13, 'pale'),
  ],
  fraise: [
    ...both((side) => disc(side * 0.3, -0.2, 0.36, 'red')), tip(0, 0.36, 1.28, 1.16, 'red', Math.PI),
    ...[-0.9, 0, 0.9].map((turn) => leaf(Math.sin(turn) * 0.26, -0.5 - Math.cos(turn) * 0.16, turn, 0.46)),
    ...[[-0.3, -0.06], [0.3, -0.06], [0, 0.1], [-0.14, 0.4], [0.16, 0.42]].map(([x, y]) => bar(x, y, 0.1, 0.16, 'pale')),
  ],

  rond: [disc(0, 0, 0.8, 'blue'), disc(0, 0, 0.44, 'face')],
  carre: [bar(0, 0, 1.36, 1.36, 'teal'), bar(0, 0, 0.6, 0.6, 'face')],
  triangle: [tip(0, -0.06, 1.64, 1.5, 'green'), tip(0, 0.16, 0.62, 0.58, 'face')],
  losange: [bar(0, 0, 1.12, 1.12, 'orange', Math.PI / 4), bar(0, 0, 0.46, 0.46, 'face', Math.PI / 4)],
  coeur: [...both((side) => disc(side * 0.38, -0.28, 0.44, 'pink')), tip(0, 0.38, 1.5, 1.12, 'pink', Math.PI)],
};

function draw(kind: Kind): readonly Mark[] {
  const [family, digit] = kind.split('-');
  if (digit === undefined) return OTHERS[kind as keyof typeof OTHERS];
  const count = Number(digit) as Digit;
  return family === 'galet' ? pebbles(count) : family === 'roseau' ? reeds(count) : number(count);
}

const cache = new Map<Kind, readonly Mark[]>();

/** Marks of a drawing, from the lowest to the highest. */
export function marksOf(kind: Kind): readonly Mark[] {
  let marks = cache.get(kind);
  if (!marks) cache.set(kind, (marks = draw(kind)));
  return marks;
}
