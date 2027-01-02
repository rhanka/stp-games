/** The Odyssey. The wind bends the ball, the cave opens, a ram and a ship carry it, twelve axes stand in a row. */
import type { Table } from './types';

export default {
  id: 'odyssee',
  sides: { left: 'bag', right: 'dog' },
  walls: [
    { p: [[-4, 5], [-4, 7.6]] }, { p: [[-3.06, 2.43], [-2.97, 2.32]] }, //              the last one: the end of the arc is round, beside the plank
    { p: [[-0.9, 5.75], [-0.85, 4.35], [0.05, 3.6], [0.95, 4.35], [1, 5.75]] }, //     cave of the Cyclops
    { p: [[1.35, 9.2], [3.1, 4.9]] }, { p: [[2.55, 9.6], [4.2, 5.55]] }, //             the row of axes
  ],
  arcs: [{ c: [0, 5], r: 4, a: [140, 180] }],
  parts: {
    strait: { kind: 'lane', p: [[-5, 6.4], [-4, 6.4]], aim: [-4.35, 9.6] },
    axes: { kind: 'lane', p: [[2.95, 5.3], [4.2, 5.8]], aim: [2.2, 8.8] },
    plank: { kind: 'rail', mouth: [[-3.12, 8.6], [-1.4, 8.6]], wide: 1, solid: 0.7, to: 'ship',
      path: [[-2.26, 0, 8.6], [-2.42, 0.15, 7.6], [-2.42, 0.8, 5.9], [-2.4, 1.35, 4], [-2.45, 1.55, 2], [-2.6, 1.6, 0.4], [-2.8, 1.6, -1]] },
    ship: { kind: 'rail', ride: 3.4, to: 'shore', path: [[-2.8, 1.6, -1], [-1.4, 1.6, -1.5], [0.8, 1.6, -1.6], [2.9, 1.6, -1.2], [4.3, 1.6, 0.1]] },
    shore: { kind: 'rail', max: 8, out: 4,
      path: [[4.3, 1.6, 0.1], [4.62, 1.55, 2.6], [4.62, 1.45, 5.4], [4.5, 1.32, 8.2], [3.95, 1.1, 10.8],
        [3.02, 0.9, 12.9], [2.96, 0.66, 13.6], [2.93, 0.41, 13.95], [2.9, 0.08, 14.3]] },
    rock: { kind: 'door', p: [[-0.9, 5.8], [1, 5.8]], opens: 'cave' },
    cave: { kind: 'hole', at: [0.05, 4.9], r: 0.5, hold: 1.2, to: 'ram', speed: 4.5, off: true },
    ram: { kind: 'rail', ride: 2.8, out: 4, path: [[0.05, 0.1, 4.9], [0.05, 0.1, 6.4], [-0.25, 0.1, 8.2], [-0.95, 0.1, 9.9], [-2.1, 0.1, 11.6], [-3.1, 0.1, 12.6]] },
    siren1: { kind: 'bumper', at: [-1.05, 2.3] },
    siren2: { kind: 'bumper', at: [1.1, 1.9] },
    siren3: { kind: 'bumper', at: [2.75, 3.35] },
    west: { kind: 'zone', at: [-0.4, 8.5], r: 6, wind: [4, 0], off: true },
    east: { kind: 'zone', at: [-0.4, 8.5], r: 6, wind: [-4, 0], off: true },
  },
  story: [
    { id: 'winds', goals: [{ id: 'bag', count: 2 }] },
    { id: 'cyclops', goals: [{ id: 'rock' }, { id: 'ram', by: 'cave' }], gust: { ids: ['west', 'east'], every: 5 } },
    { id: 'strait', goals: [{ id: 'ship', by: 'plank' }, { id: 'strait' }] },
    { id: 'axes', goals: [{ id: 'axes' }] },
  ],
} satisfies Table;
