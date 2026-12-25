import { afterEach, describe, expect, it } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { createRandom } from '../../core/random';
import { advance, createRecordingRenderer, createTestContext, frenchFaults } from '../../core/testing';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import type { Input } from '../../platform';
import type { Pace } from './arms';
import { LATER } from './beam';
import module from './index';
import './later';
import { createRobot, GOOD, type Hand, SLOW } from './robot';
import { comeBack, stepWorld } from './rules';
import { read, write } from './save';
import { CHASE, en, fr, HIGHEST, lidOf, RISE, seenLevel, startTide, STOREY, stepTide } from './tide';
import { createWorld, SEA, type World } from './world';

const PACES = Object.keys(RISE) as Pace[];
const { meta } = module;
const begin = (pace: Pace, seed: number, lit = 0) => {
  const world = createWorld(1, pace, 1, 3, 0, seed);
  for (let i = 0; i < lit; i++) world.lit[i] = true;
  if (lit > 0) comeBack(world);
  startTide(world);
  return world;
};
/** One step of all; true when the water has taken something. */
const step = (world: World, asked: Input, random: () => number) => {
  const { lives } = world;
  stepWorld(world, asked, random);
  const words = stepTide(world);
  return { words, drowned: world.news.includes('splash') && world.lives < lives };
};
/** A hand that stops twice before each lamp, on its feet, so many seconds: where it is, and half way up. */
function resting(world: World, hand: Hand, seconds: number) {
  const robot = createRobot(hand);
  let [goal, stops, left, middle] = [-1, 0, 0, 0];
  return (): Input => {
    const next = world.lit.indexOf(false);
    const { y, stance } = world.keeper;
    if (next !== goal && next >= 0) [goal, stops, middle] = [next, 0, (y + world.place.lamps[next].row + 1) / 2];
    if (left > 0) { left--; return { x: 0 }; }
    if (stance === 'ground' && (stops === 0 || (stops === 1 && y <= middle))) { stops++; left = seconds * 60; }
    return robot.ask(world);
  };
}

