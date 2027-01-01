/** Sleeping Beauty. One-way rose hedge gates hiding uphill rose lanes, three sleeping-court spots, then the tower climb. */
import type { Table } from './types';

export default {
  id: 'belle-au-bois-dormant',
  sides: { left: 'key', right: 'wheel' },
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
    tower: {
      kind: 'rail', mouth: [[0.77, 8.8], [2.47, 8.8]], wide: 1.1, solid: 0.75, max: 9, out: 5,
      path: [
        [1.62, 0, 8.8], [1.62, 0.15, 7.8], [1.62, 0.7, 6], [1.6, 1.25, 4], [1.3, 1.6, 2], [0, 1.7, 1],
        [-1.8, 1.65, 1.3], [-3.6, 1.55, 2.6], [-4.45, 1.45, 5], [-4.5, 1.3, 7.6], [-4.4, 1.15, 9.8],
        [-4.1, 1, 11.6], [-3.78, 0.9, 12.9], [-3.74, 0.66, 13.6], [-3.72, 0.41, 13.95], [-3.7, 0.08, 14.3],
      ],
    },
    thornL: { kind: 'target', p: [[-2.98, 8.5], [-1.74, 7.85]], way: [0, -1], off: true },
    thornR: { kind: 'target', p: [[-1.25, 6.8], [0.12, 7.5]], way: [0, -1], off: true },
    spindle: { kind: 'spot', at: [-1.43, 9.9], r: 0.62 },
    hound: { kind: 'spot', at: [-1.7, 7.2], r: 0.62, off: true },
    dove: { kind: 'spot', at: [-0.2, 8.45], r: 0.62, off: true },
    horse: { kind: 'spot', at: [-2.6, 9], r: 0.62, off: true },
    roseL: { kind: 'lane', p: [[-3.18, 7.8], [-1.8, 7.05]], off: true },
    roseR: { kind: 'lane', p: [[-1.19, 6], [0.39, 6.8]], off: true },
  },
  story: [
    { id: 'sleep', goals: [{ id: 'key', count: [1, 2, 2] }, { id: 'spindle' }] },
    { id: 'flowers', goals: [{ id: 'roseL' }, { id: 'roseR' }], on: ['thornL', 'thornR', 'roseL', 'roseR'] },
    { id: 'court', goals: [{ id: 'horse' }, { id: 'hound' }, { id: 'dove' }], on: ['hound', 'dove', 'horse'], off: ['thornL', 'thornR', 'spindle', 'roseL', 'roseR'] },
    { id: 'wake', goals: [{ id: 'west' }, { id: 'tower' }], inOrder: true, off: ['hound', 'dove', 'horse'] },
  ],
} satisfies Table;
