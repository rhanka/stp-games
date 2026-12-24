import { afterEach, describe, expect, it, vi } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { createTestContext, STEP } from '../../core/testing';
import { FluidRenderer } from '../../gl3d/fluid';
import { keyOf, STEPS } from '../../gl3d/fluidMeter';
import { setup } from '../../gl3d/testContext';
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
