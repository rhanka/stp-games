/** What carries a ball takes it and lets it go as a thing with a weight: on every table, the ball as it is drawn at each update, from the hole or the rail before the ride to the place after it. */
import { describe, expect, it } from 'vitest';
import { STEP } from '../../../core/testing';
import { BALL, type Ball, compile, type Rail } from '../physics';
import { createRound } from '../rules';
import { TABLE_NAMES, TABLES } from '../tables';
import { PARTS, solidView } from './parts';
import { openScene, steelAt } from './space';

const worlds = TABLE_NAMES.filter((name) => PARTS[TABLES[name].id]).map((name) => [name, compile(TABLES[name], 'classic')] as const);
const RIDES = worlds.flatMap(([name, { rails }]) => rails.filter(({ ride }) => ride).map(({ part: { id } }) => [name, id] as const));

/** From one update to the next, in units a second of the film. */
const LEAP = 3.4;
/** The weight of a ball in the air, in units and seconds of the film. */
const WEIGHT = 24;

/** Plays a ball through a ride, from what leads to it. Calls `seen` after each update with the place where the ball is drawn. */
function carry(name: (typeof RIDES)[number][0], id: string, seen: (place: readonly number[], ball: Ball) => void) {
  const round = createRound(compile(TABLES[name], 'classic'), 5, true);
  const { sim } = round;
  const view = solidView(round);
  const scene = openScene();
  const { parts, rails, holes, level: { pace } } = sim.world;
  const hole = holes.find(({ part: { def } }) => def.to === id);
  const way = rails.find(({ to }) => to === id) as Rail;
  for (const { id: door, def } of parts) if (hole && def.opens === hole.part.id) {
    sim.set(door, false);
    sim.set(hole.part.id, true);
  }
  sim.balls.length = 0;
  for (let i = 0; i < 90; i++) view.update(STEP);
  const i = hole ? 0 : way.s.findIndex((s) => s > way.len - 0.6);
  const ball = sim.add(hole ? { x: hole.x, z: hole.z + 0.2, vz: -3 } : { rail: way, i, s: way.s[i], v: 8, x: way.pts[i][0], y: way.pts[i][1], z: way.pts[i][2] });
  let after = 0;
  let ridden = false;
  while (ball.live && after < 30) {
    view.before();
    sim.step();
    view.see();
    view.update(STEP);
    view.between(STEP);
    scene.reset();
    view.render(scene, null);
    seen(steelAt(scene)[0], ball);
    ridden ||= ball.rail?.part.id === id;
    if (ridden && ball.rail?.part.id !== id) after++;
  }
  expect(ridden).toBe(true);
  return { film: pace * STEP, hole };
}

describe.each(RIDES)('%s, %s', (name, id) => {
  it('takes its ball and lets it go as a thing with a weight: nothing stops it, turns it or pulls it down at once, and only what is under it stops its fall', () => {
    /** `over`: how far the ball is drawn above the place that the rules give it. */
    const places: { at: readonly number[]; rail: string; over: number; sunk: boolean }[] = [];
    const { film, hole } = carry(name, id, (at, { rail, y, r, hole }) => places.push({ at, rail: rail?.part.id ?? 'floor', over: at[1] - r - y, sunk: !!hole }));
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

it('takes a ball out of a hole, from rest, on every ride that ends on the floor, and from a rail on the others', () => {
  // The view reads it so: a ball out of a hole does not roll when its ride starts.
  for (const [name, { rails, holes }] of worlds) for (const { ride, out, part: { id } } of rails) {
    if (ride) expect(holes.some(({ part: { def } }) => def.to === id), `${name} ${id}`).toBe(out > 0);
  }
});
