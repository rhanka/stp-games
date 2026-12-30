import { expect } from '@playwright/test';
import { playByFrames } from '../../../e2e/frameClock';
import type { FullRound } from '../../../e2e/play';
import { layoutOf, tableToScreen, VIEW, WIDE } from './layout';

type Target = readonly [x: number, z: number, frames: number];

/** Plays the opening rally, then uses the known puck position after each opposing goal. */
export default async function play(round: FullRound): Promise<void> {
  const { page } = round;
  await round.choose('Facile');
  const flat = await page.getByRole('radio', { name: '2D', exact: true }).isChecked();
  let moveTo: (x: number, z: number) => Promise<void>;
  const start = async () => {
    await round.start();
    const box = (await page.locator('.stage .board').boundingBox())!;
    const wide = box.width > box.height;
    const shape = wide ? { width: WIDE.height * box.width / box.height, height: WIDE.height } : VIEW;
    const layout = layoutOf({ ...shape, wide });
    moveTo = (across, depth) => {
      const [x, y] = tableToScreen(layout, across, depth, !flat);
      return page.mouse.move(box.x + x * box.width / shape.width, box.y + y * box.height / shape.height);
    };
  };
  const end = page.locator('.end');
  await playByFrames({ page, start }, { timeout: 55_000, between: 0 }, async (turn, advance) => {
    const previous = await round.status.textContent();
    const serving = /^But adverse\s*!/.test(previous ?? '');
    const lane = turn % 2 === 0 ? 0.12 : -0.12;
    // After an opposing goal, the puck sits on our half. Go around it and
    // send it into the open near goal to finish the match without long rallies.
    const targets: readonly Target[] = serving
      ? [[0.30, 0.68, 16], [0.30, 0.14, 23], [0, 0.14, 16], [0, 0.82, 39]]
      : [[lane, 0.54, 15], [lane, 0.09, 12]];
    if (serving) await advance(61); // finish the pause after the goal
    const [[x, z, frames], ...rest] = targets;
    await moveTo(x, z);
    await page.mouse.down();
    try {
      await advance(frames);
      for (const [x, z, frames] of rest) {
        await moveTo(x, z);
        await advance(frames);
      }
    } finally {
      await page.mouse.up();
    }
    if (!serving) {
      await advance(8);
    } else if (!(await end.isVisible())) {
      const next = await round.status.textContent();
      expect(next).not.toEqual(previous);
      expect(next).toMatch(/^But adverse\s*!/);
    }
  });
  await expect(end).toBeVisible();
}
