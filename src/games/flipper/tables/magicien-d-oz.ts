/** The Silver Shoes. Three centres repel and then attract. */
import type { Table } from './types';

export default {
  id: 'magicien-d-oz',
  sides: { left: 'shoes', right: 'dog' },
  walls: [{ p: [[-4, 5], [-4, 8.1]] }, { p: [[-3.06, 2.43], [-2.97, 2.32]] }, { p: [[3.2, 5.4], [3.2, 7.6]] }],
  arcs: [{ c: [0, 5], r: 4, a: [140, 180] }],
  parts: {
    west: { kind: 'lane', p: [[-5, 6.4], [-4, 6.4]], both: false, aim: [-4.2, 9.6] },
    east: { kind: 'lane', p: [[3.2, 6.2], [4.2, 6.2]], both: false, aim: [3.4, 9.3] },
    a: { kind: 'bumper', at: [-1.6, 2.35], r: 0.56, kick: 16 },
    b: { kind: 'bumper', at: [0.35, 3], r: 0.56, kick: 16 },
    c: { kind: 'bumper', at: [2.55, 2.7], r: 0.56, kick: 16 },
    road: {
      kind: 'rail', mouth: [[-3.1, 8.7], [-1.4, 8.7]], wide: 1.1, solid: 0.75, max: 9, out: 5,
      path: [
        [-2.25, 0, 8.7], [-2.25, 0.15, 7.7], [-2.25, 0.7, 5.9], [-2.25, 1.25, 4], [-2, 1.6, 2.2],
        [0, 1.72, 1.2], [2.2, 1.66, 1.6], [3.6, 1.6, 3.3], [3.95, 1.55, 5.2], [3.75, 1.35, 8],
        [3.4, 1.1, 10.8], [2.98, 0.9, 12.9], [2.94, 0.66, 13.6], [2.92, 0.41, 13.95], [2.9, 0.08, 14.3],
      ],
    },
    p1: { kind: 'spot', at: [-1.95, 10.5], r: 0.62 },
    p2: { kind: 'spot', at: [0.18, 8.2], r: 0.62 },
    p3: { kind: 'spot', at: [2.05, 9.95], r: 0.62 },
    wind1: { kind: 'zone', at: [-1.95, 10.5], r: 1.5, pull: -13, swirl: 0, off: true },
    wind2: { kind: 'zone', at: [0.18, 8.2], r: 1.5, pull: -13, swirl: 0, off: true },
    wind3: { kind: 'zone', at: [2.05, 9.95], r: 1.5, pull: -13, swirl: 0, off: true },
    dew1: { kind: 'zone', at: [-1.95, 10.5], r: 1.5, pull: 12, swirl: 0, off: true },
    dew2: { kind: 'zone', at: [0.18, 8.2], r: 1.5, pull: 12, swirl: 0, off: true },
    dew3: { kind: 'zone', at: [2.05, 9.95], r: 1.5, pull: 12, swirl: 0, off: true },
    home: { kind: 'hole', at: [1.35, 5.6], r: 0.52, out: [0.35, 1], hold: 1.25, speed: 11, spread: 2, off: true },
  },
  story: [
    { id: 'storm', goals: [{ id: 'p1' }, { id: 'p2' }, { id: 'p3' }], on: ['wind1', 'wind2', 'wind3'] },
    { id: 'yellow', goals: [{ id: 'shoes', count: [1, 2, 2] }, { id: 'road' }], inOrder: true, off: ['wind1', 'wind2', 'wind3'] },
    { id: 'friends', goals: [{ id: 'p3' }, { id: 'p2' }, { id: 'p1' }], inOrder: true, on: ['dew1', 'dew2', 'dew3'] },
    { id: 'kansas', goals: [{ id: 'east' }, { id: 'home', count: [1, 1, 2] }], on: ['home'], off: ['dew1', 'dew2', 'dew3'] },
  ],
} satisfies Table;
