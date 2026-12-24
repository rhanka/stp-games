import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { createTestContext, STEP } from '../../core/testing';
import { FluidRenderer } from '../../gl3d/fluid';
import { keyOf, STEPS } from '../../gl3d/fluidMeter';
import { RecordingRenderer3D } from '../../gl3d/testing';
import { setup } from '../../gl3d/testContext';
import { Renewal } from './cabinet';
import { game as module } from './testing/parts';
import { waits } from './hands';
import { VIEW } from './place';
import type { Round } from './rules';
import { texts as TEXTS } from './texts';

/** The round of the last game: where its ball really is. */
const rounds: Round[] = [];
vi.mock('./rules', async (original) => {
  const rules = await original<typeof import('./rules')>();
  return { ...rules, createRound: (...args: Parameters<typeof rules.createRound>) => rounds[rounds.push(rules.createRound(...args)) - 1] };
});

afterEach(() => vi.unstubAllGlobals());

/**
 * The game on the real renderer, on a device where a frame of the best pictures takes `slowest(time)` ms. `kept`: the step of the last visit.
 * The player pulls and lets go all the time, and moves the flippers.
 */
function page(slowest: (time: number) => number, kept?: Record<string, unknown>, options: Record<string, string> = {}) {
  let now = 1000;
  vi.stubGlobal('performance', { now: () => now });
  const stored = new Map(kept ? [[keyOf('game'), JSON.stringify(kept)]] : []);
  vi.stubGlobal('localStorage', { getItem: (key: string) => stored.get(key) ?? null, setItem: (key: string, value: string) => void stored.set(key, value) });
  const { renderer } = setup(true, undefined, undefined, VIEW, FluidRenderer);
  const did = vi.fn();
  const create = (): GameInstance => module.create({ ...createTestContext({ meta: module.meta, seed: 4, options }), did });
  const game = create();
  renderer.newRound();
  const frame = () => {
    const step = stepNow();
    const cost = Math.max(1000 / 60, slowest(now - 1000) * STEPS[step].cost);
    now += cost;
    for (let left = Math.min(cost, 100); left > 1; left -= 1000 / 60) game.update(STEP);
    const before = renderer.level;
    renderer.frame((r) => game.render(r), game.render3d);
    return { changed: renderer.level !== before, time: now - 1000 };
  };
  const stepNow = () => (JSON.parse(stored.get(keyOf('game')) ?? '{"step":0}') as { step: number }).step;
  const press = (phase: 'down' | 'up') => game.input({ type: 'action', action: 'primary', phase });
  return { status: () => game.status.value, waiting: () => waits(rounds.at(-1)!.sim), did, frame, press, renderer, launched: () => did.mock.calls.filter(([what]) => what === 'launched').length };
}

