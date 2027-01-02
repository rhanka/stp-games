import { expect, it } from 'vitest';
import { compile } from '../../physics';
import table from '../../tables/jack-et-le-haricot';
import { playSeries, testRampLight } from './series';

const worlds = { calm: compile(table, 'calm'), classic: compile(table), quick: compile(table, 'quick') };
testRampLight('jack-et-le-haricot', worlds.classic);

it.each([['calm', 'child'], ['classic', 'adult'], ['quick', 'fan']] as const)('reaches late multiball on Jack at %s', (level, who) => {
  const rounds = 96;
  // Play the story until the ramp is ready, then aim for the waiting ball.
  const seen = playSeries(worlds[level], who, rounds, true);
  // A round lost before the gate never had a shot at multiball. Guard both rates.
  expect(seen.reachedGate, JSON.stringify(seen)).toBeGreaterThanOrEqual(80);
  expect(seen.multiball, JSON.stringify(seen)).toBeGreaterThanOrEqual(Math.ceil(seen.reachedGate * 5 / 6));
  expect(seen).toMatchObject({ ended: rounds, shared: 0, early: 0 });
}, 60_000);
