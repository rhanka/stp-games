/**
 * The boards, all drawn for this game. A tile covers two by two half cells, so that a layer can sit astride the one below.
 * No board is wider or deeper than seven tiles: on a phone of 360 px a tile then keeps 44 CSS px on both sides, and no zoom is needed.
 * The high parts are at the back, where the tilted view hides nothing behind them.
 */
export const MAX_ACROSS = 7;

export interface Slot {
  /** Left and back edges, in half tiles. */
  readonly x: number;
  readonly y: number;
  /** Layer, 0 on the table. */
  readonly z: number;
}

/** Rows of tiles from the back to the front; `#` is a tile. `x` and `y` shift the whole layer, in tiles. */
interface Layer { readonly x?: number; readonly y?: number; readonly rows: readonly string[] }
/** Several blocks can share one layer. */
type Level = readonly Layer[];

const slotsOf = (levels: readonly Level[]): Slot[] =>
  levels.flatMap((level, z) => level.flatMap(({ x = 0, y = 0, rows }) =>
    rows.flatMap((row, j) => [...row].flatMap((cell, i) => (cell === '#' ? [{ x: (x + i) * 2, y: (y + j) * 2, z }] : [])))));

export const LAYOUT_IDS = ['nid', 'escargot', 'papillon', 'pont', 'volcan', 'sapin', 'moulin', 'citadelle', 'montagne'] as const;
export type LayoutId = (typeof LAYOUT_IDS)[number];

const BLADES: Level = [
  { x: 0.5, y: 0.5, rows: ['###'] },
  { x: 5.5, y: 0.5, rows: ['#', '#', '#'] },
  { x: 3.5, y: 5.5, rows: ['###'] },
  { x: 0.5, y: 3.5, rows: ['#', '#', '#'] },
];

/** Around the court, with a gate at the front. */
const WALLS: Level = [{ x: 0.5, y: 0.5, rows: ['######', '#....#', '#....#', '#....#', '#....#', '##..##'] }];

