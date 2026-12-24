/** The round shown on the box of the shelf. Runs when the site is built. */
import type { CoverRound } from '../../core/contract';
import { CARD, UPRIGHT } from './layout';

/** Five taps, on a column and at a height, that put three aces on their piles. */
const TAPS = [[2, 118], [1, 106], [3, 130], [2, 106], [2, 94]] as const;

export function play({ tap, wait }: CoverRound): void {
  for (const [column, y] of TAPS) tap(UPRIGHT.layout.columnX(column) + CARD.width / 2, y);
  wait(0.3);
}
