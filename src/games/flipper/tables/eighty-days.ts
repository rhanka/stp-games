/** Around the World in Eighty Days. A train and a steamer carry the ball. */
import type { Table } from './types';

export default {
  id: 'tour-du-monde',
  sides: { left: 'gong', right: 'porter' },
  walls: [{ p: [[-4, 5], [-4, 8.2], [-3.5, 8.95]] }, { p: [[-4, 5], [-3.3, 6.4]] }, { p: [[-3.06, 2.43], [-2.93, 2.28]] }, { p: [[2.54, 5.86], [3.2, 6.2], [3.2, 7.6]] }],
  arcs: [{ c: [0, 5], r: 4, a: [140, 180] }],
  parts: {
    elephant: { kind: 'lane', p: [[-5, 6.4], [-4, 6.4]], aim: [-4.2, 9.6] },
    sledge: { kind: 'lane', p: [[3.2, 6.2], [4.2, 6.2]], aim: [3.4, 9.3] },
    station: { kind: 'hole', at: [-2.35, 5.8], r: 0.55, hold: 1.2, to: 'train', speed: 4 },
    train: { kind: 'rail', ride: 4, out: 6,
      path: [[-2.35, 0.5, 5.8], [-3.2, 0.95, 4.3], [-3.05, 1.15, 2.6], [-1.6, 1.2, 1.1], [0.6, 1.2, 0.85], [2.7, 1.2, 1.4], [3.62, 1.15, 2.9], [3.03, 0.9, 5], [3.25, 0.60, 6.85], [3.66, 0.45, 8.95], [3.65, 0.4, 9.4]] },
    quay: { kind: 'rail', mouth: [[1, 8.6], [2.75, 8.6]], wide: 1.1, solid: 0.75, to: 'steamer',
      path: [[1.88, 0, 8.6], [1.9, 0.15, 7.6], [1.95, 0.7, 5.9], [1.85, 1.2, 4], [1.3, 1.5, 1.9], [0.6, 1.55, 0.2], [0.3, 1.55, -1.1]] },
    steamer: { kind: 'rail', ride: 3, to: 'coast', path: [[0.3, 1.55, -1.1], [1.6, 1.55, -1.35], [3, 1.55, -1.05], [4.3, 1.55, 0.2]] },
    coast: { kind: 'rail', max: 9, out: 5,
      path: [[4.3, 1.55, 0.2], [4.35, 1.5, 2.6], [3.95, 1.45, 5.2], [3.7, 1.3, 8], [3.4, 1.1, 10.8],
        [2.98, 0.9, 12.9], [2.94, 0.66, 13.6], [2.92, 0.41, 13.95], [2.9, 0.08, 14.3]] },
    stamp1: { kind: 'drop', p: [[-1.35, 5.69], [-0.83, 5.51]] },
    stamp2: { kind: 'drop', p: [[-0.79, 5.5], [-0.27, 5.32]] },
    stamp3: { kind: 'drop', p: [[-0.22, 5.3], [0.3, 5.12]] },
    lantern1: { kind: 'bumper', at: [-1, 2.7] },
    lantern2: { kind: 'bumper', at: [0.75, 2.4] },
    lantern3: { kind: 'bumper', at: [2.7, 3.2] },
  },
  groups: [{ id: 'stamps', ids: ['stamp1', 'stamp2', 'stamp3'], back: 8 }],
  story: [
    { id: 'wager', goals: [{ id: 'stamp1' }, { id: 'stamp2' }, { id: 'stamp3' }], keep: ['stamps'] },
    { id: 'india', goals: [{ id: 'train', by: 'station' }, { id: 'gong', count: [1, 1, 3] }, { id: 'elephant', count: [1, 1, 2] }] },
    { id: 'ocean', goals: [{ id: 'steamer', by: 'quay', count: [1, 2, 2] }, { id: 'sledge', count: [1, 1, 2] }] },
    { id: 'london', goals: [{ id: 'station' }] },
  ],
} satisfies Table;
