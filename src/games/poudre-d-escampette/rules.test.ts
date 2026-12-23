import { describe, expect, it } from 'vitest';
import { DT } from './maths';
import { type Command, createRide, type HeroId, type Level, REST, robot, speedOf, step, type RideEvent } from './rules';
import { createSlope, type Plan } from './slope';

const PLAIN: Plan = { seed: 3, word: '.'.repeat(40), steep: 0.28, half: 10, sway: 0 };
const rideOn = (plan: Plan = PLAIN, hero: HeroId = 'noisette', level: Level = 'moyen') => createRide(createSlope(plan), hero, level);
const run = (ride: ReturnType<typeof rideOn>, seconds: number, command: (t: number) => Partial<Command> = () => ({})) => {
  const events: RideEvent[] = [];
  for (let t = 0; t < seconds; t += DT) {
    step(ride, { ...REST, ...command(t) });
    events.push(...ride.events);
  }
  return events;
};

describe('the slide', () => {
  it('goes faster in a tuck, and slower across the slope', () => {
    const [free, tuck, across] = [rideOn(), rideOn(), rideOn()];
    run(free, 14);
    run(tuck, 14, () => ({ tuck: true }));
    run(across, 14, (t) => ({ steer: t < 1.2 ? 1 : 0.35 }));
    expect(speedOf(free.rider)).toBeGreaterThan(13);
    expect(speedOf(tuck.rider)).toBeGreaterThan(speedOf(free.rider) + 3);
    expect(speedOf(across.rider)).toBeLessThan(speedOf(free.rider));
  });

  it('gives a push for a bend that was held, and the rhythm left, right, left is worth it', () => {
    const ride = rideOn();
    const events = run(ride, 12, (t) => ({ steer: Math.cos(t * 3.4) > 0 ? 0.9 : -0.9 }));
    expect(events.filter(({ type }) => type === 'push').length).toBeGreaterThan(6);
    expect(speedOf(ride.rider)).toBeGreaterThan(13);
  });

  it('leaves the ground at a ramp, and a jump at the lip goes further', () => {
    const plan = { ...PLAIN, word: '...r................' };
    const longest = (jump: boolean) => {
      const ride = rideOn(plan);
      const ramp = ride.slope.piece(3).ramp!;
      let [now, best] = [0, 0];
      for (let i = 0; i < 1500; i++) {
        const { rider } = ride;
        const lip = ramp.s + ramp.long - rider.s;
        rider.x = lip > -1 && !rider.air ? ramp.x : rider.x;
        step(ride, { ...REST, tuck: true, jump: jump && lip > 0 && lip < rider.vs * 0.2 && !rider.air });
        now = ride.rider.air ? now + DT : 0;
        best = Math.max(best, now);
      }
      return best;
    };
    expect(longest(false)).toBeGreaterThan(0.8);
    expect(longest(true)).toBeGreaterThan(longest(false) + 0.4);
  });

  it('counts a whole turn, and falls on half of one', () => {
    const fly = (spin: (flight: number) => number) => {
      const ride = rideOn();
      run(ride, 6, () => ({ tuck: true }));
      ride.rider.air = true;
      ride.rider.y += 4;
      ride.rider.vy = 5;
      const events = [];
      while (ride.rider.air) {
        step(ride, { ...REST, spin: spin(ride.rider.spin) });
        events.push(...ride.events);
      }
      return { ride, events };
    };
    const whole = fly((spin) => (spin < 5.6 ? 1 : 0));
    expect(whole.ride.score).toBeGreaterThan(0);
    expect(whole.events.at(-1)).toMatchObject({ type: 'land', trick: { spins: 2 } });
    const wrong = fly((spin) => (spin < 9 ? 1 : 0.02));
    expect(wrong.events.at(-1)).toMatchObject({ type: 'fall', on: 'trick' });
  });

  it('never falls through the snow, and a fall ends on the run', () => {
    const ride = rideOn({ ...PLAIN, word: '.b.m.r.i.x.p.u.s....', sway: 26 }, 'nox', 'difficile');
    const command = { ...REST };
    for (let i = 0; i < 60 * 130 && ride.finish === null; i++) {
      robot(ride, command);
      if (i % 200 < 60) command.steer = 1;
      step(ride, command);
      const { x, s, y } = ride.rider;
      expect(y).toBeGreaterThanOrEqual(ride.slope.ground(x, s) - 1e-6);
      expect([x, s, y, ride.rider.vx, ride.rider.vs].every(Number.isFinite)).toBe(true);
    }
    expect(ride.finish).not.toBeNull();
  });
});

describe('the robot', () => {
  it.each(['facile', 'moyen', 'difficile'] as const)('finishes every idea at the level %s', (level) => {
    for (let seed = 1; seed <= 12; seed++) {
      const ride = rideOn({ seed, word: '..b.r.x.i.p.u.m.s.c.f.', steep: 0.3, half: 8, sway: 26 }, (['noisette', 'nox', 'louis', 'fondue'] as const)[seed % 4], level);
      const command = { ...REST };
      while (ride.finish === null && ride.time < 200) {
        robot(ride, command);
        step(ride, command);
      }
      expect(ride.finish, `seed ${seed}`).toBeLessThan(110);
      expect(ride.falls, `seed ${seed}`).toBeLessThan(3);
    }
  });
});
