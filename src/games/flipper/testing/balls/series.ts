import { expect, it } from 'vitest';
import { waits } from '../../hands';
import type { Ball, World } from '../../physics';
import { createRound, MULTIBALL_UPDATES } from '../../rules';
import { playTime } from '../playTime';
import { createRobot, PLAYERS, type Player } from '../robot';

export function testRampLight(name: string, world: World) {
  it(`lights the ramp after 90 seconds of play on ${name}`, () => {
    const round = createRound(world);
    expect(round.ramp).toBeDefined();
    playTime(round, MULTIBALL_UPDATES - 1);
    expect(round.aboard).toBe(false);
    playTime(round, 1);
    expect(round.aboard).toBe(true);
  });
}
/** Checks whether any two balls share a hole or a carrier rail. */
function sharesPlace(balls: readonly Ball[]): boolean {
  for (let i = 0; i < balls.length; i++) {
    const a = balls[i];
    for (let j = i + 1; j < balls.length; j++) {
      const b = balls[j];
      if ((a.hole && a.hole === b.hole) || (a.rail?.ride && a.rail === b.rail)) return true;
    }
  }
  return false;
}

export function playSeries(world: World, who: Player, rounds: number, aimForRamp = false) {
  const inputTicks = 60 * 180;
  let ended = 0;
  let multiball = 0;
  let reachedGate = 0;
  let drainedBeforeGate = 0;
  let toldBeforeGate = 0;
  let early = 0;
  let shared = 0;
  for (let seed = 1; seed <= rounds; seed++) {
    const round = createRound(world, seed);
    const { sim } = round;
    const act = createRobot(sim, PLAYERS[who], seed + 1000, (id) => {
      if (aimForRamp && round.aboard) return id === round.ramp;
      return round.wants(id) || round.pays(id) || (round.aboard && id === round.ramp);
    });
    let firstMultiball: number | undefined;
    let active = 0;
    let toldEarly = false;
    for (let tick = 1; tick <= 60 * 600 && !round.over; tick++) {
      // After three minutes of active input, serve any reserves and let physics drain them.
      if (tick <= inputTicks) act();
      else {
        sim.hold(0, false);
        if (waits(sim)) sim.launch(0.8);
      }
      if (active < MULTIBALL_UPDATES && !waits(sim) && sim.balls.some(({ live }) => live)) {
        active++;
        if (active === MULTIBALL_UPDATES && tick <= inputTicks) reachedGate++;
      }
      round.update();
      if (round.loose && firstMultiball === undefined) {
        firstMultiball = tick;
        if (active < MULTIBALL_UPDATES) early++;
      }
      if (round.told && active < MULTIBALL_UPDATES) toldEarly = true;
      if (sharesPlace(sim.balls)) shared++;
    }
    if (round.over) ended++;
    if (firstMultiball !== undefined && firstMultiball <= inputTicks) multiball++;
    else if (active < MULTIBALL_UPDATES) drainedBeforeGate++;
    else if (toldEarly) toldBeforeGate++;
  }
  return { ended, multiball, early, shared, reachedGate, drainedBeforeGate, toldBeforeGate };
}

export function testClassicMultiball(name: string, world: World, minimum: number) {
  it(`reaches late multiball and drains naturally on ${name} without sharing a carrier or hole`, () => {
    const rounds = 20;
    const seen = playSeries(world, 'adult', rounds);
    expect(seen.multiball).toBeGreaterThanOrEqual(minimum);
    expect(seen.ended).toBe(rounds);
    expect(seen.shared).toBe(0);
    expect(seen.early).toBe(0);
  }, 40_000);
}
