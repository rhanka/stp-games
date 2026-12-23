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
  engine.open({ mood: 'thoughtful' });
  await vi.advanceTimersByTimeAsync(3000);
  return { context, engine, play };
}

it('plays, murmurs during a pause, and comes back', async () => {
  const { engine, play } = await setup();
  await play(4);
  const music = await play(3);
  engine.setScene({ tension: 0, paused: true });
  await play(3);
  const murmur = await play(3);
  expect(murmur).toBeLessThan(music - 6);
  expect(murmur).toBeGreaterThan(-70);
  engine.setScene({ tension: 0, paused: false });
  await play(3);
  expect(await play(3)).toBeGreaterThan(murmur + 6);
});

it('leaves no voice after the end, whatever the result', async () => {
  const { context, engine, play } = await setup();
  for (const result of ['won', 'lost', 'draw', 'finished'] as const) {
    engine.open({ mood: 'dynamic' });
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
  for (const mood of ['calm', 'dynamic', 'calm'] as const) engine.open({ mood });
  await vi.advanceTimersByTimeAsync(3000);
  await play(3);
  engine.close();
  await play(3);
  expect(context.sources.size).toBe(0);
});

it('stops at once, also while the sounds of a music are still being made', async () => {
  const { context, engine, play } = await setup();
  engine.effect('pickup');
  engine.silence();
  expect(engine.voices).toBe(0);
  engine.open({ mood: 'calm' });
  engine.silence();
  await play(1);
  expect(context.sources.size).toBe(0);
  expect(await play(0.5)).toBeLessThan(-90);
});

it('plays one of two identical effects made together, and a win without music', () => {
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
  expect(engine.voices).toBe(0);
  engine.finish('won');
  expect(engine.voices).toBe(1);
});

it('is silent when both volumes are at zero', () => {
  const { context, audio } = createTestAudio();
  const engine = createEngine(audio);
  engine.setVolumes(0, 0);
  context.run(0.5, true);
  engine.effect('win');
  expect(measure(context.run(1)[0]).peak).toBeLessThan(1e-4);
});
