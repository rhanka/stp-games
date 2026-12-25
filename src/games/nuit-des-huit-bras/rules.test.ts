import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { createState, placeHero, thingAt } from '../../platform';
import { explore } from '../../platform/robot';
import { PACES, type Pace } from './arms';
import { readPlace } from './place';
import { createRobot, GOOD, type Hand, SLOW } from './robot';
import { blow, stepWorld, WAVE } from './rules';
import { ROWS, SCREENS, spots } from './screens';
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
    // The keeper walks slowly: with the places of the engine alone, a short step does not leave its own and the search stops.
    const { reached, cut } = explore(level, { feel: KEEPER, most: 6000, key: ({ hero }) => `${Math.round(hero.x * 2)},${Math.round(hero.y * 2)}` });
    expect(cut).toBe(false);
    const out = level.marks.flatMap(({ name, x, y }, i) => (name === 'exit' || reached[i] ? [] : [`${name} at ${x}, ${20 - y}`]));
    // Behind the tower, the way of the stair belongs to the rules of the game.
    if (!screen.round) expect(out).toEqual([]);
  }, 60_000);

  it.each(Object.keys(PACES) as Pace[])('is finished by a good hand at the pace %s', (pace) => {
    const runs = [1, 2, 3, 4, 5].map((seed) => play(index, pace, GOOD, seed));
    console.log(screen.id, pace, lines(runs).join(' | '));
    expect(runs.filter(({ world }) => world.done >= 0).length).toBe(runs.length);
  });
});

/** One mistake never costs the flame and a life: thrown by an arm from anywhere, then into the sea. */
describe('a blow, then the sea', () => {
  it.each([0, 1, 2, 3])('costs the flame alone on the screen %i', (index) => {
    const { ledges } = readPlace(SCREENS[index]);
    let wet = 0;
    for (const { left, right, from, to } of ledges) for (const share of [0.04, 0.3, 0.7, 0.96]) for (const side of [-1, 1]) for (const x of [-1, 0, 1]) {
      const world = createWorld(index, 'tempete');
      Object.assign(world, { taught: true });
      placeHero(world.state, left + (right - left) * share, 20 - (from + (to - from) * share));
      world.keeper.flame = true;
      const quiet = () => { world.arms.left = 9; world.swell = -9; world.blowing = -9; };
      quiet();
      stepWorld(world, { x: 0 }, () => 0.5);
      blow(world, side);
      let down = false;
      // Until its feet are down again: what comes later is another mistake.
      for (let i = 0; i < 240 && !down; i++) {
        quiet();
        stepWorld(world, { x }, () => 0.5);
        if (world.news.includes('splash')) { wet++; down = true; }
        down ||= i > 20 && world.state.hero.ground;
      }
      expect(world.lives, `from ${left}-${right}, ${share}, thrown to ${side}, held to ${x}`).toBe(3);
    }
    console.log('thrown into the sea', index, wet);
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
  it.each([0, 1, 2, 3])('is found from each ledge of the screen %i while the arms move, to every lamp over it, at each pace', (index) => {
    const { ledges, lamps } = readPlace(SCREENS[index]);
    const lost = (Object.keys(PACES) as Pace[]).flatMap((pace) => ledges.flatMap(({ row, left, right, from, to }) => lamps.flatMap((lamp, next) => {
      if (lamp.row + 1 > Math.max(from, to) + 0.1) return [];
      const tries = [1, 2, 3].map((seed) => {
        const world = createWorld(index, pace, 0, 3, 0, seed);
        placeHero(world.state, (left + right) / 2, 20 - (from + to) / 2);
        Object.assign(world, { taught: true });
        Object.assign(world.keeper, { x: (left + right) / 2, y: (from + to) / 2, flame: true });
        for (let i = 0; i < next; i++) world.lit[i] = true;
        const robot = createRobot(GOOD);
        robot.lose();
        const random = createRandom(seed);
        // A life lost on the way does not count here.
        while (!world.lit[next] && world.clock < 60) { world.lives = 3; stepWorld(world, robot.ask(world), random); }
        return world.lit[next];
      });
      return tries.every(Boolean) ? [] : [`${pace}: ${left}-${right} on row ${row} to lamp ${next}, ${tries.map(Number).join('')}`];
    })));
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
    Object.assign(world.keeper, { safe: 0, hurled: false });
    blow(world);
    expect([world.keeper.flame, world.lives]).toEqual([true, 2]);
  });
  it('takes one life at the most in one step: the sea, an arm and two floats at once', () => {
    for (const lives of [1, 2, 3]) for (const flame of [false, true]) {
      const world = createWorld(0, 'tempete', 0, lives);
      const { state, keeper, place } = world;
      [world.taught, keeper.flame] = [true, flame];
      placeHero(state, 6.5, -1);
      const sweep = world.arms.states.find(({ arm }) => arm.kind === 'sweep')!;
      Object.assign(sweep, { phase: 'act', lasts: 1.5, time: 0.75 });
      // Two floats on the keeper, where the sea leaves him and where it takes him.
      for (const [x, y] of [[6.5, -1], [6.5, -1], [place.first.column + 0.5, ROWS - place.first.row - 1]]) state.things.push(thingAt(place.level, 'float', x, y, 1));
      stepWorld(world, { x: 0 }, () => 0.5);
      expect(world.news).toContain('splash');
      expect(world.lives, `${lives} lives, flame ${flame}`).toBe(lives - 1);
      expect(world.news.filter((one) => one === 'life')).toHaveLength(1);
      // Nor do several blows, without the sea.
      const other = createWorld(0, 'tempete', 0, lives);
      other.taught = true;
      other.keeper.flame = false;
      for (let i = 0; i < 3; i++) blow(other, 1);
      expect(other.lives).toBe(lives - 1);
    }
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
