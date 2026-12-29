/** Four effects of the platform games. `effects.ts` has those that they share with the others. */
import type { Effect } from '@sentropic/sound/engine';
import { frequencyOf } from '@sentropic/sound/notes';
import { addGlide, addNoise, addPartials, addRoom, finish, samplesFor } from '@sentropic/sound/synthesis';

const sound = (seconds: number, fillIn: (out: Float32Array) => void) => () => {
  const out = samplesFor(seconds);
  fillIn(out);
  return finish(out, 0.002, Math.min(0.05, seconds / 3));
};

export const PLATFORM = {
  // A coil lets go: two strips of steel hardly out of tune, whose beating slows down as they rise.
  spring: {
    level: 0.28,
    tuned: true,
    make: sound(0.5, (out) => {
      addGlide(out, frequencyOf(55), frequencyOf(67), 0.035, 1, 0.4);
      addGlide(out, frequencyOf(55.7), frequencyOf(67.2), 0.035, 0.7, 0.4);
      addGlide(out, frequencyOf(74), frequencyOf(86), 0.05, 0.25, 0.2);
      addNoise(out, { level: 0.3, decay: 0.02, low: 900, high: 4000 });
    }),
  },
  // A key turned in a small tin toy: five teeth, each one a little higher and closer than the one before.
  crank: {
    level: 0.24,
    make: sound(0.42, (out) => {
      [0, 0.095, 0.18, 0.255, 0.32].forEach((from, i) => {
        const base = 620 * 1.07 ** i;
        addPartials(out, [{ frequency: base, level: 0.7 + i * 0.07, decay: 0.045 }, { frequency: base * 2.7, level: 0.35, decay: 0.025 }], from);
        addNoise(out, { level: 0.35, decay: 0.012, low: 1200, high: 5000, from });
      });
    }),
  },
  // Old wood that bends: small slips, closer and closer, then it holds. Said before something strikes.
  creak: {
    level: 0.32,
    duck: 0.7,
    make: sound(0.75, (out) => {
      for (let from = 0, i = 0; from < 0.55; i++) {
        const force = Math.sin((Math.PI * (from + 0.06)) / 0.68);
        const wood = 230 + 170 * from;
        addPartials(out, [{ frequency: wood, level: force, decay: 0.06 }, { frequency: wood * 2.42, level: force * 0.5, decay: 0.035 }, { frequency: wood * 4.1, level: force * 0.2, decay: 0.02 }], from);
        from += 0.05 - 0.032 * (from / 0.55) + 0.006 * (i % 3);
      }
      addRoom(out, 0.2, 0.4);
    }),
  },
  // A flame blown out: a short breath that falls, and nothing after it.
  puff: {
    level: 0.32,
    make: sound(0.32, (out) => {
      addNoise(out, { level: 1, decay: 0.2, low: 250, high: 1500, attack: 0.025 });
      addNoise(out, { level: 0.4, decay: 0.09, low: 1500, high: 4000, attack: 0.01 });
      addGlide(out, 260, 95, 0.05, 0.35, 0.22);
    }),
  },
} as const satisfies Record<string, Effect>;
