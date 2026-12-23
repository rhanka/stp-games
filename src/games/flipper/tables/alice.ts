/** Alice's Adventures in Wonderland. The ball drinks and shrinks, eats and grows. */
import type { Table } from './types';

export default {
  id: 'alice',
  sides: { left: 'clock', right: 'hedgehog' },
  walls: [
    { p: [[-4, 5], [-4, 8.2], [-3.5, 8.95]] },
    { p: [[-2.7, 5.6], [-2.65, 4.2], [-1.75, 3.4], [-0.85, 4.2], [-0.8, 5.6]] }, //     wall of the garden
  ],
  arcs: [{ c: [0, 5], r: 4, a: [140, 180] }],
  parts: {
    rabbit: { kind: 'lane', p: [[-5, 6.4], [-4, 6.4]], aim: [-4.2, 9.6] },
    gate: { kind: 'lane', p: [[2.5, 6.2], [4.2, 6.2]], aim: [3.4, 9.3] },
    door: { kind: 'target', p: [[-2.7, 5.65], [-0.8, 5.65]], lets: 0.3, way: [0, 1] }, // lets a small ball in, and any ball out
    bottle: { kind: 'spot', at: [0.55, 9.6], r: 0.65, size: 0.25, off: true },
    garden: { kind: 'hole', at: [-1.75, 4.75], r: 0.5, hold: 1.6, out: [0.24, 1], speed: 11, spread: 2, off: true },
    cake: { kind: 'spot', at: [-2.4, 9.6], r: 0.65, size: 0.44, off: true },
    burrow: { kind: 'rail', mouth: [[0.75, 8.6], [2.5, 8.6]], wide: 1.1, solid: 0.9, max: 9, out: 5,
      path: [[1.62, 0, 8.6], [1.66, 0.15, 7.6], [1.75, 0.7, 5.8], [1.8, 1.2, 3.8], [1.4, 1.55, 1.8], [0, 1.65, 1], [-1.8, 1.6, 1.3], [-3.6, 1.5, 2.6],
        [-4.45, 1.4, 5], [-4.5, 1.25, 7.6], [-4.4, 1.12, 9.8], [-4.1, 1, 11.6], [-3.75, 0.62, 13.1], [-3.7, 0.08, 14.3]] },
    hoop1: { kind: 'lane', p: [[-3.4, 9.5], [-2.4, 9.1]], both: true, off: true },
    hoop2: { kind: 'lane', p: [[-1, 8], [0.2, 8]], both: true, off: true },
    hoop3: { kind: 'lane', p: [[-0.25, 5.6], [0.9, 5.6]], both: true, off: true },
    card1: { kind: 'drop', p: [[-2.72, 8.33], [-2, 8.03]], off: true },
    card2: { kind: 'drop', p: [[-1.42, 7.12], [-0.7, 6.9]], off: true },
    card3: { kind: 'drop', p: [[-0.66, 5.15], [0.08, 5.45]], off: true },
    card4: { kind: 'drop', p: [[3.42, 7.95], [4.15, 7.65]], off: true },
    cup1: { kind: 'bumper', at: [0.4, 2.7] },
    cup2: { kind: 'bumper', at: [2.75, 2.9] },
    cup3: { kind: 'bumper', at: [-1.9, 1.9], r: 0.55 },
  },
  story: [
    { id: 'burrow', goals: [{ id: 'rabbit' }, { id: 'burrow' }] },
    { id: 'door', goals: [{ id: 'bottle' }, { id: 'garden' }, { id: 'cake' }], inOrder: true, on: ['bottle', 'garden', 'cake'] },
    { id: 'croquet', goals: [{ id: 'hoop1' }, { id: 'hoop2' }, { id: 'hoop3' }], on: ['hoop1', 'hoop2', 'hoop3'], off: ['bottle', 'garden', 'cake'], size: 0.36 },
    { id: 'cards', goals: [{ id: 'card1' }, { id: 'card2' }, { id: 'card3' }, { id: 'card4' }],
      on: ['card1', 'card2', 'card3', 'card4'], off: ['hoop1', 'hoop2', 'hoop3'], size: 0.44 },
  ],
} satisfies Table;
