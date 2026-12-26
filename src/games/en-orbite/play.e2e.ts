import { expect } from '@playwright/test';
import { answers, roundClock } from '../../../e2e/pace';
import type { FullRound } from '../../../e2e/play';
import { levelOf } from './levels';
import { mapToScreen, upright } from './layout';
import { launchVelocity, LEVELS_PER_CHAPTER } from './rules';
import { fr } from './texts';

/** Plays chapter 1 by pulling back from the launch ring for each level's answer vector. */
export default async function play(round: FullRound): Promise<void> {
  await round.choose('Facile');
  await round.start();
  // Input is measured against the board. In 3D the canvas extends beyond it.
  const boardLocator = round.page.locator('.stage .board');
  const hasBoardBox = 'first' in boardLocator && typeof boardLocator.first === 'function';
  const board = hasBoardBox ? await boardLocator.first().boundingBox() : null;
  if (!board || !('mouse' in round.page) || typeof round.page.mouse?.move !== 'function') {
    throw new Error('This round runner cannot drag on the canvas');
  }
  const at = (x: number, y: number) => [board.x + (x / upright.width) * board.width, board.y + (y / upright.height) * board.height] as const;
  const clock = await roundClock(round.page);
  const until = answers(clock, (milliseconds) => round.page.waitForTimeout(milliseconds));
  for (let levelIdx = 0; levelIdx < LEVELS_PER_CHAPTER; levelIdx++) {
    const level = levelOf(1, levelIdx);
    const start = mapToScreen(upright, level.launch.x, level.launch.y);
    const v = launchVelocity(level.answer);
    const len = Math.hypot(v.vx, v.vy) || 1;
    const pull = level.answer.force * 95;
    const endX = start.x - (v.vx / len) * pull;
    const endY = start.y - (v.vy / len) * pull;
    await until.touch(async () => {
      await round.page.mouse.move(...at(start.x, start.y));
      await round.page.mouse.down();
      await round.page.mouse.move(...at(endX, endY), { steps: 6 });
      await round.page.mouse.up();
    });
    if (levelIdx + 1 < LEVELS_PER_CHAPTER) {
      const completed = `${fr.stageLabel(levelIdx + 1, LEVELS_PER_CHAPTER)}.`;
      await until.says((text) => text.startsWith('Anneau atteint') && text.endsWith(completed));
      await until.says(fr.start);
    }
  }
  await until.ends();
  expect(await clock.played(), 'seconds of play to finish chapter 1').toBeLessThan(60);
  await expect(round.page.getByRole('heading', { name: 'Gagné !' })).toBeVisible();
  await expect(round.page.locator('.end')).toContainText('étoile');
}
