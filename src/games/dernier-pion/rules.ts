/**
 * A peg jumps over its neighbour into the empty hole behind it, and the neighbour goes away. One has to be left. Letters: `_` no hole, `.` an empty hole, `o` a peg,
 * `x` the empty hole with a star, where the last one has to end, `O` a peg on it. A position: `1` or `0` for each tile, then the peg that has just jumped, or `-`.
 * Several jumps in a row with the same peg are one move.
 */
import { beside, type Board, cellAt, type Dir, DIRS, letterOf, type Rules } from '../../tiles/rules';

export interface Jump { readonly from: number; readonly over: number; readonly to: number }
export interface Pegs extends Rules {
  readonly board: Board;
  isHole(cell: number): boolean;
  /** Of one peg, or of all of them. */
  jumps(state: string, from?: number): Jump[];
  jump(state: string, jump: Jump): string;
  /** The jump of the peg on this tile, that way. */
  way(from: number, dir: Dir): Jump | null;
}

export const isPeg = (state: string, cell: number): boolean => state[cell] === '1';
/** The peg that has just jumped, or -1. */
export const lastOf = (state: string): number => (state.endsWith('-') ? -1 : cellAt(state, state.length - 1));

export function pegsOf(board: Board): Pegs {
  const { tiles } = board;
  const size = tiles.length;
  const goal = tiles.search(/[xO]/);
  if (Array.from(tiles).filter((tile) => 'oO'.includes(tile)).length < 2) throw new Error('A board needs two pegs or more');
  const isHole = (cell: number) => cell >= 0 && tiles[cell] !== '_';
  const ways = Array.from({ length: size }, (_, from) => DIRS.map((dir): Jump | null => {
    const over = beside(board, from, dir);
    const to = over < 0 ? -1 : beside(board, over, dir);
    return isHole(from) && isHole(over) && isHole(to) ? { from, over, to } : null;
  }));
  const cells = Array.from({ length: size }, (_, cell) => cell);
  const can = (state: string, way: Jump | null): way is Jump => way !== null && isPeg(state, way.from) && isPeg(state, way.over) && !isPeg(state, way.to);
  const jumps = (state: string, from?: number) => (from === undefined ? cells : [from]).flatMap((cell) => ways[cell].filter((way) => can(state, way))) as Jump[];
  const jump = (state: string, { from, over, to }: Jump) => {
    const all = Array.from(state.slice(0, size));
    all[from] = all[over] = '0';
    all[to] = '1';
    return all.join('') + letterOf(to);
  };
  const count = (state: string) => {
    let pegs = 0;
    for (let i = 0; i < size; i++) if (state[i] === '1') pegs++;
    return pegs;
  };
  const isDone = (state: string) => count(state) === 1 && (goal < 0 || isPeg(state, goal));
  return {
    board, isHole, isDone, jumps, jump,
    way: (from, dir) => ways[from]?.[dir] ?? null,
    start: `${Array.from(tiles, (tile) => ('oO'.includes(tile) ? 1 : 0)).join('')}-`,
    // One peg goes as far as the player wants: every place where it can stop.
    next(state) {
      const seen = new Set<string>();
      const all: string[] = [];
      const go = (from: string, peg: number) => {
        for (const way of jumps(from, peg)) {
          const to = jump(from, way);
          if (seen.has(to)) continue;
          seen.add(to);
          all.push(to);
          go(to, way.to);
        }
      };
      for (const cell of cells) if (isPeg(state, cell)) go(state, cell);
      return all;
    },
    key: (state) => state.slice(0, size),
    isLost: (state) => !isDone(state) && jumps(state).length === 0,
    isState(state) {
      if (state.length !== size + 1 || !/^[01]+$/.test(state.slice(0, size))) return false;
      const last = lastOf(state);
      return cells.every((cell) => !isPeg(state, cell) || isHole(cell)) && count(state) > 0 && (last === -1 || (last >= 0 && last < size && isPeg(state, last)));
    },
  };
}
