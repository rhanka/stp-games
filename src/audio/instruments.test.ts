import { describe, expect, it } from 'vitest';
import { INSTRUMENTS } from '@sentropic/sound/instruments';
import { frequencyOf } from '@sentropic/sound/notes';
import { RATE } from '@sentropic/sound/synthesis';
import { measure } from '@sentropic/sound/testing';
import { EFFECTS } from './effects';

/** Strength of one frequency in the first half second. */
function strength(samples: Float32Array, frequency: number): number {
  let [re, im] = [0, 0];
  const count = Math.min(samples.length, RATE / 2);
  for (let i = 0; i < count; i++) {
    const window = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / count);
    re += window * samples[i] * Math.cos((2 * Math.PI * frequency * i) / RATE);
    im += window * samples[i] * Math.sin((2 * Math.PI * frequency * i) / RATE);
  }
  return Math.hypot(re, im);
}

const MAJOR = [0, 2, 4, 5, 7, 9, 11];

/** The strongest pitch between two others, around a time, and how strong it is. */
function heardAt(samples: Float32Array, time: number, low: number, high: number) {
  const part = samples.subarray(Math.round((time - 0.03) * RATE), Math.round((time + 0.03) * RATE));
  let best = { pitch: low, force: 0 };
  for (let pitch = low; pitch <= high; pitch += 0.05) {
    const force = strength(part, frequencyOf(pitch));
    if (force > best.force) best = { pitch, force };
  }
  return best;
}
/** To the nearest quarter of a tone, as the ear judges a note. */
const quarter = (pitch: number) => Math.round(pitch * 2) / 2;

const expectClean = (samples: Float32Array) => {
  expect(samples.every(Number.isFinite)).toBe(true);
  expect(measure(samples).peak).toBeCloseTo(1, 5);
};
/** A sound that starts or ends far from zero clicks. */
const expectNoClick = (samples: Float32Array) => {
  expect(Math.abs(samples[0])).toBeLessThan(1e-6);
  expect(Math.abs(samples[samples.length - 1])).toBeLessThan(1e-3);
};

describe.each(Object.entries(INSTRUMENTS))('%s', (_, instrument) => {
  const { range, held, make } = { held: undefined, ...instrument };
  const pitches = range ? [range[0], Math.round((range[0] + range[1]) / 2), range[1]] : [0];

  it('makes clean samples, always the same', () => {
    for (const pitch of pitches) {
      const samples = make(pitch);
      expectClean(samples);
      if (held === undefined) expectNoClick(samples);
      // A held sound goes on from its last sample to its first one.
      else expect(Math.abs(samples[0] - samples[samples.length - 1])).toBeLessThan(0.2);
    }
    expect(make(pitches[0])).toEqual(make(pitches[0]));
  });

  it.runIf(range)('plays in tune', () => {
    for (const pitch of pitches) {
      const samples = make(pitch);
      const right = strength(samples, frequencyOf(pitch));
      if (pitch >= 48) for (const cents of [-50, 50]) expect(strength(samples, frequencyOf(pitch + cents / 100))).toBeLessThan(right);
      expect(right).toBeGreaterThan(strength(samples, frequencyOf(pitch + 1)));
      expect(right).toBeGreaterThan(strength(samples, frequencyOf(pitch - 1)));
    }
  });
});

it.each(Object.entries(EFFECTS))('makes the effect %s: short, clean, without a click', (_, { make, level }) => {
  const samples = make();
  expectClean(samples);
  expectNoClick(samples);
  expect(samples.length / RATE).toBeLessThanOrEqual(1.5);
  expect(level).toBeLessThanOrEqual(0.5);
});

it.each(Object.entries(EFFECTS).filter(([, { tuned }]) => tuned === true))('keeps the effect %s in the major scale, whatever its turn', (_, { make, steps = [0] }) => {
  const samples = make();
  // Every quarter of a tone, from C3 to C7: a false note would be the strongest between two of the right ones.
  const pitches = Array.from({ length: 97 }, (_, i) => 48 + i / 2);
  const force = pitches.map((pitch) => strength(samples, frequencyOf(pitch)));
  const strongest = pitches[force.indexOf(Math.max(...force))];
  for (const step of steps) expect(MAJOR).toContain((strongest + step) % 12);
});

/** For each glide, the seconds where its bubbles start. */
const BUBBLES: Readonly<Record<string, readonly number[]>> = { dive: [0.5, 0.72, 0.88] };

it.each(Object.entries(EFFECTS).filter(([, { tuned }]) => tuned === 'glide'))('takes the glide %s from a note of the major scale to another, with bubbles in tune', (name, { make }) => {
  const samples = make();
  const pitchAt = (time: number) => heardAt(samples, time, 45, 71).pitch;
  // It never rests on the way: a note between two others is only passed.
  const way = [0.05, 0.15, 0.25, 0.35, 0.45].map(pitchAt);
  for (let i = 1; i < way.length; i++) expect(way[i - 1] - way[i]).toBeGreaterThan(0.5);
  // It comes nearer to its last note by the same share in the same time: three moments, away from the bubbles, tell both ends. The echo
  // moves each measure a little, up or down, so the middle one of seven is kept.
  const wait = 0.6;
  const measures = [0.04, 0.05, 0.06, 0.07, 0.08, 0.09, 0.1].map((first) => {
    const [a, b, c] = [0, 1, 2].map((i) => frequencyOf(pitchAt(first + i * wait)));
    const end = (a * c - b * b) / (a + c - 2 * b);
    return [end + (a - end) * ((a - end) / (b - end)) ** (first / wait), end];
  });
  const ends = [0, 1].map((side) => {
    const frequency = measures.map((both) => both[side]).sort((one, other) => one - other)[3];
    return quarter(69 + 12 * Math.log2(frequency / 440));
  });
  for (const pitch of ends) expect(MAJOR).toContain(pitch % 12);
  expect(BUBBLES[name].length).toBeGreaterThan(0);
  for (const from of BUBBLES[name]) {
    // It covers the glide when it comes, then stops on its note.
    expect(heardAt(samples, from + 0.03, 72, 96).force).toBeGreaterThan(heardAt(samples, from + 0.03, 45, 71).force);
    expect(MAJOR).toContain(quarter(heardAt(samples, from + 0.07, 72, 96).pitch) % 12);
  }
});
