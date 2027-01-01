/** Hansel and Gretel. Two stacked locks in depth (roof crust to house, cage bolt to stall), then the crossing on the white duck. */
import type { Table } from './types';

export default {
  id: 'hansel-et-gretel',
  sides: { left: 'crumb', right: 'bird' },
  walls: [
    { p: [[-4, 5], [-4, 8.2], [-3.5, 8.95]] },
    { p: [[-3.06, 2.43], [-2.97, 2.32]] },
    { p: [[3.2, 5.4], [3.2, 7.6]] },
  ],
  arcs: [{ c: [0, 5], r: 4, a: [140, 180] }],
  parts: {
    west: { kind: 'lane', p: [[-5, 6.4], [-4, 6.4]], both: false, aim: [-4.2, 9.6] },
    east: { kind: 'lane', p: [[3.2, 6.2], [4.2, 6.2]], both: false, aim: [3.6, 8.6] },
    duck: {
      kind: 'rail', mouth: [[0.77, 8.8], [2.47, 8.8]], wide: 1.1, solid: 0.75, max: 9, out: 5,
      path: [
        [1.62, 0, 8.8], [1.62, 0.15, 7.8], [1.62, 0.7, 6], [1.6, 1.25, 4], [1.3, 1.6, 2], [0, 1.7, 1],
        [-1.8, 1.65, 1.3], [-3.6, 1.55, 2.6], [-4.45, 1.45, 5], [-4.5, 1.3, 7.6], [-4.4, 1.15, 9.8],
        [-4.1, 1, 11.6], [-3.78, 0.9, 12.9], [-3.74, 0.66, 13.6], [-3.72, 0.41, 13.95], [-3.7, 0.08, 14.3],
      ],
    },
    crust: { kind: 'door', p: [[-2.95, 9.35], [-0.97, 8.6]], way: [0, 1], opens: 'house' },
    bolt: { kind: 'door', p: [[-1.95, 5.94], [0.05, 5.55]], way: [0, 1], opens: 'stall', off: true },
    house: { kind: 'hole', at: [-1.97, 8.2], r: 0.65, out: [-0.52, 1], hold: 1.25, speed: 11, spread: 2, off: true },
    stall: { kind: 'hole', at: [-0.95, 4.91], r: 0.65, out: [0.46, 1], hold: 1.25, speed: 11, spread: 2, off: true },
    a: { kind: 'bumper', at: [-1.5, 2.15], r: 0.56, kick: 16 },
    b: { kind: 'bumper', at: [0.2, 2.8], r: 0.56, kick: 16 },
    c: { kind: 'bumper', at: [2.25, 2.15], r: 0.56, kick: 16 },
  },
  story: [
    { id: 'wood', goals: [{ id: 'crumb', count: [1, 1, 2] }, { id: 'east' }] },
    { id: 'bread', goals: [{ id: 'crust', count: [1, 1, 2] }, { id: 'house' }], inOrder: true },
    { id: 'free', goals: [{ id: 'bolt', count: [1, 1, 2] }, { id: 'stall' }], inOrder: true, on: ['bolt'], off: ['house'] },
    { id: 'stream', goals: [{ id: 'west' }, { id: 'duck' }], off: ['stall'] },
  ],
} satisfies Table;
