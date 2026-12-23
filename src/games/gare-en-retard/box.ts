/** The box of the shelf: the goat of the station in the cap of its chief, a ticket in its mouth, under the clock. Runs when the site is built. */
import type { BoxKit } from '../../core/box';

const [WOOL, SHADE, HORN, NAVY, BRASS] = ['#efe4cc', '#c9b394', '#6d5540', '#26355c', '#e9b64c'];

export function box({ room, block, ball, turned, rod, group }: BoxKit): void {
  room({ ground: '#2c5a4c', far: '#12302f', eye: [0.1, 1.75, 5.1], at: [0, 0.92, 0] });
  // The clock on its post: 23:12, the minute that everybody has missed.
  rod([0.78, 0, -0.75], [0.78, 1.4, -0.75], 0.06, NAVY);
  group({ at: [0.78, 1.7, -0.75], turn: [90, 0, 0] }, () => turned([0, -0.09, 0], [[0, 0], [0.5, 0], [0.5, 0.16], [0.44, 0.18], [0, 0.18]], NAVY));
  group({ at: [0.78, 1.7, -0.65], turn: [90, 0, 0] }, () => turned([0, 0, 0], [[0, 0], [0.42, 0], [0.42, 0.02], [0, 0.02]], { color: '#fff1c9', glow: 0.85 }));
  rod([0.78, 1.7, -0.6], [0.64, 1.94, -0.6], 0.035, NAVY);
  rod([0.78, 1.7, -0.58], [1.08, 1.6, -0.58], 0.025, '#c8402f');
  group({ at: [-0.32, 0, 0.35], turn: [0, 12, 0] }, () => {
    ball([0, 0.3, -0.35], [1.3, 1.1, 1], WOOL);
    ball([0, 0.62, -0.12], [0.66, 0.9, 0.62], WOOL);
    turned([0, 0.6, -0.08], [[0.3, 0], [0.42, 0.08], [0.3, 0.17]], '#c8402f'); // a scarf, for the night
    // The head, long, with its beard.
    ball([0, 1.16, 0.05], [0.78, 0.74, 0.7], WOOL);
    ball([0, 0.94, 0.36], [0.5, 0.46, 0.56], SHADE);
    ball([0, 0.62, 0.38], [0.2, 0.44, 0.18], WOOL);
    for (const side of [-1, 1]) {
      group({ at: [side * 0.47, 1.14, 0], turn: [0, 0, side * -18] }, () => ball([0, 0, 0], [0.46, 0.18, 0.14], SHADE));
      ball([side * 0.21, 1.24, 0.33], [0.2, 0.2, 0.12], { color: '#f4c23c', gloss: 0.6 });
      block([side * 0.21, 1.24, 0.395], [0.13, 0.045, 0.02], '#1b1a22', 0.02);
      ball([side * 0.09, 0.98, 0.63], 0.055, '#5b4030');
      rod([side * 0.25, 1.4, -0.12], [side * 0.42, 1.78, -0.3], 0.07, HORN);
      rod([side * 0.42, 1.78, -0.3], [side * 0.6, 1.9, -0.52], 0.045, HORN);
    }
    group({ at: [0.02, 1.47, 0.04], turn: [-6, 0, -7] }, () => {
      turned([0, 0, 0], [[0, 0], [0.35, 0], [0.35, 0.14], [0.45, 0.26], [0.42, 0.33], [0, 0.36]], NAVY);
      turned([0, 0.02, 0], [[0.36, 0], [0.37, 0.05], [0.36, 0.1]], { color: BRASS, metal: true });
      ball([0, 0.0, 0.32], [0.56, 0.05, 0.36], { color: '#161d33', gloss: 0.6 });
      ball([0, 0.2, 0.41], [0.13, 0.13, 0.06], { color: BRASS, metal: true });
    });
    group({ at: [0.2, 0.82, 0.62], turn: [0, 0, -14] }, () => block([0, 0, 0], [0.46, 0.2, 0.02], '#f0c9a0', 0.01));
  });
}
