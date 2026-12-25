import { expect, test } from '@playwright/test';
import { ANSWER, answers, roundClock, TEST_LIMIT } from '../../../e2e/pace';
import type { PlayFullRound } from '../../../e2e/play';
import { fullRound } from './fullRound';
import book from './parts/histoires';

/** Seconds of play. */
const HINT = 2;

/** Six stories, one hint and eleven words. A tap that does not do its work gives another word, and another sentence. */
const play: PlayFullRound = async ({ page, start, tap }) => {
  test.setTimeout(TEST_LIMIT);
  // The first round of a test gets this seed: see e2e/fixtures.ts.
  const seed = Number(test.info().annotations.find(({ type }) => type === 'seed')!.description);
  const taps = fullRound(seed, 'libre', 'fr', book);
  await start();
  // Counted in the time of the game, for each answer: a slow browser or a slow script only makes the round longer.
  const until = answers(await roundClock(page), (milliseconds) => page.waitForTimeout(milliseconds));
  for (const [turn, next] of taps.entries()) {
    await until.touch(() => tap(next.x, next.y));
    if (turn === taps.length - 1) break; // the end itself tells about the last touch
    // A word that helps is said exactly; in front of a snail, its bubble can have opened by itself.
    if (next.then) await until.says(next.says);
    // The first touch asks for the hint, which opens at once. Later, the bubble opens by itself, and says nothing of that touch.
    await until.says((text) => text.startsWith(next.begins), turn === 0 ? HINT : undefined);
  }
  await until.ends();
  await expect(page.getByRole('heading', { name: 'Gagné !', exact: true })).toBeVisible({ timeout: ANSWER });
  // A word that helped in two stories is counted once.
  await expect(page.locator('#end-message')).toContainText(`Tu as écrit ${new Set(taps.filter(({ then }) => then).map(({ says }) => says)).size} mots`);
};

export default play;
