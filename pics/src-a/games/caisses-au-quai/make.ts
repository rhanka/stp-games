/** How the levels of the quay are drawn: see src/tiles/make.ts. */
import { randomInt } from '../../core/random';
import type { Maker } from '../../tiles/make';
import { type Board, beside, DIRS } from '../../tiles/rules';
import { quayOf } from './rules';

const put = ({ width, height, tiles }: Board, cell: number, tile: string): Board => ({ width, height, tiles: tiles.slice(0, cell) + tile + tiles.slice(cell + 1) });
const anywhere = (random: () => number, board: Board, letters: string) => {
  const cells = Array.from(board.tiles).flatMap((tile, cell) => (letters.includes(tile) ? [cell] : []));
  return cells.length > 0 ? cells[randomInt(random, cells.length)] : -1;
};

/** `crates` at the most, on a quay of `sizes` tiles in width. */
export const makerOf = (crates: number, sizes: readonly number[]): Maker => ({
  rulesOf: quayOf,
  limit: 12_000,
  length: [3, 40],
  sketch(random) {
    const width = sizes[randomInt(random, sizes.length)];
    const height = Math.max(5, Math.min(9, width - 1 + randomInt(random, 3)));
    let board: Board = { width, height, tiles: Array.from({ length: width * height }, () => (random() < 0.24 ? '#' : '.')).join('') };
    for (const tile of ['p', ...'xc'.repeat(crates)]) {
      const cell = anywhere(random, board, '.');
      if (cell >= 0) board = put(board, cell, tile);
    }
    return board;
  },
  change(random, board) {
    const kind = randomInt(random, 6);
    if (kind < 3) {
      const cell = anywhere(random, board, '.#');
      return put(board, cell, board.tiles[cell] === '#' ? '.' : '#');
    }
    const [from, to] = [anywhere(random, board, kind === 3 ? 'p' : kind === 4 ? 'c' : 'x'), anywhere(random, board, '.')];
    if (from < 0 || to < 0) return board;
    // A thing goes to another place, one step away most of the time.
    const near = beside(board, from, DIRS[randomInt(random, 4)]);
    const place = random() < 0.6 && near >= 0 && board.tiles[near] === '.' ? near : to;
    return put(put(board, from, '.'), place, board.tiles[from]);
  },
  tidy(board) {
    // Where neither the porter nor a crate can ever be, there are barrels.
    const cells = [board.tiles.search(/[pP]/)];
    for (const cell of cells) for (const dir of DIRS) {
      const to = beside(board, cell, dir);
      if (to >= 0 && board.tiles[to] !== '#' && !cells.includes(to)) cells.push(to);
    }
    const tiles = Array.from(board.tiles, (tile, cell) => (cells.includes(cell) ? tile : '#')).join('');
    if (/[cx]/.test(Array.from(board.tiles).filter((_, cell) => !cells.includes(cell)).join(''))) return null;
    const { width, height } = board;
    const rows = Array.from({ length: height }, (_, y) => tiles.slice(y * width, (y + 1) * width));
    // A side that is all barrels makes the board smaller.
    while (/^#+$/.test(rows[0])) rows.shift();
    while (/^#+$/.test(rows.at(-1)!)) rows.pop();
    let [left, right] = [0, width];
    while (rows.every((row) => row[left] === '#')) left++;
    while (rows.every((row) => row[right - 1] === '#')) right--;
    const [wide, high] = [right - left, rows.length];
    if (wide < 4 || high < 4 || wide > high + 1 || high > wide + 1) return null;
    return { width: wide, height: high, tiles: rows.map((row) => row.slice(left, right)).join('') };
  },
  // Few barrels, and crates that must wait for one another.
  taste: ({ tiles }, { length }) => (tiles.match(/c/g)?.length ?? 0) * 1.5 - (tiles.match(/#/g)?.length ?? 0) * 0.12 + Math.min(length, 25) * 0.1,
});

export const makers: readonly Maker[] = [makerOf(1, [5, 6]), makerOf(2, [5, 6]), makerOf(2, [6, 7]), makerOf(3, [6, 7]), makerOf(3, [7, 8]), makerOf(4, [6, 7]), makerOf(4, [7, 8]), makerOf(5, [7, 8])];

/** The first ten, made by hand: each one teaches something. */
export const taught: readonly string[] = [
  '...../...../.pc.x/...../.....', // straight on
  '..x../...../..c../...../.p...', // the other way, from under the crate
  'p..../.c.../...../...x./.....', // turn around the crate
  '...../.c#x./...../...../..p..', // around the barrels
  '.x.x./...../.c.c./..p../.....', // two crates
  '#.x.#/..x../..c../..c../..p..', // one of them must wait
  '....../.c..x./....../.x..c./....../...p..',
  '..#../.c#.x/...../..#../..p..', // a door
  '.....x/.##.#./.c..c./.#.##./....../x.p...',
  '..x.../.#..c./....#./.c#.../....x./..p...',
];
