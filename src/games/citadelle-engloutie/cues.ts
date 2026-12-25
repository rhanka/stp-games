/** What the place answers, so that nothing happens without a reason that is seen: how far down it is, why she was hurt, what a wheel empties, what a shut door waits for. */
import type { Input, State } from '../../platform';
import { isWall } from '../../platform/body';
import { tileAt } from '../../platform/level';
import { boxesOf } from '../../platform/movers';
import { edgeAhead } from '../../platform/weight';
import { type Dive, diverOf, isLifted, seaOf, surfaceOf, wheelNear } from './dive';

/** A knotted cord down from an edge, a knot for each metre. `hard`: the floor is further than a body can bear, and the cord ends in the air. */
export interface Drop { readonly x: number; readonly top: number; readonly floor: number; readonly hard: boolean }
/** The basin that gives its water and the one that takes it, by their numbers. */
export interface Flow { readonly out: number; readonly into: number }
export interface Cues {
  drop: Drop | null;
  /** The urchins that stung her, for a moment. */
  stung: { readonly x: number; readonly y: number } | null;
  flow: Flow | null;
  /** From 1 to 0 after she has pushed a shut door. */
  knock: number;
}
export type Answer = 'fell' | 'blown' | 'stung' | 'shut' | 'vault';
export interface Watcher {
  readonly now: Cues;
  /** Where the eye goes for a moment, or null. */
  readonly look: number | null;
  /** She swims over a way out that is under the water of a basin: she has to find that she does not dive. The sea goes out by itself. */
  readonly floats: boolean;
  /** After each step of the rules, with what the hand asked. */
  step(state: State, input: Input): Answer | null;
}

/** Metres of cord. */
export const CORD = 5;
/** Steps: the eye on something else, the answer of a door, the reason of a blow, the water after a turn of the wheel, a swim before a word. */
const [GLANCE, KNOCK, REASON, RUNS, SWIM] = [60, 70, 200, 180, 90];

/** How far down it is from the edge that she stands at, when it is more than nothing and no water takes the fall. */
export function dropAt(dive: Dive, state: State): Drop | null {
  const { hero } = state;
  const { act, face, broken } = diverOf(state);
  if (act !== 'stand' && act !== 'low') return null;
  const { level, weight } = dive;
  const edge = edgeAhead(boxesOf(level, state.steps), hero, face, 1);
  if (edge === Infinity) return null;
  const [column, top] = [Math.floor(hero.x + face * (edge + 0.5)), Math.round(hero.y)];
  let floor = top;
  while (floor > 0 && !isWall(tileAt(level, column, floor - 1)) && !level.movers!.some(({ x, y, solid }, i) => !solid && x === column && y + 1 === floor && !((broken >> i) & 1))) floor--;
  if (top - floor <= weight.safe || surfaceOf(dive, state, column + 0.5, floor) > floor + 1.1) return null;
  return { x: column + 0.5 - face * 0.3, top, floor, hard: top - floor > weight.hard };
}

/** What the water does, or what it would do if the wheel beside her were turned. */
export function flowAt({ room: { waters: { pools, wheels } } }: Dive, { own }: State, wheel: number, near: boolean): Flow | null {
  if (wheel < 0) return null;
  const { from, to } = wheels[wheel];
  const on = own[pools.length + wheel] > 0;
  const [out, into] = on ? [from, to] : [to, from];
  const runs = own[out] > 0.01 && own[into] < (on ? pools[into].h : pools[into].from) * pools[into].w - 0.01;
  return runs ? { out, into } : near ? { out: into, into: out } : null;
}

export function createWatcher(dive: Dive): Watcher {
  const { room: { door, waters: { pools, wheels } }, level } = dive;
  const now: Cues = { drop: null, stung: null, flow: null, knock: 0 };
  const exit = level.marks.find(({ name }) => name === 'exit')!;
  const wheelsAt = level.marks.filter(({ name }) => name === 'wheel');
  let fall: Drop | null = null;
  let [eye, glance, reason, runs, turned, swims, pushes, floats, under] = [0, 0, 0, 0, -1, 0, 0, false, 0];
  const lookAt = (x: number) => { [eye, glance] = [x, GLANCE]; };
  /** Her hands are on the door, in the water or in the middle of a jump too, and the thumb goes on towards it. */
  const isPushing = (state: State, { x }: Input): boolean => {
    if (!door || isLifted(dive, state)) return false;
    const { hero } = state;
    const at = level.movers![door.mover];
    const far = at.x + 0.5 - hero.x;
    return x * far > 0.1 * Math.abs(far) && Math.abs(far) < 0.62 + hero.w / 2 && hero.y + hero.h > at.y && hero.y < at.y + 2;
  };
  return {
    now,
    get look() { return glance > 0 ? eye : null; },
    get floats() { return floats; },
    step(state, input) {
      let answer: Answer | null = null;
      const diver = diverOf(state);
      if (glance > 0) glance--;
      if (reason > 0 && --reason === 0) now.stung = fall = null;
      if (runs > 0) runs--;
      now.knock = Math.max(0, now.knock - 1 / KNOCK);
      for (const { type, name } of state.events) {
        if (type === 'down') {
          reason = REASON;
          const sting = name === 'urchin';
          answer = name === 'jet' ? 'blown' : sting ? 'stung' : 'fell';
          now.stung = sting ? { x: diver.x, y: diver.y } : null;
          fall = sting || name === 'jet' ? null : { x: diver.x, top: diver.fromY, floor: diver.y, hard: true };
        }
        if (name === 'turned') {
          [turned, runs] = [wheelNear(dive, state), RUNS];
          const flow = flowAt(dive, state, turned, false);
          // The eye goes to the basin that empties.
          if (flow) lookAt(pools[flow.out].x + pools[flow.out].w / 2);
        }
      }
      const pushing = isPushing(state, input);
      if (pushing && !pushes) {
        answer = 'shut';
        now.knock = 1;
        const wheel = wheels.findIndex(({ from, to }) => from === door!.pool || to === door!.pool);
        const { x, w } = pools[door!.pool];
        // To the wheel; or to the float, once the water is on its way.
        lookAt(flowAt(dive, state, wheel, false)?.into === door!.pool || wheel < 0 ? x + w - 0.5 : wheelsAt[wheel].x);
      }
      // One answer for each contact: in the water she moves a little, and half a second away from it is the same one.
      pushes = pushing ? 30 : Math.max(0, pushes - 1);
      const near = wheelNear(dive, state);
      now.flow = near >= 0 ? flowAt(dive, state, near, true) : runs > 0 ? flowAt(dive, state, turned, false) : null;
      now.drop = fall ?? (state.steps % 4 ? now.drop : dropAt(dive, state));
      if (!fall && diver.act !== 'stand' && diver.act !== 'low') now.drop = null;
      const swimming = diver.act === 'swim' && surfaceOf(dive, state, exit.x, exit.y) > Math.max(exit.y + 1.5, seaOf(dive, state.steps));
      swims = swimming ? swims + (input.down ? SWIM : 1) : 0;
      floats = swims > SWIM;
      // The vault holds her under the water: said once, until she floats again.
      under = diver.act === 'swim' && surfaceOf(dive, state, diver.x, diver.y) > diver.y + 2.2 ? under + 1 : 0;
      if (under === 30) answer = 'vault';
      return answer;
    },
  };
}
