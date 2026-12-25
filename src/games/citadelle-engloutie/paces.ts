/** Only for tests: a whole tide in a room, at one pace. Each room and each pace has a test file of its own in proofs/, so that they run side by side. */
import { describe, expect, it } from 'vitest';
import { copyState } from '../../platform';
import { ROOMS } from './deeper';
import { createDive, enterRoom, isDrowned, momentOf, PACES, type Pace, seaOf, stepDive } from './dive';
import { explore } from './robot';
import type { RoomId } from './rooms';

const roomOf = (id: RoomId) => ROOMS.find((room) => room.id === id)!;
const seconds = (steps: number) => `${(steps / 60).toFixed(1)} s`;

/** The room where the sea carries her up, for ever: each place, at each hour when it was reached, is played up to the way out. */
export const proveLift = (id: RoomId, pace: Pace, part: number, parts: number) => it(`carries her up ${id}, and leaves no place without a way out, at the pace "${pace}", part ${part} of ${parts}`, () => {
  const dive = enterRoom(roomOf(id), pace);
  const found = explore(dive, { clock: true, most: 20_000 });
  expect([found.won, found.locked]).toEqual([true, []]);
  expect(dive.level.marks.filter(({ name }, i) => (name === 'piece' || name === 'exit') && !found.reached.has(i))).toEqual([]);
  const { lost, longest, played } = found.prove(dive, undefined, [part - 1, parts]);
  console.log(`${id} ${pace} ${part}/${parts}: out after ${seconds(found.seconds * 60)}, ${found.states} places, ${played} played one by one, longest way out ${seconds(longest)}, ${lost.length} without one ${lost.slice(0, 5).join(' | ')}`);
  expect(lost).toEqual([]);
}, 540_000);

export const proveClock = (id: RoomId, pace: Pace) => describe(`the sea is the clock in ${id}, at the pace "${pace}"`, () => {
  const room = roomOf(id);
  const { ebb, slack, flood } = PACES[pace];
  it('is under her feet when she comes in, goes out, stays low, comes back for good', () => {
    const dive = enterRoom(room, pace);
    const at = (time: number) => ({ ...dive.state, steps: Math.round(time * 60) - dive.early });
    const first = seaOf(dive, 0);
    expect([first < dive.level.start.y, first > dive.level.start.y - 0.6]).toEqual([true, true]);
    expect([momentOf(dive, dive.state)!.name, momentOf(dive, at(ebb + 1))!.name, momentOf(dive, at(ebb + slack + 1))!.name]).toEqual(['ebb', 'slack', 'flood']);
    expect(seaOf(dive, at(ebb + 1).steps)).toBe(-Infinity);
    expect([isDrowned(dive, at(ebb + slack + flood - 1)), isDrowned(dive, at(ebb + slack + flood + 1))]).toEqual([false, true]);
  });
  // While the sea is out, the hour changes nothing: what she can do from a place is searched once, and not for each hour. So the tide is searched in two parts.
  it('leaves the time to finish, and no place without a way out before the second half of the low sea', () => {
    const dive = enterRoom(room, pace);
    const low = Math.ceil(ebb * 60) - dive.early;
    const ebbing = explore(dive, { clock: true, every: 20, until: low, most: 20_000 });
    expect(ebbing.locked).toEqual([]);
    const dry = createDive(room, 'vif');
    const found = explore(dry, { starts: ebbing.passed, start: low, settles: true, most: 20_000 });
    expect([found.won, found.locked]).toEqual([true, []]);
    // Sea out: each place is played to the way out, in less than half of the low sea. So whoever is there at the middle of it, or before, gets out before it comes back.
    const out = found.prove(dry);
    // Sea going out: from each place too, by waiting there, wherever the water takes her, then from the very state where that leaves her.
    const before = ebbing.prove(dive, (state) => {
      const then = copyState(state);
      while (then.steps < low) stepDive(dive, then, { x: 0 });
      return then.steps - state.steps + found.replay(dry, then);
    });
    const first = Math.min(found.seconds, ebbing.won ? ebbing.seconds : Infinity) * 60;
    console.log(`${id} ${pace}: out after ${seconds(first)}, low from ${seconds(low)} for ${slack} s; sea out: ${found.states} places, ${out.played} played, longest ${seconds(out.longest)}, ${out.lost.length} without a way out ${out.lost.slice(0, 5).join(' | ')}; going out: ${ebbing.states} places, ${before.played} played, longest ${seconds(before.longest)}, ${before.lost.length} without one ${before.lost.slice(0, 5).join(' | ')}`);
    expect([out.lost, before.lost]).toEqual([[], []]);
    expect(out.longest).toBeLessThan((slack * 60) / 2);
    expect(before.longest).toBeLessThan(slack * 60);
    // Half of the low sea at least is there for thinking.
    expect(first).toBeLessThan(low + (slack * 60) / 2);
  }, 540_000);
});
