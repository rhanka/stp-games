/** How the boards of pegs are drawn: backwards, from the last peg to the first ones. See src/tiles/make.ts. */
import { randomInt } from '../../core/random';
import type { Maker } from '../../tiles/make';
import { type Board, DIRS, readBoard } from '../../tiles/rules';
import { pegsOf } from './rules';

/** Holes of a board, each one the same in a mirror. */
const SMALL = ['_..._/...../...../...../_..._', '__.__/_..._/...../_..._/__.__', '...../...../...../...../.....', '._._./...../_..._/...../._._.', '..___/...__/_..._/__.../___..', '__.__/__.__/...../__.__/__.__'];
const MIDDLE = ['__..__/_...._/....../....../_...._/__..__', '..__../....../_...._/_...._/....../..__..', '_...._/....../....../....../....../_...._', '__..__/__..__/....../....../__..__/__..__', '_.__._/....../....../_...._/_...._/__..__'];
const LARGE = ['__...__/__...__/......./......./......./__...__/__...__', '___.___/__...__/_....._/......./_....._/__...__/___.___', '_.._.._/......./......./_....._/__...__/___.___/___.___', '..___../..._.../_....._/__...__/_....._/..._.../..___..'];

const put = ({ width, height, tiles }: Board, cell: number, tile: string): Board => ({ width, height, tiles: tiles.slice(0, cell) + tile + tiles.slice(cell + 1) });

const makerOf = (shapes: readonly string[], pegs: readonly [number, number], hasGoal: boolean): Maker => ({
  rulesOf: pegsOf,
  limit: 12_000,
  length: [2, 14],
  sketch(random) {
    const board = readBoard(shapes[randomInt(random, shapes.length)]);
    // The ways of a full board, taken backwards.
    const { way } = pegsOf({ ...board, tiles: board.tiles.replaceAll('.', 'o') });
    const holes = Array.from(board.tiles).flatMap((tile, cell) => (tile === '.' ? [cell] : []));
    const end = holes[randomInt(random, holes.length)];
    const now = new Set([end]);
    const want = pegs[0] + randomInt(random, pegs[1] - pegs[0] + 1);
    while (now.size < want) {
      const back = [...now].flatMap((from) => DIRS.flatMap((dir) => way(from, dir) ?? [])).filter(({ over, to }) => !now.has(over) && !now.has(to));
      if (back.length === 0) break;
      const { from, over, to } = back[randomInt(random, back.length)];
      now.delete(from);
      now.add(over).add(to);
    }
    const tiles = Array.from(board.tiles, (tile, cell) => (now.has(cell) ? (hasGoal && cell === end ? 'O' : 'o') : hasGoal && cell === end ? 'x' : tile)).join('');
    return { ...board, tiles };
  },
  change(random, board) {
    const cells = Array.from(board.tiles).flatMap((tile, cell) => (tile === '_' ? [] : [cell]));
    const [a, b] = [cells[randomInt(random, cells.length)], cells[randomInt(random, cells.length)]];
    const other = { '.': 'o', o: '.', x: 'O', O: 'x' } as Record<string, string>;
    if (random() < 0.4) {
      const next = put(board, a, other[board.tiles[a]]);
      const count = Array.from(next.tiles).filter((tile) => 'oO'.includes(tile)).length;
      return count > pegs[1] ? board : next;
    }
    // Two holes change what they hold.
    return put(put(board, a, board.tiles[b]), b, board.tiles[a]);
  },
  taste: ({ tiles }) => (tiles.match(/[oO]/g)?.length ?? 0) * 1.4,
});

export const makers: readonly Maker[] = [
  makerOf(SMALL, [4, 6], false), makerOf(SMALL, [5, 8], true), makerOf(SMALL, [7, 11], true), makerOf(MIDDLE, [5, 9], false),
  makerOf(MIDDLE, [8, 12], true), makerOf(MIDDLE, [10, 14], true), makerOf(LARGE, [8, 13], true), makerOf(LARGE, [11, 16], true),
];

/** The first ten, made by hand: each one teaches something. */
export const taught: readonly string[] = [
  '_..._/...../.oo../...../_..._', // one jump
  '_..._/...../oo.o./...../_..._', // two jumps, one peg
  '__.__/_.o._/.o.../_.oo_/__.__',
  '__.__/__o__/..ooo/__.__/__.__', // which one first?
  '__.__/_.o._/.o.o./_.oO_/__.__', // the star
  '...../.oo../.o.oo/...x./.....',
  '__.__/__o__/o.Oo./__.__/__o__',
  '_..._/.o.oo/..xo./o.o../_.o._',
  '._x_./.oooo/_.oo_/...o./._._.',
  '._o_./..oo./_..o_/..ooO/._o_.',
];
