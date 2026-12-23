/** The full round of a grid in the browser: every hint is asked, then followed, until the result. For `play.e2e.ts` only. */
import { expect } from '@playwright/test';
import type { PlayFullRound } from '../../e2e/play';
import { UPRIGHT, VIEW } from './layout';

export const hintedRound = (): PlayFullRound => async ({ page, start, tap, untilEnd }) => {
  const press = ({ x, y, width, height }: { x: number; y: number; width: number; height: number }) => tap((x + width / 2) / VIEW.width, (y + height / 2) / VIEW.height);
  await start();
  await untilEnd((turn) => press(turn % 2 === 0 ? UPRIGHT.buttons[1] : UPRIGHT.panelButtons[0]), { timeout: 60_000, interval: 90 });
  await expect(page.getByRole('heading', { name: 'Gagné !', exact: true })).toBeVisible();
};
