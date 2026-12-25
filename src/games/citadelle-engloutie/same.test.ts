/** The known ways, step by step: each number of the whole state goes into a print, so a change of the rules that should move nothing is seen to move nothing. */
import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { ROOMS } from './deeper';
import { enterRoom, type Pace, stepDive } from './dive';
import { readWay } from './robot';
import ways from './ways.json';

const printOf = (room: (typeof ROOMS)[number], pace: Pace): string => {
  const hash = createHash('sha256');
  const dive = enterRoom(room, pace);
  for (const [input, count] of readWay(ways[room.id][pace])) for (let i = 0; i < count && !dive.state.won; i++) {
    stepDive(dive, dive.state, input, input.use);
    const { hero, steps, taken, own, won } = dive.state;
    hash.update(JSON.stringify([Object.entries(hero).sort(([a], [b]) => (a < b ? -1 : 1)), steps, taken, own, won]));
  }
  expect(dive.state.won).toBe(true);
  return hash.digest('hex').slice(0, 16);
};
/** Made by the rules of 482ebe0c, the version that was reviewed. */
const PRINTS: Record<string, string> = {};

it('moves her to the last number as in the version that was reviewed, on all the known ways', () => {
  const now = Object.fromEntries(ROOMS.flatMap((room) => (['calme', 'normal', 'vif'] as const).map((pace) => [`${room.id} ${pace}`, printOf(room, pace)])));
  console.log(`PRINTS ${JSON.stringify(now)}`);
  expect(now).toEqual(PRINTS);
});
