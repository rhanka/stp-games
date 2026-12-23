/** Compares the two ways to steer, and checks what the levels promise besides their rates: see levels.test.ts. */
import { expect, it } from 'vitest';
import { STEP } from '../../core/loop';
import { createSession } from '../../core/session';
import module from './index';
import { percent, playByFinger, playRobot, rate, ROUTES, type RobotInit } from './robot';

const mean = (init: Omit<RobotInit, 'seed' | 'trip'> & { rounds: number }) =>
  ROUTES.reduce((sum, trip) => sum + rate({ ...init, trip }), 0) / ROUTES.length;

it('pointing at a place is played better than holding a bar: it is the default', () => {
  const [point, bar] = (['doigt', 'barre'] as const).map((way) => mean({ level: 'moyen', way, rounds: 16 }));
  console.log(`moyen: point ${percent(point)}, bar ${percent(bar)}`);
  expect(point).toBeGreaterThan(bar + 0.2);
  // The other way still opens every trip on the first level.
  expect(mean({ level: 'facile', way: 'barre', rounds: 16 })).toBeGreaterThanOrEqual(0.95);
}, 60_000);

it('Facile stays open to a slower child', () => {
  expect(mean({ level: 'facile', reaction: 0.6, rounds: 20 })).toBeGreaterThanOrEqual(0.95);
}, 60_000);

it.each(['3d', '2d'] as const)('a finger on the screen wins every trip of the real game at Facile, in %s', (vue) => {
  for (const trip of ROUTES) {
    for (let seed = 1; seed <= 4; seed++) {
      const session = createSession(module, { seed: () => seed });
      session.start({ voyage: trip, niveau: 'facile', pilotage: 'doigt', vue });
      const { won, score } = playByFinger({ seed, level: 'facile', trip, vue, real: { input: session.input, tick: () => session.tick(STEP) } });
      const state = session.state.value;
      expect(state.phase, `${trip}, seed ${seed}`).toBe('ended');
      expect(state.phase === 'ended' && state.outcome, `${trip}, seed ${seed}`).toMatchObject({ result: 'won', score });
      expect(won).toBe(true);
    }
  }
}, 60_000);

it('the endless trip ends, and goes further than a few sectors', () => {
  const rounds = Array.from({ length: 6 }, (_, i) => playRobot({ seed: i + 1, level: 'moyen', trip: 'sansfin', limit: 1500 }));
  expect(rounds.every(({ won, lostAt }) => !won && lostAt !== null)).toBe(true);
  expect(rounds.reduce((sum, { sectors }) => sum + sectors, 0) / rounds.length).toBeGreaterThan(2);
}, 60_000);
