import { expect } from '@playwright/test';
import type { FullRound } from '../../../e2e/play';

const HINT = { x: 180 / 360, y: 474 / 520 };
const VALIDATE = { x: 295 / 360, y: 474 / 520 };

/** Plays an easy round by touch following the hint button. */
export default async function play(round: FullRound): Promise<void> {
  await round.choose('Facile');
  await round.start();
  await round.untilEnd(async () => {
    const said = (await round.status.textContent()) ?? '';
    const target = said.includes('Valider') ? VALIDATE : HINT;
    await round.tap(target.x, target.y);
  }, { timeout: 60_000, interval: 120 });
  await expect(round.page.getByRole('heading', { name: 'Gagné !' })).toBeVisible();
  await expect(round.page.locator('.end')).toContainText('Colis expédiés');
}
