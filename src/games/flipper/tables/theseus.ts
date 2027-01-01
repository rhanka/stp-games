/** Theseus and the Minotaur. Two rising diagonals of three floor marks, in order, around the stone heart of the maze; then three oars and the gangway. */
import type { Table } from './types';

export default {
  id: 'thesee-et-le-minotaure',
  sides: { left: 'spool', right: 'wave' },
  walls: [
    { p: [[-4, 5], [-4, 8.2], [-3.5, 8.95]] },
    { p: [[-3.06, 2.43], [-2.97, 2.32]] },
    { p: [[3.2, 5.4], [3.2, 7.6]] },
    { p: [[-1.1, 4.3], [-0.62, 4.75], [-0.62, 5.45], [-1.1, 5.7], [-1.58, 5.45], [-1.58, 4.75], [-1.1, 4.3]] },
  ],
  arcs: [{ c: [0, 5], r: 4, a: [140, 180] }],
  parts: {
    west: { kind: 'lane', p: [[-5, 6.4], [-4, 6.4]], both: false, aim: [-4.2, 9.6] },
    east: { kind: 'lane', p: [[3.2, 6.2], [4.2, 6.2]], both: false, aim: [3.4, 9.3] },
    a: { kind: 'bumper', at: [-1.6, 2.35], r: 0.56, kick: 16 },
    b: { kind: 'bumper', at: [0.35, 3], r: 0.56, kick: 16 },
    c: { kind: 'bumper', at: [2.55, 2.7], r: 0.56, kick: 16 },
    ship: {
      kind: 'rail', mouth: [[0.77, 8.8], [2.47, 8.8]], wide: 1.1, solid: 0.75, max: 9, out: 5,
      path: [
        [1.62, 0, 8.8], [1.62, 0.15, 7.8], [1.62, 0.7, 6], [1.6, 1.25, 4], [1.3, 1.6, 2], [0, 1.7, 1],
        [-1.8, 1.65, 1.3], [-3.6, 1.55, 2.6], [-4.45, 1.45, 5], [-4.5, 1.3, 7.6], [-4.4, 1.15, 9.8],
        [-4.1, 1, 11.6], [-3.78, 0.9, 12.9], [-3.74, 0.66, 13.6], [-3.72, 0.41, 13.95], [-3.7, 0.08, 14.3],
      ],
    },
    s1: { kind: 'lane', p: [[-1.855, 11.6], [-0.205, 11.6]], both: false },
    s2: { kind: 'lane', p: [[-2.365, 9.1], [-0.715, 9.1]], both: false },
    s3: { kind: 'lane', p: [[-2.875, 6.6], [-1.225, 6.6]], both: false },
    t1: { kind: 'lane', p: [[-1.775, 11.3], [-0.125, 11.3]], both: false, off: true },
    t2: { kind: 'lane', p: [[-1.345, 8.8], [0.305, 8.8]], both: false, off: true },
    t3: { kind: 'lane', p: [[-0.915, 6.3], [0.735, 6.3]], both: false, off: true },
    oar1: { kind: 'drop', p: [[-2.6, 7.7], [-1.8, 7.41]], off: true },
    oar2: { kind: 'drop', p: [[-1.65, 7.36], [-0.85, 7.07]], off: true },
    oar3: { kind: 'drop', p: [[-0.7, 7.02], [0.1, 6.73]], off: true },
  },
  story: [
    { id: 'thread', goals: [{ id: 'spool', count: [1, 2, 2] }, { id: 'west' }] },
    { id: 'maze', goals: [{ id: 's1' }, { id: 's2' }, { id: 's3' }], inOrder: true },
    { id: 'exit', goals: [{ id: 't1' }, { id: 't2' }, { id: 't3' }], inOrder: true, on: ['t1', 't2', 't3'], off: ['s1', 's2', 's3'] },
    { id: 'sail', goals: [{ id: 'oar1' }, { id: 'oar2' }, { id: 'oar3' }, { id: 'ship' }], on: ['oar1', 'oar2', 'oar3'], off: ['t1', 't2', 't3'] },
  ],
} satisfies Table;
