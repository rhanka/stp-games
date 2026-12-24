/**
 * A block of two cubes that tips over its edges, on slabs above a garden. Letters: `.` a slab, `_` nothing, `p` a slab with the block upright, `x` the pot where it
 * has to stand, `~` a clay slab that breaks under an upright block, `s` a button, `o` a bridge that is folded at the start, `O` one that is unfolded. A button turns
 * every bridge when the block comes on it. A position: the first tile of the block, how it lies, and whether the bridges are turned.
 */
import { type Board, cellAt, type Dir, DIRS, DX, letterOf, type Rules } from '../../tiles/rules';

/** Upright, along x, along the depth. */
export type Pose = 's' | 'h' | 'v';
export interface Block { readonly cell: number; readonly pose: Pose; readonly turned: boolean }

export interface Garden extends Rules {
  readonly board: Board;
  /** One roll that way, or null: the block never falls, it only leans over. */
  roll(state: string, dir: Dir): string | null;
  /** The tiles under the block. */
  under(state: string): number[];
  /** Whether a tile holds something now. */
  isOpen(cell: number, turned: boolean): boolean;
}

export const blockOf = (state: string): Block => ({ cell: cellAt(state, 0), pose: state[1] as Pose, turned: state[2] === '1' });
const write = (cell: number, pose: Pose, turned: boolean) => `${letterOf(cell)}${pose}${turned ? 1 : 0}`;

export function gardenOf(board: Board): Garden {
  const { width, height, tiles } = board;
  if (Array.from(tiles).filter((tile) => tile === 'p').length !== 1 || !tiles.includes('x')) throw new Error('A garden needs one block and one pot');
  const isOpen = (cell: number, turned: boolean) => tiles[cell] !== '_' && (tiles[cell] !== 'o' || turned) && (tiles[cell] !== 'O' || !turned);
  const cellsOf = (cell: number, pose: Pose) => (pose === 's' ? [cell] : [cell, cell + (pose === 'h' ? 1 : width)]);
  const holds = (cell: number, pose: Pose, turned: boolean) => cellsOf(cell, pose).every((one) => isOpen(one, turned)) && (pose !== 's' || tiles[cell] !== '~');

  const roll = (state: string, dir: Dir): string | null => {
    const { cell, pose, turned } = blockOf(state);
    const [long, high] = [pose === 'h' ? 2 : 1, pose === 'v' ? 2 : 1];
    const isAcross = DX[dir] !== 0;
    let to: Pose = pose;
    if (pose === 's') to = isAcross ? 'h' : 'v';
    else if ((pose === 'h') === isAcross) to = 's';
    const [wide, deep] = [to === 'h' ? 2 : 1, to === 'v' ? 2 : 1];
    const x = (cell % width) + (dir === 1 ? long : dir === 3 ? -wide : 0);
    const y = Math.floor(cell / width) + (dir === 2 ? high : dir === 0 ? -deep : 0);
    if (x < 0 || y < 0 || x + wide > width || y + deep > height) return null;
    const next = y * width + x;
    if (!holds(next, to, turned)) return null;
    // A button that was under the block already is not pressed again.
    const before = cellsOf(cell, pose);
    const presses = cellsOf(next, to).filter((one) => tiles[one] === 's' && !before.includes(one)).length % 2 === 1;
    const after = presses !== turned;
    // A bridge does not fold under the block: the button stays up.
    return write(next, to, holds(next, to, after) ? after : turned);
  };

  return {
    board, roll, isOpen,
    start: write(tiles.indexOf('p'), 's', false),
    under: (state) => cellsOf(blockOf(state).cell, blockOf(state).pose),
    next: (state) => DIRS.flatMap((dir) => roll(state, dir) ?? []),
    isDone: (state) => state[1] === 's' && tiles[cellAt(state, 0)] === 'x',
    isState(state) {
      if (!/^.[shv][01]$/.test(state)) return false;
      const { cell, pose, turned } = blockOf(state);
      if (cell < 0 || cell >= tiles.length || (pose === 'h' && cell % width === width - 1) || (pose === 'v' && cell >= tiles.length - width)) return false;
      return holds(cell, pose, turned);
    },
  };
}
