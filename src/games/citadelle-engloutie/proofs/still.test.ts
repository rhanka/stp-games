import { describe, expect, it } from 'vitest';
import { tideAt } from '../../../platform/pools';
import { ROOMS } from '../deeper';
import { type BodyName, createDive, diverOf } from '../dive';
import { proveClock } from '../paces';
import { explore } from '../robot';
import type { RoomId } from '../rooms';

const roomOf = (id: RoomId) => ROOMS.find((room) => room.id === id)!;
const names: readonly BodyName[] = ['vif'];

// Two short things in one file, so that the long ones have more machines.
proveClock('bassins', 'calme');
proveClock('bassins', 'normal');
proveClock('bassins', 'vif');

describe.runIf(process.env.WHOLE)('with a sea that stands still', () => {
it('can finish the waterline, which locks her nowhere and gives everything', () => {
  const dive = createDive(roomOf('dalles'), 'vif');
  const found = explore(dive);
  expect([found.won, found.locked]).toEqual([true, []]);
  expect(dive.level.marks.filter(({ name }, i) => (name === 'piece' || name === 'exit') && !found.reached.has(i))).toEqual([]);
}, 300_000);

it('leaves the well of the tides out of reach without the sea', () => {
  const found = explore(createDive(roomOf('puits'), 'vif'));
  expect([found.won, found.states > 20]).toEqual([false, true]);
}, 120_000);

describe('the two basins have no way out without the wheel', () => {
  it.each(names)('at any height of the sea, for the body "%s"', (body) => {
    for (let high = 0; high <= 10; high++) {
      // An ebb so slow that the sea stands still.
      const ebb = 1e6;
      const dive = createDive(roomOf('bassins'), body, { ebb, slack: 1, flood: 1 });
      let [from, to] = [0, ebb * 60];
      for (let i = 0; i < 40; i++) { const middle = (from + to) / 2; if (tideAt(dive.tide!, middle) > high / 10) from = middle; else to = middle; }
      dive.state.steps = Math.round(to);
      diverOf(dive.state).seen = dive.state.steps;
      const start = dive.state.steps;
      const found = explore({ ...dive, state: dive.state }, { uses: false, start });
      expect(found.won, `sea at ${high}/10`).toBe(false);
      expect(found.states, `sea at ${high}/10`).toBeGreaterThan(20);
    }
  }, 120_000);
  it.each(names)('nor has the waterline, for the body "%s"', (body) => {
    const found = explore(createDive(roomOf('dalles'), body), { uses: false });
    expect([found.won, found.states > 100]).toEqual([false, true]);
  }, 120_000);
  it.each(['monte', 'baisse'] as const)('while the sea moves (%s)', (sea) => {
    const without = explore(createDive(roomOf('bassins'), 'vif', sea), { uses: false, clock: true });
    const withIt = explore(createDive(roomOf('bassins'), 'vif', sea), { clock: true });
    console.log(`bassins ${sea}: without the wheel ${without.states} places, won ${without.won}; with it ${withIt.seconds.toFixed(1)} s`);
    expect([without.won, withIt.won]).toEqual([false, true]);
  }, 120_000);
});
});
