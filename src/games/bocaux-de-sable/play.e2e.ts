// Two taps on Hint show and play a pour.
import { expect } from '@playwright/test';
import type { PlayFullRound } from '../../../e2e/play';
import { upright, VIEW } from '../../tiles/layout';

const play: PlayFullRound = async ({ start, page, tap, untilEnd }) => {
  await start();
  const { x, y, width, height } = upright.buttons.hint;
  await untilEnd(() => tap((x + width / 2) / VIEW.width, (y + height / 2) / VIEW.height), { timeout: 40_000, interval: 300 });
  if (await page.getByRole('heading', { name: 'Pas cette fois', exact: true }).isVisible()) throw new Error('Never seen: the won level');
  await expect(page.locator('.end-rung')).toBeVisible();
};
export default play;
