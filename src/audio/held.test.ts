import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createEngine as createBare } from '@sentropic/sound/engine';
import { RATE } from '@sentropic/sound/synthesis';
import { createTestAudio, measure } from '@sentropic/sound/testing';
import type { HeldSound } from '../core/contract';
import { createEngine } from './door';
import { EFFECTS } from './effects';
import { HELD } from './held';
import { scoreOf } from './worlds/testing';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

const NAMES = Object.keys(HELD) as HeldSound[];

async function setup(world?: 'neons' | 'canyon' | 'rivage' | 'fanfare' | 'abordage') {
  const { context, audio } = createTestAudio();
  const engine = createEngine(audio, scoreOf);
  if (world) engine.open(world);
  await vi.advanceTimersByTimeAsync(3000);
  for (const name of NAMES) engine.hold(name, 0);
  await vi.advanceTimersByTimeAsync(500);
  /** Seconds of a race, told at each step, and how loud they are. */
  const play = async (seconds: number, tell: () => void = () => {}) => {
    const levels: number[] = [];
    let peak = 0;
    for (let i = 0; i < seconds * 20; i++) {
      tell();
      const heard = measure(context.run(0.05)[0]);
      levels.push(10 ** (heard.level / 10));
      peak = Math.max(peak, heard.peak);
      await vi.advanceTimersByTimeAsync(50);
    }
    return { level: 10 * Math.log10(levels.reduce((sum, one) => sum + one, 0) / levels.length), peak };
  };
  return { context, engine, play };
}

it.each(NAMES)('makes %s without beginning or end, always the same', (name) => {
  const samples = HELD[name].make();
  expect(samples.every(Number.isFinite)).toBe(true);
  expect(HELD[name].make()).toEqual(samples);
  expect(samples.length / RATE).toBeLessThanOrEqual(5);
  // From its last sample to its first one, no larger step than those inside.
  let step = 0;
  for (let i = 1; i < samples.length; i++) step = Math.max(step, Math.abs(samples[i] - samples[i - 1]));
  expect(Math.abs(samples[0] - samples[samples.length - 1])).toBeLessThanOrEqual(step);
});

it('makes them only for a game that asks', async () => {
  const { context, audio } = createTestAudio();
  const made = vi.spyOn(context, 'createBuffer');
  const engine = createEngine(audio, scoreOf);
  await vi.advanceTimersByTimeAsync(3000);
  const before = made.mock.calls.length;
  engine.hold('motor', 1);
  expect(made).toHaveBeenCalledTimes(before); // never inside a frame
  expect(engine.voices).toBe(0);
  await vi.advanceTimersByTimeAsync(500);
  expect(made).toHaveBeenCalledTimes(before + NAMES.length);
});

it('dies away without news, and leaves nothing behind', async () => {
  const { context, engine, play } = await setup();
  expect(engine.voices).toBe(0);
  expect((await play(1, () => engine.hold('motor', 1))).level).toBeGreaterThan(-50);
  expect(engine.voices).toBe(1);
  await play(1.4);
  expect(engine.voices).toBe(0);
  expect(context.sources.size).toBe(0);
  expect((await play(0.5)).level).toBeLessThan(-90);
  // And comes back.
  expect((await play(1, () => engine.hold('motor', 1))).level).toBeGreaterThan(-50);
});

it('frees the wind after a boost, though the game goes on telling that there is none', async () => {
  const { context, engine, play } = await setup();
  const race = (wind: number) => () => { engine.hold('motor', 0.4); engine.hold('wind', wind); };
  await play(1, race(1));
  expect(context.sources.size).toBe(2);
  await play(3, race(0));
  expect(context.sources.size).toBe(1);
  // And the next boost has its wind.
  await play(0.5, race(1));
  expect(context.sources.size).toBe(2);
});

it('fades at the end of a round and when it is left, before the page stops the sound', async () => {
  const { context, engine, play } = await setup();
  for (const end of [() => engine.end('finished'), () => engine.close()]) {
    await play(1, () => NAMES.forEach((name) => engine.hold(name, 1)));
    const others = engine.voices - NAMES.length;
    end();
    context.run(0.26);
    expect(engine.voices - others).toBeLessThanOrEqual(1); // the two notes of the end
    await play(3);
    expect(context.sources.size).toBe(0);
  }
});

it('takes no rate that is not a speed, and nothing at all without sounds that last', async () => {
  const { engine, play } = await setup();
  for (const rate of [Number.NaN, Infinity, 0, -1]) expect((await play(0.5, () => engine.hold('motor', 1, rate))).level, String(rate)).toBeGreaterThan(-60);
  const bare = createBare(createTestAudio().audio, { effects: EFFECTS, pieces: scoreOf });
  expect(() => (bare.hold as (name: string, level: number) => void)('motor', 1)).not.toThrow();
  bare.close();
});

it('stops with a pause and with a page that leaves', async () => {
  const { context, engine, play } = await setup();
  const all = () => NAMES.forEach((name) => engine.hold(name, 1));
  await play(1, all);
  expect(engine.voices).toBe(NAMES.length);
  engine.pause();
  context.run(0.3);
  expect(engine.voices).toBe(0);
  expect((await play(0.5)).level).toBeLessThan(-90);
  await play(1, all);
  engine.pause(true);
  context.run(0.05);
  expect(engine.voices).toBe(0);
  expect(vi.getTimerCount()).toBe(0);
});

// As in a race: the volumes are those of the page.
it.each(['neons', 'canyon', 'rivage', 'fanfare', 'abordage'] as const)('stays under the music %s, and lets the effects through', async (world) => {
  const { engine, play } = await setup(world);
  engine.setVolumes(0.4, 0);
  engine.setTension(0.3);
  engine.play();
  await play(2);
  const music = (await play(6)).level;
  engine.close();
  engine.setVolumes(0.4, 0.6);
  await play(6);
  const steady = (await play(2, () => engine.hold('motor', 0.4, 1.6))).level;
  expect(steady).toBeLessThan(music - 10);
  // Still heard, in a quiet place.
  expect(steady).toBeGreaterThan(music - 22);
  const most = await play(2, () => { engine.hold('motor', 1, 1.4); engine.hold('tyres', 1); engine.hold('wind', 1); });
  expect(most.level).toBeLessThan(music); // for a second or two, all together
  engine.effect('low');
  expect((await play(0.2, () => engine.hold('motor', 0.4, 1.6))).level).toBeGreaterThan(steady + 6);
});

it.each(['rolling', 'rail', 'seabed'] as const)('keeps a ball that goes round for minutes under the music of the pinball: %s', async (name) => {
  const { engine, play } = await setup('fanfare');
  engine.setVolumes(0.4, 0);
  engine.setTension(0.3);
  engine.play();
  await play(2);
  const music = (await play(6)).level;
  engine.close();
  engine.setVolumes(0.4, 0.6);
  await play(6);
  const usual = (await play(2, () => engine.hold(name, 0.5, 0.95))).level;
  expect(usual).toBeLessThan(music - 9);
  expect(usual).toBeGreaterThan(music - 22);
  expect((await play(2, () => engine.hold(name, 1, 1.6))).level).toBeLessThan(music - 3);
});
