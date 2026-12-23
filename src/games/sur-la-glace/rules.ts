/**
 * You slide over the ice until something stops you. Letters: `.` ice, `#` a fir tree, `s` soft snow, where you stop, `f` a fish, taken on the way, `t` thin ice, which
 * breaks behind you, `p` the penguin, `x` the igloo: you stop there, and go in once you have every fish. A position: the tile of the penguin, then `1` for each fish
 * that is taken and each thin ice that is broken, in the order of the board.
 */
import { beside, type Board, cellAt, type Dir, DIRS, letterOf, type Rules } from '../../tiles/rules';

export interface Ice extends Rules {
  readonly board: Board;
  /** Every tile on the way, the last one included, and the position at each of them. Empty when nothing moves. */
  slide(state: string, dir: Dir): { cell: number; state: string }[];
  /** Whether a fish is taken, or a thin ice broken. */
  isGone(state: string, cell: number): boolean;
  readonly fish: readonly number[];
}

export function iceOf(board: Board): Ice {
  const { tiles } = board;
  const special = Array.from(tiles).flatMap((tile, cell) => ('ft'.includes(tile) ? [cell] : []));
  const fish = special.filter((cell) => tiles[cell] === 'f');
  if (Array.from(tiles).filter((tile) => tile === 'p').length !== 1 || !tiles.includes('x')) throw new Error('The ice needs one penguin and one igloo');
  const near = Array.from(tiles, (_, cell) => DIRS.map((dir) => beside(board, cell, dir)));
  const index = new Map(special.map((cell, i) => [cell, i + 1]));
  const isGone = (state: string, cell: number) => state[index.get(cell) ?? 0] === '1' && index.has(cell);
  const mark = (state: string, cell: number) => {
    const i = index.get(cell)!;
    return `${state.slice(0, i)}1${state.slice(i + 1)}`;
  };
  const slide = (state: string, dir: Dir) => {
    const way: { cell: number; state: string }[] = [];
    let at = cellAt(state, 0);
    for (;;) {
      const to = near[at][dir];
      // A tree, the edge, or water: nothing goes in it.
      if (to < 0 || tiles[to] === '#' || (tiles[to] === 't' && isGone(state, to))) return way;
      if (tiles[at] === 't') state = mark(state, at);
      state = letterOf(to) + state.slice(1);
      if (tiles[to] === 'f') state = mark(state, to);
      way.push({ cell: to, state });
      at = to;
      if ('sx'.includes(tiles[to])) return way;
    }
  };
  return {
    board, slide, isGone, fish,
    start: letterOf(tiles.indexOf('p')) + '0'.repeat(special.length),
    next: (state) => DIRS.flatMap((dir) => slide(state, dir).at(-1)?.state ?? []),
    isDone: (state) => tiles[cellAt(state, 0)] === 'x' && fish.every((cell) => isGone(state, cell)),
    isState(state) {
      const cell = cellAt(state, 0);
      return state.length === special.length + 1 && /^.[01]*$/.test(state) && cell >= 0 && cell < tiles.length && tiles[cell] !== '#' && !(tiles[cell] === 't' && isGone(state, cell));
    },
  };
}
