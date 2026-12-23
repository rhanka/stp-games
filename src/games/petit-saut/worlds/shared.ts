/** Things that every world has, and short ways to write a few shapes. */
import type { Part } from '../art/model';
import { mergeVoxels, readVoxels, stretch, type View } from '../art/voxels';
import type { Prop } from './world';

/** Colours known in every world: K lantern caps, L its paper, M its light. */
export const COMMON_PAINT = { K: 0x5b3a4a, L: 0xffd35c, M: 0xfff3c4 };

/** Seen from above most of the time, so its light is on the top as well. */
export const LANTERN: Prop = {
  shade: [0.45, 0.45, 0.4],
  soft: [
    ['can', 'K', 0, 0.05, 0, 0.14, 0.1],
    ['ball', 'L', 0, 0.32, 0, 0.26, 0.25, 0.26],
    ['ball', 'M', 0.02, 0.35, 0.05, 0.215, 0.235, 0.225],
    ['can', 'K', 0, 0.58, 0, 0.09, 0.07],
    ['can', 'K', 0, 0.65, 0, 0.025, 0.1],
  ],
  cubes: [
    [0, 1, `
      .LML.
      LMMML
      LMMML
      LMMML
      .KKK.`],
    [2, 2, `
      .LML.
      .MMM.
      .LML.
      .....`],
    [0, 0, `
      ..K..
      .MMM.
      .....
      .....
      .....
      .....`],
  ],
};

/** Four wheels under a cart of `size` columns. */
export const wheels = (size: number, tyre: string, hub: string, radius = 0.17): Part[] =>
  [-1, 1].flatMap((end) => [-1, 1].flatMap((side): Part[] => [
    ['can', tyre, end * (size / 2 - 0.32), radius, side * 0.36, radius, 0.1, 'z'],
    ['box', hub, end * (size / 2 - 0.32), radius, side * 0.42, radius * 0.8, radius * 0.8, 0.02],
  ]));

/** A drawing of 12 cubes made as long as `size` columns, by repeating the columns from `start` to `end`. */
export const long = (from: number, to: number, size: number, rows: string, start = 4, end = 8): View =>
  [from, to, stretch(rows, start, end, size * 8)];

/** The same drawing, `gap` cubes higher. */
export const lift = (rows: string, gap: number): string => {
  const drawing = rows.trim();
  return drawing + `\n${'.'.repeat(drawing.indexOf('\n') < 0 ? drawing.length : drawing.indexOf('\n'))}`.repeat(gap);
};

/** A thing written once, as cubes: what is made of planks and plates is the same in both looks. `round`: the edges of its large blocks in the soft one. */
export const cubed = (shade: Prop['shade'], cubes: readonly View[], round = 0.08): Prop => ({
  shade, cubes,
  soft: mergeVoxels(readVoxels(cubes)).map((part): Part =>
    part[0] === 'box' && Math.min(part[5], part[6], part[7]) > 0.2 ? ['box', part[1], part[2], part[3], part[4], part[5], part[6], part[7], round] : part),
});

/** A ball that rolls, seven cubes wide: `rows` is one line of it, `end` the same line without its two ends. */
export const ball = (line: string, end: string): Prop => {
  const none = '.......';
  return cubed([0.8, 0.8, 0.5], [
    [0, 1, [end, line, line, line, line, line, end].join('\n')],
    [2, 2, [none, end, line, line, line, end, none].join('\n')],
    [3, 3, [none, none, end, end, end, none, none].join('\n')],
  ]);
};

/** Places `count` things from one end of a cart to the other. */
export const spread = (count: number, length: number, make: (x: number, index: number) => Part[]): Part[] =>
  Array.from({ length: count }, (_, i) => make(count === 1 ? 0 : -length / 2 + (i * length) / (count - 1), i)).flat();
