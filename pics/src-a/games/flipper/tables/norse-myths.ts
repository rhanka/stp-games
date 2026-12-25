/** Norse myths after Snorri. The player swings the hammer, a third flipper; the rainbow brings the ball to it. */
import type { Table } from './types';

export default {
  id: 'neuf-mondes',
  sides: { left: 'anvil', right: 'goat', from: 196 }, //      the soft wall starts under the hammer
  flippers: [{ side: -1, at: [-3.6, 8.75], len: 1.7, base: 0.3, tip: 0.34, rest: 30 }],
  walls: [
    { p: [[-4, 5], [-4, 7.9], [-3.8, 8.4]] },
    { p: [[-4, 6.1], [-2.85, 6.8], [-2.75, 7.3]] }, //         the gate of the rainbow: a ball rolls under the bridge, then off its roof
    { p: [[-3.5, 3.06], [-3.44, 2.96]] }, { p: [[-4.79, 10.08], [-4.81, 10]] }, //  the ends of the arc and of the soft wall are round
  ],
  arcs: [
    { c: [0, 5], r: 4, a: [150, 180] },
    { c: [0.35, 3.7], r: 0.95, a: [0, 360], of: 'wood' }, //  trunk of the ash
  ],
  parts: {
    wolf: { kind: 'lane', p: [[-5, 6.4], [-4, 6.4]], aim: [-4.2, 9.6] },
    horse: { kind: 'lane', p: [[2.9, 6.2], [4.2, 6.2]], aim: [3.4, 9.3] },
    rune1: { kind: 'drop', p: [[-2.75, 5.6], [-2.1, 5.4]] },
    rune2: { kind: 'drop', p: [[-2.02, 5.37], [-1.37, 5.17]] },
    rune3: { kind: 'drop', p: [[-1.29, 5.14], [-0.64, 4.94]] },
    bifrost: { kind: 'rail', mouth: [[1.3, 8.9], [3.05, 8.9]], wide: 1.1, solid: 0.75, max: 6, out: 2.5,
      path: [[2.17, 0, 8.9], [2.2, 0.15, 7.9], [2.3, 0.7, 6.1], [2.55, 1.25, 4.1], [2.1, 1.6, 2], [0, 1.7, 0.9], [-2.2, 1.55, 1.4], [-3.3, 1.35, 3.4],
        [-3.3, 1.2, 5], [-3.35, 1, 6.35], [-3.35, 0.1, 7.1]] },
    foot: { kind: 'target', p: [[-3.95, 7.3], [-2.81, 7.3]], way: [0, 1] }, // its door: only the ball of the bridge comes out
    well: { kind: 'hole', at: [0.35, 5.15], r: 0.5, hold: 1.6, out: [-0.2, 1], speed: 11, spread: 3 },
    coil1: { kind: 'target', p: [[1.55, 11.3], [2.15, 10.55]], off: true },
    coil2: { kind: 'target', p: [[-0.35, 9.9], [0.35, 9.3]], off: true },
    giant1: { kind: 'bumper', at: [-1.9, 2.6] },
    giant2: { kind: 'bumper', at: [-0.95, 3.7], r: 0.5 },
    giant3: { kind: 'bumper', at: [2.5, 2.9] },
  },
  groups: [{ id: 'runes', ids: ['rune1', 'rune2', 'rune3'], back: 8 }],
  story: [
    { id: 'hammer', goals: [{ id: 'rune1' }, { id: 'rune2' }, { id: 'rune3' }], keep: ['runes'] },
    { id: 'rainbow', goals: [{ id: 'bifrost' }, { id: 'horse' }] },
    { id: 'serpent', goals: [{ id: 'coil1', count: [1, 2, 2] }, { id: 'coil2', count: [1, 1, 2] }], on: ['coil1', 'coil2'] },
    { id: 'ash', goals: [{ id: 'wolf' }, { id: 'well' }], off: ['coil1', 'coil2'] },
  ],
} satisfies Table;
