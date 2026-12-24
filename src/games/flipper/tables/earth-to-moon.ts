/** From the Earth to the Moon. The great gun sends the ball to a second floor where everything falls slowly. */
import type { Table } from './types';

export default {
  id: 'de-la-terre-a-la-lune',
  sides: { left: 'telescope', right: 'sailor' },
  floors: [{}, { pull: 7 }], //                             floor 1: the Moon, drawn above the far end
  flippers: [
    { side: -1, at: [-1.75, 5.5], len: 1.25, base: 0.24, tip: 0.16, rest: 24, floor: 1 },
    { side: 1, at: [1.75, 5.5], len: 1.25, base: 0.24, tip: 0.16, rest: 24, floor: 1 },
  ],
  walls: [
    { p: [[-4, 5], [-4, 8.2], [-3.5, 8.95]] },
    { p: [[3.2, 5.4], [3.2, 8.4]] },
    { p: [[-3.13, 2.51], [-3.03, 2.39]] }, //                the end of the arc is round
    { p: [[-1.35, 7], [-1.2, 5.6], [-0.4, 4.9], [0.4, 5.6], [0.55, 7]] }, //            mouth of the great gun
    { p: [[-2.95, 3.4], [-1.95, 5.2]], floor: 1 },
    { p: [[2.95, 3.4], [1.95, 5.2]], floor: 1 },
  ],
  arcs: [{ c: [0, 5], r: 4, a: [140, 180] }, { c: [0, 3], r: 3, a: [-8, 188], floor: 1 }],
  parts: {
    tower: { kind: 'lane', p: [[-5, 6.4], [-4, 6.4]], aim: [-4.2, 9.6] },
    comet: { kind: 'lane', p: [[3.2, 6.4], [4.2, 6.4]], aim: [3.4, 9.3] },
    gun: { kind: 'hole', at: [-0.4, 6.2], r: 0.55, hold: 3, to: 'flight', speed: 44, off: true },
    flight: { kind: 'rail', max: 12, out: 2.5, spread: 25, lands: 1,
      path: [[-0.4, 0.4, 6.2], [-0.4, 2.4, 5], [-0.35, 4.2, 2], [-0.3, 4.9, -0.3], [-0.2, 4.1, -0.5], [0.1, 2.7, 0.8]] },
    crater1: { kind: 'bumper', at: [-1.45, 2], r: 0.5, kick: 4, floor: 1 },
    crater2: { kind: 'bumper', at: [0.05, 3.4], r: 0.5, kick: 4, floor: 1 },
    crater3: { kind: 'bumper', at: [1.55, 2], r: 0.5, kick: 4, floor: 1 },
    fall: { kind: 'rail', floor: 1, mouth: [[-3.2, 6.7], [3.2, 6.7]], dir: [0, 1], max: 9, out: 5,
      path: [[0, 2.6, 6.9], [1.3, 2.45, 7.5], [2.8, 2.25, 7.7], [3.7, 2, 8.4], [3.8, 1.7, 9.7], [3.5, 1.35, 11.4], [3.1, 0.8, 12.9], [2.9, 0.08, 14.3]] },
    forge1: { kind: 'drop', p: [[-2.7, 7.36], [-2.05, 7.16]] },
    forge2: { kind: 'drop', p: [[-2, 7.15], [-1.35, 6.95]] },
    forge3: { kind: 'drop', p: [[0.55, 6.95], [1.2, 7.15]] },
    forge4: { kind: 'drop', p: [[1.25, 7.16], [1.9, 7.36]] },
    globe1: { kind: 'bumper', at: [-1.9, 3] },
    globe2: { kind: 'bumper', at: [0.3, 2.6] },
    globe3: { kind: 'bumper', at: [2.2, 3.6] },
  },
  groups: [{ id: 'forges', ids: ['forge1', 'forge2', 'forge3', 'forge4'], back: 8 }],
  story: [
    { id: 'club', goals: [{ id: 'forge1' }, { id: 'forge2' }, { id: 'forge3' }, { id: 'forge4' }], keep: ['forges'] },
    { id: 'gun', goals: [{ id: 'telescope', count: [1, 1, 2] }, { id: 'gun' }], inOrder: true, on: ['gun'] },
    { id: 'moon', goals: [{ id: 'crater1', by: 'gun' }, { id: 'crater2', by: 'gun' }, { id: 'crater3', by: 'gun' }] },
    { id: 'return', goals: [{ id: 'comet' }, { id: 'tower' }], off: ['gun'] },
  ],
} satisfies Table;
