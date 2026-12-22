import { expect } from '@playwright/test';
import type { Direction, PlayFullRound } from '../../../e2e/play';

/** When the way ahead is closed, look for another one on each side, then behind. */
const DETOURS: readonly Direction[] = ['right', 'right', 'left', 'left', 'left', 'down'];

/** In 3D, hops forward without looking until the hedgehog rolls up. */
const play: PlayFullRound = async ({ page, status, choose, start, tap, swipe }) => {
  await choose('3D');
  await start();
  const end = page.getByRole('heading', { name: 'Partie terminée', exact: true });
  let detour = 0;
  await expect(async () => {
    if (await end.isVisible()) return;
    if ((await status.textContent())?.startsWith('Passage fermé')) await swipe(DETOURS[detour++ % DETOURS.length]);
    else await tap(0.5, 0.4);
    expect(await end.isVisible()).toBe(true);
  }).toPass({ timeout: 60_000, intervals: [200] });
};

export default play;
