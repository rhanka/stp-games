/** The instruments. Each one makes the samples of one note; the mixer then plays them, a semitone higher or lower if needed. */
import { frequencyOf } from './notes';
import { addGlide, addNoise, addPartials, addRoom, finish, loopOf, type Partial, RATE, samplesFor } from './synthesis';

export interface Instrument {
  /** Lowest and highest pitch that sound well. Null for a drum, which has a single sound. */
  readonly range: readonly [low: number, high: number] | null;
  /** Seconds to die away once the note is over. */
  readonly release: number;
  /** Seconds to rise, for a held sound that has no beginning of its own. It is then repeated as long as the note lasts. */
  readonly held?: number;
  make(pitch: number): Float32Array;
}

const range = (count: number) => Array.from({ length: count }, (_, i) => i + 1);

/** High notes die sooner than low ones. */
const shorter = (pitch: number, seconds: number, from = 60) => seconds * 2 ** ((from - pitch) / 24);

function harmonics(pitch: number, count: number, level: (n: number) => number, decay: (n: number) => number, stiffness = 0): Partial[] {
  const base = frequencyOf(pitch);
  return range(count).map((n) => ({ frequency: base * n * Math.sqrt(1 + stiffness * n * n), level: level(n), decay: decay(n) }));
}

/** Soft piano: a felt hammer, two strings hardly out of tune, a small room. */
function piano(pitch: number): Float32Array {
  const ring = Math.min(4, shorter(pitch, 3.4));
  const out = samplesFor(ring);
  const strings = harmonics(pitch, 8, (n) => n ** -1.7, (n) => ring / (1 + 0.22 * (n - 1)), 0.0003);
  addPartials(out, strings);
  addPartials(out, strings.map(({ frequency, level, decay }) => ({ frequency: frequency * 1.0006, level: level * 0.6, decay: decay * 0.6 })));
  addNoise(out, { level: 0.25, decay: 0.05, low: 80, high: 700 });
  addRoom(out, 0.35, 1.2);
  return finish(out, 0.005, 0.12);
}

/** Plucked string, between a harp and a ukulele. */
function pluck(pitch: number): Float32Array {
  const ring = Math.min(2.2, shorter(pitch, 1.5));
  const out = samplesFor(ring);
  addPartials(out, harmonics(pitch, 14, (n) => Math.sin(n * Math.PI * 0.21) / n ** 1.15, (n) => ring / (1 + 0.3 * (n - 1)), 0.00008));
  addNoise(out, { level: 0.12, decay: 0.02, low: 600, high: 4000 });
  addRoom(out, 0.2, 0.7);
  return finish(out, 0.0015, 0.06);
}

/** Marimba: a wooden bar tuned with its fourth and tenth harmonics. */
function marimba(pitch: number): Float32Array {
  const ring = Math.min(1.8, shorter(pitch, 1.1));
  const out = samplesFor(ring);
  const base = frequencyOf(pitch);
  addPartials(out, [
    { frequency: base, level: 1, decay: ring },
    { frequency: base * 3.98, level: 0.28, decay: ring * 0.28 },
    { frequency: base * 9.6, level: 0.1, decay: ring * 0.08 },
  ]);
  addNoise(out, { level: 0.2, decay: 0.018, low: 300, high: 2500 });
  addRoom(out, 0.15, 0.5);
  return finish(out, 0.0015, 0.06);
}

/** Bells: the bars of a glockenspiel, struck softly. */
function bells(pitch: number): Float32Array {
  const ring = Math.min(2.4, shorter(pitch, 2.2, 72));
  const out = samplesFor(ring);
  const base = frequencyOf(pitch);
  addPartials(out, [
    { frequency: base, level: 1, decay: ring },
    { frequency: base * 1.0015, level: 0.35, decay: ring * 0.9 },
    { frequency: base * 2.76, level: 0.2, decay: ring * 0.4 },
    { frequency: base * 5.4, level: 0.08, decay: ring * 0.15 },
  ]);
  addRoom(out, 0.3, 1);
  return finish(out, 0.002, 0.1);
}

