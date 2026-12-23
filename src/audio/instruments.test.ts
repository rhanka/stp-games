import { describe, expect, it } from 'vitest';
import { EFFECTS } from './effects';
import { INSTRUMENTS } from './instruments';
import { frequencyOf } from './notes';
import { RATE } from './synthesis';
import { measure } from './testing';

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

it.each(Object.entries(EFFECTS).filter(([, { tuned }]) => tuned))('keeps the effect %s in the major scale, whatever its turn', (_, { make, steps = [0] }) => {
  const samples = make();
  // Every quarter of a tone, from C3 to C7: a false note would be the strongest between two of the right ones.
  const pitches = Array.from({ length: 97 }, (_, i) => 48 + i / 2);
  const force = pitches.map((pitch) => strength(samples, frequencyOf(pitch)));
  const strongest = pitches[force.indexOf(Math.max(...force))];
  for (const step of steps) expect([0, 2, 4, 5, 7, 9, 11]).toContain((strongest + step) % 12);
});
