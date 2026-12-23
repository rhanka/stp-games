import { expect, test } from '@playwright/test';
import { ANSWER, answers, gameClock, TEST_LIMIT } from '../../../e2e/pace';
import type { PlayFullRound } from '../../../e2e/play';
import { tied } from '../../core/words';
import { fullRound } from './fullRound';
import book from './parts/histoires';
import { HINT_AFTER } from './rules';

/** Six stories, one hint and eleven words. A tap that does not do its work gives another word, and another sentence. */
const play: PlayFullRound = async ({ page, status, start, tap }) => {
  test.setTimeout(TEST_LIMIT);
  // The first round of a test gets this seed: see e2e/fixtures.ts.
  const seed = Number(test.info().annotations.find(({ type }) => type === 'seed')!.description);
  const taps = fullRound(seed, 'libre', 'fr', book);
  // From before the round: it never counts less than what the snail has waited.
  const clock = await gameClock(page);
  await start();
  // Counted in the time of the game, for each answer: a slow browser or a slow script only makes the round longer.
  const until = answers(clock, (milliseconds) => page.waitForTimeout(milliseconds));
  const says = (good: (text: string) => boolean) => until(async () => good(tied((await status.textContent())?.trim() ?? '')));
  for (const [turn, next] of taps.entries()) {
    await until.touch(() => tap(next.x, next.y));
    if (turn === taps.length - 1) break; // the end itself tells about the last touch
    // A word that helps is said exactly; in front of a snail, its bubble can have opened by itself.
    if (next.then) await says((text) => text === tied(next.says));
    await says((text) => text.startsWith(tied(next.begins)));
    // The first touch asks for the hint. Later than this, the bubble opens by itself, and says nothing of that touch.
    if (turn === 0 && await clock.played() >= HINT_AFTER) throw new Error(`The hint came after ${HINT_AFTER} s of play: not from the touch`);
  }
  await until(() => page.locator('.end').isVisible());
  await expect(page.getByRole('heading', { name: 'Gagné !', exact: true })).toBeVisible({ timeout: ANSWER });
  // A word that helped in two stories is counted once.
  await expect(page.locator('#end-message')).toContainText(`Tu as écrit ${new Set(taps.filter(({ then }) => then).map(({ says }) => says)).size} mots`);
};

export default play;