/** Double bass, plucked. The upper harmonics let a small loudspeaker tell the note. */
function bass(pitch: number): Float32Array {
  const ring = Math.min(1.6, shorter(pitch, 1.3, 40));
  const out = samplesFor(ring);
  addPartials(out, harmonics(pitch, 8, (n) => [1, 0.75, 0.42, 0.24, 0.14, 0.08, 0.05, 0.03][n - 1], (n) => ring / (1 + 0.35 * (n - 1))));
  addNoise(out, { level: 0.1, decay: 0.03, low: 100, high: 900 });
  return finish(out, 0.004, 0.08);
}

/** Horns: the high harmonics come after the low ones, which makes the sound of a brass. */
function horns(pitch: number): Float32Array {
  const seconds = 2.2;
  const out = samplesFor(seconds);
  const base = frequencyOf(pitch);
  const blow = out.map((_, i) => 0.72 + 0.28 * Math.exp(-i / RATE / 0.15));
  for (const n of range(10)) {
    const frequency = base * n;
    if (frequency > 5000) break;
    const strength = (n < 4 ? 1 : 0.9 ** (n * 1.6)) / n;
    const close = Math.exp(-1 / (RATE * (0.016 + 0.009 * n)));
    for (const [detune, share] of [[0.9988, 0.5], [1.0012, 0.5]]) {
      const angle = (2 * Math.PI * frequency * detune) / RATE;
      const a = 2 * Math.cos(angle);
      let before = 0;
      let current = Math.sin(angle);
      let closed = close;
      for (let i = 1; i < out.length; i++) {
        out[i] += strength * share * current * (1 - closed) * (1 - closed) * blow[i];
        closed *= close;
        const next = a * current - before;
        before = current;
        current = next;
      }
    }
  }
  return finish(out, 0.006, 0.3);
}

/** Pad: a quiet choir of sines that beat slowly together. */
function pad(pitch: number): Float32Array {
  const base = frequencyOf(pitch);
  return loopOf(3, [1, 2, 3, 4].flatMap((n) => [0.9975, 1, 1.0025].map((detune) => ({ frequency: base * n * detune, level: n ** -1.9 / 3 }))));
}

const drum = (seconds: number, release: number, fillIn: (out: Float32Array) => void): Instrument => ({
  range: null,
  release: 0.05,
  make() {
    const out = samplesFor(seconds);
    fillIn(out);
    return finish(out, 0.001, release);
  },
});

const tuned = (low: number, high: number, release: number, make: (pitch: number) => Float32Array, held?: number): Instrument =>
  ({ range: [low, high], release, held, make });

export const INSTRUMENTS = {
  piano: tuned(36, 91, 0.35, piano),
  pluck: tuned(36, 91, 0.25, pluck),
  marimba: tuned(45, 96, 0.3, marimba),
  bells: tuned(67, 103, 0.6, bells),
  bass: tuned(28, 65, 0.08, bass),
  horns: tuned(50, 82, 0.07, horns),
  pad: tuned(45, 79, 0.7, pad, 0.5),
  kick: drum(0.28, 0.05, (out) => {
    addGlide(out, 130, 52, 0.03, 1, 0.3);
    addNoise(out, { level: 0.15, decay: 0.02, low: 200, high: 2000 });
  }),
  snare: drum(0.2, 0.04, (out) => {
    addNoise(out, { level: 1, decay: 0.16, low: 900, high: 6000 });
    addPartials(out, [{ frequency: 196, level: 0.35, decay: 0.12 }]);
  }),
  hat: drum(0.09, 0.02, (out) => addNoise(out, { level: 1, decay: 0.07, low: 5000, high: 10000 })),
  shaker: drum(0.12, 0.03, (out) => addNoise(out, { level: 1, decay: 0.12, low: 3000, high: 8000, attack: 0.02 })),
  wood: drum(0.14, 0.03, (out) => {
    addPartials(out, [{ frequency: 870, level: 1, decay: 0.09 }, { frequency: 1420, level: 0.5, decay: 0.05 }]);
  }),
  tom: drum(0.35, 0.06, (out) => {
    addGlide(out, 190, 118, 0.05, 1, 0.35);
    addNoise(out, { level: 0.12, decay: 0.03, low: 200, high: 1500 });
  }),
} as const satisfies Record<string, Instrument>;

export type InstrumentId = keyof typeof INSTRUMENTS;