describe('the sea that rises', () => {
  it.each(PACES)('takes one life from who stands still, like a fall, then goes down and leaves time, at the pace %s', (pace) => {
    const world = begin(pace, 1);
    const lost: number[] = [];
    let last = world.tide!.level;
    while (world.lives > 0 && world.clock < 200) {
      world.arms.left = 9;
      const { drowned } = step(world, { x: 0 }, () => 0.5);
      const { level } = world.tide!;
      expect(level).toBeGreaterThanOrEqual(lidOf(world) - 1e-9);
      expect(Math.abs(level - last), 'it is seen to move').toBeLessThanOrEqual(3 / 60 + 1e-9);
      last = level;
      if (drowned) lost.push(world.clock);
    }
    console.log('still', pace, lost.map((at) => at.toFixed(1)).join(' '));
    expect(lost).toHaveLength(3);
    // After a fall there is as much time as before.
    expect(lost[1] - lost[0]).toBeGreaterThanOrEqual(lost[0]);
    expect(CHASE.from).toBeGreaterThanOrEqual(STOREY);
  });

  it.each([['brise', 0], ['grand-vent', 0], ['tempete', 1]] as const)('takes from a slow hand that stops twice for 3 s before each lamp, at the pace %s, %i life a round at the most', (pace, most) => {
    for (const arms of [false, true]) {
      const runs = Array.from({ length: 40 }, (_, seed) => {
        const world = begin(pace, seed);
        const [ask, random] = [resting(world, SLOW, 3), createRandom(seed)];
        let [drowned, near] = [0, 99];
        while (world.done < 0 && world.lives > 0 && world.clock < 240) {
          if (!arms) world.arms.left = 9;
          drowned += Number(step(world, ask(), random).drowned);
          if (world.keeper.stance === 'ground' && !world.tide!.down) near = Math.min(near, world.tide!.level - world.keeper.y);
        }
        return { drowned, near, clock: world.clock, done: world.done >= 0, high: 0 };
      });
      console.log('slow, ' + pace + ', arms', arms, 'drowned', runs.map(({ drowned }) => drowned).join(''), 'nearest', Math.min(...runs.map(({ near }) => near)).toFixed(2), 'seconds', Math.max(...runs.map(({ clock }) => clock)).toFixed(0));
      expect(runs.filter(({ done }) => done).length).toBeGreaterThanOrEqual(pace === 'tempete' ? 36 : 40);
      expect(runs.reduce((sum, { drowned }) => sum + drowned, 0)).toBeLessThanOrEqual(most * 40 * 1.1);
    }
  }, 60_000);

  it.each(PACES)('always leaves the next lamp dry, and time to reach it from the last one, at the pace %s', (pace) => {
    for (let lit = 0; lit < 4; lit++) {
      const still = begin(pace, 1, lit);
      const foot = still.place.lamps[lit].row + 1;
      for (let i = 0; i < 60 * 90; i++) { still.lives = 3; still.arms.left = 9; step(still, { x: 0 }, () => 0.5); expect(still.tide!.level).toBeGreaterThan(foot + 1); }
      // From where one comes back, however long the water had been there.
      const world = begin(pace, 1, lit);
      const robot = createRobot(SLOW);
      let [drowned, spare] = [false, 99];
      while (!world.lit[lit] && world.clock < 60) {
        world.arms.left = 9;
        drowned ||= step(world, robot.ask(world), () => 0.5).drowned;
        if (!world.tide!.down) spare = Math.min(spare, world.tide!.level - world.keeper.y);
      }
      console.log('from the last lamp', pace, lit, `${world.clock.toFixed(1)} s, spare ${spare.toFixed(1)} rows`);
      expect([world.lit[lit], drowned]).toEqual([true, false]);
    }
  });

  it.each(PACES)('can be climbed by a good hand, with the arms, at the pace %s', (pace) => {
    const runs = Array.from({ length: 40 }, (_, seed) => {
      const world = begin(pace, seed);
      const [robot, random] = [createRobot(GOOD), createRandom(seed)];
      let [drowned, high] = [0, SEA];
      while (world.done < 0 && world.lives > 0 && world.clock < 240) { drowned += Number(step(world, robot.ask(world), random).drowned); high = Math.min(high, world.tide!.level); }
      return { drowned, high, clock: world.clock, done: world.done >= 0 };
    });
    console.log('good', pace, 'done', runs.filter(({ done }) => done).length, 'drowned', runs.map(({ drowned }) => drowned).join(''), 'highest', runs.map(({ high }) => high.toFixed(0)).join(' '), 'seconds', Math.max(...runs.map(({ clock }) => clock)).toFixed(0));
    expect(runs.filter(({ done }) => done).length).toBeGreaterThanOrEqual(36);
    // Even a quick hand sees it: over the foot of the stair, in every round.
    expect(Math.max(...runs.map(({ high }) => high))).toBeLessThan(18);
  }, 60_000);

  it('goes down by a storey for each lamp, to its bed for the last one, and says it', () => {
    const world = begin('brise', 1, 1);
    world.tide!.level = 14;
    world.keeper.flame = true;
    const { column, row } = world.place.lamps[1];
    Object.assign(world.state.hero, { x: column + 0.5, y: 20 - row - 1 });
    world.arms.left = 9;
    const said = step(world, { x: 0 }, () => 0.5).words;
    expect(said).toBe(fr.down(2));
    for (let i = 0; i < 60 * (STOREY / 3) - 2; i++) step(world, { x: 0 }, () => 0.5);
    expect(world.tide!.level).toBeCloseTo(14 + STOREY, 1);
    world.lit.fill(true, 0, 3);
    const top = world.place.lamps[3];
    Object.assign(world.state.hero, { x: top.column + 0.5, y: 20 - top.row - 1 });
    for (let i = 0; i < 60 * 4; i++) step(world, { x: 0 }, () => 0.5);
    expect([world.done > 0, world.tide!.level]).toEqual([true, SEA]);
  });

  it('costs nothing more after a blow: who is thrown into it comes back for nothing', () => {
    const world = begin('tempete', 1);
    Object.assign(world.keeper, { hurled: true, safe: 1.5 });
    world.tide!.level = 18;
    Object.assign(world.state.hero, { ground: false, mode: 'free' });
    expect(step(world, { x: 0 }, () => 0.5).drowned).toBe(false);
    expect([world.lives, world.tide!.down > 18]).toEqual([3, true]);
  });

  it('goes by steps with reduced motion, and never seems lower than it is', () => {
    const tide = { level: 17.3, down: 0, told: false };
    expect([seenLevel(tide, true, 3), seenLevel({ ...tide, level: 17 }, true, 3), seenLevel(tide, false, 0)]).toEqual([17, 17, 17.3]);
  });

  it('has its words in good French, in both languages', () => {
    for (const words of [fr.begin, fr.near, fr.down(3), fr.down(1)]) expect(frenchFaults(words)).toEqual([]);
    for (const words of [fr, en]) for (const one of [words.begin, words.near, words.down(3), words.down(1)]) expect(one.length).toBeLessThanOrEqual(52);
  });
});

