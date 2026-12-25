/** Treasure Island. The open sea is beyond the arch; a pier runs along it; the ship carries the ball. */
import type { Table } from './types';

export default {
  id: 'ile-au-tresor',
  sides: { left: 'chest', right: 'goat' },
  walls: [
    { p: [[-4, 5], [-4, 8], [-3.4, 8.9]] }, //                rock between the pier and the gangplank
    { p: [[-4, 5.2], [-2.25, 5.8]] }, //                      rock where the gangplank gets too low: a ball under it rolls back to the right
    { p: [[0.72, 4.85], [0.3, 6.1]] }, //                     porch of the cave
    { p: [[3.02, 4.95], [3.2, 5.4], [3.2, 7.25]] },
    { p: [[-1.851, 1.454], [-1.904, 1.482]] }, // the ends of the pier
    { p: [[2.026, 1.551], [1.974, 1.521]] },
    { p: [[3.479, 3.026], [3.449, 2.974]] },
  ],
  arcs: [
    { c: [0, 5], r: 4, a: [118, 180] }, { c: [0, 5], r: 4, a: [30, 60] }, // inner side of the pier
    { c: [1.9, 4.4], r: 1.25, a: [0, 360], of: 'wood' }, //                  Spy-glass Hill
  ],
  parts: {
    helm: { kind: 'spinner', p: [[-5, 6.4], [-4, 6.4]], aim: [-4.2, 9.6] },
    pier: { kind: 'lane', p: [[3.2, 6.4], [4.2, 6.4]], aim: [3.4, 9.3] },
    plank: { kind: 'rail', mouth: [[-3.38, 8.9], [-1.9, 8.9]], wide: 1.1, solid: 0.75, roof: 0, to: 'crossing',
      path: [[-2.64, 0, 8.9], [-2.8, 0.15, 7.9], [-2.85, 0.65, 6.2], [-2.9, 1.2, 4.2], [-2.9, 1.65, 2], [-2.8, 1.88, 0], [-2.6, 1.8, -1.5]] },
    crossing: { kind: 'rail', ride: 3, to: 'wire', path: [[-2.6, 1.8, -1.5], [-0.4, 1.8, -1.6], [1.7, 1.8, -1.5]] },
    wire: { kind: 'rail', max: 9, out: 5,
      path: [[1.7, 1.8, -1.5], [1.9, 2, 0.4], [1, 1.95, 2.9], [0.7, 1.85, 4.4], [1.75, 1.72, 5.65], [2.78, 1.62, 4.6],
        [2.5, 1.53, 3], [3.07, 1.46, 2.32], [3.68, 1.39, 2.95], [3.65, 1.25, 5.5], [3.6, 1.12, 8.5], [3.3, 1.02, 11],
        [2.98, 0.9, 12.9], [2.94, 0.66, 13.6], [2.92, 0.41, 13.95], [2.9, 0.08, 14.3]] },
    stake1: { kind: 'drop', p: [[0.38, 6.18], [0.98, 6.38]] },
    stake2: { kind: 'drop', p: [[1.08, 6.41], [1.68, 6.61]] },
    stake3: { kind: 'drop', p: [[1.78, 6.64], [2.38, 6.84]] },
    stake4: { kind: 'drop', p: [[2.48, 6.87], [3.12, 7.08]] },
    cave: { kind: 'hole', at: [1.75, 5.9], r: 0.5, hold: 1.4, out: [-0.32, 1], speed: 12, spread: 4 },
    barrel1: { kind: 'bumper', at: [-1.3, 2.9] },
    barrel2: { kind: 'bumper', at: [0.05, 2.35] },
    barrel3: { kind: 'bumper', at: [-0.55, 4.3] },
    pit: { kind: 'hole', at: [-0.4, 10.9], r: 0.5, hold: 1.2, out: [0.15, -1], speed: 9, spread: 10, off: true },
  },
  groups: [{ id: 'fort', ids: ['stake1', 'stake2', 'stake3', 'stake4'], back: 8 }],
  story: [
    { id: 'chest', goals: [{ id: 'chest', count: 3 }] },
    { id: 'ship', goals: [{ id: 'crossing', by: 'plank' }] },
    { id: 'fort', goals: [{ id: 'stake1' }, { id: 'stake2' }, { id: 'stake3' }, { id: 'stake4' }], on: ['stake1', 'stake2', 'stake3', 'stake4'], keep: ['fort'] },
    { id: 'cross', goals: [{ id: 'pit' }, { id: 'cave' }], inOrder: true, on: ['pit'], keep: ['fort'] },
  ],
} satisfies Table;
