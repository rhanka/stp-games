import { expect } from '@playwright/test';
import type { FullRound } from '../../../e2e/play';
import { slotRect, upright, VIEW } from './layout';

const SLOTS = Array.from({ length: 9 }, (_, i) => {
  const r = slotRect(upright, 9, i);
  return { x: (r.x + r.width / 2) / VIEW.width, y: (r.y + r.height / 2) / VIEW.height };
});
const TRIPLES: readonly (readonly [number, number, number])[] = (() => {
  const out: [number, number, number][] = [];
  for (let i = 0; i < 7; i++) {
    for (let j = i + 1; j < 8; j++) {
      for (let k = j + 1; k < 9; k++) out.push([i, j, k]);
    }
  }
  return out;
})();

/** Plays a Facile round to its end by touching slot triples on the 3 x 3 tray. */
export default async function play(round: FullRound): Promise<void> {
  await round.choose('Facile');
  await round.start();
  let idx = 0;
  await round.untilEnd(async () => {
    const [a, b, c] = TRIPLES[idx];
    idx = (idx + 1) % TRIPLES.length;
    await round.tap(SLOTS[a].x, SLOTS[a].y);
    await round.tap(SLOTS[b].x, SLOTS[b].y);
    await round.tap(SLOTS[c].x, SLOTS[c].y);
  }, { timeout: 90_000, interval: 60 });
  await expect(round.page.locator('.end')).toBeVisible();
}
