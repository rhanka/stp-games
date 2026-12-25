import type { Board, Rules } from '../../tiles/rules.ts';

// One digit per hull along its lane, then the last hull moved (for undo and
// counting across a save). Only the digits matter to the breadth-first search.
export interface Boat {
  letter: string;
  vertical: boolean;
  length: number;
  lane: number;
  cells: number[];
}

export function harbour(board: Board) {
  const { width, height, tiles } = board;
  const letters = [...new Set(tiles.replace(/[.#]/g, ''))].sort();
  if (letters[0] !== 'a' || !/^[a-z]+$/.test(letters.join('')) || Math.max(width, height) > 9) throw Error('Invalid harbour');
  let start = '';
  const boats: Boat[] = letters.map((letter, i) => {
    const occupied = Array.from(tiles, (c, j) => c === letter ? j : -1).filter(j => j >= 0);
    const length = occupied.length;
    const vertical = occupied[1] - occupied[0] === width;
    const [x, y] = [occupied[0] % width, Math.floor(occupied[0] / width)];
    const [lane, offset] = vertical ? [x, y] : [y, x];
    const cells = Array.from({ length: vertical ? height : width }, (_, j) => vertical ? j * width + lane : lane * width + j);
    if (length < 2 || length > 3 || (!i && (vertical || length !== 2)) ||
        occupied.some((cell, j) => cells[offset + j] !== cell)) throw Error('Invalid hull');
    start += offset;
    return { letter, vertical, length, lane, cells };
  });
  start += '-';
  const rocks = Uint8Array.from(tiles, c => Number(c === '#'));
  function occupied(state: string, check = false) {
    const full = rocks.slice();
    for (let i = 0; i < boats.length; i++) {
      const { length, cells } = boats[i];
      const offset = +state[i];
      for (let j = offset; j < offset + length; j++) {
        const cell = cells[j];
        if (check && (cell === undefined || full[cell])) return null;
        full[cell] = i + 2;
      }
    }
    return full;
  }
  // A bump can refer to the previous position while the hull settles.
  let current: { state: string; cells: Uint8Array } | undefined;
  let previous: typeof current;
  function at(state: string, cell: number) {
    if (cell < 0) return -2;
    if (!current || current.state !== state) {
      const next = previous?.state === state ? previous : { state, cells: occupied(state)! };
      previous = current;
      current = next;
    }
    return (current.cells[cell] || 0) - 2;
  }
  function range(state: string, i: number, full = occupied(state)!) {
    const { length, cells } = boats[i];
    let lo = +state[i], hi = lo;
    while (lo > 0 && !full[cells[lo - 1]]) lo--;
    while (hi + length < cells.length && !full[cells[hi + length]]) hi++;
    return { lo, hi };
  }
  const key = (state: string) => state.slice(0, -1);
  const moved = (state: string, i: number, offset: number) =>
    state.slice(0, i) + offset + state.slice(i + 1, -1) + boats[i].letter;
  const isDone = (state: string) => +state[0] === width - 2;
  return {
    board, start, boats, range, key, isDone,
    at,
    slide(state: string, i: number, dx: number, dy: number) {
      if (!boats[i] || isDone(state)) return state;
      const { lo, hi } = range(state, i);
      const offset = Math.max(lo, Math.min(hi, +state[i] + Math.round(boats[i].vertical ? dy : dx)));
      return offset === +state[i] ? state : moved(state, i, offset);
    },
    next(state: string) {
      const out: string[] = [];
      if (isDone(state)) return out;
      const full = occupied(state)!;
      for (let i = 0; i < boats.length; i++) {
        const { lo, hi } = range(state, i, full);
        for (let j = lo; j <= hi; j++) if (j !== +state[i]) out.push(moved(state, i, j));
      }
      return out;
    },
    isState(state: string) {
      return state === start || (state.length === start.length && /^\d+[a-z]$/.test(state) &&
        letters.includes(state.at(-1)!) && !!occupied(state, true));
    },
  } satisfies Rules & Record<string, unknown>;
}
export type Harbour = ReturnType<typeof harbour>;
