import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { createState, placeHero } from '../../platform';
import { explore } from '../../platform/robot';
import { PACES, type Pace } from './arms';
import { readPlace } from './place';
import { createRobot, GOOD, type Hand, SLOW } from './robot';
import { blow, stepWorld, WAVE } from './rules';
import { SCREENS, spots } from './screens';
import { createWorld, KEEPER, type News, type World } from './world';

/** Plays one screen until it is lit, or for so many seconds. */
function play(index: number, pace: Pace, hand: Hand, seed: number, night = 0, seconds = 240) {
  const world = createWorld(index, pace, night, 3, 0, seed);
  const robot = createRobot(hand);
  const random = createRandom(seed);
  const news: News[] = [];
  while (world.done < 0 && world.lives > 0 && world.clock < seconds) {
    stepWorld(world, robot.ask(world), random);
    news.push(...world.news);
  }
  return { world, news, robot };
}
const lines = (runs: ReturnType<typeof play>[]) => runs.map(({ world, robot }) => `${world.done >= 0 ? 'lit' : world.lives > 0 ? 'late' : 'lost'} ${Math.round(world.clock)}s, ${world.lives} lives, ${world.lit.filter(Boolean).length} lamps${world.done >= 0 ? '' : `, at ${world.keeper.x.toFixed(1)} ${world.keeper.y.toFixed(1)} ${JSON.stringify(robot.task)}`}`);

describe.each(SCREENS.map((screen, index) => ({ screen, index, id: screen.id })))('screen $id', ({ screen, index }) => {
  it('has every lamp and every flask within reach, without any arm', () => {
    const { level } = readPlace(screen);
    const { reached } = explore(level, { feel: KEEPER, most: 6000 });
    const out = level.marks.flatMap(({ name, x, y }, i) => (name === 'exit' || reached[i] ? [] : [`${name} at ${x}, ${20 - y}`]));
    // Behind the tower, the way of the stair belongs to the rules of the game.
    if (!screen.round) expect(out).toEqual([]);
  }, 60_000);

  it.each(Object.keys(PACES) as Pace[])('is finished by a good hand at the pace %s', (pace) => {
    const runs = [1, 2, 3, 4, 5].map((seed) => play(index, pace, GOOD, seed));
    console.log(screen.id, pace, lines(runs).join(' | '));
    expect(runs.filter(({ world }) => world.done >= 0).length).toBeGreaterThanOrEqual(4);
  });
});

/** After a fall, from wherever one lands. */
describe('a way back to every lamp', () => {
  it.each([0, 2, 3])('is there from each ledge of the screen %i', (index) => {
    const { level, ledges, lamps } = readPlace(SCREENS[index]);
    const pieces = level.marks.flatMap(({ name, x, y }, i) => (lamps.some(({ column, row }) => x === column + 0.5 && y === 19 - row) && name === 'piece' ? [i] : []));
    expect(pieces).toHaveLength(lamps.length);
    const lost = ledges.flatMap(({ row, left, right }) => {
      // The robot finds one most of the time, much faster than a search.
      const world = createWorld(index, 'brise');
      placeHero(world.state, (left + right) / 2, 20 - row);
      world.keeper.y = row;
      const robot = createRobot(GOOD);
      robot.lose();
      const random = createRandom(1);
      while (world.done < 0 && world.clock < 90 && world.lives === 3) { world.arms.left = 9; world.blowing = -9; world.state.things.length = 0; stepWorld(world, robot.ask(world), random); }
      if (world.done >= 0) return [];
      const from = createState(level, KEEPER);
      placeHero(from, (left + right) / 2, 20 - row);
      const { reached } = explore(level, { feel: KEEPER, from, most: 5000 });
      return pieces.every((i) => reached[i]) ? [] : [`${left}-${right} on row ${row}`];
    });
    expect(lost).toEqual([]);
  }, 60_000);
  it('is there on the round stair by walking alone: right to the top, left to the foot', () => {
    const { ledges } = readPlace(SCREENS[1]);
    for (const { row, left, right, from, to } of ledges) for (const [x, goal] of [[1, 4], [-1, 19]]) {
      const world = createWorld(1, 'brise');
      placeHero(world.state, (left + right) / 2, 20 - (from + to) / 2);
      let best = x > 0 ? 20 : 0;
      for (let i = 0; i < 60 * 60 && best !== goal; i++) {
        world.arms.left = 9; world.swell = -9;
        stepWorld(world, { x }, () => 0.5);
        if (world.state.hero.ground) best = x > 0 ? Math.min(best, world.keeper.y) : Math.max(best, world.keeper.y);
      }
      expect(best, `from ${left}-${right} on row ${row}, to ${goal}`).toBeCloseTo(goal, 1);
    }
  });
});

