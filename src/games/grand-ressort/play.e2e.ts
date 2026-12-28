import { expect, test } from '@playwright/test';
import { settled } from '../../../e2e/driver';
import { playByFrames } from '../../../e2e/frameClock';
import { TEST_LIMIT } from '../../../e2e/pace';
import type { PlayFullRound } from '../../../e2e/play';
import { readWay } from './testWays';
import ways from './ways.json' with { type: 'json' };

/** Milliseconds of play allowed to finish the clock. */
const ROUND = 150_000;

/** Plays the same route through the clock as the rules test, using real key presses. */
const play: PlayFullRound = async (round) => {
  const { page } = round;
  test.setTimeout(TEST_LIMIT);
  // By its value: its name is not the same in every language.
  const level = page.locator('input[name="niveau"][value="horloge"]');
  await settled(page);
  await level.check({ force: true });
  await expect(level).toBeChecked();
  const route = readWay(ways.horloge.normal);
  const held = new Set<string>();
  try {
    await playByFrames(round, { timeout: ROUND, between: 0 }, async (turn, advance) => {
      if (turn > route.length) throw new Error('The clock route did not reach the end');
      const [input, frames] = route[turn] ?? [{ x: 0 }, 60]; // let the end animation finish
      const keys = [
        ['ArrowLeft', input.x < 0],
        ['ArrowRight', input.x > 0],
        ['Space', input.jump],
        ['ArrowDown', input.down],
      ] as const;
      for (const [key, down] of keys) {
        if (down && !held.has(key)) {
          await page.keyboard.down(key);
          held.add(key);
        } else if (!down && held.has(key)) {
          await page.keyboard.up(key);
          held.delete(key);
        }
      }
      await advance(frames);
    });
  } finally {
    for (const key of held) await page.keyboard.up(key);
  }
};

export default play;
