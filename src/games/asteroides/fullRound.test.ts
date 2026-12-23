import { describe, expect, it } from 'vitest';
import { allowed, follow as followPlay, LAST_LIMIT, limitPlay, LONGEST_FRAME } from '../../../e2e/pace';
import { seedOf } from '../../../e2e/seed';
import { createRandom } from '../../core/random';
import { createSession } from '../../core/session';
import { keyboardPlanOf, planOf, type PlannedRound } from './fullRound';
import module from './index';
import { VIEW } from './layout';

/** The options that these labels select, as the script does on the page. */
const optionsOf = ({ choices: labels }: PlannedRound) => Object.fromEntries(labels.map((label) => {
  const found = module.meta.options!.filter(({ choices }) => choices.some((choice) => choice.label === label));
  expect(found, label).toHaveLength(1);
  return [found[0].id, found[0].choices.find((choice) => choice.label === label)!.value];
}));

/** Plays the plan in the real game, with slow and irregular frames, and returns the seconds of the drift. */
function follow(seed: number, vue: string, plan: PlannedRound, launch: (session: ReturnType<typeof createSession>) => void) {
  const session = createSession(module, { seed: () => seed });
  session.start({ ...optionsOf(plan), vue });
  const current = session.state.value;
  if (current.phase !== 'playing') throw new Error('The round did not start');
  const { game } = current;
  const uneven = createRandom(seed + 1);
  // Nothing moves before the launch, however late it comes.
  for (let i = 0; i < 1 + uneven() * 20; i++) session.tick(uneven() * 0.3);
  expect(game.status.value).toBe(plan.ready);
  launch(session);
  let seconds = 0;
  while (!game.outcome.value && seconds < 60) {
    const frame = 0.01 + uneven() * 0.09;
    session.tick(frame);
    seconds += frame;
  }
  return { outcome: game.outcome.value, seconds };
}

/** Plays the launch of the plan in a browser that draws `pace` pictures per second, then follows it as the script does. */
async function watch(seed: number, pace: number, broken = false) {
  const plan = planOf(seed);
  const session = createSession(module, { seed: () => seed });
  session.start({ ...optionsOf(plan), vue: '3d' });
  const at = { x: plan.x * VIEW.width, y: plan.y * VIEW.height };
  session.input({ type: 'pointer', phase: 'down', ...at });
  session.input({ type: 'pointer', phase: 'up', ...at });
  let clock = 0;
  let played = 0;
  const look = limitPlay({ played: async () => played, now: () => clock }, allowed(plan.seconds));
  await followPlay(look, async () => session.state.value.phase === 'ended', async (milliseconds) => {
    const frames = pace > 0 ? Math.max(1, Math.round((milliseconds / 1000) * pace)) : 0;
    for (let i = 0; i < frames; i++) {
      if (!broken) session.tick(1 / pace);
      played += Math.min(1 / pace, LONGEST_FRAME);
    }
    clock += frames > 0 ? (frames / pace) * 1000 : milliseconds;
  });
  const state = session.state.value;
  return { message: state.phase === 'ended' && state.outcome.message, expected: plan.outcome, seconds: clock / 1000, planned: plan.seconds };
}

const seeds = [seedOf('full round › asteroides'), seedOf('small › asteroides in 3D') + 3, ...Array.from({ length: 12 }, (_, i) => i * 7919)];

describe('full round of the browser test', () => {
  it.each(['2d', '3d'])('ends as the rules say after one tap, in %s', (vue) => {
    for (const seed of seeds) {
      const plan = planOf(seed);
      const { outcome, seconds } = follow(seed, vue, plan, (session) => {
        // A finger is never exactly where it should be: the canvas is not at a whole pixel.
        const at = { x: plan.x * VIEW.width + 0.6, y: plan.y * VIEW.height - 0.6 };
        session.input({ type: 'pointer', phase: 'down', ...at });
        session.input({ type: 'pointer', phase: 'up', ...at });
      });
      expect(outcome, `seed ${seed}`).toEqual({ result: 'lost', score: expect.any(Number), message: plan.outcome });
      expect(seconds).toBeLessThan(25);
      expect(Math.abs(seconds - plan.seconds)).toBeLessThan(1);
    }
  });

  it('ends as the rules say after Enter', () => {
    for (const seed of seeds) {
      const plan = keyboardPlanOf(seed);
      const { outcome, seconds } = follow(seed, '3d', plan, (session) => {
        session.input({ type: 'action', action: 'primary', phase: 'down' });
        session.input({ type: 'action', action: 'primary', phase: 'up' });
      });
      expect(outcome?.message, `seed ${seed}`).toBe(plan.outcome);
      expect(seconds).toBeLessThan(30);
    }
  });

  it.each([60, 11, 10.3, 7, 3, 1])('ends in the script too, in a browser that draws %d pictures per second', async (pace) => {
    for (const seed of seeds.slice(0, 5)) {
      const { message, expected, seconds, planned } = await watch(seed, pace);
      expect(message, `seed ${seed}`).toBe(expected);
      if (pace < 5) expect(seconds).toBeGreaterThan(planned * 2);
    }
  });

  it('fails on a round that does not end, after the time of the rules, and on a browser that shows nothing any more', async () => {
    await expect(watch(seeds[0], 60, true)).rejects.toThrow(/^No end after \d+ s of play$/);
    await expect(watch(seeds[0], 2, true)).rejects.toThrow(/^No end after \d+ s of play$/);
    await expect(watch(seeds[0], 0)).rejects.toThrow(`the last limit of the clock, ${LAST_LIMIT / 1000} s`);
  });

  it('sees that the round is not the one of the seed, or that the tug went elsewhere', () => {
    const plan = planOf(seeds[0]);
    const touch = (x: number) => (session: ReturnType<typeof createSession>) => {
      const at = { x: x * VIEW.width, y: plan.y * VIEW.height };
      session.input({ type: 'pointer', phase: 'down', ...at });
      session.input({ type: 'pointer', phase: 'up', ...at });
    };
    const played = [
      follow(seeds[0] + 1, '3d', plan, touch(plan.x)),
      follow(seeds[0], '3d', plan, touch(1 - plan.x)),
    ];
    for (const { outcome, seconds } of played) {
      expect(outcome?.message === plan.outcome && Math.abs(seconds - plan.seconds) < 1).toBe(false);
    }
  });
});
