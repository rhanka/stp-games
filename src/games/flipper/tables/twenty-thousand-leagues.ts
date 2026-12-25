/** Twenty Thousand Leagues Under the Seas. The Nautilus lies beyond the arch, bow to the right; the ball goes through it, then rolls under water. */
import type { Table } from './types';

const WATER = { pull: 0.78, drag: 0.12 };
export default {
  id: 'vingt-mille-lieues',
  sides: { left: 'coral', right: 'anemone' },
  walls: [
    { p: [[-4, 5], [-4, 8.4], [-3.45, 9.2]] }, //             reef between the lane of Atlantis and the clam
    { p: [[-2.46, 7.2], [-2.42, 5.9], [-2.75, 5.3], [-3.97, 4.55]] }, // rocks behind the clam: a ball only comes from its front
    { p: [[-2.35, 1.76], [-2.25, 1.7]] }, //                  last rock of the reef, at the end of the arc
    { p: [[4.2, 5.7], [2.91, 6.19]] }, //                     foot of the ramp: a ball that falls there rolls to the left
  ],
  arcs: [{ c: [0, 5], r: 4, a: [125, 180] }],
  parts: {
    atlantis: { kind: 'lane', p: [[-5, 6.4], [-4, 6.4]], aim: [-4.2, 9.6] },
    hatch: { kind: 'rail', mouth: [[2.66, 9], [4.14, 9]], wide: 1.1, solid: 0.75, roof: 0, to: 'salon',
      path: [[3.4, 0, 9], [3.5, 0.15, 8], [3.52, 0.75, 6.2], [3.52, 1.4, 4.2], [3.45, 1.82, 2.4], [3.2, 1.9, 0.75]] },
    salon: { kind: 'rail', ride: 2.6, to: 'lock', path: [[3.2, 1.9, 0.75], [0, 1.9, -0.2], [-3.2, 1.9, -1.15]] },
    lock: { kind: 'rail', max: 9, out: 5,
      path: [[-3.2, 1.9, -1.15], [-4.25, 1.88, 0.1], [-4.6, 1.75, 2.2], [-4.55, 1.55, 4.6], [-4.5, 1.35, 7.2], [-4.45, 1.18, 9.6], [-4.15, 1.02, 11.6],
        [-3.78, 0.9, 12.9], [-3.74, 0.66, 13.6], [-3.72, 0.41, 13.95], [-3.7, 0.08, 14.3]] },
    plates: { kind: 'bumper', at: [-0.25, 4.6], r: 0.68, kick: 4 },
    clam: { kind: 'door', p: [[-3.92, 6.75], [-2.5, 7.3]], opens: 'pearl' },
    pearl: { kind: 'hole', at: [-3.15, 6.35], r: 0.56, hold: 1.4, out: [0.42, 1], speed: 11, spread: 4, off: true },
    jelly1: { kind: 'bumper', at: [1, 2.75] },
    jelly2: { kind: 'bumper', at: [2.45, 3.35] },
    jelly3: { kind: 'bumper', at: [1.55, 4.85] },
    arm1: { kind: 'drop', p: [[-2.95, 8.15], [-2.3, 7.85]], off: true },
    arm2: { kind: 'drop', p: [[-1.55, 6.65], [-0.85, 6.45]], off: true },
    arm3: { kind: 'drop', p: [[0.45, 6.45], [1.15, 6.65]], off: true },
    arm4: { kind: 'drop', p: [[1.3, 7.6], [1.95, 7.9]], off: true },
    swirl: { kind: 'zone', at: [-0.5, 9.7], r: 1.9, pull: 55, swirl: 45, off: true },
    maelstrom: { kind: 'hole', at: [-0.5, 9.7], r: 0.45, hold: 2.4, out: [0.1, 1], speed: 6, spread: 10, off: true },
  },
  story: [
    { id: 'monster', goals: [{ id: 'plates', count: [2, 3, 4] }, { id: 'salon', by: 'hatch' }], inOrder: true },
    { id: 'wonders', goals: [{ id: 'coral' }, { id: 'atlantis' }, { id: 'clam' }, { id: 'pearl' }], feel: WATER },
    { id: 'squid', goals: [{ id: 'arm1' }, { id: 'arm2' }, { id: 'arm3' }, { id: 'arm4' }], on: ['arm1', 'arm2', 'arm3', 'arm4'], feel: WATER },
    { id: 'maelstrom', goals: [{ id: 'maelstrom' }], on: ['swirl', 'maelstrom'], feel: WATER },
  ],
} satisfies Table;
