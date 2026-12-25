import { expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { createHands } from './controls';
import { createRobot, GOOD } from './robot';
import { stepWorld } from './rules';
import { createWorld, type World } from './world';

type Way = readonly (readonly [number, number, number])[];
const FIRST: Way = [[-1, 0, 1.4], [1, 0, 0.95], [1, -1, 1.35], [0, -1, 2.4], [-1, 0, 1.3]];
const HANDS: Record<string, readonly [Way, Way]> = { online: [FIRST, [[1, 0, 4]]], sea: [FIRST, [[1, 0, 3], [-1, 1, 4.5], [1, 0, 1.5]]] };
const sides = (x: number, y: number) => ([['right', x > 0], ['left', x < 0], ['up', y < 0], ['down', y > 0]] as const).filter(([, on]) => on).map(([action]) => action);
const PACES = ['brise', 'grand-vent', 'tempete'] as const;
const sum = (list: readonly boolean[]) => list.filter(Boolean).length;

it('counts the rounds of the hand of the browser that go nowhere', () => {
  for (const [name, [without, withFlame]] of Object.entries(HANDS)) for (const pace of PACES) for (const touch of [true]) for (const same of [false, true]) {
    let [rounds, ended, still, longest, freed] = [0, 0, 0, 0, 0];
    const by: Record<string, number> = {};
    const places: Record<string, number> = {}, ways: Record<string, number> = {}, kept: string[] = [];
    for (const late of [0, 0.15, 0.3, 0.6, 0.9, 1.3, 2]) for (let seed = 1; seed <= 100; seed++) {
      rounds++;
      const world: World = createWorld(0, pace, 0, 3, 0, seed), chance = createRandom(seed), own = createRandom(seed + 1000), once = own(), delay = same ? () => once : own, hands = createHands();
      let [steps, since, stuck] = [0, 0, false];
      let was = '';
      const step = (input: any) => {
        stepWorld(world, input, chance); steps++;
        const now = `${world.lives} ${world.keeper.flame} ${sum(world.lit)} ${world.index}`;
        if (now !== was) [was, since] = [now, steps];
        longest = Math.max(longest, (steps - since) / 60);
      };
      const quiet = (seconds: number) => { for (let i = 0; i < seconds * 60 && world.lives > 0; i++) step(hands.ask(world)); };
      quiet(0.1 + (seed % 50) / 12.5);
      while (world.lives > 0 && steps < 300 * 60 && !stuck) {
        const way = world.taught && world.keeper.flame ? withFlame : without;
        if (touch) hands.input({ type: 'pointer', phase: 'down', x: 90, y: 525, finger: 0 }, 360);
        for (const [x, y, long] of way) {
          if (touch) hands.input({ type: 'pointer', phase: 'move', x: 90 + 36 * x, y: 525 + 36 * y, finger: 0 }, 360);
          else for (const action of sides(x, y)) hands.input({ type: 'action', action, phase: 'down' }, 360);
          quiet(long + delay() * late);
          if (!touch) for (const action of sides(x, y)) hands.input({ type: 'action', action, phase: 'up' }, 360);
        }
        if (touch) hands.input({ type: 'pointer', phase: 'up', x: 90, y: 525, finger: 0 }, 360);
        quiet(0.2 + delay() * late);
        stuck = steps - since > 60 * 60;
      }
      if (world.lives <= 0) { ended++; if (world.lives < 0) by.twoInOneStep = (by.twoInOneStep ?? 0) + 1; continue; }
      still++; by[late] = (by[late] ?? 0) + 1;
      const { keeper, state: { hero } } = world;
      const place = `x ${hero.x.toFixed(1)} storey ${keeper.y.toFixed(1)} ${hero.mode} flame ${keeper.flame} lamps ${sum(world.lit)} screen ${world.index}`;
      places[place] = (places[place] ?? 0) + 1;
      if (kept.length < 3) kept.push(`late ${late} seed ${seed}`);
      // Can somebody who looks go on from there? A good hand takes the round as it is.
      const before = [world.lives, sum(world.lit), world.keeper.flame, world.index].join();
      const robot = createRobot(GOOD); robot.lose();
      // The second lamp was lit before the first one: the robot only goes up. Somebody who sees the dark lamp goes down by the ladder, then to the left.
      const person = () => {
        const { x, ground, mode } = world.state.hero; const y = world.keeper.y;
        const go = (at: number) => (Math.abs(at - x) < 0.15 ? 0 : Math.sign(at - x));
        const ladder = (at: number) => (mode === 'ladder' || (Math.abs(x - at) < 0.25 && ground) ? { x: 0, down: true } : { x: go(at) });
        if (y < 10.95) return ladder(13.5);
        if (world.keeper.flame) return { x: go(8.5) };
        return y < 14.95 ? ladder(10.5) : { x: go(7.5) };
      };
      const high = world.keeper.y < 11.5, down = high && (!world.keeper.flame || (world.lit[1] && !world.lit[0]));
      const bare = !world.keeper.flame;
      const before = [world.lives, sum(world.lit), world.keeper.flame, world.index].join();
      const robot = createRobot(GOOD); robot.lose();
      // The second lamp was lit before the first one: the robot only goes up. Somebody who sees the dark lamp goes down by the ladder, then to the left.
      const person = () => { const { x, ground } = world.state.hero; const y = world.keeper.y; const to = (at: number) => (Math.abs(at - x) < 0.15 ? 0 : Math.sign(at - x)); return y < 10.8 ? (y > 7.2 || (Math.abs(x - 13.5) < 0.25 && ground) ? { x: 0, down: true } : { x: to(13.5) }) : { x: to(8.5) }; };
      const down = world.lit[1] && !world.lit[0] && world.keeper.flame;
      const lamps = sum(world.lit), index = world.index;
      let took = 0;
      for (; took < 60 * 60 && world.lives > 0 && sum(world.lit) === lamps && !(down && bare && world.keeper.flame) && world.index === index; took++) stepWorld(world, down ? person() : robot.ask(world), chance);
      const how = down && bare && world.keeper.flame ? 'flame again' : sum(world.lit) > lamps || world.index !== index ? 'next lamp' : world.lives <= 0 ? 'fell' : `nowhere from ${before}, task ${JSON.stringify(robot.task)} at ${world.state.hero.x.toFixed(1)} ${world.keeper.y.toFixed(1)}`;
      ways[how] = (ways[how] ?? 0) + 1; if (how === 'next lamp' || how === 'flame again') freed++;
    }
    console.log('STUCK', JSON.stringify({ hand: name, pace, same, by, rounds, ended, still, longest: Math.round(longest), freed, ways, kept, places: Object.fromEntries(Object.entries(places).sort((a, b) => b[1] - a[1]).slice(0, 6)) }));
  }
  expect(true).toBe(true);
}, 900_000);
