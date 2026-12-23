import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createMixer, MAX_VOICES, type Voice } from './mixer';
import { AHEAD, createPlayer, MURMUR_BARS, MURMUR_LEVEL, type Player } from './player';
import { createSamples } from './samples';
import type { World } from './score';
import { createTestAudio, measure } from './testing';
import { chooseWorld } from './worlds';

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

/** One melody note per beat, a drum that comes with the tension, and a quiet track. */
const section = { chords: 'C | C', lines: { melody: 'C5q D5 E5 F5 | G5q F5 E5 C5' } };
const demo: World = {
  id: 'demo', title: 'Démo', mood: 'calm', tempo: 120, beats: 4, key: 'C', mode: 'major', gain: 1,
  tracks: {
    lead: { instrument: 'marimba', gain: 1 },
    low: { instrument: 'bass', gain: 0.5, low: 'C2', pattern: '1q 5 1 5', murmur: true },
    drum: { instrument: 'wood', gain: 0.5, beat: 'xxxx', from: 0.5 },
  },
  sections: { a: section }, opening: { section: 'a', melody: 'lead' }, form: [{ section: 'a', melody: 'lead' }], turns: [2],
  figures: { won: { chords: 'C', lines: { lead: 'C6w' } }, lost: { chords: 'C', lines: { lead: 'C5w' } }, done: { chords: 'C', lines: { lead: 'E5w' } } },
};
const BEAT = 0.5;
const START = 0.05;

function setup(world = demo) {
  const { context, audio } = createTestAudio();
  const mixer = createMixer(audio);
  const samples = createSamples(audio);
  const voices: Voice[] = [];
  const scenes: number[][] = [];
  const watched = {
    ...mixer,
    setScene: (level: number, at: number) => { scenes.push([level, at]); },
    nextMusic: () => {
      const take = mixer.nextMusic();
      return { ...take, play: (voice: Voice) => { voices.push(voice); take.play(voice); }, fade: take.fade };
    },
  };
  const player: Player = createPlayer(audio, watched, samples, world);
  const wait = (seconds: number) => {
    for (let left = Math.round(seconds / 0.05); left > 0; left--) {
      context.run(0.05, true);
      vi.advanceTimersByTime(50);
    }
  };
  /** Beats, from the start of the music. */
  const beats = (from = 0) => voices.slice(from).map(({ at }) => (at - START) / BEAT);
  return { context, mixer, samples, voices, scenes, player, wait, beats };
}

const isDrum = ({ length }: Voice) => length === undefined;
const onBeat = (beat: number) => Math.abs(beat - Math.round(beat)) < 1e-6;

it('plays each note once, on time, a little ahead of the clock', () => {
  const { voices, wait, beats, context, player } = setup();
  expect(Math.max(...voices.map(({ at }) => at))).toBeLessThan(AHEAD + BEAT);
  wait(4);
  const tunes = voices.filter(({ level }) => level > 0.5).map(({ at }) => (at - START) / BEAT);
  tunes.forEach((beat, index) => expect(beat).toBeCloseTo(index, 6));
  expect(tunes.length).toBeGreaterThanOrEqual(8);
  expect(voices.every(({ at }) => at <= context.currentTime + AHEAD + BEAT)).toBe(true);
  expect(beats().every(onBeat)).toBe(true);
  expect(player.transpose).toBe(2); // the form is written in the next key
});

it('takes the tension of the game at the next beat', () => {
  const { voices, wait, player, context } = setup();
  wait(0.8);
  expect(voices.some(isDrum)).toBe(false);
  const asked = context.currentTime;
  player.tension = 0.6;
  wait(1.5);
  const drums = voices.filter(isDrum).map(({ at }) => at);
  expect(drums[0]).toBeGreaterThan(asked);
  expect(drums[0]).toBeLessThan(asked + AHEAD + BEAT * 1.2);
  expect(drums.every((at) => onBeat((at - START) / BEAT))).toBe(true);
});

it('murmurs during a pause, sleeps when it lasts, and comes back', () => {
  const { voices, scenes, wait, player, context } = setup();
  wait(1);
  player.murmur = true;
  const before = voices.length;
  wait(1);
  expect(scenes.at(-1)![0]).toBe(MURMUR_LEVEL);
  expect(onBeat((scenes.at(-1)![1] - START) / BEAT)).toBe(true);
  expect(voices.slice(before).every(({ level }) => level < 0.5)).toBe(true);
  wait(MURMUR_BARS * 4 * BEAT + 2);
  const asleep = voices.length;
  wait(5);
  expect(voices.length).toBe(asleep);
  expect(context.sources.size).toBe(0);
  player.murmur = false;
  wait(0.2);
  expect(scenes.at(-1)![0]).toBe(1);
  expect(voices.length).toBeGreaterThan(asleep);
});

describe('at the end', () => {
  it('plays a short figure from the next beat, then nothing', () => {
    const { voices, wait, player, mixer, context } = setup();
    wait(1.3);
    const before = voices.length;
    player.finish('won');
    player.finish('lost'); // only one end
    const figure = voices.slice(before);
    expect(figure).toHaveLength(1);
    expect(onBeat((figure[0].at - START) / BEAT)).toBe(true);
    expect(figure[0].at - context.currentTime).toBeLessThan(AHEAD + BEAT);
    wait(6);
    expect(voices.length).toBe(before + 1);
    expect(mixer.voices).toBe(0);
    expect(context.sources.size).toBe(0);
  });

  it('fades when the round is left', () => {
    const { voices, wait, player, mixer, context } = setup();
    wait(1.3);
    player.close();
    const before = voices.length;
    wait(1.5);
    expect(voices.length).toBe(before);
    expect(mixer.voices).toBe(0);
    expect(context.sources.size).toBe(0);
  });
});

it('goes on from now after the page was busy, instead of playing the late notes together', () => {
  const { voices, context } = setup();
  const before = voices.length;
  context.run(3, true);
  vi.advanceTimersByTime(60);
  const late = voices.slice(before);
  expect(late.every(({ at }) => at >= context.currentTime)).toBe(true);
  expect(late.length).toBeLessThanOrEqual(4);
});

it('never plays more sounds together than a phone can bear', () => {
  const { context, audio } = createTestAudio();
  const mixer = createMixer(audio);
  const buffer = createSamples(audio).note('bells', 72).buffer;
  for (let i = 0; i < MAX_VOICES + 20; i++) mixer.effects.play({ buffer, at: 0, level: 0.1, rate: 1 });
  expect(mixer.voices).toBe(MAX_VOICES);
  context.run(3, true);
  expect(mixer.voices).toBe(0);
});

it('stops everything in a few hundredths of a second, without a click', () => {
  const { context, mixer, wait, voices, player } = setup(chooseWorld({ mood: 'thoughtful' }));
  wait(3);
  expect(voices.length).toBeGreaterThan(0);
  const [before] = context.run(0.1);
  expect(measure(before).peak).toBeGreaterThan(0.01);
  player.stop();
  mixer.cut();
  expect(mixer.voices).toBe(0);
  const [after] = context.run(0.05);
  const steps = (samples: Float32Array) => samples.reduce((most, value, i) => Math.max(most, i ? Math.abs(value - samples[i - 1]) : 0), 0);
  expect(steps(after)).toBeLessThanOrEqual(steps(before) * 1.5);
  expect(measure(after.subarray(after.length / 2)).peak).toBeLessThan(0.001);
  expect(context.sources.size).toBe(0);
  expect(measure(context.run(1)[0]).peak).toBe(0);
});
