import { expect } from '@playwright/test';
import type { PlayFullRound } from '../../../e2e/play';
import { CHOICES, FORWARD, HOPS } from './fullRound';

/** In 3D, hops onto the first lane and waits there until the hedgehog rolls up. */
const play: PlayFullRound = async ({ page, status, choose, start, tap }) => {
  for (const label of CHOICES) await choose(label);
  await start();
  for (const ahead of HOPS) {
    await expect(status).toHaveText(ahead);
    await tap(FORWARD.x, FORWARD.y);
  }
  // At most 9 s of game time. A frame longer than 0.1 s slows the game down, so a slow runner needs more.
  await expect(page.getByRole('heading', { name: 'Partie terminée', exact: true })).toBeVisible({ timeout: 60_000 });
};

export default play;
