import { expect } from '@playwright/test';
import type { PlayFullRound } from '../../../e2e/play';
import { keyRect, VIEW } from './view';

/**
 * Taps the on-screen keyboard letters in alphabetical order until the round ends:
 * after at most eight wrong letters a petal falls for the last time (finished round), and a
 * word found before that ends the round won. Either way the end panel appears.
 */
const play: PlayFullRound = async ({ page, start, tap }) => {
  await start();
  const won = page.getByRole('heading', { name: 'Gagné', exact: true });
  const lost = page.getByRole('heading', { name: 'Partie terminée', exact: true });
  let index = 0;
  await expect(async () => {
    if ((await won.isVisible()) || (await lost.isVisible())) return;
    const rect = keyRect(index);
    await tap((rect.x + rect.width / 2) / VIEW.width, (rect.y + rect.height / 2) / VIEW.height);
    index += 1;
    expect((await won.isVisible()) || (await lost.isVisible())).toBe(true);
  }).toPass({ timeout: 60_000, intervals: [200] });
};

export default play;
