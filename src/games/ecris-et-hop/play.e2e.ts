import { expect, test } from '@playwright/test';
import { ANSWER, answers, gameClock, TEST_LIMIT } from '../../../e2e/pace';
import type { PlayFullRound } from '../../../e2e/play';
import { tied } from '../../core/words';
import { fullRound } from './fullRound';

/** Six obstacles, one hint and eleven words. A tap that does not do its work gives another word, and another sentence. */
const play: PlayFullRound = async ({ page, status, start, tap }) => {
  test.setTimeout(TEST_LIMIT);
  // The first round of a test gets this seed: see e2e/fixtures.ts.
  const seed = Number(test.info().annotations.find(({ type }) => type === 'seed')!.description);
  const taps = fullRound(seed, 'libre', 'fr');
  await start();
  // Counted in the time of the game, for each answer: a slow browser or a slow script only makes the round longer.
  const until = answers(await gameClock(page), (milliseconds) => page.waitForTimeout(milliseconds));
  const says = (good: (text: string) => boolean) => until(async () => good(tied((await status.textContent())?.trim() ?? '')));
  for (const [turn, next] of taps.entries()) {
    await tap(next.x, next.y);
    if (turn === taps.length - 1) break; // the end itself tells about the last touch
    // A word that helps is said exactly; in front of a snail, its bubble can have opened by itself.
    if (next.then) await says((text) => text === tied(next.says));
    await says((text) => text.startsWith(tied(next.begins)));
  }
  await until(() => page.locator('.end').isVisible());
  await expect(page.getByRole('heading', { name: 'Gagné !', exact: true })).toBeVisible({ timeout: ANSWER });
  await expect(page.locator('#end-message')).toContainText(`Tu as écrit ${taps.filter(({ then }) => then).length} mots`);
};

export default play;
