import { describe, expect, it } from 'vitest';
import { seedOf } from '../../../e2e/seed';
import { createRandom } from '../../core/random';
import { createSession } from '../../core/session';
import { VIEW } from './board';
import { CHOICES, OUTCOME, planOf } from './fullRound';
import module from './index';

const options = Object.fromEntries(CHOICES.map((label) => {
  const option = module.meta.options!.find(({ choices }) => choices.some((choice) => choice.label === label))!;
  return [option.id, option.choices.find((choice) => choice.label === label)!.value];
}));

function startRound(seed: number) {
  const session = createSession(module, { seed: () => seed });
  session.start(options);
  const current = session.state.value;
  if (current.phase !== 'playing') throw new Error('The round did not start');
  const tap = ({ x, y }: { x: number; y: number }) => {
    const at = { x: x * VIEW.width, y: y * VIEW.height };
    session.input({ type: 'pointer', phase: 'down', ...at });
    session.input({ type: 'pointer', phase: 'up', ...at });
  };
  return { session, game: current.game, tap };
}

describe('full round of the browser test', () => {
  it('chooses every option that the deal depends on', () => {
    expect(options).toEqual({ plateau: 'nid', tuiles: 'images', vue: '3d' });
  });

  it('clears the table in 24 taps, whatever the seed, with slow and irregular frames', () => {
    const seeds = [seedOf('full round › mahjong'), ...Array.from({ length: 300 }, (_, i) => i)];
    for (const seed of seeds) {
      const { session, game, tap } = startRound(seed);
      const runner = createRandom(seed + 1_000_000);
      const plan = planOf(seed);
      expect(plan).toHaveLength(24);
      for (const [i, step] of plan.entries()) {
        tap(step);
        expect(game.status.value, `seed ${seed}, tap ${i + 1}`).toBe(step.status);
        expect(game.score.value).toBe(Math.floor((i + 1) / 2));
        expect(game.outcome.value).toBeNull();
        // Sometimes no frame at all before the next tap.
        for (let frames = Math.floor(runner() * 4); frames > 0; frames--) session.tick(0.02 + runner() * 0.48);
      }
      for (let i = 0; i < 120; i++) session.tick(0.02);
      expect(session.state.value.phase, `seed ${seed}`).toBe('ended');
      expect(game.outcome.value).toEqual({ result: 'won', score: 12, message: OUTCOME });
      session.stop();
    }
  });

  it('does not clear the table of another deal', () => {
    const { game, tap } = startRound(1);
    const answers = planOf(2).map((step) => {
      tap(step);
      return game.status.value === step.status;
    });
    expect(answers).toContain(false);
    expect(game.score.value).toBeLessThan(12);
  });
});
