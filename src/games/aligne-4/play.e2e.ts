import { expect } from '@playwright/test';
import type { PlayFullRound } from '../../../e2e/play';

const COLUMNS = 7;
/** The first player fills the third column, the second one the column next to it. */
const MOVES = [2, 3, 2, 3, 2, 3, 2];

/** Two players on one phone; the first one aligns four pieces in a column. */
const play: PlayFullRound = async ({ page, status, choose, start, tap }) => {
  await choose('À deux sur cet appareil');
  await start();
  for (const [turn, column] of MOVES.entries()) {
    // The status names the next player once the piece has landed.
    await expect(status).toHaveText(turn % 2 === 0 ? 'Au tour des Ronds.' : 'Au tour des Croix.');
    await tap((column + 0.5) / COLUMNS, 0.5);
  }
  await expect(status).toHaveText('Les Ronds ont aligné quatre jetons.');
  await expect(page.getByRole('heading', { name: 'Gagné !', exact: true })).toBeVisible();
};

export default play;
