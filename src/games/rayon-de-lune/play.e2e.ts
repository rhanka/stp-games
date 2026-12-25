import { expect } from '@playwright/test';
import type { FullRound } from '../../../e2e/play';

// Centre of the 'Indice' button in the upright 360 x 556 layout (see layout.ts).
const HINT = { x: 292 / 360, y: 524 / 556 };

/** Plays an easy round of 5 boards to its end by touch using the Hint button alone. */
export default async function play(round: FullRound): Promise<void> {
  await round.choose('Facile');
  await round.start();
  await round.untilEnd(async () => {
    await round.tap(HINT.x, HINT.y);
  }, { timeout: 55_000, interval: 140 });
  await expect(round.page.getByRole('heading', { name: 'Gagné !' })).toBeVisible();
  await expect(round.page.locator('.end')).toContainText('Bravo !');
}
