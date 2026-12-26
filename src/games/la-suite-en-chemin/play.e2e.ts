import { expect } from '@playwright/test';
import type { FullRound } from '../../../e2e/play';

// Centre of the Hint button in the upright 360 x 500 view (see layout.ts).
const HINT = { x: 310.5 / 360, y: 456 / 500 };

/** Plays an easy round to its end by tapping the Hint button. */
export default async function play(round: FullRound): Promise<void> {
  await round.choose('Facile');
  await round.start();
  await round.untilEnd(async () => {
    const said = (await round.status.textContent()) ?? '';
    if (said.includes('grenouille')) return;
    await round.tap(HINT.x, HINT.y);
  }, { timeout: 45_000, interval: 180 });
  await expect(round.page.getByRole('heading', { name: 'Gagné !' })).toBeVisible();
  await expect(round.page.locator('.end')).toContainText('Fini en');
}
