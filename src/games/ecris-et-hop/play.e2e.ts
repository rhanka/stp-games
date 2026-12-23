import { expect, test } from '@playwright/test';
import { allowed, ANSWER, follow, gameClock, limitPlay, TEST_LIMIT } from '../../../e2e/pace';
import type { PlayFullRound } from '../../../e2e/play';
import { tied } from '../../core/words';
import { fullRound, SECONDS } from './fullRound';
import book from './parts/histoires';

/** Six stories, one hint and eleven words. A tap that does not do its work gives another word, and another sentence. */
const play: PlayFullRound = async ({ page, status, start, tap }) => {
  test.setTimeout(TEST_LIMIT);
  // The first round of a test gets this seed: see e2e/fixtures.ts.
  const seed = Number(test.info().annotations.find(({ type }) => type === 'seed')!.description);
  const taps = fullRound(seed, 'libre', 'fr', book);
  await start();
  // Counted in the time of the game: a slow browser plays more slowly, and is given the time it needs.
  const look = limitPlay(await gameClock(page), allowed(SECONDS));
  const until = (come: () => Promise<boolean>) => follow(look, come, (milliseconds) => page.waitForTimeout(milliseconds));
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
  // A word that helped in two stories is counted once.
  await expect(page.locator('#end-message')).toContainText(`Tu as écrit ${new Set(taps.filter(({ then }) => then).map(({ says }) => says)).size} mots`);
};

export default play;
