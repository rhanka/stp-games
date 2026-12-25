/** WHOLE runs the long proofs on demand. Ordinary runs replay ways.json.
 * For souffle we search the crossings below on the real clock. Each landing allows
 * single steps of waiting up to its last listed departure. We branch at the start
 * of calm. Only the departure at step 144 branches into a hit by jet 1 and
 * return. Only step 900 branches into the dry pit for the tablet. We omit
 * ducking routes, hits by jets 2 and 3 and recovery from a flooded pit.
 * The entire state is the key, including absolute time, velocity and exact home.
 * We check the way out from these nodes only. No arbitrary inputs, interruptions
 * mid-crossing, later departures or flood routes. tide.test.ts separately checks
 * idle returns through the flood and sampled responses to full warnings.
 * For jets unsafe() starts each exact home at step zero, even after a win.
 * Other rooms use MOVES and waits. Half metres, water buckets and tide slots
 * merge states, sometimes with different homes. The key also omits vx, vy,
 * slab and load. For each rounded home unsafe() keeps the last representative
 * and starts at its discovery step. A winning representative takes no steps.
 * Bassins and dalles omit flood-only routes. Checking a return
 * for repeated harm does not establish a route from that return.
 */
import { describe, expect, it } from 'vitest';
import { copyState, type State } from '../../platform';
import { ROOMS } from './deeper';
import { createDive, enterRoom, PACES, type Pace, stepDive } from './dive';
import { CYCLE } from './breath';
import { explore, follow, type Move, readWay, unsafe, wayTo, written } from './robot';
import type { RoomId } from './rooms';

const roomOf = (id: RoomId) => ROOMS.find((room) => room.id === id)!;
/** How long each part of a proof takes on the runner: to share the proofs between the files. */
const clock = () => { const from = Date.now(); return () => `after ${Math.round((Date.now() - from) / 1000)} s of work`; };
const seconds = (steps: number) => `${(steps / 60).toFixed(1)} s`;
// One step at a time on the landings. Cross at the beginning of a calm.
// Also stop inside the first stream, or miss the jump and take the tablet.
function crossings({ hero, steps }: State): Move[] {
  const moves: Move[] = [];
  const last = hero.y === 12 ? 648 : hero.y === 8 ? 900 : 1404;
  if (steps < last) moves.push(readWay('n1'));
  if (steps % CYCLE !== 144 || steps > last) return moves;
  if (hero.y === 12) {
    moves.push(readWay('R215 n37'));
    if (steps === 144) moves.push(readWay('R98 n406'));
  } else if (hero.y === 8) moves.push(readWay('L220 n32'));
  else if (hero.y === 4) {
    moves.push(readWay('R48 Rj1 R118'));
    if (steps === 900) moves.push(readWay('R84 n70 L50 Lj1 L70 Lj1 L100 n128'));
  }
  return moves;
}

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
  // Keep the moving tide for jets. Split the other rooms at low sea.
  it('leaves the time to finish, and no place without a way out before the second half of the low sea', async () => {
    const worked = clock();
    const tell = (far: string) => console.log(`${id} ${pace} ${part}/${parts}: ${far} ${worked()}`);
    const homes = id === 'bassins';
    const dive = enterRoom(room, pace);
    const low = Math.ceil(ebb * 60) - dive.early;
    if (room.jets) {
      const tablet = dive.level.marks.findIndex(({ name }) => name === 'piece');
      const found = explore(dive, { clock: true, choices: crossings, most: 20_000 });
      const way = written(found.run);
      console.log(`WAY ${id} ${pace} ${way}`);
      expect([found.won, found.locked.length]).toEqual([true, 0]);
      expect(found.hurts.size).toBeGreaterThan(0);
      expect([...found.nodes.values()].some(({ state }) => state.won && state.taken[tablet])).toBe(true);
      expect(follow(enterRoom(room, pace), way)).toBe(Math.round(found.seconds * 60));
      const out = await found.prove(dive, undefined, [part - 1, parts], tell);
      expect(out.lost).toEqual([]);
      expect(out.longest).toBeLessThan(slack * 30);
      expect(found.seconds * 60).toBeLessThan(low + slack * 30);
      expect(unsafe(dive, found.nodes, low + (slack + PACES[pace].flood) * 60 + 1)).toEqual([]);
      return;
    }
    const ebbing = explore(dive, { clock: true, every: 20, until: low, homes, most: 20_000 });
    expect(ebbing.locked).toEqual([]);
    const dry = createDive(room, 'vif');
    const found = explore(dry, { starts: ebbing.passed, start: low, settles: true, homes, most: 20_000 });
    expect([found.won, found.locked]).toEqual([true, []]);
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
