/** Tales of Perrault and Grimm. The table is a pop-up book: each step turns a page, the scenery folds and unfolds. */
import type { Table } from './types';

export default {
  id: 'contes',
  sides: { left: 'pumpkin', right: 'boots' },
  walls: [
    { p: [[-4, 5], [-4, 8.2], [-3.5, 8.95]] },
    { p: [[3.2, 5.4], [3.2, 7.4]] },
    { id: 'house', off: true, p: [[-2, 5.6], [-1.95, 4.2], [-1.05, 3.5], [-0.15, 4.2], [-0.1, 5.6]] }, // second page: the grandmother's house
  ],
  arcs: [{ c: [0, 5], r: 4, a: [140, 180] }],
  parts: {
    path: { kind: 'lane', p: [[-5, 6.4], [-4, 6.4]], aim: [-4.2, 9.6] },
    mill: { kind: 'lane', p: [[3.2, 6.2], [4.2, 6.2]], aim: [3.4, 9.3] },
    pebble1: { kind: 'spot', at: [-1.7, 11.1], r: 0.6 },
    pebble2: { kind: 'spot', at: [0.8, 10.3], r: 0.6 },
    pebble3: { kind: 'spot', at: [-1.3, 8.7], r: 0.6 },
    pebble4: { kind: 'spot', at: [-2.6, 6.9], r: 0.6 },
    pebble5: { kind: 'spot', at: [-0.2, 6.6], r: 0.6 },
    latch: { kind: 'door', p: [[-2, 5.65], [-0.1, 5.65]], opens: 'bed', off: true },
    bed: { kind: 'hole', at: [-1.05, 4.75], r: 0.5, hold: 1.6, out: [0.18, 1], speed: 11, spread: 3, off: true },
    stairs: { kind: 'rail', mouth: [[0.75, 8.8], [2.5, 8.8]], wide: 1.1, solid: 0.75, max: 9, out: 5,
      path: [[1.62, 0, 8.8], [1.6, 0.15, 7.8], [1.6, 0.7, 6], [1.6, 1.25, 4], [1.3, 1.6, 2], [0, 1.7, 1], [-1.8, 1.65, 1.3], [-3.6, 1.55, 2.6],
        [-4.45, 1.45, 5], [-4.5, 1.3, 7.6], [-4.4, 1.15, 9.8], [-4.1, 1, 11.6], [-3.75, 0.62, 13.1], [-3.7, 0.08, 14.3]] },
    donkey: { kind: 'drop', p: [[-2.5, 6.95], [-1.85, 6.75]], off: true },
    hound: { kind: 'drop', p: [[-1.3, 5.72], [-0.6, 5.5]], off: true },
    cat: { kind: 'drop', p: [[-0.6, 5.5], [0.1, 5.72]], off: true },
    rooster: { kind: 'drop', p: [[-1.3, 3.8], [-0.55, 4]], off: true },
    mush1: { kind: 'bumper', at: [0.6, 2.8] },
    mush2: { kind: 'bumper', at: [2.75, 2.9] },
    mush3: { kind: 'bumper', at: [-1.6, 2.2] },
  },
  story: [
    { id: 'pebbles', goals: [{ id: 'pebble1' }, { id: 'pebble2' }, { id: 'pebble3' }, { id: 'pebble4' }, { id: 'pebble5' }] },
    { id: 'wolf', goals: [{ id: 'latch', count: [1, 2, 2] }, { id: 'bed' }], on: ['house', 'latch'], off: ['pebble1', 'pebble2', 'pebble3', 'pebble4', 'pebble5'] },
    { id: 'ball', goals: [{ id: 'pumpkin', count: [1, 2, 2] }, { id: 'stairs' }], off: ['house', 'latch', 'bed'] },
    { id: 'band', goals: [{ id: 'donkey' }, { id: 'hound' }, { id: 'cat' }, { id: 'rooster' }], on: ['donkey', 'hound', 'cat', 'rooster'] },
  ],
} satisfies Table;
