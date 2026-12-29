/** The effects: one short sound for each word of `SoundEffect`, and two for the end of a round without music. Those with notes are in C, and move to the key of the music. */
import type { Effect, Ending } from '@sentropic/sound/engine';
import { frequencyOf } from '@sentropic/sound/notes';
import { addGlide, addNoise, addPartials, addRoom, finish, samplesFor } from '@sentropic/sound/synthesis';
import type { PitchedEffect, SoundEffect } from '../core/contract';
import { PLATFORM } from './platform';

export type EffectName = Exclude<SoundEffect, PitchedEffect> | Ending;

const sound = (seconds: number, fillIn: (out: Float32Array) => void) => () => {
  const out = samplesFor(seconds);
  fillIn(out);
  return finish(out, 0.002, Math.min(0.05, seconds / 3));
};

/** One wooden piece set down. */
function knock(out: Float32Array, frequency: number, level: number, from = 0) {
  addPartials(out, [
    { frequency, level, decay: 0.09 },
    { frequency: frequency * 2.3, level: level * 0.45, decay: 0.05 },
    { frequency: frequency * 4.1, level: level * 0.15, decay: 0.03 },
  ], from);
  addNoise(out, { level: level * 0.25, decay: 0.02, low: 200, high: 2500, from });
}

function chime(out: Float32Array, pitch: number, level: number, decay: number, from = 0) {
  const frequency = frequencyOf(pitch);
  addPartials(out, [
    { frequency, level, decay },
    { frequency: frequency * 2, level: level * 0.25, decay: decay * 0.6 },
    { frequency: frequency * 2.76, level: level * 0.12, decay: decay * 0.3 },
  ], from);
}

