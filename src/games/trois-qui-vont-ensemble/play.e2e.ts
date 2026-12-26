import { expect, test } from '@playwright/test';
import type { FullRound } from '../../../e2e/play';
import { createRandom } from '../../core/random';
import { slotRect, upright, VIEW } from './layout';
import { dealInitialTray, dealReplacement, findTrios, LEVELS, mulberry32 } from './rules';

const SLOTS = Array.from({ length: 9 }, (_, i) => {
  const r = slotRect(upright, 9, i);
  return { x: (r.x + r.width / 2) / VIEW.width, y: (r.y + r.height / 2) / VIEW.height };
});

/** Plays a Facile Libre round by computing each trio from the runner's seed. */
export default async function play(round: FullRound): Promise<void> {
  const rawSeed = test.info().annotations.find(({ type }) => type === 'seed')?.description;
  if (!rawSeed) throw new Error('The seed of the round is not known');
  const roundSeed = Math.floor(createRandom(Number(rawSeed))() * 0x7ffffffe) + 1;
  const rng = mulberry32(roundSeed + 13);
  const tray = dealInitialTray('facile', roundSeed);
  const trios: [number, number, number][] = [];
  for (let found = 0; found < LEVELS.facile.target; found++) {
    const trio = findTrios(tray, 3)[0];
    if (!trio) throw new Error(`No trio left at step ${found + 1}`);
    trios.push(trio);
    if (found + 1 < LEVELS.facile.target) {
      const next = dealReplacement(tray, trio, 'facile', rng);
      for (let i = 0; i < 3; i++) tray[trio[i]] = next[i];
    }
  }

  await round.choose('Facile');
  await round.choose('Libre');
  await round.start();
  let idx = 0;
  await round.untilEnd(async () => {
    if (idx >= trios.length) return;
    const [a, b, c] = trios[idx++];
    await round.tap(SLOTS[a].x, SLOTS[a].y);
    await round.tap(SLOTS[b].x, SLOTS[b].y);
    await round.tap(SLOTS[c].x, SLOTS[c].y);
    // Wait for the good (0.45 s) + refill (0.28 s) phases before tapping the next trio.
    if (idx < trios.length) await round.page.waitForTimeout(750);
  }, { timeout: 30_000, interval: 60 });
  await expect(round.page.getByRole('heading', { name: 'Gagné !' })).toBeVisible();
  await expect(round.page.locator('.end')).toContainText('Bravo !');
}
