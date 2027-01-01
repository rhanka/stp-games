/** What carries a ball takes it and lets it go as a thing with a weight: on every table, the ball as it is drawn at each update, from the hole or the rail before the ride to the place after it. */
import { describe, expect, it } from 'vitest';
import { STEP } from '../../../core/testing';
import { BALL, type Ball, compile } from '../physics';
import { createRound } from '../rules';
import { TABLE_NAMES, TABLES } from '../tables';
import { before, carry, play, unlock } from './carry';
import { PARTS, solidView } from './parts';
import { openScene, steelAt } from './space';

const worlds = TABLE_NAMES.filter((name) => PARTS[TABLES[name].id]).map((name) => [name, compile(TABLES[name], 'classic')] as const);
const RIDES = worlds.flatMap(([name, { rails }]) => rails.filter(({ ride }) => ride).map(({ part: { id } }) => [name, id] as const));

/** From one update to the next, in units a second of the film. */
const LEAP = 3.4;
/** The weight of a ball in the air, in units and seconds of the film. */
const WEIGHT = 24;

const ride = (name: (typeof RIDES)[number][0], id: string, seen: (place: readonly number[], ball: Ball) => void) => {
  const round = createRound(compile(TABLES[name], 'classic'), 5, true);
  expect(carry({ round, view: solidView(round), scene: openScene() }, id, seen)).toBe(true);
  return { film: round.sim.world.level.pace * STEP, hole: before(round, id).hole };
};

describe.each(RIDES)('%s, %s', (name, id) => {
  it('takes its ball and lets it go as a thing with a weight: nothing stops it, turns it or pulls it down at once, and only what is under it stops its fall', () => {
    /** `over`: how far the ball is drawn above the place that the rules give it. */
    const places: { at: readonly number[]; rail: string; over: number; sunk: boolean }[] = [];
    const { film, hole } = ride(name, id, (at, { rail, y, r, hole }) => places.push({ at, rail: rail?.part.id ?? 'floor', over: at[1] - r - y, sunk: !!hole }));
    const speeds = places.slice(1).map(({ at }, n) => at.map((k, axis) => (k - places[n].at[axis]) / film));
    const wrong: string[] = [];
    let [flown, landed] = [0, 0];
    for (let n = 2; n < places.length; n++) {
      const [now, last, first] = [places[n], places[n - 1], places[n - 2]];
      const [x, up, z] = speeds[n - 1].map((k, axis) => k - speeds[n - 2][axis]);
      const say = (what: string) => wrong.push(`update ${n}, ${now.rail}: ${what} by ${[x, up, z].map((k) => k.toFixed(1)).join(' ')} at ${now.at.map((k) => k.toFixed(2)).join(' ')}`);
      if (now.sunk || last.sunk || first.sunk) continue; // a hole takes its ball, and throws it
      // Once it is on the floor, the walls and the bumpers push it.
      if (Math.hypot(x, z) > LEAP && (now.rail !== 'floor' || last.rail !== 'floor')) say('pushed aside');
      if (up < -LEAP) say('pulled down');
      const lands = Math.max(last.over, first.over) > 1e-6 && now.over < 1e-6;
      if (lands) landed++;
      if (up > LEAP && !lands && now.at[1] - BALL > 0.05) say('thrown up');
      if (now.rail !== id || [now, last, first].some(({ over }) => Math.abs(over) < 1e-6)) continue;
      flown++;
      if (Math.abs(up + WEIGHT * film) > 0.05) say('not by its weight');
    }
    expect(wrong).toEqual([]);
    expect(places.length).toBeGreaterThan(100);
    // Out of a hole, it goes up, and falls into what carries it. The monkeys throw it by their own path: jungle-book.toss.test.ts.
    if (!hole || id === 'toss') return;
    expect(flown).toBeGreaterThan(8);
    expect(landed).toBeGreaterThan(0);
  });
});

/** Every ramp and every hole that takes a ball from the floor, a little beside its middle. */
const TAKEN = worlds.flatMap(([name, { parts }]) => parts.filter(({ def }) => !def.floor && (def.mouth || def.kind === 'hole')).map(({ id }) => [name, id] as const));
it.each(TAKEN)('rolls to the middle of what takes it from the floor, and is not put there: %s, %s', (name, id) => {
  const round = createRound(compile(TABLES[name], 'classic'), 5, true);
  const { sim } = round;
  const { def, rail } = sim.world.byId[id];
  const stage = { round, view: solidView(round), scene: openScene() };
  let all = 0;
  for (const side of [-1, 1]) for (const speed of [9, 26]) {
    unlock(round, id);
    sim.balls.length = 0;
    for (let i = 0; i < 90; i++) stage.view.update(STEP);
    const [x, z] = rail ? [(def.mouth![0][0] + def.mouth![1][0]) / 2, (def.mouth![0][1] + def.mouth![1][1]) / 2] : def.at!;
    const [dx, dz] = rail ? [rail.dx, rail.dz] : [0, -1];
    const beside = side * (rail ? 0.38 : 0.8 * def.r!);
    const away = rail ? 0.9 : 0.6 * def.r! + (1.5 * speed) / 60; // one update before it is taken
    const ball = sim.add({ x: x - dz * beside - away * dx, z: z + dx * beside - away * dz, vx: dx * speed, vz: dz * speed });
    const asideOf = (at: readonly number[]) => (at[2] - z) * dx - (at[0] - x) * dz;
    play(stage);
    let [was] = steelAt(stage.scene);
    let taken = 0;
    for (let n = 0; n < 60 && ball.live && taken < 14; n++) {
      play(stage);
      const [at] = steelAt(stage.scene);
      const aside = asideOf(at);
      if (ball.s > 0 || ball.hole) {
        taken++;
        const gone = Math.hypot(at[0] - was[0], at[2] - was[2]);
        // On a ramp never more aside than ahead, unless it is so slow that its way aside is that of a slow ball too. A hole takes it in some updates.
        expect(Math.abs(aside - asideOf(was)), `update ${taken}, ${aside.toFixed(2)} beside`).toBeLessThan(rail ? Math.max(0.04, 0.72 * gone) : 0.16);
      }
      was = at;
    }
    all += taken;
    if (!rail && taken > 9) expect(Math.abs(asideOf(was))).toBeLessThan(0.01);
  }
  expect(all).toBeGreaterThan(20);
});

it('takes a ball out of a hole, from rest, on every ride that ends on the floor, and from a rail on the others', () => {
  // The view reads it so: a ball out of a hole does not roll when its ride starts.
  for (const [name, { rails, holes }] of worlds) for (const { ride, out, part: { id } } of rails) {
    if (ride) expect(holes.some(({ part: { def } }) => def.to === id), `${name} ${id}`).toBe(out > 0);
  }
});
