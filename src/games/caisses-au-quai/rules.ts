/**
 * You walk and push, one crate at a time, and can never pull. Letters: `.` the quay, `#` barrels, `x` a mark, `c` a crate, `C` a crate on its
 * mark, `p` the porter, `P` the porter on a mark. A position: the tile of the porter, then those of the crates in order, one letter each.
 */
import { beside, type Board, cellAt, type Dir, DIRS, letterOf, type Rules } from '../../tiles/rules';

export interface Quay extends Rules {
  readonly board: Board;
  isFree(cell: number): boolean;
  isMark(cell: number): boolean;
  /** One step or one push that way, or null. */
  step(state: string, dir: Dir): string | null;
  /** The steps to a tile without any push, or null. */
  walk(state: string, to: number): Dir[] | null;
  /** A crate can never reach a mark from here. */
  isDead(cell: number): boolean;
}

export const cratesOf = (state: string): number[] => Array.from({ length: state.length - 1 }, (_, i) => cellAt(state, i + 1));
const write = (porter: number, crates: readonly number[]) => letterOf(porter) + [...crates].sort((a, b) => a - b).map(letterOf).join('');

export function quayOf(board: Board): Quay {
  const { tiles } = board;
  const size = tiles.length;
  const free = Array.from(tiles, (tile) => tile !== '#');
  const mark = Array.from(tiles, (tile) => 'xCP'.includes(tile));
  const near = Array.from({ length: size }, (_, cell) => DIRS.map((dir) => beside(board, cell, dir)));
  const find = (letters: string) => Array.from(tiles).flatMap((tile, cell) => (letters.includes(tile) ? [cell] : []));
  const count = find('cC').length;
  if (find('pP').length !== 1 || count === 0 || count !== find('xCP').length) throw new Error('A quay needs one porter, and as many marks as crates');

  // From every mark, a crate is pulled back wherever it could have come from: what is never reached is dead.
  const alive = new Set(find('xCP'));
  for (const cell of alive) for (const dir of DIRS) {
    const from = near[cell][dir];
    const porter = from < 0 ? -1 : near[from][dir];
    if (from >= 0 && porter >= 0 && free[from] && free[porter]) alive.add(from);
  }
  const isFull = (state: string, cell: number) => state.indexOf(letterOf(cell), 1) > 0;
  const open = (state: string, cell: number) => cell >= 0 && free[cell] && !isFull(state, cell);

  /** Where the porter can walk, and from where it came to each tile. */
  function reach(state: string): Int16Array {
    const from = new Int16Array(size).fill(-1);
    const queue = [cellAt(state, 0)];
    from[queue[0]] = queue[0];
    for (let i = 0; i < queue.length; i++) for (const to of near[queue[i]]) if (open(state, to) && from[to] < 0) {
      from[to] = queue[i];
      queue.push(to);
    }
    return from;
  }

  return {
    board,
    start: write(find('pP')[0], find('cC')),
    isFree: (cell) => free[cell],
    isMark: (cell) => mark[cell],
    isDead: (cell) => !alive.has(cell),
    next(state) {
      const from = reach(state);
      const crates = cratesOf(state);
      return crates.flatMap((crate, i) => DIRS.flatMap((dir) => {
        const [to, behind] = [near[crate][dir], near[crate][(dir + 2) % 4]];
        if (behind < 0 || from[behind] < 0 || !open(state, to)) return [];
        return [write(crate, crates.map((one, k) => (k === i ? to : one)))];
      }));
    },
    isDone: (state) => cratesOf(state).every((crate) => mark[crate]),
    key(state) {
      const from = reach(state);
      return letterOf(from.findIndex((value) => value >= 0)) + state.slice(1);
    },
    /** A crate out of its mark on a dead tile, or in a block of four where nothing can move. */
    isLost(state) {
      const crates = cratesOf(state);
      const isStuck = (cell: number) => cell < 0 || !free[cell] || isFull(state, cell);
      return crates.some((crate) => {
        if (mark[crate]) return false;
        if (!alive.has(crate)) return true;
        return DIRS.some((dir) => {
          const [one, two] = [near[crate][dir], near[crate][(dir + 1) % 4]];
          return isStuck(one) && isStuck(two) && (one < 0 || two < 0 || isStuck(near[one][(dir + 1) % 4]));
        });
      });
    },
    isState(state) {
      const all = Array.from(state, (_, i) => cellAt(state, i));
      return all.length === count + 1 && new Set(all).size === all.length && all.every((cell) => cell >= 0 && cell < size && free[cell]) && state === write(all[0], all.slice(1));
    },
    step(state, dir) {
      const to = near[cellAt(state, 0)][dir];
      if (open(state, to)) return letterOf(to) + state.slice(1);
      if (to < 0 || !free[to] || !open(state, near[to][dir])) return null;
      return write(to, cratesOf(state).map((crate) => (crate === to ? near[to][dir] : crate)));
    },
    walk(state, to) {
      const from = reach(state);
      if (to < 0 || from[to] < 0) return null;
      const way: Dir[] = [];
      for (let at = to; at !== from[at]; at = from[at]) way.unshift(near[from[at]].indexOf(at) as Dir);
      return way;
    },
  };
}
