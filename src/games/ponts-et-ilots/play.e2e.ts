import { expect } from '@playwright/test';
import type { PlayFullRound } from '../../../e2e/play';

// The overlap of the first four islets in the two views.
const play: PlayFullRound = async ({ start, tap, untilEnd, page }) => {
  await start();
  const stops = [[70, 146], [180, 146], [290, 146], [180, 356]];
  const route = [0, 1, 1, 2, 1, 3];
  await untilEnd(async turn => {
    if (turn >= route.length) return page.waitForTimeout(100);
    const [x, y] = stops[route[turn]];
    await tap(x / 360, y / 528);
  }, { interval: 300, timeout: 12_000 });
  await expect(page.getByRole('region', { name: 'Niveau 1 réussi', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Niveau suivant', exact: true })).toBeVisible();
};

export default play;
