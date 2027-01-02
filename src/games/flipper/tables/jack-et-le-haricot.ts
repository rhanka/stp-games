/** Jack and the Beanstalk. One climb, three different returns. */
import type { Table } from './types';

export default {
  id: 'jack-et-le-haricot',
  sides: { left: 'cow', right: 'leaf' },
  walls: [
    { p: [[-4, 5], [-4, 8.1]] },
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
    stalk: {
      kind: 'rail', mouth: [[-3.1, 8.7], [-1.4, 8.7]], wide: 1.1, solid: 0.75, max: 9, out: 5,
      path: [
        [-2.25, 0, 8.7], [-2.25, 0.15, 7.7], [-2.25, 0.7, 5.9], [-2.25, 1.25, 4], [-2, 1.6, 2.2],
        [0, 1.72, 1.2], [2.2, 1.66, 1.6], [3.6, 1.6, 3.3], [3.95, 1.55, 5.2], [3.75, 1.35, 8],
        [3.4, 1.1, 10.8], [2.98, 0.9, 12.9], [2.94, 0.66, 13.6], [2.92, 0.41, 13.95], [2.9, 0.08, 14.3],
      ],
    },
    seed: { kind: 'spot', at: [0, 9.33], r: 0.72 },
    purse: { kind: 'hole', at: [1.26, 5.35], r: 0.64, hold: 0.8, out: [0.45, 1], speed: 11, spread: 2, off: true },
    egg: { kind: 'target', p: [[-0.5, 7.3], [1.6, 6.5]], kick: 11, off: true },
    harp: { kind: 'spinner', p: [[-0.125, 6.1], [2.225, 6.1]], off: true },
  },
  story: [
    { id: 'beans', goals: [{ id: 'cow' }, { id: 'seed' }] },
    { id: 'gold', goals: [{ id: 'stalk' }, { id: 'purse' }], inOrder: true, on: ['purse'], off: ['seed'], feel: { pull: 0.82 } },
    { id: 'hen', goals: [{ id: 'stalk' }, { id: 'egg' }], inOrder: true, on: ['egg'], off: ['purse'], feel: { pull: 0.94 } },
    { id: 'harp', goals: [{ id: 'stalk' }, { id: 'harp' }], inOrder: true, on: ['harp'], off: ['egg'], feel: { pull: 1.04 } },
  ],
} satisfies Table;
