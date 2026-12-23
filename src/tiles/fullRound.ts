/** The scripted round of every game of tiles, for its `play.e2e.ts`: the three first levels, by the hints. Never in the page. */
import { expect } from '@playwright/test';
import type { PlayFullRound } from '../../e2e/play';
import { type Box, cardBoxes, upright, VIEW } from './layout';
import { fr } from './texts';

/** Reads the status before each tap: a slow browser and a quick one play the same round. `seconds`: of the longest move, with the walk before it. */
export const playByHints = (seconds: number): PlayFullRound => async ({ page, status, start, tap, untilEnd }) => {
  await start();
  const at = ({ x, y, width, height }: Box) => tap((x + width / 2) / VIEW.width, (y + height / 2) / VIEW.height);
  // The arrow, then its move; once the level is done, the card brings the next one, and a tap that comes before it does nothing.
  await untilEnd(async () => {
    // The page ties the signs to their words by spaces that do not break.
    const isDone = fr.solved.includes(((await status.textContent()) ?? '').replace(/\s/g, ' '));
    await at(isDone ? cardBoxes(upright).next : upright.buttons.hint);
  }, { timeout: 60_000, interval: Math.round(seconds * 500) });
  await expect(page.getByRole('heading', { name: 'Gagné !', exact: true })).toBeVisible();
};
