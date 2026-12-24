/** The full round of a patience in the browser: every hint is asked, then followed, until the result. For `play.e2e.ts` only. */
import { expect } from '@playwright/test';
import type { PlayFullRound } from '../../e2e/play';
import { planOf, VIEW } from './table';
import { fr } from './texts';

/** The hint puts the cursor on its card: Enter takes it, and Enter again lets it go on its place. A card from the stock, or one that leaves alone, needs one key. */
export const hintedRound = (): PlayFullRound => async ({ page, status, start, tap, untilEnd }) => {
  await start();
  const { x, y, width, height } = planOf([], { ...VIEW, wide: false }).buttons.hint;
  await untilEnd(async () => {
    await tap((x + width / 2) / VIEW.width, (y + height / 2) / VIEW.height);
    await page.keyboard.press('Enter');
    await page.waitForTimeout(120);
    // The page ties the signs to their words by spaces that do not break.
    const said = ((await status.textContent()) ?? '').replace(/\s/g, ' ');
    if (!said.endsWith('.') && !said.startsWith(fr.drawn(''))) await page.keyboard.press('Enter');
  }, { timeout: 60_000, interval: 260 });
  await expect(page.getByRole('heading', { name: 'Gagné !', exact: true })).toBeVisible();
};
