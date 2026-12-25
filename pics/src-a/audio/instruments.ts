/** The instruments. Each one makes the samples of one note; the mixer then plays them, a semitone higher or lower if needed. */
import { frequencyOf } from './notes.js';
import { addGlide, addNoise, addPartials, addRoom, finish, loopOf, type Partial, RATE, samplesFor } from './synthesis.js';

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

/** Glide: a round electric voice that slides up into its note, then trembles a little. */
function glide(pitch: number): Float32Array {
  const out = samplesFor(1.9);
  const turn = (2 * Math.PI * frequencyOf(pitch)) / RATE;
  // Less edge on the high notes, whose harmonics would fold back.
  const edge = Math.max(0.4, 1.8 - (pitch - 48) / 32);
  let phase = 0;
  let below = 0.16; // under three semitones
  const close = Math.exp(-1 / (RATE * 0.028));
  for (let i = 0; i < out.length; i++) {
    const time = i / RATE;
    phase += turn * (1 - below + 0.004 * Math.min(1, time * 2) * Math.sin(34 * time));
    below *= close;
    out[i] = Math.tanh(edge * Math.sin(phase)) * (0.7 + 0.3 * Math.exp(-time * 6));
  }
  addRoom(out, 0.18, 0.6);
  return finish(out, 0.008, 0.3);
}

/** Slap bass: the thumb on the string, then a tone with a hollow in the middle. */
function slap(pitch: number): Float32Array {
  const ring = Math.min(1.3, shorter(pitch, 1, 40));
  const out = samplesFor(ring);
  addPartials(out, harmonics(pitch, 18, (n) => Math.sin(n * 0.42) / n ** 0.75, (n) => ring / (1 + 0.5 * (n - 1))));
  addNoise(out, { level: 0.5, decay: 0.014, low: 900, high: 5000 });
  return finish(out, 0.002, 0.06);
}

/** Two saws hardly out of tune. `close`: how much sooner the high harmonics go, as when a filter closes. */
function saws(pitch: number, ring: number, close: number, odd = false): Float32Array {
  const out = samplesFor(Math.min(1.9, ring));
  const count = Math.min(26, Math.floor(6500 / frequencyOf(pitch)));
  const waves = harmonics(pitch, count, (n) => (odd && n % 2 === 0 ? 0.12 : 1) / n, (n) => ring / (1 + close * (n - 1)));
  addPartials(out, waves);
  addPartials(out, waves.map((wave) => ({ ...wave, frequency: wave.frequency * 1.004, level: wave.level * 0.7 })));
  return out;
}

/** Synth: a short saw whose filter closes at once. For a bass, an arpeggio or a chord. */
const synth = (pitch: number) => finish(saws(pitch, shorter(pitch, 1.4, 48), 0.45), 0.002, 0.06);

/** Saw lead: bright and wide, held as long as the note. */
function saw(pitch: number): Float32Array {
  const out = saws(pitch, 9, 0.35);
  addRoom(out, 0.16, 0.5);
  return finish(out, 0.006, 0.25);
}

/** Hollow lead: odd harmonics, as a clarinet or an old arcade. */
function hollow(pitch: number): Float32Array {
  const out = saws(pitch, 6, 0.5, true);
  addRoom(out, 0.14, 0.5);
  return finish(out, 0.004, 0.25);
}

/** Electric guitar, clean, with the spring and the slow tremble of an old amplifier. */
function twang(pitch: number): Float32Array {
  const ring = Math.min(1.9, shorter(pitch, 2));
  const out = samplesFor(ring);
  addPartials(out, harmonics(pitch, 20, (n) => Math.sin(n * 0.31) / n ** 0.9, (n) => ring / (1 + 0.16 * (n - 1)), 0.00005));
  addNoise(out, { level: 0.25, decay: 0.012, low: 1200, high: 6000 });
  for (let i = 0; i < out.length; i++) out[i] *= 1 - 0.14 * Math.sin((2 * Math.PI * 6.5 * i) / RATE);
  addRoom(out, 0.4, 1);
  return finish(out, 0.0015, 0.12);
}

/** The same strings through a hot amplifier: they hold, and the edges are round. */
function drive(pitch: number): Float32Array {
  const out = samplesFor(1.9);
  addPartials(out, harmonics(pitch, 12, (n) => 1 / n, (n) => 7 / (1 + 0.4 * (n - 1))));
  let soft = 0;
  for (let i = 0; i < out.length; i++) {
    soft += 0.55 * (Math.tanh(2.6 * out[i]) - soft);
    out[i] = soft;
  }
  addNoise(out, { level: 0.2, decay: 0.012, low: 900, high: 4000 });
  addRoom(out, 0.15, 0.5);
  return finish(out, 0.003, 0.2);
}

/** Brass section: a short, bright attack, for stabs and calls. */
function brass(pitch: number): Float32Array {
  const out = saws(pitch, 5, 0.3);
  const rise = 0.028 * RATE;
  // The edge comes after the breath, then half of it goes.
  for (let i = 0, soft = 0; i < out.length; i++) {
    soft += (0.12 + 0.5 * Math.min(1, i / rise) * (0.45 + 0.55 * Math.exp(-i / RATE / 0.12))) * (out[i] - soft);
    out[i] = soft;
  }
  addRoom(out, 0.18, 0.6);
  return finish(out, 0.012, 0.2);
}

