import { afterEach, describe, expect, it } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { createRandom } from '../../core/random';
import { advance, createRecordingRenderer, createTestContext, frenchFaults } from '../../core/testing';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { createState, type Input, placeHero } from '../../platform';
import { explore } from '../../platform/robot';
import type { Pace } from './arms';
import { LATER } from './beam';
import module from './index';
import './later';
import { createRobot, GOOD, type Hand, SLOW } from './robot';
import { comeBack, stepWorld } from './rules';
import { read, write } from './save';
import { CHASE, HIGHEST, lidOf, QUIET, RISE, seenLevel, startTide, STOREY, stepTide } from './tide';
import { fr as known } from './texts';
import { en, fr, words } from './words';
import { createWorld, KEEPER, SEA, type World } from './world';

/** The whole of what version 0.2.100 accepts of a kept round, before it looks at the numbers. */
const BEFORE = /^([0-3])\.([0-2])\.([1-3])\.(\d{1,6})\.(\d{1,2})\.(\d{1,5})\.([01]+)\.([01]+)$/;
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
      if (lit > 0) world.tide!.level = lidOf(world);
      const robot = createRobot(SLOW);
      let [drowned, spare] = [false, 99];
      while (!world.lit[lit] && world.lives > 0 && world.clock < 60) {
        world.arms.left = 9;
        drowned = step(world, robot.ask(world), () => 0.5).drowned || drowned;
        if (!world.tide!.down) spare = Math.min(spare, world.tide!.level - world.keeper.y);
      }
      console.log('from the last lamp', pace, lit, `${world.clock.toFixed(1)} s, spare ${spare.toFixed(1)} rows`);
      expect([world.lit[lit], drowned]).toEqual([true, false]);
    }
  });

  it('is told at the step of who climbs a ladder too', () => {
    for (const stance of ['ladder', 'air'] as const) {
      const world = begin('brise', 1, 1);
      const { x, top, bottom } = world.place.ladders.find(({ column }) => column === 1)!;
      placeHero(world.state, x, 20 - (top + bottom) / 2);
      if (stance === 'ladder') for (let i = 0; i < 4; i++) stepWorld(world, { x: 0, up: true }, () => 0.5);
      world.keeper.stance = stance;
      Object.assign(world.tide!, { level: world.keeper.y + 1.3, down: 0, quiet: 0 });
      if (stance === 'ladder') expect([world.state.hero.mode, world.state.hero.ground]).toEqual(['ladder', false]);
      expect(stepTide(world), stance).toBe(stance === 'ladder' ? words.near : '');
    }
  });

  it('says the life first, and its own word after it: a step that costs a life does not use it up', () => {
    const world = begin('brise', 1);
    comeBack(world);
    // The water at its bed, and who comes back on the lowest step.
    Object.assign(world.tide!, { level: SEA, down: 0, quiet: 0 });
    world.news.push('life');
    expect([stepTide(world), world.tide!.told]).toEqual(['', false]);
    world.news.length = 0;
    expect([stepTide(world), world.tide!.told]).toEqual([words.near, true]);
  });

  /** An arm takes a life from who stands dry, without a flame, while the water is at this level. Returns the lives that are left four seconds later. */
  const struck = (lit: number, level: (world: World) => number) => {
    const world = begin('tempete', 1, lit);
    world.tide!.level = level(world);
    const back = world.place.lamps[lit - 1].row + 1;
    const { left, right, from } = world.place.ledges.find((one) => one.from === one.to && one.from < world.tide!.level - 1)!;
    const state = world.arms.states[0];
    Object.assign(state, { arm: { kind: 'sweep', from: 'left', row: from, columns: [left, right - 1], lamp: 3 }, phase: 'act', time: 0.7, lasts: 1.5 });
    placeHero(world.state, (left + right) / 2 + 0.3, 20 - from);
    Object.assign(world.keeper, { flame: false, safe: 0, hurled: false });
    let [steps, said] = [0, ''];
    while (world.lives === 3 && steps++ < 40) { world.arms.left = 9; said = step(world, { x: 0 }, () => 0.5).words; }
    expect(world.news.includes('life'), 'the arm has taken it').toBe(true);
    expect(20 - world.state.hero.y, 'back at the lamp').toBeCloseTo(back, 1);
    expect(said, 'the lives are told, not the sea').toBe('');
    for (let i = 0; i < 60 * 4; i++) { world.arms.left = 9; step(world, { x: 0 }, () => 0.5); }
    return world.lives;
  };
  it.each([1, 2, 3])('one mistake costs one life with the water as high as it comes, %i lit: the edge of the last lamp stays dry', (lit) => {
    const world = begin('tempete', 1, lit);
    expect(lidOf(world)).toBeGreaterThan(world.place.lamps[lit - 1].row + 1);
    expect(struck(lit, lidOf)).toBe(2);
  });
  it.each([1, 2])('nor two in one step, were that edge under the water, %i lit', (lit) => {
    expect(struck(lit, ({ place }) => place.lamps[lit - 1].row + 1 - 1.5)).toBe(2);
  });

  it.each([0, 1, 2, 3])('leaves a way to the next lamp from every dry edge while it is as high as it comes, %i lit', (lit) => {
    const world = begin('tempete', 1, lit);
    const lid = lidOf(world);
    const dry = world.place.ledges.filter(({ from, to }) => (from + to) / 2 <= lid);
    expect(dry.length).toBeGreaterThan(3);
    const [burning, told] = [world.lit.slice(), [] as string[]];
    for (const { left, right, from, to } of dry) {
      const state = createState(world.place.level, KEEPER);
      placeHero(state, (left + right) / 2, 20 - (from + to) / 2);
      const { won, steps, cut } = explore(world.place.level, {
        feel: KEEPER, from: state, first: true, most: 20_000,
        // The whole game, without its arms: the water never goes down.
        step: (one, input) => {
          Object.assign(world, { state: one, lives: 3, done: -1 });
          Object.assign(world.keeper, { flame: true, safe: 0, hurled: false, stun: 0, y: 20 - one.hero.y, x: one.hero.x });
          burning.forEach((is, i) => { world.lit[i] = is; });
          Object.assign(world.tide!, { level: lid, down: 0 });
          world.arms.left = 9;
          stepWorld(world, input, () => 0.5);
          stepTide(world);
          if (world.lives < 3 || world.news.includes('splash')) one.down = 1;
          else if (world.lit[lit]) one.won = true;
        },
      });
      told.push(`${left}-${right}/${from}: ${won ? (steps / 60).toFixed(1) : cut ? 'cut' : 'NO WAY'}`);
    }
    console.log('dry edges', lit, 'lit, water at', lid, told.join(' | '));
    expect(told.filter((one) => !/\d$/.test(one))).toEqual([]);
  }, 60_000);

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
    const tide = { level: 17.3, down: 0, told: false, quiet: 0 };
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
    // The mark means nothing on any other screen: each one begins as it is known.
    for (const night of [0, 1, 2]) for (const [index, rest] of ['100.11', '1000.111', '110.11', '1000.111'].entries()) {
      if ((index === 1 && night === 1) || (index === 0 && night === 2)) continue;
      const text = `${index}.${night}.3.500.0.012.${rest}`;
      expect(read(text), text).toMatchObject({ index, night, clock: 12, tide: false });
      const game = start(text);
      expect(!!worldOf(game).tide, text).toBe(false);
      advance(game, 6);
      expect(marked(game), text).toBe(false);
    }
  });

  it.each(['brise', 'grand-vent', 'tempete'])('leaves its rule to be read for 3 s, whatever the hand does, at the pace %s', (allure) => {
    for (const text of ['1.1.3.500.0.0.0000.111', '1.1.3.500.0.012.1000.111']) for (const seed of [1, 2, 3, 4]) {
      const game = module.create(createTestContext({ seed, meta, options: { vue: '3d', allure }, prepared: text }));
      for (let i = 0; i < 60 * QUIET - 2; i++) {
        advance(game, 1 / 60);
        expect(game.status!.value, `${text}, ${(i / 60).toFixed(2)} s`).toBe(fr.begin);
      }
    }
  });

  it('is written so that version 0.2.100 goes on with it: the same numbers, and a 0 more', () => {
    for (const clock of [0.2, 12.7, 9998, 123456]) {
      const world = begin('brise', 1, 1);
      Object.assign(world, { clock, score: 4200, lives: 2 });
      const [text, plain] = [write(world, 1), write({ ...world, tide: null }, 1)];
      const [now, then] = [text, plain].map((one) => BEFORE.exec(one)!.slice(1).map(Number));
      if (clock < 9999) expect(now).toEqual(then);
      expect([read(text)!.tide, read(plain)!.tide]).toEqual([true, false]);
    }
    expect(write(Object.assign(begin('brise', 1, 1), { clock: 12.7, score: 4200, lives: 2 }), 1)).toBe('1.1.2.4200.1.012.1000.111');
  });

  it('reads the same seconds with the mark and without it, at the edges too', () => {
    // As version 0.2.100 reads them: the pattern of before, then a number.
    const before = (text: string) => Number(BEFORE.exec(text)![6]);
    for (const [seconds, sea] of [['0', true], ['00', true], ['9', false], ['09', true], ['10', false], ['010', true], ['99999', false], ['09999', true]] as const) {
      const text = `1.1.3.500.0.${seconds}.1000.111`;
      expect([read(text)!.clock, read(text)!.tide, before(text)], seconds).toEqual([Number(seconds), sea, Number(seconds)]);
    }
    for (const clock of [0, 9, 10]) for (const sea of [true, false]) {
      const world = begin('brise', 1, 1);
      world.clock = clock;
      if (!sea) world.tide = null;
      const text = write(world, 0);
      expect([read(text)!.clock, read(text)!.tide, before(text)], text).toEqual([Math.max(1, clock), sea, Math.max(1, clock)]);
    }
  });

  it('has no mark left once it is finished', () => {
    const game = start('1.1.3.500.0.012.1110.111');
    const world = worldOf(game);
    advance(game, 4);
    expect(marked(game)).toBe(true);
    world.lit[3] = true;
    const { column, row } = world.place.lamps[2];
    world.lit[2] = false;
    Object.assign(world.state.hero, { x: column + 0.5, y: 20 - row - 1 });
    world.keeper.flame = true;
    advance(game, 0.2);
    expect(world.done).toBeGreaterThanOrEqual(0);
    // The next screen, where nothing is begun; then the same one, begun.
    expect(game.saves!.value).toMatch(/^2\.1\.\d\.\d+\.\d+\.0\.000\.11$/);
    advance(game, 9);
    expect(worldOf(game).index).toBe(2);
    expect(marked(game)).toBe(false);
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
      expect(game.status!.value).toBe(known.waits);
      if (way === 'is long') advance(game, 4);
      if (way === 'is long') expect(game.status!.value).toBe(known.begin.stair);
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
      // With the file itself, and the sea in it.
      const flat = start('1.1.3.500.0.012.1000.111', undefined, '2d');
      flat.fit!({ ...shape, over: { left: 0, right: 0 } });
      advance(flat, 1);
      const r = createRecordingRenderer({ ...shape, reducedMotion });
      flat.render(r);
      const dry = start('1.1.3.500.0.12.1000.111', undefined, '2d');
      dry.fit!({ ...shape, over: { left: 0, right: 0 } });
      advance(dry, 1);
      const without = createRecordingRenderer({ ...shape, reducedMotion });
      dry.render(without);
      expect(r.calls.length).toBeGreaterThan(without.calls.length);
      expect(r.calls.length).toBeLessThan(1500);
    }
    expect(HIGHEST).toBeGreaterThan(9);
  });
});
