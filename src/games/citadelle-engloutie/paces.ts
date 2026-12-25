/** Only for tests: a whole tide in each room, at one pace. Each pace has a test file of its own, so that they run side by side. */
import { describe, expect, it } from 'vitest';
import { enterRoom, isDrowned, momentOf, type Pace, PACES, seaOf } from './dive';
import { explore } from './robot';
import { ROOMS } from './deeper';
import type { RoomId } from './rooms';

const roomOf = (id: RoomId) => ROOMS.find((room) => room.id === id)!;

export const provePace = (pace: Pace): void => describe(`the sea is the clock, at the pace "${pace}"`, () => {
  const wet = ROOMS.filter(({ dry, lift }) => !dry && !lift);
  it('carries her up the well of the tides, and leaves no place without a way out', () => {
    const dive = enterRoom(roomOf('puits'), pace);
    const found = explore(dive, { clock: true, coarse: 2, most: 20_000 });
    console.log(`puits ${pace}: ${found.seconds.toFixed(1)} s, ${found.states} places, locked ${found.locked.length} ${found.locked.slice(0, 5).join(' | ')}, blows at ${[...found.hurts].slice(0, 8).join(' ')}`);
    expect(found.won).toBe(true);
    expect(found.locked).toEqual([]);
    expect(dive.level.marks.filter(({ name }, i) => (name === 'piece' || name === 'exit') && !found.reached.has(i))).toEqual([]);
  }, 300_000);
  it.each(wet.map((room) => ({ id: room.id, room })))('it is under her feet when she comes into $id, goes out, stays low, comes back for good', ({ room }) => {
    const dive = enterRoom(room, pace);
    const { ebb, slack, flood } = PACES[pace];
    const at = (seconds: number) => ({ ...dive.state, steps: Math.round(seconds * 60) - dive.early });
    const first = seaOf(dive, 0);
    expect([first < dive.level.start.y, first > dive.level.start.y - 0.6]).toEqual([true, true]);
    expect([momentOf(dive, dive.state)!.name, momentOf(dive, at(ebb + 1))!.name, momentOf(dive, at(ebb + slack + 1))!.name]).toEqual(['ebb', 'slack', 'flood']);
    expect(seaOf(dive, at(ebb + 1).steps)).toBe(-Infinity);
    expect([isDrowned(dive, at(ebb + slack + flood - 1)), isDrowned(dive, at(ebb + slack + flood + 1))]).toEqual([false, true]);
  });
  it.each(wet.map((room) => ({ id: room.id, room })))('it leaves the time to finish $id, and no place without a way out until late', ({ id, room }) => {
    const dive = enterRoom(room, pace);
    const found = explore(dive, { clock: true, coarse: 2, most: 20_000 });
    const { ebb, slack } = PACES[pace];
    const low = ebb - dive.early / 60;
    console.log(`${id} ${pace}: ${found.seconds.toFixed(1)} s, ${found.states} places, low from ${low.toFixed(1)} s to ${(low + slack).toFixed(1)} s, first place without a way out at ${(found.stuck / 60).toFixed(1)} s`);
    expect(found.won).toBe(true);
    // Half of the low sea at least is there for thinking.
    expect(found.seconds).toBeLessThan(low + slack / 2);
    expect(found.stuck / 60).toBeGreaterThan(low + slack / 2);
  }, 300_000);
});
