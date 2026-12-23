import { describe, expect, it } from 'vitest';
import { type Command, createRide, type Level, REST, robot, step } from './rules';
import { doorsOf, GOALS, planOfDay, planOfRide, RUNS } from './runs';
import { createSlope, PIECE, type Plan } from './slope';

const LEVELS: readonly Level[] = ['facile', 'moyen', 'difficile'];
/** Skis a plan, by the line or by the doors. */
function ski(plan: Plan, level: Level, doors = false, until = Infinity) {
  const ride = createRide(createSlope(plan), 'noisette', level);
  const command: Command = { ...REST };
  let still = 0;
  while (ride.finish === null && ride.rider.s < until && ride.time < 200) {
    robot(ride, command, doors);
    step(ride, command);
    still = Math.max(still, ride.rider.vs < 2 ? still + 1 : 0);
  }
  return { ride, still };
}
/** No tree, rock or chalet nearer to the line than half of the run. */
function clear(plan: Plan, pieces: number) {
  const slope = createSlope(plan);
  for (let k = 0; k < pieces; k++) for (const { kind, x, s, r, size } of slope.piece(k).things) {
    if (r === 0 || kind === 'snowman') continue;
    expect(Math.abs(x - slope.centre(s)) - r * size, `${kind} at ${s}`).toBeGreaterThan(plan.half * 0.5);
  }
}

describe('the twelve runs', () => {
  it.each(RUNS)('$id can be finished at each level, in the time that is said', ({ id, plan, par }) => {
    clear(plan, plan.word!.length);
    for (const level of LEVELS) {
      const { ride, still } = ski(plan, level);
      expect(ride.finish, `${id} ${level}`).not.toBeNull();
      expect(ride.falls).toBeLessThanOrEqual(1);
      expect(still).toBeLessThan(60 * 3);
      if (level === 'moyen') expect(Math.abs(ride.finish! - par), `${id}: ${ride.finish}`).toBeLessThan(2);
    }
  });
  it.each(RUNS)('$id gives its three stars to a good skier', ({ plan, par }) => {
    const { ride } = ski(plan, 'moyen', true);
    expect(ride.gates, `of ${doorsOf(plan)}`).toBeGreaterThanOrEqual(Math.ceil(doorsOf(plan) * GOALS.moyen.doors));
    expect(ride.finish).toBeLessThan(par * GOALS.moyen.time);
  });
  it('opens little by little: the stars of the runs before are always enough', () => {
    RUNS.forEach(({ needs }, i) => expect(needs).toBeLessThanOrEqual(i * 3));
  });
});

describe('two hundred mountains', () => {
  it('can all be skied: a hundred days, and a hundred free rides', () => {
    for (let i = 0; i < 100; i++) {
      const { plan } = planOfDay(20_000 + i);
      clear(plan, plan.word!.length);
      const level = LEVELS[i % 3];
      expect(ski(plan, level).ride.finish, `day ${i}`).not.toBeNull();
      const free = planOfRide(1 + i * 7919);
      clear(free, 40);
      expect(ski(free, level, false, 40 * PIECE).ride.rider.s, `free ${i}`).toBeGreaterThanOrEqual(40 * PIECE);
    }
  });
  it('is the same for all on one day, and another one the day after', () => {
    expect(planOfDay(20_810)).toEqual(planOfDay(20_810));
    expect(planOfDay(20_811).plan.word).not.toBe(planOfDay(20_810).plan.word);
  });
});
