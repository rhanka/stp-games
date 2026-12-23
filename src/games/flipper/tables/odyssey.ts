/** The Odyssey. The wind bends the ball, the cave opens, twelve axes stand in a row. */
import type { Table } from './types';

export default {
  id: 'odyssee',
  sides: { left: 'bag', right: 'dog' },
  walls: [
    { p: [[-4, 5], [-4, 8.1]] },
    { p: [[-0.9, 5.75], [-0.85, 4.35], [0.05, 3.6], [0.95, 4.35], [1, 5.75]] }, //     cave of the Cyclops
    { p: [[1.35, 9.2], [3.1, 4.9]] }, { p: [[2.55, 9.6], [4.2, 5.55]] }, //             the row of axes
  ],
  arcs: [{ c: [0, 5], r: 4, a: [130, 180] }],
  parts: {
    strait: { kind: 'lane', p: [[-5, 6.4], [-4, 6.4]], aim: [-4.2, 9.6] },
    axes: { kind: 'lane', p: [[2.95, 5.3], [4.2, 5.8]] },
    raft: { kind: 'rail', mouth: [[-3.12, 8.6], [-1.4, 8.6]], wide: 1, solid: 0.72, max: 10, out: 5,
      path: [[-2.26, 0, 8.6], [-2.42, 0.15, 7.6], [-2.42, 0.8, 5.9], [-2.3, 1.4, 4], [-1.4, 1.65, 2.4], [0.1, 1.7, 1.7], [1.8, 1.65, 2.1], [3.2, 1.55, 3.9],
        [3.75, 1.4, 6.6], [3.65, 1.2, 9.2], [3.3, 1.02, 11.2], [2.92, 0.7, 12.7], [2.9, 0.08, 14.3]] },
    rock: { kind: 'door', p: [[-0.9, 5.8], [1, 5.8]], opens: 'cave' },
    cave: { kind: 'hole', at: [0.05, 4.9], r: 0.5, hold: 1.6, out: [0.12, 1], speed: 11, spread: 4, off: true },
    siren1: { kind: 'bumper', at: [-1.7, 2.6] },
    siren2: { kind: 'bumper', at: [0.7, 2.1] },
    siren3: { kind: 'bumper', at: [2.2, 3.1] },
    west: { kind: 'zone', at: [-0.4, 8.5], r: 6, wind: [4, 0], off: true },
    east: { kind: 'zone', at: [-0.4, 8.5], r: 6, wind: [-4, 0], off: true },
  },
  story: [
    { id: 'winds', goals: [{ id: 'bag', count: [2, 2, 3] }] },
    { id: 'cyclops', goals: [{ id: 'rock', count: [1, 1, 2] }, { id: 'cave' }], gust: { ids: ['west', 'east'], every: 5 } },
    { id: 'strait', goals: [{ id: 'raft' }, { id: 'strait', count: [1, 1, 2] }] },
    { id: 'axes', goals: [{ id: 'axes' }] },
  ],
} satisfies Table;
