/** The Thousand and One Nights. Three signs in order open the rock; the player steers the carpet. */
import type { Table } from './types';

export default {
  id: 'mille-et-une-nuits',
  sides: { left: 'lamp', right: 'monkey' },
  walls: [
    { p: [[-4, 5], [-4, 8.2], [-3.5, 8.95]] }, { p: [[-3.06, 2.43], [-2.97, 2.32]] }, // the last one: the end of the arc is round
    { p: [[-2.35, 5], [-2.3, 3.7], [-1.35, 3], [-0.4, 3.7], [-0.35, 5]] }, //           cave of the forty thieves
    { p: [[3.2, 5.4], [3.2, 7.6]] },
  ],
  arcs: [{ c: [0, 5], r: 4, a: [140, 180] }],
  parts: {
    moon: { kind: 'lane', p: [[-5, 6.4], [-4, 6.4]], aim: [-4.2, 9.6] },
    star: { kind: 'spot', at: [-1.35, 7.4], r: 0.6 },
    sun: { kind: 'lane', p: [[3.2, 6.2], [4.2, 6.2]], aim: [3.4, 9.3] },
    rock: { kind: 'door', p: [[-2.35, 5.05], [-0.35, 5.05]], opens: 'cave' },
    cave: { kind: 'hole', at: [-1.35, 4.25], r: 0.5, hold: 1.6, out: [0.2, 1], speed: 11, spread: 3, off: true },
    terrace: { kind: 'rail', mouth: [[0.45, 8.6], [2.2, 8.6]], wide: 1.1, solid: 0.75, to: 'carpet',
      path: [[1.32, 0, 8.6], [1.34, 0.15, 7.6], [1.4, 0.7, 5.8], [1.5, 1.2, 3.8], [1.4, 1.55, 1.8], [1, 1.7, 0.3]] },
    carpet: { kind: 'rail', ride: 3.6, fork: ['tower1', 'tower2', 'tower3'],
      path: [[1, 1.7, 0.3], [0.82, 1.87, -0.48], [0.92, 2.5, -1.12], [1.83, 3.15, -1.18],
        [2.14, 3.35, -0.49], [1.47, 3.27, 0.16], [0.16, 3.04, -0.05], [-0.3, 2.86, 0.48]] },
    tower1: { kind: 'rail', max: 9, out: 5,
      path: [[-0.3, 2.86, 0.48], [-0.47, 2.78, 0.84], [-1.07, 2.57, 1.15], [-2.2, 2.13, 1.35], [-4, 1.7, 2.6], [-4.5, 1.5, 5], [-4.5, 1.3, 7.6], [-4.4, 1.15, 9.8], [-4.1, 1, 11.6],
        [-3.78, 0.9, 12.9], [-3.74, 0.66, 13.6], [-3.72, 0.41, 13.95], [-3.7, 0.08, 14.3]] },
    tower2: { kind: 'rail', max: 6, out: 3, path: [[-0.3, 2.86, 0.48], [-0.44, 2.78, 0.86], [-0.30, 2.59, 1.66], [0.05, 2.30, 2.75], [0.19, 1.97, 4.35],
        [0.17, 1.65, 5.45], [-0.02, 1.23, 6.28], [-0.44, 0.89, 7.1], [-0.83, 0.46, 7.75], [-1.13, 0.04, 8.22]] },
    tower3: { kind: 'rail', max: 9, out: 5,
      path: [[-0.3, 2.86, 0.48], [-0.43, 2.78, 0.85], [0.34, 2.69, 1.00], [1.80, 2.57, 1.14], [3.7, 1.8, 2.4], [3.95, 1.55, 5.2], [3.75, 1.35, 8], [3.4, 1.1, 10.8],
        [2.98, 0.9, 12.9], [2.94, 0.66, 13.6], [2.92, 0.41, 13.95], [2.9, 0.08, 14.3]] },
    jar1: { kind: 'bumper', at: [0.55, 2.2] },
    jar2: { kind: 'bumper', at: [2.7, 2.9] },
    jar3: { kind: 'bumper', at: [2.55, 4.6], r: 0.55 },
    egg: { kind: 'bumper', at: [-2.75, 9.9], r: 0.8, kick: 12, off: true },
  },
  story: [
    { id: 'sesame', goals: [{ id: 'moon' }, { id: 'star' }, { id: 'sun' }], inOrder: true },
    { id: 'cave', goals: [{ id: 'rock' }, { id: 'cave' }, { id: 'lamp', count: [1, 1, 2] }] },
    { id: 'carpet', goals: [{ id: 'tower2', by: 'terrace' }, { id: 'tower1', by: 'terrace', count: [0, 0, 1] }], inOrder: true },
    { id: 'roc', goals: [{ id: 'egg', count: [2, 3, 4] }], on: ['egg'] },
  ],
} satisfies Table;
