import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import type { GameInstance } from '../../core/contract';
import { advance, createRecordingRenderer, createTestContext, frenchFaults } from '../../core/testing';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import { createState, placeHero, step } from '../../platform';
import { explore } from '../../platform/robot';
import type { Pace } from './arms';
import { AWAY, BRIDGE, HEAT, MOVERS, placeOf, startBridge, stepArmsOf, stepBridge, topOf } from './bridge';
import { createClimber } from './climber';
import { drawFlat } from './flat';
import { frameOf, VIEW } from './frame';
import module from './index';
import './later';
import { LATER } from './beam';
import { read } from './save';
import { GOOD, SLOW } from './robot';
import { stepWorld } from './rules';
import { ROWS, SCREENS, spots } from './screens';
import { createScene } from './view3d';
import { en, fr } from './words';
import { createWorld, KEEPER, type World } from './world';

const PACES = Object.keys(HEAT) as Pace[];
const begin = (pace: Pace, seed: number, lit = 0) => {
  const world = createWorld(0, pace, 2, 3, 0, seed);
  world.lit.fill(true, 0, lit);
  startBridge(world);
  return world;
};

describe('the bridge of arms', () => {
  it('has eight arms, and the lamps and the flasks of the scaffold', () => {
    expect(MOVERS).toHaveLength(8);
    for (const signs of ['*', 'o', 'S', 'F']) expect(spots(BRIDGE, signs).length, signs).toBe(spots(SCREENS[0], signs).length);
    for (const row of BRIDGE.rows) expect(row).toHaveLength(16);
  });

  it.each(PACES)('trembles for 1.2 s at the least, then lets go, and always comes back, at the pace %s', (pace) => {
    expect(HEAT[pace].shakes / 60).toBeGreaterThanOrEqual(1.2);
    for (let arm = 0; arm < 8; arm++) {
      const state = createState(placeOf().level, KEEPER);
      state.own = MOVERS.map(() => 0);
      const on = () => placeHero(state, MOVERS[arm].x + 1.5, topOf(arm, state.steps) + 0.02);
      on();
      let [begins, left, back] = [-1, -1, -1];
      for (let i = 0; i < 900; i++) {
        step(placeOf().level, state, { x: 0 }, KEEPER);
        if (stepArmsOf(state, true, pace) === arm) begins = i;
        if (left < 0 && state.own[arm] < 0) left = i;
        if (left >= 0 && back < 0 && state.own[arm] === 0) back = i;
        if (left >= 0) placeHero(state, 2, 1);
      }
      expect([begins >= 0, (left - begins) / 60 >= 1.2 - 1 / 60, back - left], `arm ${arm}`).toEqual([true, true, AWAY]);
    }
  });

  it('holds for ever who has no flame', () => {
    const state = createState(placeOf().level, KEEPER);
    state.own = MOVERS.map(() => 0);
    placeHero(state, MOVERS[4].x + 1.5, topOf(4, 0) + 0.02);
    for (let i = 0; i < 60 * 40; i++) { step(placeOf().level, state, { x: 0 }, KEEPER); stepArmsOf(state, false, 'tempete'); }
    expect([state.hero.rider, state.own[4]]).toEqual([4, 0]);
  });

  it('shows it first over the planks, before anything depends on it', () => {
    const world = begin('brise', 1);
    const [{ x, w }] = MOVERS;
    // The planks are under the whole of the first arm.
    expect(BRIDGE.rows[19].slice(Math.floor(x), Math.ceil(x + w))).toMatch(/^=+$/);
    let [shakes, away] = [0, 0];
    for (let i = 0; i < 60 * 8; i++) { stepWorld(world, { x: 0 }, () => 0.5); stepBridge(world); shakes += Number(world.state.own[0] >= HEAT.brise.hot); away += Number(world.state.own[0] < 0); }
    expect([shakes > 72, away > 100, world.state.own[0], world.lives]).toEqual([true, true, 0, 3]);
  });

  it.each(PACES.flatMap((pace) => [true, false].flatMap((flame) => [0, 1, 2].map((from) => ({ pace, flame, from })))))('leads from the balcony $from to the next lamp, and locks nobody, at the pace $pace, with the flame: $flame', ({ pace, flame, from }) => {
    const { level, lamps, first } = placeOf();
    const here = from ? lamps[from - 1] : first;
    const goal = lamps[from];
    const marks = level.marks.filter(({ name }) => name === 'piece').map((mark) => (mark.x === goal.column + 0.5 && mark.y === ROWS - goal.row - 1 ? { ...mark, name: 'exit' } : { ...mark, name: 'seen' }));
    const own = { ...level, marks };
    const state = createState(own, KEEPER);
    state.own = MOVERS.map(() => 0);
    placeHero(state, here.column + 0.5, ROWS - here.row - 1);
    const { won, steps, locked, cut, states } = explore(own, {
      feel: KEEPER, from: state, most: 40_000,
      step: (one, input) => { step(own, one, input, KEEPER); stepArmsOf(one, flame, pace); },
      key: ({ own: heat }) => heat.map((one) => (one < 0 ? 'a' : one >= HEAT[pace].hot ? 's' : one > 0 ? 'w' : '-')).join(''),
    });
    console.log('SEARCH', pace, flame ? 'flame' : 'dark', from, 'won', won, 'in', (steps / 60).toFixed(1), 's, locked', locked.length, 'states', states, 'cut', cut, JSON.stringify(locked.slice(0, 3)));
    expect(won).toBe(true);
    if (!cut) expect(locked).toEqual([]);
  }, 120_000);

  it.each(PACES)('is climbed by three hands, at the pace %s', (pace) => {
    for (const [name, hand, rests] of [['good', GOOD, 0], ['slow', SLOW, 0], ['slow, rests 3 s', SLOW, 3], ['clumsy', { late: 0.25, miss: 0.4 }, 0]] as const) {
      const runs = Array.from({ length: 40 }, (_, seed) => {
        const world = begin(pace, seed);
        const [robot, random] = [createClimber(hand, rests, createRandom(seed + 500)), createRandom(seed)];
        for (let i = 0; i < seed * 9; i++) { stepWorld(world, { x: 0 }, random); stepBridge(world); }
                while (world.done < 0 && world.clock < 240) { world.lives = 3; stepWorld(world, robot.ask(world), random); stepBridge(world); }
        return { falls: robot.falls, done: world.done >= 0, clock: world.clock, lit: world.lit.filter(Boolean).length, at: `${world.state.hero.x.toFixed(1)}/${world.keeper.y.toFixed(1)}/${world.state.hero.rider}` };
      });
      const falls = runs.map((one) => one.falls);
      console.log('CLIMB', pace, name, 'done', runs.filter(({ done }) => done).length, 'of 40, falls', falls.join(' '), '| three or more', falls.filter((one) => one > 2).length, '| seconds, middle', runs.map(({ clock }) => clock).sort((a, b) => a - b)[20].toFixed(0), 'lit', runs.map(({ lit }) => lit).join(''), 'last at', runs.slice(0, 5).map(({ at }) => at).join(' '));
      expect(runs.every(({ done }) => done), name).toBe(true);
    }
  }, 120_000);

  it.each([false, true])('is drawn within the budget in both views, reduced motion: %s', (reducedMotion) => {
    for (const shape of [{ ...VIEW, wide: false }, { width: 604, height: 340, wide: true }]) {
      const world = begin('brise', 1, 1);
      world.state.own[2] = 100;
      world.state.own[5] = -AWAY + 10;
      const frame = frameOf(shape, 15);
      const scene = createScene();
      scene.fit(frame);
      const r3 = createRecordingRenderer3D({ ...shape, reducedMotion }).record({ render3d: (r) => scene.draw(r, world, frame) });
      const { triangles, drawCalls } = r3.stats();
      console.log('bridge', shape.width, { triangles, drawCalls });
      expect(triangles).toBeLessThan(60_000);
      expect(drawCalls).toBeLessThanOrEqual(40);
      const r = createRecordingRenderer({ ...shape, reducedMotion });
      drawFlat(r, world, frame);
      expect(r.calls.length).toBeGreaterThan(100);
    }
  });

  describe('in the game', () => {
    const start = (prepared: string) => module.create(createTestContext({ seed: 4, meta: module.meta, options: { vue: '3d' }, prepared }));
    const worldOf = (game: GameInstance) => { let seen!: World; const own = LATER.flat; LATER.flat = (_, world) => { seen = world; }; game.view!.show('2d'); game.render(createRecordingRenderer(module.meta.view)); LATER.flat = own; game.view!.show('3d'); return seen; };

    it('is the scaffold of the third night alone, and not when that one was begun without it', () => {
      for (const [text, has] of [['0.2.3.500.0.0.000.11', true], ['0.2.3.500.0.012.100.11', true], ['0.2.3.500.0.12.100.11', false], ['0.1.3.500.0.0.000.11', false], ['0.0.3.500.0.0.000.11', false]] as const) {
        const game = start(text);
        const world = worldOf(game);
        expect([!!world.tide, world.place.level.movers!.length], text).toEqual(has ? [true, 8] : [false, 0]);
        if (has) expect(game.status!.value).toBe(fr.arms);
        advance(game, 6);
        expect(/\.0\d+\.\d+\.\d+$/.test(game.saves!.value), game.saves!.value).toBe(has);
        expect(read(game.saves!.value)).not.toBeNull();
      }
    });

    it('comes back to the lamp that burns, with the flasks that are left, and has no mark once it is finished', () => {
      const game = start('0.2.2.4200.0.012.110.01');
      const world = worldOf(game);
      expect([world.lit, world.oil, world.lives, world.score]).toEqual([[true, true, false], [false, true], 2, 4200]);
      expect([world.state.hero.x, 20 - world.state.hero.y]).toEqual([world.place.lamps[1].column + 0.5, 10]);
      const { column, row } = world.place.lamps[2];
      placeHero(world.state, column + 0.5, 20 - row - 1);
      advance(game, 0.2);
      expect(world.done).toBeGreaterThanOrEqual(0);
      expect(game.saves!.value).toMatch(/^1\.2\.\d\.\d+\.\d+\.0\.0000\.111$/);
      advance(game, 9);
      expect([worldOf(game).index, !!worldOf(game).tide]).toEqual([1, false]);
    });
  });

  it('has its words in both languages', () => {
    for (const text of [fr.arms, fr.hot, fr.loose]) expect(frenchFaults(text)).toEqual([]);
    for (const { arms, hot, loose } of [fr, en]) for (const text of [arms, hot, loose]) expect(text.length).toBeLessThanOrEqual(52);
  });
});
