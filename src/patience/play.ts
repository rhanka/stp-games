/** The full round of a patience in the browser: every hint is asked, then followed, until the result. For `play.e2e.ts` only. */
import { expect, test } from '@playwright/test';
import { ANSWER, follow, gameClock, limitPlay } from '../../e2e/pace';
import type { PlayFullRound } from '../../e2e/play';
import { lowerShield, raiseShield } from '../../e2e/touch';
import type { GameMeta } from '../core/contract';
import type { Patience } from './game';
import { type ButtonId, planOf, VIEW } from './table';
import { middleOf, rehearsed } from './testing/rehearse';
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
 * Seconds of play for one hint, then for the cards that sort themselves. The game waits for the robot, so a fast runner counts most: there each of the ten
 * pictures or so that a hint takes counts whole, one second in all in the CI. On a slow one, each picture counts for 0.1 s only.
 */
const [HINT, END] = [2, 15];
/** The page is asked what it says at one hint out of so many. */
const ASKED = 10;

/**
 * The same for a long patience where a card is always taken, then let go, and that finishes by itself in the end. In 3D, drawn without a graphics card, each
 * question to the page costs a whole picture: the script has played the round of this seed beforehand, and only looks from time to time whether the page says
 * the same. The game must offer to finish after the very hint where it did so without a browser: not before, not after.
 */
export const knownRound = (patience: Patience, meta: GameMeta): PlayFullRound => async ({ page, status, start }) => {
  // The first round of a test gets this seed: see e2e/fixtures.ts.
  const given = test.info().annotations.find(({ type }) => type === 'seed')?.description;
  const seed = Number(given);
  if (!given || !Number.isInteger(seed)) throw new Error(`The test does not say the seed of its round: its annotation “seed” is ${given === undefined ? 'missing' : `“${given}”`}. See e2e/fixtures.ts`);
  const hints = rehearsed(patience, meta, seed);
  await start();
  let at = 0;
  const look = limitPlay(await gameClock(page), hints.length * HINT + END, { about: () => `, hint ${at} of ${hints.length}, seed ${seed}` });
  // Keep the same canvas shield for every touch. Reinstalling it and waiting for
  // another browser frame at each hint can spend the sorting time on input setup.
  const box = await page.evaluate(raiseShield, { selector: '.stage canvas', place: '.stage .board' });
  if (typeof box === 'string') throw new Error(`The patience board cannot be touched: ${box}`);
  const touch = (id: ButtonId) => {
    const { x, y } = middleOf(id);
    return page.touchscreen.tap(box.x + x * box.width / VIEW.width, box.y + y * box.height / VIEW.height);
  };
  try {
    for (const { idea, done } of hints) {
      const last = ++at === hints.length;
      const asked = at === 1 || at % ASKED === 0 || last;
      const where = `hint ${at} of ${hints.length}, seed ${seed}`;
      // Just before the last one: the game does not offer to finish too early.
      if (last) await expect(status, `before ${where}`).toHaveText(hints[at - 2].done);
      await touch('hint');
      // Only the first one is a search, of some seconds of play.
      if (asked) await expect(status, where).toHaveText(idea, at === 1 ? { timeout: ANSWER } : {});
      await page.keyboard.press('Enter');
      await page.keyboard.press('Enter');
      if (asked) {
        await expect(status, `after ${where}`).toHaveText(done);
        await look(async () => false);
      }
    }
    await touch('middle');
    await look(async () => {
      await expect(status, `Ranger starts sorting after hint ${at} of ${hints.length}, seed ${seed}`).toHaveText(fr.tidying);
      return false;
    });
    // The same round limit covers the sorting and the celebration.
    await follow(look, () => page.getByRole('heading', { name: 'Gagné !', exact: true }).isVisible(), (milliseconds) => page.waitForTimeout(milliseconds));
  } finally {
    const { stopped, during } = await page.evaluate(lowerShield);
    if (during) throw new Error(`The touch fell on ${stopped}, not on the canvas`);
  }
};
