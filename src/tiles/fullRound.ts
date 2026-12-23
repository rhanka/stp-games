/** The scripted round of every game of tiles, for its `play.e2e.ts`: the three first levels, by the hints. Never in the page. */
import { expect } from '@playwright/test';
import type { PlayFullRound } from '../../e2e/play';
import { upright, VIEW } from './layout';
import { readLevel } from './game';

/** `seconds`: of the longest move, with the walk before it. */
export const playByHints = (levels: readonly string[], seconds: number): PlayFullRound => async ({ page, start, tap }) => {
  await start();
  const at = ({ x, y, width, height }: { x: number; y: number; width: number; height: number }) => tap((x + width / 2) / VIEW.width, (y + height / 2) / VIEW.height);
  const { card } = upright;
  for (const [i, level] of levels.slice(0, 3).entries()) {
    // One more than the moves: a tap that comes too early is made again, and one too many does nothing.
    for (let move = 0; move <= readLevel(level).best; move++) {
      await at(upright.buttons.hint);
      await page.waitForTimeout(120);
      await at(upright.buttons.hint);
      await page.waitForTimeout(seconds * 1000);
    }
    await page.waitForTimeout(1700);
    if (i < 2) await at({ x: card.x + card.width - 146, y: card.y + card.height - 66, width: 132, height: 54 });
  }
  await expect(page.getByRole('heading', { name: 'Gagné !', exact: true })).toBeVisible();
};
