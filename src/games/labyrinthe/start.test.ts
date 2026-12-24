// Nobody flies while a slow device still looks for the pictures that it can draw: docs/3D_GAMES.md, « Never in the middle of an action ».
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFixedStep } from '../../core/loop';
import { createTestContext, STEP } from '../../core/testing';
import { FluidRenderer } from '../../gl3d/fluid';
import { keyOf, STEPS } from '../../gl3d/fluidMeter';
import { setup } from '../../gl3d/testContext';
import { createRecordingRenderer3D } from '../../gl3d/testing';
import module from './index';
import { padButton, VIEW } from './layout';
import type { Dir, World } from './rules';
import { fr } from './texts';

/** The world of the last game: where everybody really is. */
const worlds: World[] = [];
vi.mock('./rules', async (original) => {
  const rules = await original<typeof import('./rules')>();
  return { ...rules, createWorld: (...args: Parameters<typeof rules.createWorld>) => worlds[worlds.push(rules.createWorld(...args)) - 1] };
});

afterEach(() => vi.unstubAllGlobals());

/** Milliseconds that a new level stops the page for, as measured on a tablet. */
const BLOCK = 500;
const LIGHT = { step: 5, wait: 3, next: 4, room: false };

/** The game on the real renderer and the real clock, on a device where a frame of the best pictures takes `slowest(time)` ms. `kept`: the step of the last visit. */
function page(slowest: (time: number) => number, kept?: object, options: Record<string, string> = {}) {
  let now = 1000;
  vi.stubGlobal('performance', { now: () => now });
  const stored = new Map(kept ? [[keyOf('game'), JSON.stringify(kept)]] : []);
  vi.stubGlobal('localStorage', { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => void stored.set(key, value) });
  const { renderer } = setup(true, undefined, undefined, VIEW, FluidRenderer);
  const game = module.create(createTestContext({ meta: module.meta, seed: 4, options }));
  const world = worlds.at(-1)!;
  renderer.newRound();
  const clock = createFixedStep(() => game.update(STEP));
  const costNow = () => Math.max(1000 / 60, slowest(now - 1000) * (STEPS.find(({ level }) => level === renderer.level)?.cost ?? 1));
  let block = 0;
  let last = now;
  /** One picture. `blocked`: a new level was built in it, and the page stood still. */
  const frame = () => {
    clock.advance((now - last) / 1000);
    last = now;
    const before = renderer.level;
    const phase = world.phase;
    const blocked = block > 0;
    renderer.frame((r) => game.render(r), game.render3d);
    now += costNow() + block;
    block = renderer.level === before ? 0 : BLOCK;
    return { blocked, phase, time: now - 1000 };
  };
  const press = (dir: Dir) => {
    game.input({ type: 'action', action: dir, phase: 'down' });
    game.input({ type: 'action', action: dir, phase: 'up' });
  };
  return { frame, game, press, renderer, world };
}
const places = ({ player, moths }: World) => JSON.stringify([player, ...moths].map(({ x, y }) => [x, y]));

