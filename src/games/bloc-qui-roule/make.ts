/** How the levels of the garden are drawn: see src/tiles/make.ts. */
import { randomInt } from '../../core/random';
import type { Maker } from '../../tiles/make';
import type { Board } from '../../tiles/rules';
import { gardenOf } from './rules';

const put = ({ width, height, tiles }: Board, cell: number, tile: string): Board => ({ width, height, tiles: tiles.slice(0, cell) + tile + tiles.slice(cell + 1) });
const count = ({ tiles }: Board, letters: string) => Array.from(tiles).filter((tile) => letters.includes(tile)).length;

/** `letters`: the special tiles that this one draws. */
const makerOf = (letters: string, sizes: readonly number[], most: number): Maker => {
  const any = `....____${letters}`;
  return {
    rulesOf: gardenOf,
    limit: 2_000,
    length: [3, most],
    sketch(random) {
      const width = sizes[randomInt(random, sizes.length)];
      const height = width + randomInt(random, 2);
      const board: Board = { width, height, tiles: Array.from({ length: width * height }, () => (random() < 0.72 ? '.' : any[randomInt(random, any.length)])).join('') };
      const start = randomInt(random, width * height);
      return put(put(board, start, 'p'), (start + 1 + randomInt(random, width * height - 1)) % (width * height), 'x');
    },
    change(random, board) {
      const cell = randomInt(random, board.tiles.length);
      if ('px'.includes(board.tiles[cell])) {
        const to = randomInt(random, board.tiles.length);
        return 'px'.includes(board.tiles[to]) ? board : put(put(board, to, board.tiles[cell]), cell, '.');
      }
      return put(board, cell, any[randomInt(random, any.length)]);
    },
    tidy(board) {
      // Only what the block can touch stays, and a clay slab where it never could stand is an ordinary one.
      const rules = gardenOf(board);
      const states = [rules.start];
      const known = new Set(states);
      const touched = new Set<number>();
      for (const state of states) {
        for (const cell of rules.under(state)) touched.add(cell);
        if (!rules.isDone(state)) for (const next of rules.next(state)) if (!known.has(next)) {
          known.add(next);
          states.push(next);
        }
      }
      const tiles = Array.from(board.tiles, (tile, cell) => (touched.has(cell) ? tile : '_'));
      const { width, height } = board;
      const rows = Array.from({ length: height }, (_, y) => tiles.slice(y * width, (y + 1) * width).join(''));
      while (/^_+$/.test(rows[0])) rows.shift();
      while (/^_+$/.test(rows.at(-1)!)) rows.pop();
      let [left, right] = [0, width];
      while (rows.every((row) => row[left] === '_')) left++;
      while (rows.every((row) => row[right - 1] === '_')) right--;
      const [wide, high] = [right - left, rows.length];
      if (wide < 5 || high < 5 || Math.abs(wide - high) > 1) return null;
      const tidy = { width: wide, height: high, tiles: rows.map((row) => row.slice(left, right)).join('') };
      // A button without a bridge, or a bridge without a button, tells the player something untrue.
      if (count(tidy, 's') > 2 || count(tidy, 'oO') > 5 || (count(tidy, 's') > 0) !== (count(tidy, 'oO') > 0)) return null;
      return tidy;
    },
    // Wide spaces make a long way by chance only: holes are what one looks at.
    taste: (board, { length }) => Math.min(length, 30) * 0.35 - count(board, '.') * 0.12 - count(board, '~oOs') * 0.1,
  };
};

export const makers: readonly Maker[] = [
  makerOf('', [5, 6], 14), makerOf('', [6, 7], 30), makerOf('~', [6], 24), makerOf('~~', [7, 8], 45),
  makerOf('soO', [6, 7], 40), makerOf('sso~O', [7, 8], 50), makerOf('~~so', [7], 45), makerOf('~soO', [8], 60),
];

/** The first ten, made by hand: each one teaches something. */
export const taught: readonly string[] = [
  '...../...../p..x./...../.....', // two rolls, straight on
  'p..../...../...../...x./.....', // a corner
  '...../.p.../...../..x../.....', // lying down, it can roll by one tile
  '__.../p..../..._./...x./__...', // the first holes
  '...__/.p.__/..._./...../_..x.',
  'p..../~~.../...../..~../...x.', // clay
  '...~./p.~../..._./~..../..~x.',
  '...__/p.s__/...__/.oo../__x../__...', // a button
  '....__/.p.s__/....__/_oo___/_...../_...x./_.....',
  '..~.._/p...s_/....._/__oo__/....../...~x./......',
];
/** After them: slabs alone, clay, bridges, then everything together. */
export const parts = [
  { count: 5, from: 0.2, to: 0.5, has: (board: string) => !/[~s]/.test(board) },
  { count: 15, from: 0.18, to: 0.62, has: (board: string) => board.includes('~') && !board.includes('s') },
  { count: 15, from: 0.25, to: 0.75, has: (board: string) => board.includes('s') && !board.includes('~') },
  { count: 15, from: 0.5, to: 1, has: (board: string) => board.includes('s') && board.includes('~') },
];
