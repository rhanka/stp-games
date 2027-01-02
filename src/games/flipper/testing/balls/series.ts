import { describe, expect, it } from 'vitest';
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
  for (let i = 0; i + 1 < balls.length; i++) {
    const a = balls[i];
    if (!a.hole && !a.rail?.ride) continue;
    for (let j = i + 1; j < balls.length; j++) {
      const b = balls[j];
      if ((a.hole && a.hole === b.hole) || (a.rail?.ride && a.rail === b.rail)) return true;
    }
  }
  return false;
}

const isLive = (ball: Ball) => ball.live;
const newTotals = () => ({ ended: 0, multiball: 0, early: 0, shared: 0, reachedGate: 0, drainedBeforeGate: 0, toldBeforeGate: 0 });
type SeriesTotals = ReturnType<typeof newTotals>;

function playSeries(world: World, who: Player, firstSeed: number, lastSeed: number, aimForRamp = false): SeriesTotals {
  const inputTicks = 60 * 180;
  const totals = newTotals();
  for (let seed = firstSeed; seed <= lastSeed; seed++) {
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
      if (active < MULTIBALL_UPDATES && !waits(sim) && sim.balls.some(isLive)) {
        active++;
        if (active === MULTIBALL_UPDATES && tick <= inputTicks) totals.reachedGate++;
      }
      round.update();
      if (firstMultiball === undefined && round.loose) {
        firstMultiball = tick;
        if (active < MULTIBALL_UPDATES) totals.early++;
      }
      if (!toldEarly && active < MULTIBALL_UPDATES && round.told) toldEarly = true;
      if (sim.balls.length > 1 && sharesPlace(sim.balls)) totals.shared++;
    }
    if (round.over) totals.ended++;
    if (firstMultiball !== undefined && firstMultiball <= inputTicks) totals.multiball++;
    else if (active < MULTIBALL_UPDATES) totals.drainedBeforeGate++;
    else if (toldEarly) totals.toldBeforeGate++;
  }
  return totals;
}

const seedRanges = [[1, 12], [13, 24], [25, 36], [37, 48], [49, 60], [61, 72], [73, 84], [85, 96]] as const;

export function testMultiballSeries(name: string, world: World, who: Player, checkRates: (totals: SeriesTotals) => void, aimForRamp = false) {
  describe(name, { concurrent: false, shuffle: false }, () => {
    const results = new Map<number, SeriesTotals>();
    it.each(seedRanges)('plays seeds %i–%i', (first, last) => {
      results.set(first, playSeries(world, who, first, last, aimForRamp));
    }, 60_000);

    it('meets the multiball and drain totals across all 96 seeds', () => {
      const totals = newTotals();
      const keys = Object.keys(totals) as (keyof SeriesTotals)[];
      for (const [first, last] of seedRanges) {
        const played = results.get(first);
        if (!played) throw new Error(`Missing results for seeds ${first}–${last}. Run all cases in this series.`);
        for (const key of keys) totals[key] += played[key];
      }
      checkRates(totals);
      expect(totals).toMatchObject({ ended: 96, shared: 0, early: 0 });
    });
  });
}

export function testShortStoryMultiball(name: string, world: World) {
  testMultiballSeries(`reaches late multiball in at least five of six ${name} rounds`, world, 'adult', (totals) => {
    // A short story can finish before the gate opens, so the robot must get another chance after the final.
    expect(totals.multiball, JSON.stringify(totals)).toBeGreaterThanOrEqual(80);
  });
}

export function testClassicMultiball(name: string, world: World, minimum: number) {
  it(`reaches late multiball and drains naturally on ${name} without sharing a carrier or hole`, () => {
    const rounds = 20;
    const seen = playSeries(world, 'adult', 1, rounds);
    expect(seen.multiball).toBeGreaterThanOrEqual(minimum);
    expect(seen.ended).toBe(rounds);
    expect(seen.shared).toBe(0);
    expect(seen.early).toBe(0);
  }, 40_000);
}