it('the first screen is finished by a slow and clumsy hand at the slowest pace', () => {
  const runs = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => play(0, 'brise', SLOW, seed));
  console.log('slow', lines(runs).join(' | '));
  expect(runs.filter(({ world }) => world.done >= 0)).toHaveLength(8);
});

describe('the flame', () => {
  const random = createRandom(1);
  const quiet = (world: World, seconds: number) => { for (let i = 0; i < seconds * 60; i++) { world.arms.left = 9; world.swell = -9; world.blowing = -9; stepWorld(world, { x: 0 }, random); } };
  it('takes the first blow, and a life goes at the second one', () => {
    const world = createWorld(1, 'brise');
    blow(world);
    expect([world.keeper.flame, world.lives]).toEqual([false, 3]);
    blow(world);
    expect(world.lives).toBe(3);
    world.state.hero.x = 9;
    world.keeper.safe = 0;
    blow(world);
    expect([world.keeper.flame, world.lives]).toEqual([true, 2]);
  });
  it('comes back at a lamp that burns', () => {
    const world = createWorld(1, 'brise');
    world.keeper.flame = false;
    quiet(world, 0.2);
    expect(world.keeper.flame).toBe(false);
    const { first } = readPlace(SCREENS[1]);
    world.state.hero.x = first.column + 0.5;
    quiet(world, 0.2);
    expect(world.keeper.flame).toBe(true);
  });
  it('comes back by itself, sooner at a slower pace', () => {
    const dark = (['brise', 'grand-vent', 'tempete'] as const).map((pace) => {
      const world = createWorld(1, pace);
      world.state.hero.x = 9;
      world.keeper.flame = false;
      let seconds = 0;
      while (!world.keeper.flame && seconds < 30) { quiet(world, 0.5); seconds += 0.5; }
      return seconds;
    });
    dark.forEach((seconds, i) => expect(Math.abs(seconds - [5, 9, 14][i])).toBeLessThanOrEqual(0.5));
  });
  it('costs nothing before it is known, on the first screen', () => {
    const world = createWorld(0, 'brise');
    blow(world);
    world.keeper.safe = 0;
    blow(world);
    expect(world.lives).toBe(3);
  });
});

it('the wave carries up, and takes the flame', () => {
  const world = createWorld(0, 'brise', 1);
  Object.assign(world.state.hero, { x: 15, y: 1.5 });
  world.swell = WAVE[0];
  let high = 20;
  const random = createRandom(1);
  for (let i = 0; i < 60 * 3.5; i++) {
    world.arms.left = 9;
    // Up there, a step aside on to the ledge.
    stepWorld(world, { x: high < 11 && world.keeper.x > 13 ? -0.6 : 0 }, random);
    high = Math.min(high, world.keeper.y);
  }
  expect(high).toBeLessThan(11);
  expect([world.keeper.flame, world.lives, world.keeper.y]).toEqual([false, 3, 11]);
});

it('plays the same round twice from the same seed', () => {
  const [a, b] = [1, 2].map(() => play(0, 'tempete', GOOD, 7));
  expect(b.world.score).toBe(a.world.score);
  expect(b.news).toEqual(a.news);
});

it('has four screens with one mirror for each leg of the beam in the last one', () => {
  expect(SCREENS.map(({ id }) => id)).toEqual(['scaffold', 'stair', 'crane', 'lantern']);
  expect(spots(SCREENS[3], 'M')).toHaveLength(4);
});