/** Organ of a dance hall: pipes that start at once, with a click. */
function organ(pitch: number): Float32Array {
  const out = samplesFor(1.9);
  const base = frequencyOf(pitch);
  addPartials(out, [[1, 1], [2, 0.7], [3, 0.55], [4, 0.3], [6, 0.18], [8, 0.12]].map(([n, level]) => ({ frequency: base * n, level, decay: 20 })));
  addNoise(out, { level: 0.25, decay: 0.01, low: 900, high: 4000 });
  for (let i = 0; i < out.length; i++) out[i] *= 1 - 0.1 * Math.sin((2 * Math.PI * 6.2 * i) / RATE);
  addRoom(out, 0.15, 0.6);
  return finish(out, 0.003, 0.2);
}

/** Steel drum: a pan of hammered metal, sweet and a little sour. */
function steel(pitch: number): Float32Array {
  const ring = Math.min(1.5, shorter(pitch, 1.3, 66));
  const out = samplesFor(ring);
  const base = frequencyOf(pitch);
  addPartials(out, [[1, 1, 1], [2.004, 0.75, 0.7], [3.01, 0.3, 0.45], [4.05, 0.22, 0.3], [5.9, 0.12, 0.12]]
    .map(([n, level, share]) => ({ frequency: base * n, level, decay: ring * share })));
  addNoise(out, { level: 0.2, decay: 0.012, low: 800, high: 5000 });
  addRoom(out, 0.22, 0.7);
  return finish(out, 0.0015, 0.08);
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
  pluck: tuned(36, 92, 0.25, pluck),
  marimba: tuned(45, 96, 0.3, marimba),
  bells: tuned(67, 103, 0.6, bells),
  bass: tuned(28, 65, 0.08, bass),
  horns: tuned(50, 82, 0.07, horns),
  glide: tuned(48, 94, 0.09, glide),
  slap: tuned(28, 67, 0.05, slap),
  synth: tuned(28, 96, 0.06, synth),
  saw: tuned(48, 94, 0.09, saw),
  hollow: tuned(48, 96, 0.08, hollow),
  twang: tuned(40, 91, 0.12, twang),
  drive: tuned(40, 88, 0.07, drive),
  brass: tuned(48, 92, 0.07, brass),
  organ: tuned(48, 93, 0.06, organ),
  steel: tuned(55, 96, 0.2, steel),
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
  // The drums of the lively pieces. A hard kick, whose knock is heard on a small loudspeaker, and a snare with a body.
  punch: drum(0.3, 0.06, (out) => {
    addGlide(out, 260, 54, 0.022, 1, 0.34);
    addPartials(out, [{ frequency: 330, level: 0.3, decay: 0.04 }]);
    addNoise(out, { level: 0.45, decay: 0.012, low: 900, high: 5000 });
  }),
  crack: drum(0.26, 0.05, (out) => {
    addGlide(out, 330, 205, 0.015, 0.75, 0.14);
    addNoise(out, { level: 1.1, decay: 0.2, low: 1100, high: 8000 });
    addNoise(out, { level: 0.6, decay: 0.03, low: 400, high: 3000 });
  }),
  clap: drum(0.24, 0.05, (out) => {
    for (const [from, decay] of [[0, 0.025], [0.011, 0.025], [0.023, 0.2]]) addNoise(out, { level: 1, decay, low: 900, high: 3500, from });
  }),
  open: drum(0.34, 0.08, (out) => addNoise(out, { level: 1, decay: 0.36, low: 5000, high: 10000 })),
  crash: drum(1.2, 0.3, (out) => {
    addNoise(out, { level: 1, decay: 1.4, low: 3200, high: 10000 });
    addPartials(out, [{ frequency: 3140, level: 0.05, decay: 0.8 }, { frequency: 4370, level: 0.05, decay: 0.7 }]);
  }),
  conga: drum(0.22, 0.05, (out) => {
    addGlide(out, 330, 262, 0.02, 1, 0.26);
    addNoise(out, { level: 0.25, decay: 0.02, low: 500, high: 3000 });
  }),
  bongo: drum(0.16, 0.04, (out) => {
    addGlide(out, 560, 452, 0.012, 1, 0.13);
    addNoise(out, { level: 0.2, decay: 0.012, low: 700, high: 4000 });
  }),
  cowbell: drum(0.26, 0.05, (out) => addPartials(out, [[562, 1], [845, 0.8], [1690, 0.3], [2535, 0.2]].map(([frequency, level]) => ({ frequency, level, decay: 0.24 })))),
  // A breath that swells for two seconds, then stops short on the next section.
  sweep: drum(1.6, 0.02, (out) => {
    addNoise(out, { level: 1, decay: 60, low: 1500, high: 8000, attack: 1.6 });
  }),
} as const satisfies Record<string, Instrument>;

export type InstrumentId = keyof typeof INSTRUMENTS;
