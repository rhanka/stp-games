import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createEngine, type Effect, type World } from './engine';
import { samplesFor } from './synthesis';
import { createTestAudio } from './testing';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

const line = (melody: string) => ({ chords: 'C', lines: { lead: melody } });
const tune: World = {
  id: 'tune', title: 'Tune', tempo: 120, beats: 4, key: 'C', mode: 'major', gain: 1,
  tracks: { lead: { instrument: 'marimba', gain: 1 } },
  sections: { a: { chords: 'C', lines: { melody: 'C5q D5 E5 G5' } } }, opening: { section: 'a', melody: 'lead' }, form: [{ section: 'a', melody: 'lead' }], turns: [0],
  figures: { won: line('C6w'), lost: line('C5w'), done: line('E5w') },
};

it('plays the effects and the worlds that it is given, and no others', async () => {
  const made: string[] = [];
  const effect = (name: string): Effect => ({ level: 0.2, make: () => { made.push(name); return samplesFor(0.1).fill(0.5); } });
  const { context, audio } = createTestAudio();
  const engine = createEngine(audio, { effects: { ding: effect('ding'), win: effect('win'), end: effect('end') }, worlds: () => tune });
  expect(made, 'nothing is made inside the call').toEqual([]);
  await vi.advanceTimersByTimeAsync(500);
  expect(made).toEqual(['ding', 'win', 'end']);
  engine.effect('ding');
  expect(engine.voices).toBe(1);
  context.run(1, true);
  // Without any music, each end has its effect.
  engine.finish('done');
  engine.finish('won');
  expect(engine.voices).toBe(2);
  context.run(1, true);

  engine.open('tune');
  engine.go();
  await vi.advanceTimersByTimeAsync(500);
  expect(engine.voices).toBeGreaterThan(0);
  engine.rest(true);
  context.run(0.1, true);
  expect(context.sources.size).toBe(0);
  expect(made).toHaveLength(3);
});

it('waits for a world that is still to be loaded, and goes on without one that cannot be', async () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const quiet: Effect = { level: 0.2, make: () => samplesFor(0.1) };
  const { audio } = createTestAudio();
  let arrive = (_: World) => {};
  const worlds = (id: 'far' | 'lost') => (id === 'far' ? new Promise<World>((resolve) => { arrive = resolve; }) : Promise.reject(new Error('offline')));
  const engine = createEngine(audio, { effects: { win: quiet, end: quiet }, worlds });
  engine.go();
  engine.open('far');
  await vi.advanceTimersByTimeAsync(500);
  expect(engine.voices).toBe(0);
  arrive(tune);
  await vi.advanceTimersByTimeAsync(500);
  expect(engine.voices).toBeGreaterThan(0);
  engine.open('lost');
  await vi.advanceTimersByTimeAsync(500);
  expect(warn).toHaveBeenCalledOnce();
  engine.close();
  warn.mockRestore();
});
