/** Momotarō. Three open cups catch in story order and send the ball back on different lines. */
import type { Table } from './types';

export default {
  id: 'momotaro',
  sides: { left: 'bamboo', right: 'tree' },
  walls: [
    { p: [[-4, 5], [-4, 8.2], [-3.5, 8.95]] },
    { p: [[-3.06, 2.43], [-2.97, 2.32]] },
    { p: [[3.2, 5.4], [3.2, 7.6]] },
  ],
  arcs: [{ c: [0, 5], r: 4, a: [140, 180] }],
  parts: {
    west: { kind: 'lane', p: [[-5, 6.4], [-4, 6.4]], both: false, aim: [-4.2, 9.6] },
    east: { kind: 'lane', p: [[3.2, 6.2], [4.2, 6.2]], both: false, aim: [3.4, 9.3] },
    a: { kind: 'bumper', at: [-1.6, 2.35], r: 0.56, kick: 16 },
    b: { kind: 'bumper', at: [0.35, 3], r: 0.56, kick: 16 },
    c: { kind: 'bumper', at: [2.55, 2.7], r: 0.56, kick: 16 },
    road: {
      kind: 'rail', mouth: [[0.77, 8.8], [2.47, 8.8]], wide: 1.1, solid: 0.75, max: 9, out: 5,
      path: [
        [1.62, 0, 8.8], [1.62, 0.15, 7.8], [1.62, 0.7, 6], [1.6, 1.25, 4], [1.3, 1.6, 2], [0, 1.7, 1],
        [-1.8, 1.65, 1.3], [-3.6, 1.55, 2.6], [-4.45, 1.45, 5], [-4.5, 1.3, 7.6], [-4.4, 1.15, 9.8],
        [-4.1, 1, 11.6], [-3.78, 0.9, 12.9], [-3.74, 0.66, 13.6], [-3.72, 0.41, 13.95], [-3.7, 0.08, 14.3],
      ],
    },
    peach: { kind: 'spot', at: [-0.58, 9], r: 0.74 },
    dog: { kind: 'hole', at: [-2.34, 9.92], r: 0.57, hold: 0.8, out: [0.7, 1], speed: 11, spread: 2, off: true },
    monkey: { kind: 'hole', at: [-0.3, 8.27], r: 0.57, hold: 0.8, out: [-0.68, 1], speed: 11, spread: 2, off: true },
    bird: { kind: 'hole', at: [-1.44, 5.72], r: 0.57, hold: 0.8, out: [-0.42, 1], speed: 11, spread: 2, off: true },
    gate: { kind: 'target', p: [[-2.6, 7.8], [-0.55, 7.1]], off: true },
    chest: { kind: 'hole', at: [-1.3, 5.57], r: 0.68, hold: 0.8, out: [-0.51, 1], speed: 11, spread: 2, off: true },
  },
  story: [
    { id: 'river', goals: [{ id: 'bamboo', count: [1, 2, 2] }, { id: 'peach' }] },
    { id: 'food', goals: [{ id: 'dog' }, { id: 'monkey' }, { id: 'bird' }], inOrder: true, on: ['dog', 'monkey', 'bird'], off: ['peach'] },
    { id: 'island', goals: [{ id: 'west' }, { id: 'gate' }], inOrder: true, on: ['gate'], off: ['dog', 'monkey', 'bird'] },
    { id: 'riches', goals: [{ id: 'chest' }, { id: 'road' }], inOrder: true, on: ['chest'], off: ['gate'] },
  ],
} satisfies Table;
