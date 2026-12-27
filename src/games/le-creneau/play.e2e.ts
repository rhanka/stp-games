import { expect, test } from '@playwright/test';
import { frameClock } from '../../../e2e/frameClock';
import { LONGEST_FRAME, TEST_LIMIT } from '../../../e2e/pace';
import type { PlayFullRound } from '../../../e2e/play';
import { DT, HALF_STEER, PARK_HOLD, PULSE_ACCEL, PULSE_SPEED, PULSE_TICKS, ROUND_STAGES, WHEEL_SLEW } from './rules';

const STEPS_PER_FRAME = Math.round(LONGEST_FRAME / DT);
const DRIVE_STEPS = PULSE_TICKS + Math.ceil(PULSE_SPEED / (PULSE_ACCEL * DT));
const STEER_STEPS = Math.ceil(HALF_STEER / (WHEEL_SLEW * DT));
const PARK_STEPS = Math.ceil(PARK_HOLD / DT) + 1;
const STAGE_PAUSE_STEPS = Math.ceil(0.55 / DT) + 1;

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
  // Hold game time through each touch so rendering delays cannot turn a tap into a hold.
  const clock = await round.page.evaluateHandle(frameClock);
  const advance = (steps: number) => clock.evaluate((held, { steps, perFrame, stepMs }) => {
    for (let left = steps; left > 0; left -= perFrame) held.advance(Math.min(left, perFrame) * stepMs);
  }, { steps, perFrame: STEPS_PER_FRAME, stepMs: DT * 1000 });

  try {
    await round.start();
    await clock.evaluate((held) => held.advance(0));

    const capsule = () => round.page.locator('.g-capsule-name');
    const title = (await capsule().textContent()) ?? '';
    let stage = STAGE_TITLES.findIndex((name) => title.includes(name));
    if (stage < 0) throw new Error(`Unknown parking stage: ${title}`);

    for (let played = 0; played < ROUND_STAGES; played++) {
      const moves = SCRIPTS[stage];
      for (let i = 0; i < moves.length;) {
        const move = moves[i];
        const driving = move === FWD || move === REV;
        const first = i;
        do {
          await round.tap(...moves[i++]);
        } while (driving && moves[i] === move);
        // Repeated pedal taps reach the game before it can finish even its first pulse.
        await advance(driving ? (i - first) * DRIVE_STEPS : STEER_STEPS);
      }
      await advance(PARK_STEPS);
      if (played < ROUND_STAGES - 1) {
        await advance(STAGE_PAUSE_STEPS);
        stage = (stage + 1) % SCRIPTS.length;
        await expect(capsule()).toContainText(STAGE_TITLES[stage]);
      }
    }
  } finally {
    await clock.evaluate((held) => held.restore());
    await clock.dispose();
  }

  await expect(round.page.getByRole('heading', { name: 'Gagné !' })).toBeVisible();
};

export default play;
