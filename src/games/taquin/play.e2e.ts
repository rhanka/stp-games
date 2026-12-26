import { expect } from '@playwright/test';
import type { FullRound } from '../../../e2e/play';

// Centre of the 'Indice' button in the upright 360 x 480 layout (layout.ts).
const HINT = { x: 136.25 / 360, y: 438 / 480 };

/** Plays an easy round to completion by tapping 'Indice' (first tap shows the tile, second tap slides it). */
export default async function play(round: FullRound): Promise<void> {
  await round.choose('Facile');
  await round.choose('2D');
  await round.start();
  await round.untilEnd(async () => {
    await round.tap(HINT.x, HINT.y);
  }, { timeout: 55_000, interval: 140 });
  await expect(round.page.getByRole('heading', { name: 'Gagné !' })).toBeVisible();
  await expect(round.page.locator('.end')).toContainText('coups en');
}
