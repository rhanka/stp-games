import { expect, it } from 'vitest';
import { compile } from '../../physics';
import table from '../../tables/momotaro';
import { playSeries, testRampLight } from './series';

const world = compile(table);
testRampLight('momotaro', world);

it('reaches late multiball in at least five of six momotaro rounds', () => {
  const seen = playSeries(world, 'adult', 96);
  // A short story often starts its 30-second final before the active-play gate opens.
  // The robot then needs another ramp shot or story after the final, within its three minutes of input.
  expect(seen.multiball, JSON.stringify(seen)).toBeGreaterThanOrEqual(80);
  expect(seen).toMatchObject({ ended: 96, shared: 0, early: 0 });
}, 60_000);
