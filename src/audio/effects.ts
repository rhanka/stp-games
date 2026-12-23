/** The effects: one short sound for each word of `SoundEffect`. Those with notes are in C, and move to the key of the music. */
import type { SoundEffect } from '../core/contract';
import { frequencyOf } from './notes';
import { addGlide, addNoise, addPartials, addRoom, finish, samplesFor } from './synthesis';

interface Effect {
  readonly level: number;
  /** True when it has notes, which must agree with the music. */
  readonly tuned?: boolean;
  make(): Float32Array;
}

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

export const EFFECTS: Readonly<Record<SoundEffect, Effect>> = {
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
    tuned: true,
    make: sound(0.5, (out) => {
      chime(out, 79, 0.8, 0.3);
      chime(out, 84, 1, 0.45, 0.07);
    }),
  },
  error: {
    level: 0.32,
    tuned: true,
    // Low and round, never a buzzer: it says "not there", not "wrong".
    make: sound(0.32, (out) => {
      chime(out, 55, 1, 0.18);
      chime(out, 52, 1, 0.22, 0.11);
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
