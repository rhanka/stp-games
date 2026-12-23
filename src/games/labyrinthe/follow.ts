/**
 * Follows a round from outside, for the browser script: the real rules, given the frames of the page and the presses that it received.
 * The page and the rules tell the same story, or one of them is wrong: the score on screen is compared at each look.
 */
import { createFixedStep, STEP } from '../../core/loop';
import { createRandom } from '../../core/random';
import type { Garden } from './route';
import { createWorld, playerSpeed, queueDirection, stepWorld, type Dir, type World } from './rules';

/** What the page tells, in order: the seconds of a frame, or a press. */
export type Happening = number | Dir;

/** The loop can be anywhere in its step when the script starts to count: one copy of the round for each of these shares of a step. */
const SHARES = [0.5, 0, 0.25, 0.75];
/** Frames after which the page shows a new score at the latest. */
const LATE = 4;
/** Seconds of the flight of the moths to foresee, how often, and how near they are dangerous, in cells. */
const FORESEEN = 20;
const EVERY = 0.1;
const NEAR = 0.95;

interface Copy { world: World; steps: ReturnType<typeof createFixedStep>; scores: number[] }

/** The same numbers as `createRandom`, that can also be drawn again from where they are. */
function tape(seed: number, drawn = 0): (() => number) & { again(): () => number } {
  const random = createRandom(seed);
  for (let i = 0; i < drawn; i++) random();
  let count = drawn;
  return Object.assign(() => {
    count++;
    return random();
  }, { again: () => tape(seed, count) });
}

export class Follower {
  private copies: Copy[];

  constructor(seed: number) {
    this.copies = SHARES.map((share) => {
      const world = createWorld(tape(seed), 'facile');
      const steps = createFixedStep(() => stepWorld(world, STEP));
      steps.advance(share * STEP);
      return { world, steps, scores: [0] };
    });
  }

  /** The round as the rules have it. */
  get world(): World {
    return this.copies[0].world;
  }

  /** Goes on with the round. Throws when no copy of it can have the score that the page shows: null when it shows none. */
  hear(happenings: readonly Happening[], score: number | null) {
    for (const { world, steps, scores } of this.copies) {
      for (const one of happenings) {
        if (typeof one === 'number') {
          steps.advance(one);
          scores.push(world.score);
        } else {
          queueDirection(world, one);
        }
      }
      scores.splice(0, scores.length - LATE);
    }
    if (score === null) return;
    const alike = this.copies.filter(({ scores }) => scores.includes(score));
    if (alike.length === 0) throw new Error(`The page shows a score of ${score}, and the rules give ${this.world.score}`);
    this.copies = alike;
  }

  /** Whether a moth is near a place after a time, counted in cells walked by the firefly; null when they all sleep long enough. */
  danger(): Garden['danger'] {
    const { world } = this;
    const speed = playerSpeed(world);
    // The same garden without the firefly: the moths fly as they will, but for the flowers that it takes.
    const other: World = {
      ...world,
      random: (world.random as ReturnType<typeof tape>).again(),
      phase: world.phase === 'ready' ? 'playing' : world.phase,
      player: { ...world.player, x: -100, y: -100 },
      moths: world.moths.map((moth) => ({ ...moth })),
      lights: [...world.lights], bonuses: [...world.bonuses], trail: [...world.trail], pops: [],
    };
    const flights: { x: number; y: number }[][] = [];
    for (let i = 0; i < FORESEEN / EVERY; i++) {
      flights.push(other.bonusTimeLeft > 0 ? [] : other.moths.filter(({ state }) => state === 'active').map(({ x, y }) => ({ x, y })));
      for (let step = 0; step < EVERY / STEP; step++) stepWorld(other, STEP);
    }
    if (flights.every((moths) => moths.length === 0)) return null;
    return (x, y, time) => {
      const at = Math.round(time / speed / EVERY);
      return [at - 3, at, at + 3].some((i) => flights[i]?.some((moth) => Math.hypot(moth.x - x, moth.y - y) < NEAR));
    };
  }
}