describe('the pictures that the device can draw', () => {
  it.each([[12, 'high'], [60, 'low'], [150, 'plain'], [500, 'plain']])('are chosen before the firefly leaves, in two seconds or in five frames, for frames of %i ms', (slowest, level) => {
    const { frame, press, renderer, world } = page(() => slowest);
    const start = places(world);
    frame();
    press('left');
    let time = 0;
    while (world.phase === 'ready' && time < 9000) {
      expect([places(world), world.playTime]).toEqual([start, 0]);
      ({ time } = frame());
    }
    expect(renderer.level).toBe(level);
    expect(time).toBeLessThan(Math.max(2300, 5.2 * slowest) + BLOCK);
    for (let i = 0; i < 200; i++) {
      const { blocked, phase } = frame();
      if (phase === 'playing') expect(blocked).toBe(false);
    }
  });

  it('never stop the page while somebody flies, however slow the device gets: they wait for a rest', () => {
    const blocks: string[] = [];
    let flown = 0;
    for (const niveau of ['facile', 'difficile']) {
      // Good at first; ten times slower after three seconds.
      const { frame, game, press, renderer, world } = page((time) => (time < 3000 ? 12 : 120), undefined, { niveau });
      for (let i = 0; i < 6000 && !game.outcome.value; i++) {
        if (i % 40 === 0) press((['right', 'up', 'left', 'down'] as const)[(i / 40) % 4]);
        const { blocked, phase } = frame();
        if (phase === 'playing') flown++;
        if (blocked) blocks.push(phase);
      }
      expect(renderer.level).not.toBe('high');
      expect(world.lives).toBeLessThan(3);
    }
    expect(flown).toBeGreaterThan(300);
    expect(blocks.length).toBeGreaterThan(0);
    expect(blocks.filter((phase) => phase !== 'ready' && phase !== 'rest')).toEqual([]);
  });

  it('can change before the start and in a rest, but not when it is nearly over: a frame that is late would let everybody fly', () => {
    const game = module.create(createTestContext({ meta: module.meta, seed: 4 }));
    const world = worlds.at(-1)!;
    const r3 = createRecordingRenderer3D(VIEW);
    const busy = (more: Partial<World>, settled = true) => {
      Object.assign(world, more);
      r3.settled = settled;
      r3.record(game);
      return r3.busy;
    };
    expect(busy({ phase: 'ready' }, false)).toBe(false);
    expect(busy({ phase: 'ready' })).toBe(true);
    expect(busy({ phase: 'playing' })).toBe(true);
    expect(busy({ phase: 'caught', caughtBy: 'roamer', phaseTime: 0 })).toBe(true);
    expect(busy({ phase: 'rest', pending: 'respawn', restDuration: 2, phaseTime: 1.7 })).toBe(false);
    // The clock of a round adds a tenth of a second to a frame at the most.
    expect(busy({ phaseTime: 1.85 })).toBe(true);
  });

  it('lose no gesture: the last one, on an arrow, by a swipe or a key, is taken when the firefly leaves, and its arrow is lit at once', () => {
    const { frame, game, press, world } = page(() => 150);
    frame();
    press('right');
    frame();
    game.input({ type: 'swipe', direction: 'up' });
    frame();
    const { x, y, width, height } = padButton('left');
    game.input({ type: 'pointer', phase: 'down', x: x + width / 2, y: y + height / 2 });
    game.input({ type: 'pointer', phase: 'up', x: x + width / 2, y: y + height / 2 });
    expect([world.phase, world.player.desired]).toEqual(['ready', 'left']);
    for (let i = 0; i < 60 && world.phase === 'ready'; i++) frame();
    expect([world.phase, world.player.desired]).toEqual(['playing', 'left']);
  });

  it('are waited for from the first moment: an arrow before the first picture lets nobody fly', () => {
    const { frame, game, press, renderer, world } = page(() => 150);
    press('left');
    game.update(STEP);
    game.update(STEP);
    expect(world.phase).toBe('ready');
    for (let i = 0; i < 60 && world.phase === 'ready'; i++) frame();
    expect([world.phase, world.player.desired, renderer.level]).toEqual(['playing', 'left', 'plain']);
  });

  it('are waited for again, with all the time, when the device is looked at a second time', () => {
    const game = module.create(createTestContext({ meta: module.meta, seed: 4 }));
    const world = worlds.at(-1)!;
    const r3 = createRecordingRenderer3D(VIEW);
    const see = (settled: boolean, seconds: number) => {
      r3.settled = settled;
      r3.record(game);
      for (let i = 0; i < seconds / STEP; i++) game.update(STEP);
    };
    see(false, 1.9);
    see(true, 1);
    // A WebGL context that was lost and comes back: nothing is known any more.
    see(false, 1.5);
    game.input({ type: 'action', action: 'left', phase: 'down' });
    see(false, 0.4);
    expect(world.phase).toBe('ready');
    see(false, 0.2);
    expect(world.phase).toBe('playing');
  });

  it('are waited for with one sentence, and only when the firefly really waits', () => {
    const told = (slowest: number, kept?: object) => {
      const { frame, game, press, world } = page(() => slowest, kept);
      const said: string[] = [];
      frame();
      press('left');
      for (let i = 0; i < 400 && world.phase === 'ready'; i++) {
        frame();
        if (said.at(-1) !== game.status.value) said.push(game.status.value);
      }
      frame();
      frame();
      expect(world.phase).toBe('playing');
      expect(game.status.value).not.toBe(fr.soon);
      return said.filter((text) => text === fr.soon).length;
    };
    for (const slow of [150, 300, 700]) expect(told(slow), `${slow} ms`).toBe(1);
    for (const quick of [8, 12, 16]) expect(told(quick), `${quick} ms`).toBe(0);
    expect(told(150, LIGHT)).toBe(0);
  });

  it.each([['on a device that has played', LIGHT, '3d'], ['in 2D', undefined, '2d']])('hold nobody %s', (_, kept, vue) => {
    const { frame, press, world } = page(() => 150, kept, { vue });
    frame();
    press('left');
    expect(world.phase).toBe('playing');
  });
});
