import { expect, test } from '@playwright/test';
import { TEST_LIMIT } from '../../../e2e/pace';
import type { PlayFullRound } from '../../../e2e/play';

/** Normalized button centers on 360x540 upright view. */
const LEFT = [49 / 360, 484 / 540] as const;
const RIGHT = [135 / 360, 484 / 540] as const;
const REV = [225 / 360, 484 / 540] as const;
const FWD = [311 / 360, 484 / 540] as const;

type Move = readonly [number, number];

/** Exact tap scripts for each of the 4 Facile stages (each tap = 18° steer step or 0.600 m pulse). */
const SCRIPTS: readonly (readonly Move[])[] = [
  // Stage 0: Alignement du quai
  [RIGHT, RIGHT, FWD, FWD, FWD, LEFT, LEFT, FWD, FWD, LEFT, LEFT, FWD, FWD, FWD],
  // Stage 1: Créneau simple
  [RIGHT, RIGHT, REV, REV, REV, REV, REV, LEFT, LEFT, LEFT, LEFT, REV, REV, REV, REV, REV],
  // Stage 2: Bataille arrière
  [LEFT, LEFT, REV, REV, REV, REV, REV, REV, REV, REV, REV],
  // Stage 3: Quai en équerre
  [LEFT, LEFT, FWD, FWD, FWD, FWD, RIGHT, RIGHT, FWD, RIGHT, RIGHT, FWD, FWD, FWD, FWD, LEFT, LEFT, FWD, FWD, FWD],
];

const STAGE_TITLES = [
  'Alignement du quai',
  'Créneau simple',
  'Bataille arrière',
  'Quai en équerre',
];

const play: PlayFullRound = async (round) => {
  test.setTimeout(TEST_LIMIT);
  await round.choose('Facile');
  await round.start();

  for (let s = 0; s < 3; s++) {
    const title = (await round.page.locator('.g-capsule-name').textContent()) ?? '';
    const idx = STAGE_TITLES.findIndex((name) => title.includes(name));
    const script = SCRIPTS[idx >= 0 ? idx : s];
    for (const [x, y] of script) {
      await round.tap(x, y);
    }
    if (s < 2) {
      // Wait for braking (0.25 s) + park hold (0.45 s) + stage transition (0.55 s).
      await round.page.waitForTimeout(1500);
    } else {
      await expect(round.page.getByRole('heading', { name: 'Gagné !' })).toBeVisible();
    }
  }
};

export default play;