describe('the stair of the second night', () => {
  const { tide } = LATER;
  afterEach(() => { LATER.tide = tide; });
  const marked = (game: GameInstance) => game.saves!.value.split('.')[5].startsWith('0');
  const calm = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };
  const start = (prepared: string, later?: () => Promise<unknown>, vue = '3d') => module.create({ ...createTestContext({ seed: 4, meta, options: { vue }, prepared }), ...(later && { later }) });
  /** What the page is given to draw. */
  const worldOf = (game: GameInstance) => { let seen!: World; const own = LATER.flat; LATER.flat = (_, world) => { seen = world; }; game.view!.show('2d'); game.render(createRecordingRenderer(meta.view)); LATER.flat = own; game.view!.show('3d'); return seen; };

  it('has the sea that rises, but not when it was begun without it', () => {
    for (const [text, rises] of [['1.1.3.500.0.0.0000.111', true], ['1.1.3.500.0.012.1000.111', true], ['1.1.3.500.0.12.1000.111', false], ['1.0.3.500.0.0.0000.111', false], ['1.2.3.500.0.0.0000.111', false]] as const) {
      const game = start(text);
      expect(!!worldOf(game).tide, text).toBe(rises);
      if (rises) expect(game.status!.value).toBe(fr.begin);
      advance(game, 6);
      expect(marked(game), text).toBe(rises);
      expect(read(game.saves!.value)).not.toBeNull();
    }
    // The mark means nothing elsewhere.
    for (const text of ['1.0.3.500.0.012.1000.111', '2.1.3.500.0.012.110.11']) expect(read(text)).toMatchObject({ clock: 12, tide: false });
  });

  it('is written so that version 0.2.100 goes on with it: the same numbers, and a 0 more', () => {
    // The whole of what that version accepts, before it looks at the numbers.
    const before = /^([0-3])\.([0-2])\.([1-3])\.(\d{1,6})\.(\d{1,2})\.(\d{1,5})\.([01]+)\.([01]+)$/;
    for (const clock of [0.2, 12.7, 9998, 123456]) {
      const world = begin('brise', 1, 1);
      Object.assign(world, { clock, score: 4200, lives: 2 });
      const [text, plain] = [write(world, 1), write({ ...world, tide: null }, 1)];
      const [now, then] = [text, plain].map((one) => before.exec(one)!.slice(1).map(Number));
      if (clock < 9999) expect(now).toEqual(then);
      expect([read(text)!.tide, read(plain)!.tide]).toEqual([true, false]);
    }
    expect(write(Object.assign(begin('brise', 1, 1), { clock: 12.7, score: 4200, lives: 2 }), 1)).toBe('1.1.2.4200.1.012.1000.111');
  });

  it('waits for the file when it was kept with its sea, and is the known one when the file does not come', async () => {
    for (const text of ['1.1.3.500.0.0.0000.111', '1.1.3.500.0.012.1000.111']) for (const way of ['comes', 'fails', 'is long'] as const) {
      LATER.tide = undefined;
      const { afar } = LATER;
      LATER.afar = undefined;
      let answer!: () => void;
      const game = start(text, () => new Promise((done, no) => { answer = () => (way === 'fails' ? no(new Error('offline')) : done(null)); }));
      advance(game, 1);
      expect(worldOf(game).clock, 'it waits').toBe(read(text)!.clock);
      if (way === 'is long') advance(game, 4);
      Object.assign(LATER, { afar, tide });
      if (way === 'fails') LATER.tide = undefined;
      answer();
      await calm();
      advance(game, 6);
      expect([!!worldOf(game).tide, worldOf(game).clock > 5, marked(game)], `${text}, ${way}`).toEqual([way === 'comes', true, way === 'comes']);
    }
  });

  it.each([false, true])('is drawn within the budget in both views, reduced motion: %s', (reducedMotion) => {
    for (const shape of [{ ...meta.view, wide: false }, { width: 604, height: 340, wide: true }]) {
      const game = start('1.1.3.500.0.012.1000.111');
      game.fit!({ ...shape, over: { left: 0, right: 0 } });
      advance(game, 7);
      const r3 = createRecordingRenderer3D({ ...shape, reducedMotion }).record(game);
      const { triangles, drawCalls } = r3.stats();
      console.log('tide', shape.width, { triangles, drawCalls }, worldOf(game).tide);
      expect(triangles).toBeLessThan(60_000);
      expect(drawCalls).toBeLessThanOrEqual(40);
    }
    expect(HIGHEST).toBeGreaterThan(9);
  });
});