export const LAYOUT_SLOTS: Readonly<Record<LayoutId, readonly Slot[]>> = {
  nid: slotsOf([
    [{ rows: ['.##.', '####', '####', '####', '.##.'] }],
    [{ x: 1, y: 1, rows: ['##', '##', '##'] }],
    [{ x: 1, y: 1.5, rows: ['##'] }],
  ]),
  escargot: slotsOf([
    [{ rows: ['######', '.....#', '####.#', '#..#.#', '#....#', '######'] }],
    [{ x: 0.5, rows: ['#####'] }, { x: 5, y: 1.5, rows: ['#', '#', '#'] }, { x: 0.5, y: 5, rows: ['#####'] }],
  ]),
  papillon: slotsOf([
    [{ rows: ['##...##', '###.###', '#######', '#######', '###.###', '##...##'] }],
    [{ y: 1, rows: ['.#...#.', '##...##', '##...##', '.#...#.'] }],
    [{ x: 0.5, y: 2.5, rows: ['#....#'] }],
  ]),
  pont: slotsOf([
    [{ rows: ['##...##', '##...##', '#######', '#######', '##...##', '##...##'] }],
    [{ y: 0.5, rows: ['##...##'] }, { y: 2, rows: ['#######', '#######'] }, { y: 4.5, rows: ['##...##'] }],
    [{ x: 0.5, y: 2.5, rows: ['######'] }],
    [{ x: 2.5, y: 2.5, rows: ['##'] }],
  ]),
  volcan: slotsOf([
    [{ rows: ['######', '######', '##..##', '##..##', '######', '######'] }],
    [{ x: 0.5, y: 0.5, rows: ['#####', '#...#', '#...#', '#...#', '#####'] }],
    [{ x: 0.5, y: 0.5, rows: ['#####', '#...#', '#...#', '#...#', '#...#'] }],
    [{ x: 0.5, y: 0.5, rows: ['#####', '#...#', '#...#'] }],
    [{ x: 0.5, y: 0.5, rows: ['.#.#.'] }],
  ]),
  sapin: slotsOf([
    [
      { x: 2.5, rows: ['##'] }, { x: 1.5, y: 1, rows: ['####'] }, { x: 0.5, y: 2, rows: ['######'] }, { x: 1.5, y: 3, rows: ['####'] },
      { x: 0.5, y: 4, rows: ['######'] }, { y: 5, rows: ['#######'] }, { x: 2.5, y: 6, rows: ['##'] },
    ],
    [
      { x: 3, rows: ['#'] }, { x: 2, y: 1, rows: ['###'] }, { x: 1, y: 2, rows: ['#####'] }, { x: 2, y: 3, rows: ['###'] },
      { x: 1, y: 4, rows: ['#####'] }, { x: 0.5, y: 5, rows: ['######'] }, { x: 3, y: 6, rows: ['#'] },
    ],
    [
      { x: 2.5, y: 1, rows: ['##'] }, { x: 1.5, y: 2, rows: ['####'] }, { x: 2.5, y: 3, rows: ['##'] },
      { x: 1.5, y: 4, rows: ['####'] }, { x: 1, y: 5, rows: ['#####'] },
    ],
    [
      { x: 3, y: 1, rows: ['#'] }, { x: 2, y: 2, rows: ['###'] }, { x: 3, y: 3, rows: ['#'] },
      { x: 2, y: 4, rows: ['###'] }, { x: 1.5, y: 5, rows: ['####'] },
    ],
  ]),
  moulin: slotsOf([
    [{ rows: ['####.##', '####.##', '..#####', '#######', '#####..', '##.####', '##.####'] }],
    [...BLADES, { x: 2, y: 2, rows: ['###', '###', '###'] }],
    [...BLADES, { x: 2, y: 2, rows: ['###', '###', '###'] }],
    [
      { x: 1, y: 0.5, rows: ['##'] }, { x: 5.5, y: 1, rows: ['#', '#'] }, { x: 4, y: 5.5, rows: ['##'] }, { x: 0.5, y: 4, rows: ['#', '#'] },
      { x: 2.5, y: 2.5, rows: ['##', '##'] },
    ],
    [{ x: 3, y: 3, rows: ['#'] }],
  ]),
  citadelle: slotsOf([
    [{ rows: ['#######', '#######', '#######', '#######', '#######', '#######', '###.###'] }],
    [...WALLS, { x: 2, y: 2, rows: ['###', '###', '###'] }],
    [...WALLS, { x: 2, y: 2, rows: ['###', '###', '###'] }],
    [
      { x: 0.5, y: 0.5, rows: ['#.##.#'] }, { x: 0.5, y: 3, rows: ['#....#'] }, { x: 0.5, y: 5.5, rows: ['#....#'] },
      { x: 2.5, y: 2.5, rows: ['##', '##'] },
    ],
    [{ x: 0.5, y: 0.5, rows: ['#....#'] }, { x: 3, y: 0.5, rows: ['#'] }, { x: 3, y: 3, rows: ['#'] }, { x: 0.5, y: 5.5, rows: ['#....#'] }],
  ]),
  montagne: slotsOf([
    [{ rows: ['#######', '#######', '#######', '#######', '#######', '#######', '#######'] }],
    [{ x: 0.5, y: 0.5, rows: ['######', '######', '######', '######', '######', '######'] }],
    [{ x: 0.5, y: 0.5, rows: ['######', '######', '##..##', '##..##', '##..##', '.#..#.'] }],
    [{ x: 0.5, y: 0.5, rows: ['######', '##..##', '##..##', '#....#'] }],
    [{ x: 0.5, y: 0.5, rows: ['######', '##..##', '#....#'] }],
    [{ x: 0.5, y: 0.5, rows: ['##..##'] }, { x: 3, y: 0.5, rows: ['#'] }],
  ]),
};
