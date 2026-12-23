/**
 * What the games of tiles share: a board is a text, one letter for one tile, and a position is a short text too, so that it can be kept, compared and saved as
 * it is. docs/TILES.md
 */
export interface Board {
  readonly width: number;
  readonly height: number;
  /** Letters, row by row, without a separation. */
  readonly tiles: string;
}

/** Up, right, down, left. */
export type Dir = 0 | 1 | 2 | 3;
export const DIRS: readonly Dir[] = [0, 1, 2, 3];
export const DX = [0, 1, 0, -1] as const;
export const DY = [-1, 0, 1, 0] as const;

/** Rows separated by `/`. */
export function readBoard(text: string): Board {
  const rows = text.split('/');
  const width = rows[0].length;
  if (width === 0 || rows.some((row) => row.length !== width)) throw new Error(`Rows of different lengths: ${text}`);
  return { width, height: rows.length, tiles: rows.join('') };
}
export const writeBoard = ({ width, height, tiles }: Board): string => Array.from({ length: height }, (_, y) => tiles.slice(y * width, (y + 1) * width)).join('/');

/** The next tile that way, or -1 over the edge. */
export function beside({ width, height }: Board, cell: number, dir: Dir): number {
  const [x, y] = [(cell % width) + DX[dir], Math.floor(cell / width) + DY[dir]];
  return x < 0 || y < 0 || x >= width || y >= height ? -1 : y * width + x;
}

/** The board turned by quarters, then as in a mirror: eight boards that are the same one. */
export function turnBoard(board: Board, quarters: number, mirrored = false): Board {
  let { width, height, tiles } = board;
  if (mirrored) tiles = Array.from({ length: width * height }, (_, i) => tiles[Math.floor(i / width) * width + (width - 1 - (i % width))]).join('');
  for (let q = 0; q < quarters; q++) {
    const before = { width, height, tiles };
    [width, height] = [before.height, before.width];
    tiles = Array.from({ length: width * height }, (_, i) => before.tiles[(before.height - 1 - (i % width)) * before.width + Math.floor(i / width)]).join('');
  }
  return { width, height, tiles };
}
/** The same name for a board however it is turned: two levels with the same one are the same level. */
export const nameOfBoard = (board: Board): string => [0, 1, 2, 3].flatMap((q) => [false, true].map((m) => writeBoard(turnBoard(board, q, m)))).sort()[0];

/** A cell as one letter of a position. */
export const letterOf = (cell: number): string => String.fromCharCode(48 + cell);
export const cellAt = (state: string, index: number): number => state.charCodeAt(index) - 48;

/** The rules on one board. All of them are plain functions of a position. */
export interface Rules {
  readonly start: string;
  /** Every position one move further. A move is what the player counts: a push, whatever the walk before it. */
  next(state: string): readonly string[];
  isDone(state: string): boolean;
  /** The same text for two positions from which the same things can be done. Default: the position itself. */
  key?(state: string): string;
  /** Quick and sure: true means that it can no longer be solved. False proves nothing. */
  isLost?(state: string): boolean;
  /** Whether a saved text is a position of this board. */
  isState(state: string): boolean;
}

export type Found = 'searching' | 'found' | 'none';
export interface Search {
  readonly found: Found;
  /** Positions seen until now. */
  readonly seen: number;
  /** Looks at this many positions more. */
  step(count: number): Found;
  /** The shortest answer: the positions after `from`, up to the end. Empty until it is found. */
  answer(): readonly string[];
}

/** Breadth first: the first answer found is one of the shortest. `none` is a proof. */
export function createSearch(rules: Rules, from: string): Search {
  const key = (state: string) => rules.key?.(state) ?? state;
  const states = [from];
  const parents = [-1];
  const known = new Set([key(from)]);
  let at = 0;
  let end = rules.isDone(from) ? 0 : -1;
  let found: Found = end === 0 ? 'found' : rules.isLost?.(from) ? 'none' : 'searching';
  return {
    get found() { return found; },
    get seen() { return at; },
    step(count) {
      for (let i = 0; i < count && found === 'searching'; i++) {
        if (at === states.length) {
          found = 'none';
          break;
        }
        for (const state of rules.next(states[at])) {
          const name = key(state);
          if (known.has(name)) continue;
          known.add(name);
          if (rules.isLost?.(state)) continue;
          states.push(state);
          parents.push(at);
          if (!rules.isDone(state)) continue;
          end = states.length - 1;
          found = 'found';
          break;
        }
        at++;
      }
      return found;
    },
    answer() {
      const way: string[] = [];
      for (let i = end; i > 0; i = parents[i]) way.unshift(states[i]);
      return way;
    },
  };
}

/** The shortest answer, or null when there is none, or none found within `limit` positions. */
export function solve(rules: Rules, from = rules.start, limit = 200_000): readonly string[] | null {
  const search = createSearch(rules, from);
  return search.step(limit) === 'found' ? search.answer() : null;
}