describe('the pictures that the device can draw', () => {
  it.each([[12, 'high'], [60, 'low'], [150, 'plain'], [500, 'plain']])('are chosen before the first ball leaves, in two seconds or in five frames, for frames of %i ms', (slowest, level) => {
    const { frame, press, launched, renderer } = page(() => slowest);
    frame();
    press('down');
    press('up');
    let time = 0;
    while (launched() === 0 && time < 9000) ({ time } = frame());
    expect(renderer.level).toBe(level);
    expect(time).toBeLessThan(Math.max(2300, 5.2 * slowest));
    // Then the ball rolls, and nothing changes any more.
    for (let i = 0; i < 200; i++) expect(frame().changed).toBe(false);
  });

  it('never change while a ball is in play, however slow the device gets: they wait for the next ball', () => {
    // Good at first; ten times slower after three seconds.
    const { frame, press, renderer, waiting } = page((time) => (time < 3000 ? 12 : 120));
    const changes: boolean[] = [];
    let rolls = 0;
    for (let i = 0; i < 4000; i++) {
      if (i % 90 === 0) press('down');
      if (i % 90 === 1) press('up');
      const { changed } = frame();
      if (!waiting()) rolls++;
      if (changed) changes.push(waiting());
    }
    expect(rolls).toBeGreaterThan(300);
    expect(changes.length).toBeGreaterThan(0);
    expect(changes).not.toContain(false);
    expect(renderer.level).toBe('plain');
  });

  it('are waited for with one sentence, and only when the ball that was let go really waits', () => {
    const told = (slowest: number, kept?: Record<string, unknown>) => {
      const { frame, press, launched, status } = page(() => slowest, kept);
      const said: string[] = [];
      frame();
      press('down');
      press('up');
      for (let i = 0; i < 400 && launched() === 0; i++) {
        frame();
        if (said.at(-1) !== status()) said.push(status());
      }
      frame();
      expect(launched()).toBe(1);
      expect(status()).not.toBe(TEXTS.status.soon);
      return said.filter((text) => text === TEXTS.status.soon).length;
    };
    for (const slow of [150, 300, 700]) expect(told(slow), `${slow} ms`).toBe(1);
    for (const quick of [8, 12, 16]) expect(told(quick), `${quick} ms`).toBe(0);
    expect(told(150, { step: 5, wait: 3, next: 4, room: false })).toBe(0);
  });

  it('are waited for again without the wait of a pull that a tap has launched since', () => {
    vi.stubGlobal('localStorage', undefined);
    const game = module.create(createTestContext({ meta: module.meta, seed: 4 }));
    const round = rounds.at(-1)!;
    const picture = new RecordingRenderer3D({ width: VIEW.width, height: VIEW.height });
    const look = (settled: boolean) => {
      Object.assign(picture, { settled });
      picture.record(game);
    };
    const pull = (phase: 'down' | 'up') => game.input({ type: 'action', action: 'primary', phase });
    look(false);
    pull('down');
    pull('up');
    for (let i = 0; i < 40; i++) game.update(STEP);
    expect(game.status.value).toBe(TEXTS.status.soon);
    // The device is known, and a tap comes before the next step.
    look(true);
    pull('down');
    pull('up');
    expect(waits(round.sim)).toBe(false);
    // Another ball, in a view that looks at the device again.
    for (let i = 0; i < 60 * 200 && !waits(round.sim); i++) game.update(STEP);
    expect(waits(round.sim)).toBe(true);
    look(false);
    pull('down');
    pull('up');
    game.update(STEP);
    expect(game.status.value).not.toBe(TEXTS.status.soon);
  });

  it('are waited for until the models of that level are made', () => {
    vi.stubGlobal('localStorage', undefined);
    const game = module.create(createTestContext({ meta: module.meta, seed: 4 }));
    const round = rounds.at(-1)!;
    let now = 0;
    vi.stubGlobal('performance', { now: () => (now += 5) });
    const picture = new RecordingRenderer3D({ width: VIEW.width, height: VIEW.height });
    Object.assign(picture, { settled: false });
    picture.record(game);
    // The device is known in the frame where the level goes down.
    Object.assign(picture, { settled: true, level: 'plain' });
    picture.record(game);
    const { late } = Renewal.now;
    expect(late.size).toBeGreaterThan(9);
    game.input({ type: 'action', action: 'primary', phase: 'down' });
    game.input({ type: 'action', action: 'primary', phase: 'up' });
    let frames = 0;
    for (; late.size > 0 && frames < 60; frames++) {
      game.update(STEP);
      expect(waits(round.sim)).toBe(true);
      picture.record(game);
    }
    expect(frames).toBeGreaterThan(2);
    game.update(STEP);
    expect(waits(round.sim)).toBe(false);
  });

  it('are waited for at each change of level, however long the first one took', () => {
    vi.stubGlobal('localStorage', undefined);
    const game = module.create(createTestContext({ meta: module.meta, seed: 4 }));
    const round = rounds.at(-1)!;
    let now = 0;
    vi.stubGlobal('performance', { now: () => (now += 5) });
    const picture = new RecordingRenderer3D({ width: VIEW.width, height: VIEW.height });
    // The first look takes all its time.
    Object.assign(picture, { settled: false });
    picture.record(game);
    for (let i = 0; i < 130; i++) game.update(STEP);
    Object.assign(picture, { settled: true, level: 'plain' });
    picture.record(game);
    game.input({ type: 'action', action: 'primary', phase: 'down' });
    game.input({ type: 'action', action: 'primary', phase: 'up' });
    game.update(STEP);
    expect(Renewal.now.late.size).toBeGreaterThan(0);
    expect(waits(round.sim)).toBe(true);
    while (Renewal.now.late.size > 0) picture.record(game);
    game.update(STEP);
    expect(waits(round.sim)).toBe(false);
  });

  it('do not stop a ball that rolls while the models of another level are made', () => {
    vi.stubGlobal('localStorage', undefined);
    const game = module.create(createTestContext({ meta: module.meta, seed: 4 }));
    const { sim } = rounds.at(-1)!;
    let now = 0;
    vi.stubGlobal('performance', { now: () => (now += 5) });
    const picture = new RecordingRenderer3D({ width: VIEW.width, height: VIEW.height });
    Object.assign(picture, { settled: true });
    picture.record(game);
    game.input({ type: 'action', action: 'primary', phase: 'down' });
    for (let i = 0; i < 30; i++) game.update(STEP);
    game.input({ type: 'action', action: 'primary', phase: 'up' });
    for (let i = 0; i < 10; i++) game.update(STEP);
    expect(waits(sim)).toBe(false);
    Object.assign(picture, { level: 'plain' });
    picture.record(game);
    expect(Renewal.now.late.size).toBeGreaterThan(0);
    const { z } = sim.balls[0];
    game.update(STEP);
    expect(sim.balls[0].z).not.toBe(z);
  });

  it('are known at once on a device that has played: the ball leaves when it is let go', () => {
    const { frame, press, launched } = page(() => 150, { step: 5, wait: 3, next: 4, room: false });
    frame();
    press('down');
    press('up');
    expect(launched()).toBe(1);
  });

  it('do not hold a ball in 2D', () => {
    const { frame, press, launched } = page(() => 150, undefined, { vue: '2d' });
    frame();
    press('down');
    press('up');
    expect(launched()).toBe(1);
  });
});
