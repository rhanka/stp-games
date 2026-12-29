import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createTestAudio, measure } from '@sentropic/sound/testing';
import { createEngine } from './door';
import { EFFECTS, type EffectName } from './effects';
import { scoreOf } from './worlds/testing';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

async function setup() {
  const { context, audio } = createTestAudio();
  const engine = createEngine(audio, scoreOf);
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

/** An engine whose effects are made, without any music. */
async function ready() {
  const { context, audio } = createTestAudio();
  audio.createConvolver = () => audio.createGain() as unknown as ConvolverNode;
  const engine = createEngine(audio, scoreOf);
  await vi.advanceTimersByTimeAsync(3000);
  return { context, engine };
}

it('plays nothing before the round goes, is silent less than 0.3 s after a pause, and comes back', async () => {
  const { engine, play, context } = await setup();
  expect(engine.voices).toBe(0);
  expect(vi.getTimerCount()).toBe(0);
  engine.play();
  await play(4);
  expect(await play(3)).toBeGreaterThan(-40);
  engine.effect('move', 0.5); // its piece was still on its way
  engine.pause();
  expect(vi.getTimerCount()).toBe(0);
  context.run(0.3);
  expect(engine.voices).toBe(0);
  expect(await play(3)).toBeLessThan(-150);
  engine.play();
  expect(await play(3)).toBeGreaterThan(-40);
});

it('tells no beat while its music is being made, nor once it fades', async () => {
  const { engine, play } = await setup();
  expect(engine.beat).toBeNull();
  engine.play();
  await play(1);
  expect(engine.beat).toMatchObject({ beats: expect.any(Number) });
  engine.open('fanfare');
  expect(engine.beat).toBeNull();
  await play(3);
  expect(engine.beat).not.toBeNull();
  engine.pause();
  expect(engine.beat).toBeNull();
  engine.play();
  await play(1);
  engine.close();
  expect(engine.beat).toBeNull();
});

it('waits for the player when a pause comes while the sounds of the music are being made', async () => {
  const { engine, context } = await setup();
  engine.play();
  engine.open('fanfare');
  engine.pause();
  await vi.advanceTimersByTimeAsync(3000);
  context.run(0.3, true);
  expect(context.sources.size).toBe(0);
  engine.play();
  expect(engine.voices).toBeGreaterThan(0);
});

it('leaves no voice after the end, whatever the result', async () => {
  const { context, engine, play } = await setup();
  for (const result of ['won', 'lost', 'draw', 'finished'] as const) {
    engine.open('ruisseau');
    engine.play();
    await vi.advanceTimersByTimeAsync(3000);
    await play(1);
    engine.end(result);
    expect(await play(3)).toBeGreaterThan(-60);
    await play(5);
    expect(engine.voices).toBe(0);
    expect(context.sources.size).toBe(0);
  }
});

it('goes from one music to the next, and never keeps two', async () => {
  const { context, engine, play } = await setup();
  engine.play();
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
  engine.pause(true);
  context.run(0.02);
  expect(engine.voices).toBe(0);
  engine.play();
  engine.open('horloge');
  engine.close();
  await play(1);
  expect(context.sources.size).toBe(0);
  expect(await play(0.5)).toBeLessThan(-90);
});

it('leaves out an effect that is not made yet: nothing is made inside the call', async () => {
  const { context, audio } = createTestAudio();
  const made = vi.spyOn(context, 'createBuffer');
  const engine = createEngine(audio, scoreOf);
  const names = Object.keys(EFFECTS) as EffectName[];
  for (const name of names) engine.effect(name);
  engine.end('won');
  expect(made).not.toHaveBeenCalled();
  expect(engine.voices).toBe(0);
  await vi.advanceTimersByTimeAsync(3000);
  expect(made).toHaveBeenCalledTimes(names.length);
  // What was left out has not tired its effect, nor held back the next one.
  for (const name of names) engine.effect(name);
  expect(engine.voices).toBe(names.length);
  expect(made).toHaveBeenCalledTimes(names.length);
});

it('makes the effects before the music', async () => {
  const { context, audio } = createTestAudio();
  const made = vi.spyOn(context, 'createBuffer');
  const engine = createEngine(audio, scoreOf);
  engine.open('fanfare');
  engine.play();
  const names = Object.keys(EFFECTS) as EffectName[];
  while (made.mock.calls.length < names.length) await vi.advanceTimersByTimeAsync(1);
  expect(engine.voices).toBe(0);
  const lengths = made.mock.calls.slice(0, names.length).map(([, length]) => length);
  expect(lengths).toEqual(names.map((name) => EFFECTS[name].make().length));
});

it('plays one of two identical effects made together, and an end without music', async () => {
  const { context, engine } = await ready();
  engine.effect('move');
  engine.effect('move');
  engine.effect('capture');
  expect(engine.voices).toBe(2);
  context.run(0.1, true);
  engine.effect('move');
  expect(engine.voices).toBe(3);
  context.run(1, true);
  engine.end('lost');
  expect(engine.voices).toBe(1);
  engine.end('won');
  expect(engine.voices).toBe(2);
});

it('makes an effect that comes again and again softer, and lets it rest', async () => {
  const { context, engine } = await ready();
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

it('plays a note higher than the one before, as loud, and stays on its scale', async () => {
  const { context, engine } = await ready();
  const rates: number[] = [];
  const create = context.createBufferSource.bind(context);
  vi.spyOn(context, 'createBufferSource').mockImplementation(() => {
    const source = create();
    queueMicrotask(() => rates.push(source.playbackRate.value));
    return source;
  });
  const peaks: number[] = [];
  for (const note of [undefined, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 99, -3, NaN]) {
    engine.effect('low', 0, note);
    await Promise.resolve();
    peaks.push(measure(context.run(0.3)[0]).peak);
  }
  const [plain, ...notes] = rates;
  expect(notes[0]).toBe(plain);
  for (let i = 1; i <= 10; i++) expect(notes[i]).toBeGreaterThan(notes[i - 1]);
  expect(notes[10] / plain).toBeCloseTo(4);
  expect(notes.slice(11)).toEqual([notes[10], plain, plain]);
  expect(peaks[8]).toBeGreaterThan(peaks[1] * 0.7);
});

it('is silent when both volumes are at zero', async () => {
  const { context, engine } = await ready();
  engine.setVolumes(0, 0);
  context.run(0.5, true);
  engine.end('won');
  expect(measure(context.run(1)[0]).peak).toBeLessThan(1e-4);
});

it('hits as hard as the game tells, and holds a burst of bumpers under the ceiling', async () => {
  const { engine, context } = await ready();
  const levelOf = (force?: number) => {
    engine.effect('wood', 0, undefined, force);
    const { level } = measure(context.run(0.1)[0]);
    context.run(8, true);
    return level;
  };
  const [touch, full] = [levelOf(0), levelOf()];
  expect(full - touch).toBeGreaterThan(14);
  engine.setVolumes(0.4, 0.6);
  engine.open('fanfare');
  await vi.advanceTimersByTimeAsync(3000);
  engine.setTension(1);
  engine.play();
  context.beforeCeiling = 0;
  let peak = 0;
  for (let i = 0; i < 60; i++) {
    for (const name of ['brass', 'glass', 'rubber', 'wood'] as const) engine.effect(name, 0, undefined, 1);
    peak = Math.max(peak, measure(context.run(0.06)[0]).peak);
    await vi.advanceTimersByTimeAsync(60);
    expect(engine.voices).toBeLessThan(90);
  }
  expect(context.beforeCeiling).toBeLessThan(1);
  expect(peak).toBeGreaterThan(0.05);
});

it('plays chromatic piano pitches through the effects volume and cuts them on pause', async () => {
  const { context, engine } = await ready();
  engine.effect('piano-note', 0, 64);
  engine.effect('piano-note', 0, 65);
  expect([...context.sources].map((source) => source.playbackRate.value)).toEqual([1, 2 ** (1 / 12)]);
  expect(engine.voices).toBe(2);
  engine.pause(true);
  context.run(0.05);
  expect(context.sources.size).toBe(0);
  engine.setVolumes(1, 0);
  engine.effect('piano-note', 0, 64);
  expect(engine.voices).toBe(0);
});
