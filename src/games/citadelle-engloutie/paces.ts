/** Only for tests: a whole tide in each room, at one pace. Each pace has a test file of its own, so that they run side by side. */
import { describe, expect, it } from 'vitest';
import { createDive, enterRoom, isDrowned, momentOf, type Pace, PACES, seaOf } from './dive';
import { atStep, explore } from './robot';
import { ROOMS } from './deeper';
import type { RoomId } from './rooms';

const roomOf = (id: RoomId) => ROOMS.find((room) => room.id === id)!;

export const provePace = (pace: Pace) => describe(`the sea is the clock, at the pace "${pace}"`, () => {
  const wet = ROOMS.filter(({ dry, lift }) => !dry && !lift);
  it('carries her up the well of the tides, and leaves no place without a way out', () => {
    const dive = enterRoom(roomOf('puits'), pace);
    const found = explore(dive, { clock: true, coarse: 2, most: 20_000 });
    console.log(`puits ${pace}: ${found.seconds.toFixed(1)} s, ${found.states} places, locked ${found.locked.length} ${found.locked.slice(0, 5).join(' | ')}, blows at ${[...found.hurts].slice(0, 8).join(' ')}`);
    expect(found.won).toBe(true);
    expect(found.locked).toEqual([]);
    expect(dive.level.marks.filter(({ name }, i) => (name === 'piece' || name === 'exit') && !found.reached.has(i))).toEqual([]);
    // Places that are close count as one: so each state is played on for real, up to the way out.
    const lost = [...found.nodes].filter(([, { state }]) => !state.won && found.replay(dive, state) === Infinity).map(([key]) => key);
    console.log(`puits ${pace}: ${lost.length} not played to the end ${lost.slice(0, 8).join(' | ')}`);
    expect(lost).toEqual([]);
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
  // While the sea is out, the hour changes nothing: what she can do from a place is searched once, and not for each hour. So the tide has two parts, and its return is played.
  it.each(wet.map((room) => ({ id: room.id, room })))('it leaves the time to finish $id, and no place without a way out until late', ({ id, room }) => {
    const dive = enterRoom(room, pace);
    const { ebb, slack } = PACES[pace];
    const low = Math.ceil(ebb * 60) - dive.early;
    const ebbing = explore(dive, { clock: true, until: low, most: 20_000 });
    expect(ebbing.locked).toEqual([]);
    expect(ebbing.passed.length).toBeGreaterThan(0);
    // The sea stays out.
    const dry = createDive(room, 'vif');
    const found = explore(dry, { starts: ebbing.passed, start: low, most: 20_000 });
    expect([found.won, found.locked]).toEqual([true, []]);
    // Each place at the middle of the low sea, or later: played to the way out in the real room, whose sea comes back.
    const late = low + (slack * 60) / 2;
    const places = [...found.nodes.values()].filter(({ state }) => !state.won);
    const longest = Math.max(...places.map(({ left }) => left));
    const lost = [...found.nodes].filter(([, { state }]) => !state.won && !(found.replay(dive, atStep(state, late)) < (slack / 2 + PACES[pace].flood) * 60)).map(([key]) => key);
    console.log(`${id} ${pace}: out after ${Math.min(found.seconds, ebbing.won ? ebbing.seconds : Infinity).toFixed(1)} s, ${ebbing.states} + ${found.states} places, low from ${(low / 60).toFixed(1)} s for ${slack} s, longest way out ${(longest / 60).toFixed(1)} s, ${lost.length} not played to the end ${lost.slice(0, 5).join(' | ')}`);
    expect(lost).toEqual([]);
    // Half of the low sea at least is there for thinking.
    expect(Math.min(found.seconds, ebbing.won ? ebbing.seconds : Infinity) * 60).toBeLessThan(late);
  }, 300_000);
});
