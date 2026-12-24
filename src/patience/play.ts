/** The full round of a patience in the browser: every hint is asked, then followed, until the result. For `play.e2e.ts` only. */
import { expect, test } from '@playwright/test';
import { ANSWER } from '../../e2e/pace';
import type { PlayFullRound } from '../../e2e/play';
import { createRandom } from '../core/random';
import { dealOf, type Patience } from './game';
import { type ButtonId, planOf, VIEW } from './table';
import { hintsOf } from './testing/measure';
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

/**
 * The same for a long patience where a card is always taken, then let go, and that finishes by itself in the end. In 3D, drawn without a graphics card, each
 * question to the page costs a whole picture: the script knows the deal from its seed, and so how many hints there are. It asks nothing between two moves, and a
 * key that is lost shows at the end, where the game does not offer to finish.
 */
export const knownRound = (patience: Patience): PlayFullRound => async ({ page, status, start, tap }) => {
  // The first round of a test gets this seed: see e2e/fixtures.ts.
  const seed = Number(test.info().annotations.find(({ type }) => type === 'seed')!.description);
  const { buttons } = planOf([], { ...VIEW, wide: false });
  const touch = (id: ButtonId) => tap((buttons[id].x + buttons[id].width / 2) / VIEW.width, (buttons[id].y + buttons[id].height / 2) / VIEW.height);
  await start();
  const hints = hintsOf(patience.rules, dealOf(patience, createRandom(seed), 0));
  for (let hint = 0; hint < hints; hint++) {
    await touch('hint');
    // The first one can ask for some thought. It finds the whole way.
    if (hint === 0) await expect(status).toContainText('?', { timeout: ANSWER });
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
  }
  await expect(status, `after ${hints} hints`).toContainText('Ranger');
  await touch('middle');
  await expect(page.getByRole('heading', { name: 'Gagné !', exact: true })).toBeVisible({ timeout: ANSWER });
};
