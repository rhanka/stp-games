import { beside, DIRS, type Board } from '../../tiles/rules.ts';

// One bit per address, including gaps (which must always be zero).
export function rulesOf(board: Board) {
  const { tiles } = board;
  if (tiles.length > 25 || !/^[.*#oO]+$/.test(tiles)) throw new Error('Invalid house');
  const windows = Array.from(tiles, (_, i) => i).filter(i => tiles[i] !== '#');
  const switches = windows.filter(i => '.*'.includes(tiles[i]));
  const start = windows.reduce((bits, i) => '*O'.includes(tiles[i]) ? bits | (1 << i) : bits, 0);
  const masks = Array<number>(tiles.length).fill(0);
  for (const i of switches) {
    masks[i] = 1 << i;
    for (const dir of DIRS) {
      const j = beside(board, i, dir);
      if (j >= 0 && tiles[j] !== '#') masks[i] |= 1 << j;
    }
  }
  const change = (i: number) => Number.isInteger(i) ? masks[i] ?? 0 : 0;
  return {
    board, windows, switches, start, change,
    press: (state: number, i: number) => state ^ change(i),
    isDone: (state: number) => state === 0,
  };
}

export type House = ReturnType<typeof rulesOf>;
export const awake = (state: number, i: number) => (state & (1 << i)) !== 0;
