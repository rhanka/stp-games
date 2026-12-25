/**
 * Only for tests: a whole tide in a room, at one pace. Each room and each pace has a test file of its own in proofs/, so that they run side by side. They take many minutes, so only on demand,
 * before each version of the game and after a change of a room or of its rules: `WHOLE=1 npx vitest run src/games/citadelle-engloutie/proofs`. The ways that they write are kept in ways.json, and
 * rooms.test.ts plays them each time.
 *
 * What they show, and no more: from each place that was found, the way out is reached, from its exact state. What they do not show:
 * - only the 21 gestures of MOVES are tried (robot.ts), not all that a hand can do;
 * - places are told apart by half metres, by five units of water and by slots of the tide: of those that fall together, only the first one found is played. In souffle the three phases separate places, but steps inside each phase still merge;
 * - in the rooms whose sea comes back once (bassins, dalles, souffle), the places that are reached only while it comes back are not searched. Nobody stays there: the sea takes the room, which begins again;
 * - a safe place is checked for one thing, that waiting there does not hurt again.
 */
import { describe, expect, it } from 'vitest';
import { copyState } from '../../platform';
import { ROOMS } from './deeper';
import { createDive, enterRoom, PACES, type Pace, stepDive } from './dive';
import { explore, follow, unsafe, wayTo, written } from './robot';
import type { RoomId } from './rooms';

const roomOf = (id: RoomId) => ROOMS.find((room) => room.id === id)!;
/** How long each part of a proof takes on the runner: to share the proofs between the files. */
const clock = () => { const from = Date.now(); return () => `after ${Math.round((Date.now() - from) / 1000)} s of work`; };
const seconds = (steps: number) => `${(steps / 60).toFixed(1)} s`;

/** The room where the sea carries her up, for ever: each place, at each hour when it was reached, is played up to the way out. */
export const proveLift = (id: RoomId, pace: Pace, part: number, parts: number) => it.runIf(process.env.WHOLE)(`carries her up ${id}, and leaves no place without a way out, at the pace "${pace}", part ${part} of ${parts}`, async () => {
  const worked = clock();
  const dive = enterRoom(roomOf(id), pace);
  const found = explore(dive, { clock: true, most: 20_000 });
  const way = written(found.run);
  console.log(`WAY ${id} ${pace} ${way}\n${id} ${pace} ${part}/${parts}: ${found.states} places found ${worked()}`);
  expect([found.won, found.locked]).toEqual([true, []]);
  expect(dive.level.marks.filter(({ name }, i) => (name === 'piece' || name === 'exit') && !found.reached.has(i))).toEqual([]);
  const { lost, longest, played } = await found.prove(dive, undefined, [part - 1, parts], (far) => console.log(`${id} ${pace} ${part}/${parts}: ${far} ${worked()}`));
  console.log(`${id} ${pace} ${part}/${parts}: out after ${seconds(found.seconds * 60)}, ${found.states} places, ${played} played one by one, longest way out ${seconds(longest)}, ${lost.length} without one ${lost.slice(0, 5).join(' | ')}, ${worked()}`);
  expect(follow(enterRoom(roomOf(id), pace), way)).toBe(Math.round(found.seconds * 60));
  const { ebb, slack, flood } = dive.tide!;
  expect(unsafe(dive, found.nodes, (ebb + slack + flood) * 60)).toEqual([]);
  expect(lost).toEqual([]);
}, 540_000);

export const proveClock = (id: RoomId, pace: Pace, part = 1, parts = 1) => describe.runIf(process.env.WHOLE)(`the sea is the clock in ${id}, at the pace "${pace}", part ${part} of ${parts}`, () => {
  const room = roomOf(id);
  const { ebb, slack } = PACES[pace];
  // While the sea is out, only the breath keeps time: what she can do from a place is searched once, and not for each hour. So the tide is searched in two parts.
  it('leaves the time to finish, and no place without a way out before the second half of the low sea', async () => {
    const worked = clock();
    const tell = (far: string) => console.log(`${id} ${pace} ${part}/${parts}: ${far} ${worked()}`);
    const homes = id === 'bassins';
    const dive = enterRoom(room, pace);
    const low = Math.ceil(ebb * 60) - dive.early;
    const ebbing = explore(dive, { clock: true, every: 20, until: low, homes, most: 20_000 });
    expect(ebbing.locked).toEqual([]);
    const dry = createDive(room, 'vif');
    const found = explore(dry, { starts: ebbing.passed, start: low, settles: true, homes, most: 20_000 });
    expect([found.won, found.locked]).toEqual([true, []]);
    if (room.jets) expect(dive.level.marks.filter(({ name }, i) => name === 'piece' && !ebbing.reached.has(i) && !found.reached.has(i))).toEqual([]);
    // Sea out: each place is played to the way out, in less than half of the low sea. So whoever is there at the middle of it, or before, gets out before it comes back.
    const out = await found.prove(dry, undefined, [part - 1, parts], tell);
    console.log(`${id} ${pace} ${part}/${parts}: ${ebbing.states} and ${found.states} places, the second ones proved ${worked()}`);
    // Sea going out: from each place too, by waiting there, wherever the water takes her, then from the very state where that leaves her.
    const before = await ebbing.prove(dive, (state, known) => {
      const then = copyState(state);
      // The water can carry her out by itself.
      while (!then.won && then.steps < low) stepDive(dive, then, { x: 0 });
      return then.won ? then.steps - state.steps : then.steps - state.steps + found.replay(dry, then, known);
    }, [part - 1, parts], tell);
    const first = Math.min(found.seconds, ebbing.won ? ebbing.seconds : Infinity) * 60;
    console.log(`${id} ${pace} ${part}/${parts}, ${worked()}: out after ${seconds(first)}, low from ${seconds(low)} for ${slack} s; sea out: ${found.states} places, ${out.played} played, longest ${seconds(out.longest)}, ${out.lost.length} without a way out ${out.lost.slice(0, 5).join(' | ')}; going out: ${ebbing.states} places, ${before.played} played, longest ${seconds(before.longest)}, ${before.lost.length} without one ${before.lost.slice(0, 5).join(' | ')}`);
    // The nearest way: up to the low sea, then from there.
    const way = written(ebbing.won ? ebbing.run : [...wayTo([...ebbing.nodes.values()].find(({ state }) => state === found.origin)!)[0], ...found.run]);
    console.log(`WAY ${id} ${pace} ${way}`);
    expect(follow(enterRoom(room, pace), way)).toBe(Math.round(first));
    // Until the sea takes the room back.
    const whole = (ebb + slack + PACES[pace].flood) * 60 - dive.early;
    expect([unsafe(dive, ebbing.nodes, whole), unsafe(dive, found.nodes, whole)]).toEqual([[], []]);
    expect([out.lost, before.lost]).toEqual([[], []]);
    expect(out.longest).toBeLessThan((slack * 60) / 2);
    expect(before.longest).toBeLessThan(slack * 60);
    // Half of the low sea at least is there for thinking.
    expect(first).toBeLessThan(low + (slack * 60) / 2);
  }, 540_000);
});
