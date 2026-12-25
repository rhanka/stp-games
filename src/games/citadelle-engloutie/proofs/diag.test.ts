// For one run: the eighteen places of the two basins.
import { expect, it } from 'vitest';
import { copyState } from '../../../platform';
import { ROOMS } from '../deeper';
import { createDive, diverOf, enterRoom, PACES, stepDive } from '../dive';
import { explore } from '../robot';

it('says what the eighteen places are', () => {
  const room = ROOMS[1];
  const dive = enterRoom(room, 'vif');
  const low = Math.ceil(PACES.vif.ebb * 60) - dive.early;
  const { passed } = explore(dive, { clock: true, until: low, most: 20_000 });
  const dry = createDive(room, 'vif');
  const short = explore(dry, { starts: passed, start: low, most: 20_000 });
  const full = explore(dry, { starts: passed, start: low, settles: true, most: 20_000 });
  console.log(`DIAG ${short.locked.length} locked, ${full.locked.length} once she can wait for the water`);
  for (const key of short.locked) {
    const { state } = short.nodes.get(key)!;
    const then = copyState(state);
    const told = () => `${then.own.map((one) => one.toFixed(1)).join('/')} ${diverOf(then).act} ${then.hero.x.toFixed(2)},${then.hero.y.toFixed(2)}`;
    const water = [told()];
    for (let second = 0; second < 5; second++) { for (let i = 0; i < 60; i++) stepDive(dive, then, { x: 0 }); water.push(told()); }
    console.log(`DIAG ${key} at ${(state.steps / 60).toFixed(1)} s: ${water.join(' > ')}; way out in the real room after ${(full.replay(dive, state) / 60).toFixed(1)} s`);
  }
  expect(full.locked).toEqual([]);
}, 120_000);
