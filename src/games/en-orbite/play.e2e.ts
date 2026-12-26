import { expect } from '@playwright/test';
import type { FullRound } from '../../../e2e/play';
import { levelOf } from './levels';
import { mapToScreen, upright } from './layout';
import { launchVelocity } from './rules';

/** Plays chapter 1 by pulling back from the launch ring for each level's answer vector. */
export default async function play(round: FullRound): Promise<void> {
  await round.choose('Facile');
  await round.start();
  // The canvas on the page: the pull is asked in the units of the upright plan.
  const canvasLocator = round.page.locator('canvas');
  const hasCanvasBox = 'first' in canvasLocator && typeof canvasLocator.first === 'function';
  const canvas = hasCanvasBox ? await canvasLocator.first().boundingBox() : null;
  if (!canvas || !('mouse' in round.page) || typeof round.page.mouse?.move !== 'function') {
    throw new Error('This round runner cannot drag on the canvas');
  }
  const at = (x: number, y: number) => [canvas.x + (x / upright.width) * canvas.width, canvas.y + (y / upright.height) * canvas.height] as const;
  let levelIdx = 0;
  await round.untilEnd(async () => {
    const level = levelOf(1, Math.min(8, levelIdx));
    const start = mapToScreen(upright, level.launch.x, level.launch.y);
    const v = launchVelocity(level.answer);
    const len = Math.hypot(v.vx, v.vy) || 1;
    const pull = level.answer.force * 95;
    const endX = start.x - (v.vx / len) * pull;
    const endY = start.y - (v.vy / len) * pull;
    await round.page.mouse.move(...at(start.x, start.y));
    await round.page.mouse.down();
    await round.page.mouse.move(...at(endX, endY), { steps: 6 });
    await round.page.mouse.up();
    levelIdx++;
  }, { timeout: 60_000, interval: 1800 });
  await expect(round.page.getByRole('heading', { name: 'Gagné !' })).toBeVisible();
  await expect(round.page.locator('.end')).toContainText('étoile');
}
