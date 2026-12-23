/** How the lakes are drawn: see src/tiles/make.ts. */
import { randomInt } from '../../core/random';
import type { Maker } from '../../tiles/make';
import { type Board, cellAt } from '../../tiles/rules';
import { iceOf } from './rules';

const put = ({ width, height, tiles }: Board, cell: number, tile: string): Board => ({ width, height, tiles: tiles.slice(0, cell) + tile + tiles.slice(cell + 1) });
const count = ({ tiles }: Board, letter: string) => Array.from(tiles).filter((tile) => tile === letter).length;

/** `letters`: what lies on the ice beside the trees, and how many fish at the most. */
const makerOf = (letters: string, sizes: readonly number[], fish: number): Maker => {
  const any = `.....###${letters}`;
  return {
    rulesOf: iceOf,
    limit: 6_000,
    length: [3, 34],
    sketch(random) {
      const width = sizes[randomInt(random, sizes.length)];
      const height = width + randomInt(random, 2);
      const size = width * height;
      const board: Board = { width, height, tiles: Array.from({ length: size }, () => (random() < 0.7 ? '.' : any[randomInt(random, any.length)])).join('') };
      const start = randomInt(random, size);
      return put(put(board, start, 'p'), (start + 1 + randomInt(random, size - 1)) % size, 'x');
    },
    change(random, board) {
      const cell = randomInt(random, board.tiles.length);
      const tile = board.tiles[cell];
      if ('px'.includes(tile)) {
        const to = randomInt(random, board.tiles.length);
        return 'px'.includes(board.tiles[to]) ? board : put(put(board, to, tile), cell, '.');
      }
      const next = put(board, cell, any[randomInt(random, any.length)]);
      return count(next, 'f') > fish || count(next, 't') > 5 || count(next, 's') > 4 ? board : next;
    },
    tidy(board) {
      // A tree that never stops anybody goes away, and so does what is never touched.
      const rules = iceOf(board);
      const states = [rules.start];
      const known = new Set(states);
      const useful = new Set<number>();
      for (const state of states) {
        if (rules.isDone(state)) continue;
        for (const dir of [0, 1, 2, 3] as const) {
          const way = rules.slide(state, dir);
          const end = way.at(-1)?.cell ?? cellAt(state, 0);
          for (const { cell } of way) useful.add(cell);
          useful.add(end + [-board.width, 1, board.width, -1][dir]);
          const next = way.at(-1)?.state;
          if (next && !known.has(next)) {
            known.add(next);
            states.push(next);
          }
        }
      }
      const tiles = Array.from(board.tiles, (tile, cell) => (useful.has(cell) || 'px'.includes(tile) ? tile : '.')).join('');
      return { ...board, tiles };
    },
    taste: (board, { length }) => Math.min(length, 25) * 0.4 - count(board, '#') * 0.12 - count(board, 's') * 0.25 + count(board, 'f') * 0.6,
  };
};

export const makers: readonly Maker[] = [
  makerOf('', [5, 6], 0), makerOf('f', [6, 7], 2), makerOf('sf', [6, 7], 3), makerOf('ff', [7, 8], 4),
  makerOf('tf', [6, 7], 2), makerOf('ttf', [7, 8], 3), makerOf('stf', [7, 8], 4), makerOf('sttff', [8], 5),
];

/** The first ten, made by hand: each one teaches something. */
export const taught: readonly string[] = [
  '...../...../p...x/...../.....', // it slides
  '....#/...../p..../...../....x', // the edge stops
  '..#../...../..p../...../x....',
  '#..../...#./p..../...../..#.x',
  '...#./p..../...../.#.../....x',
  '...../p.f.#/...../...../...x.', // a fish on the way
  '...../f#.../..p../f.#../.x...', // two fish
  '...../p.s../...../..x../.....', // snow stops
  '...../...../p.t.f/...../...x#', // thin ice: broken, it stops who comes back
  '#..f../.....#/p...s./..#.../.f..../.....x',
];
export const parts = [
  { count: 5, from: 0.12, to: 0.4, has: (board: string) => !/[st]/.test(board) },
  { count: 15, from: 0.15, to: 0.65, has: (board: string) => board.includes('f') && !board.includes('t') },
  { count: 15, from: 0.25, to: 0.75, has: (board: string) => board.includes('t') && !board.includes('s') },
  { count: 15, from: 0.5, to: 1, has: (board: string) => board.includes('t') && board.includes('s') },
];
