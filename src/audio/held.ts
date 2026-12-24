/** The sounds that last: samples that go round. All of them are low, for they are heard for minutes: the music and the effects are over them. */
import type { HeldSound } from '../core/contract';
import type { Effect } from './engine';
import { loopOf, noiseLoop } from './synthesis';

/** A small motor: a low note and all that is over it, uneven, so that it growls instead of singing. Its halves make it beat like four strokes. */
const STROKES = [0.5, 0.35, 1, 0.75, 0.4, 0.62, 0.3, 0.42, 0.22, 0.3, 0.16, 0.18, 0.12, 0.14, 0.1, 0.11, 0.08, 0.08];

export const HELD: Readonly<Record<HeldSound, Effect>> = {
  motor: { level: 0.065, make: () => loopOf(0.5, STROKES.map((level, i) => ({ frequency: 46 * (i + 1), level }))) },
  // Rubber on the road: a breath with a voice in it.
  tyres: {
    level: 0.045,
    make: () => {
      const out = noiseLoop(1, 700, 2600);
      loopOf(1, [{ frequency: 910, level: 1 }, { frequency: 937, level: 0.8 }, { frequency: 1384, level: 0.4 }]).forEach((value, i) => { out[i] = out[i] * 0.75 + value * 0.25; });
      return out;
    },
  },
  wind: { level: 0.05, make: () => noiseLoop(1.6, 250, 1300) },
};
