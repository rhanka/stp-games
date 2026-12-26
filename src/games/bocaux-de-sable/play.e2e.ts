// The shelf advances on its own. Only the hint button needs a tap.
import { expect } from '@playwright/test';
import type { PlayFullRound } from '../../../e2e/play';
import { upright, VIEW } from '../../tiles/layout';

const play: PlayFullRound = async ({ start, page, tap, untilEnd }) => {
  await start();
  const { x, y, width, height } = upright.buttons.hint;
  await untilEnd(() => tap((x + width / 2) / VIEW.width, (y + height / 2) / VIEW.height), { timeout: 40_000, interval: 300 });
  await expect(page.getByRole('heading', { name: 'Gagné !', exact: true })).toBeVisible();
};
export default play;