export const EFFECTS: Readonly<Record<EffectName, Effect>> = {
  tap: { level: 0.22, make: sound(0.07, (out) => knock(out, 760, 1)) },
  move: { level: 0.42, make: sound(0.14, (out) => knock(out, 340, 1)) },
  capture: {
    level: 0.5,
    make: sound(0.24, (out) => {
      knock(out, 420, 0.7);
      knock(out, 250, 1, 0.075);
    }),
  },
  card: {
    level: 0.4,
    make: sound(0.13, (out) => {
      addNoise(out, { level: 1, decay: 0.12, low: 1200, high: 5000, attack: 0.03 });
      addNoise(out, { level: 0.5, decay: 0.03, low: 200, high: 1500, from: 0.07 });
    }),
  },
  hop: { level: 0.3, make: sound(0.18, (out) => addGlide(out, 300, 620, 0.05, 1, 0.2)) },
  pickup: {
    level: 0.32,
    duck: 0.6,
    tuned: true,
    make: sound(0.5, (out) => {
      chime(out, 79, 0.8, 0.3);
      chime(out, 84, 1, 0.45, 0.07);
    }),
  },
  error: {
    level: 0.32,
    duck: 0.6,
    tuned: true,
    // Low and round, never a buzzer: it says "not there", not "wrong".
    make: sound(0.32, (out) => {
      chime(out, 55, 1, 0.18);
      chime(out, 52, 1, 0.22, 0.11);
    }),
  },
  // The flippers of a pinball: heard at each press, so hardly more than the finger on the wood.
  flip: { level: 0.16, make: sound(0.09, (out) => knock(out, 210, 1)) },
  // Three tones of a bell or of a pipe, far apart: what they say is always seen too.
  low: { level: 0.34, tuned: true, make: sound(0.75, (out) => chime(out, 60, 1, 0.5)) },
  middle: { level: 0.3, tuned: true, make: sound(0.65, (out) => chime(out, 67, 1, 0.42)) },
  high: { level: 0.26, tuned: true, make: sound(0.55, (out) => chime(out, 76, 1, 0.34)) },
  // A bumper. The notes of its steps agree with any music in a major key.
  bump: {
    level: 0.26,
    tuned: true,
    steps: [0, 4, 2, 7, 4, 9, 7, 2],
    make: sound(0.26, (out) => {
      chime(out, 67, 1, 0.16);
      knock(out, 300, 0.35);
    }),
  },
  // A bubble, a fruit or a ship that goes: a drop of water that ends on a note.
  pop: {
    level: 0.28,
    tuned: true,
    steps: [0, 7, 4, 9, 2, 7],
    make: sound(0.17, (out) => {
      addGlide(out, frequencyOf(65), frequencyOf(72), 0.012, 1, 0.13);
      chime(out, 84, 0.2, 0.08, 0.02);
    }),
  },
  // Twice the same note, in the middle: "look", without haste.
  warn: {
    level: 0.3,
    duck: 0.6,
    tuned: true,
    make: sound(0.4, (out) => {
      chime(out, 67, 1, 0.16);
      chime(out, 67, 0.8, 0.2, 0.17);
    }),
  },
  step: {
    level: 0.34,
    duck: 0.6,
    tuned: true,
    make: sound(1, (out) => {
      [67, 72, 76].forEach((pitch, i) => chime(out, pitch, 0.8 + i * 0.1, 0.35 + i * 0.15, i * 0.12));
      addRoom(out, 0.2, 0.5);
    }),
  },
  // Going under water: a long note that sinks, in a breath of air, then three bubbles that rise. They are louder than its end, so each one stops on a note.
  dive: {
    level: 0.34,
    tuned: 'glide',
    make: sound(1.4, (out) => {
      addGlide(out, frequencyOf(67), frequencyOf(48), 0.35, 1, 1);
      addNoise(out, { level: 0.5, decay: 0.8, low: 150, high: 700, attack: 0.15 });
      [79, 81, 84].forEach((pitch, i) => addGlide(out, frequencyOf(pitch - 12), frequencyOf(pitch), 0.012, 0.3, 0.14, [0.5, 0.72, 0.88][i]));
      addRoom(out, 0.2, 0.6);
    }),
  },
  // A ball of steel against what it meets: four matters, each one a little higher or lower every time.
  rubber: {
    level: 0.3,
    steps: [0, -1.4, 0.8, -0.6, 1.6, -2.1, 0.4],
    make: sound(0.14, (out) => {
      addGlide(out, 290, 165, 0.02, 1, 0.12);
      addNoise(out, { level: 0.35, decay: 0.025, low: 300, high: 1600 });
    }),
  },
  wood: {
    level: 0.24,
    steps: [0, 1.3, -1.1, 0.6, -2, 1.9, -0.5],
    make: sound(0.12, (out) => {
      knock(out, 470, 1);
      addPartials(out, [{ frequency: 3150, level: 0.2, decay: 0.03 }]);
    }),
  },
  // The two that ring follow the key of the music, like `bump`.
  brass: {
    level: 0.26,
    tuned: true,
    steps: [0, 4, 2, 7, 4, 9, 7, 2],
    make: sound(0.6, (out) => {
      chime(out, 72, 1, 0.5);
      addPartials(out, [{ frequency: frequencyOf(72) * 5.4, level: 0.16, decay: 0.09 }]);
      addNoise(out, { level: 0.2, decay: 0.015, low: 1500, high: 6000 });
    }),
  },
  glass: {
    level: 0.2,
    tuned: true,
    steps: [0, 7, 4, 2, 9, 4, 7, 2],
    make: sound(0.4, (out) => {
      chime(out, 84, 1, 0.3);
      addPartials(out, [{ frequency: frequencyOf(84) * 4.2, level: 0.22, decay: 0.05 }]);
      addNoise(out, { level: 0.2, decay: 0.01, low: 3000, high: 8000 });
    }),
  },
  // Something heavy comes down on its springs.
  thud: {
    level: 0.4,
    make: sound(0.3, (out) => {
      addGlide(out, 210, 74, 0.04, 1, 0.22);
      addNoise(out, { level: 0.7, decay: 0.12, low: 150, high: 1100 });
    }),
  },
  // Something large and soft is pushed back into the water.
  splash: {
    level: 0.34,
    make: sound(0.45, (out) => {
      addGlide(out, 330, 120, 0.06, 1, 0.28);
      addNoise(out, { level: 0.7, decay: 0.26, low: 250, high: 1800, attack: 0.01 });
      addGlide(out, 420, 840, 0.05, 0.35, 0.14, 0.2);
    }),
  },
  // A steam engine, far away: two short blows of the same three notes, that rise a little as the steam comes, in a breath of air.
  whistle: {
    level: 0.2,
    tuned: true,
    make: sound(1.1, (out) => {
      for (const [from, decay] of [[0, 0.35], [0.24, 0.9]]) {
        [72, 76, 79].forEach((pitch) => addGlide(out, frequencyOf(pitch - 0.7), frequencyOf(pitch), 0.03, 0.5, decay, from));
        addNoise(out, { level: 0.22, decay, low: 900, high: 3200, attack: 0.03, from });
      }
      addRoom(out, 0.25, 0.5);
    }),
  },
  // A bell of bronze, struck once with a soft hammer.
  bell: {
    level: 0.28,
    tuned: true,
    make: sound(1.4, (out) => {
      chime(out, 60, 1, 1.3);
      chime(out, 67, 0.35, 0.9);
      addRoom(out, 0.2, 0.6);
    }),
  },
  // A wind that comes out of a bag: it swells, goes by from low to high, and dies away. Air only, so it agrees with any music.
  gust: {
    level: 0.3,
    make: sound(0.9, (out) => {
      addNoise(out, { level: 1, decay: 0.45, low: 180, high: 700, attack: 0.12 });
      addNoise(out, { level: 0.7, decay: 0.5, low: 600, high: 1700, attack: 0.2, from: 0.14 });
      addRoom(out, 0.2, 0.5);
    }),
  },
  ...PLATFORM,
  // Two notes that come home: the round is over, and that is all it says.
  end: {
    level: 0.34,
    tuned: true,
    make: sound(1.3, (out) => {
      chime(out, 67, 0.8, 0.5);
      chime(out, 60, 1, 0.9, 0.24);
      addRoom(out, 0.25, 0.7);
    }),
  },
  win: {
    level: 0.4,
    tuned: true,
    make: sound(1.5, (out) => {
      [72, 76, 79, 84].forEach((pitch, i) => chime(out, pitch, i === 3 ? 1 : 0.8, i === 3 ? 1.1 : 0.6, i * 0.11));
      addRoom(out, 0.3, 0.9);
    }),
  },
};
