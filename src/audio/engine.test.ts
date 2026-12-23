import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createEngine } from './engine';
import { createTestAudio, measure } from './testing';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

async function setup() {
  const { context, audio } = createTestAudio();
  const engine = createEngine(audio);
  const play = async (seconds: number) => {
    let sum = 0;
    const parts = Math.round(seconds / 0.05);
    for (let i = 0; i < parts; i++) {
      sum += 10 ** (measure(context.run(0.05)[0]).level / 10);
      await vi.advanceTimersByTimeAsync(50);
    }
    return 10 * Math.log10(sum / parts);
  };
  engine.open('jardin');
  await vi.advanceTimersByTimeAsync(3000);
  return { context, engine, play };
}

it('plays nothing before the round goes, is silent less than 0.3 s after a pause, and comes back', async () => {
  const { engine, play, context } = await setup();
  expect(engine.voices).toBe(0);
  expect(vi.getTimerCount()).toBe(0);
  engine.go();
  await play(4);
  expect(await play(3)).toBeGreaterThan(-40);
  engine.effect('move', 0.5); // its piece was still on its way
  engine.rest();
  expect(vi.getTimerCount()).toBe(0);
  context.run(0.3);
  expect(engine.voices).toBe(0);
  expect(await play(3)).toBeLessThan(-150);
  engine.go();
  expect(await play(3)).toBeGreaterThan(-40);
});

it('waits for the player when a pause comes while the sounds of the music are being made', async () => {
  const { engine, context } = await setup();
  engine.go();
  engine.open('fanfare');
  engine.rest();
  await vi.advanceTimersByTimeAsync(3000);
  context.run(0.3, true);
  expect(context.sources.size).toBe(0);
  engine.go();
  expect(engine.voices).toBeGreaterThan(0);
});

it('leaves no voice after the end, whatever the result', async () => {
  const { context, engine, play } = await setup();
  for (const result of ['won', 'lost', 'draw', 'finished'] as const) {
    engine.open('ruisseau');
    engine.go();
    await vi.advanceTimersByTimeAsync(3000);
    await play(1);
    engine.finish(result);
    expect(await play(3)).toBeGreaterThan(-60);
    await play(5);
    expect(engine.voices).toBe(0);
    expect(context.sources.size).toBe(0);
  }
});

it('goes from one music to the next, and never keeps two', async () => {
  const { context, engine, play } = await setup();
  engine.go();
  for (const world of ['coin-du-feu', 'ruisseau', 'coin-du-feu'] as const) engine.open(world);
  await vi.advanceTimersByTimeAsync(3000);
  await play(3);
  engine.close();
  await play(3);
  expect(context.sources.size).toBe(0);
});

it('stops at once, also when left while the sounds of a music are still being made', async () => {
  const { context, engine, play } = await setup();
  engine.effect('pickup');
  engine.rest(true);
  context.run(0.02);
  expect(engine.voices).toBe(0);
  engine.go();
  engine.open('horloge');
  engine.close();
  await play(1);
  expect(context.sources.size).toBe(0);
  expect(await play(0.5)).toBeLessThan(-90);
});

it('plays one of two identical effects made together, and an end without music', () => {
  const { context, audio } = createTestAudio();
  const engine = createEngine(audio);
  engine.effect('move');
  engine.effect('move');
  engine.effect('capture');
  expect(engine.voices).toBe(2);
  context.run(0.1, true);
  engine.effect('move');
  expect(engine.voices).toBe(3);
  context.run(1, true);
  engine.finish('lost');
  expect(engine.voices).toBe(1);
  engine.finish('won');
  expect(engine.voices).toBe(2);
});

it('makes an effect that comes again and again softer, and lets it rest', () => {
  const { context, audio } = createTestAudio();
  const engine = createEngine(audio);
  const peak = () => {
    engine.effect('flip');
    return measure(context.run(0.15)[0]).peak;
  };
  const first = peak();
  let last = first;
  for (let i = 0; i < 12; i++) last = peak();
  expect(last).toBeLessThan(first * 0.6);
  expect(last).toBeGreaterThan(first * 0.2);
  context.run(8, true);
  expect(peak()).toBeCloseTo(first, 2);
});

it('is silent when both volumes are at zero', () => {
  const { context, audio } = createTestAudio();
  const engine = createEngine(audio);
  engine.setVolumes(0, 0);
  context.run(0.5, true);
  engine.finish('won');
  expect(measure(context.run(1)[0]).peak).toBeLessThan(1e-4);
});
