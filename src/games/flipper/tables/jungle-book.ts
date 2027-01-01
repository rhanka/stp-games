/** The Jungle Book. The python is the ramp: it turns its head after each ride. Monkeys throw the ball to each other. */
import type { Point, Table } from './types';

const WAY_IN: Point[] = [[-2.3, 0, 8.7], [-2.35, 0.15, 7.7], [-2.5, 0.7, 5.9], [-2.45, 1.25, 4]];

/**
 * The toss: the ball rests in the hands of four monkeys, one after the other, and flies from each one to the next under one gravity. A beat is 3/70 s
 * of the film: 98 of them make the ride. `at`: where the ball rests; `fly`: beats in the air before it. Two hands take GIVE beats to stop the ball,
 * keep it for HOLD beats and throw it in THROW beats, each time with an even push.
 */
export const HANDS: readonly { readonly at: Point; readonly fly: number }[] = [
  { at: [3.5, 1.75, 1.08], fly: 14 }, { at: [0.95, 1.75, -0.2], fly: 12 }, { at: [-1.35, 1.85, -0.12], fly: 9 }, { at: [-2.72, 2.05, 0.6], fly: 9 },
];
export const [GIVE, HOLD, THROW] = [3, 2, 3];
/** The ball starts at the bottom of the well. FALL: 24 units a second more each second. At the end it lands, hops once, and rolls on at its 4 units a second. */
const [WELL, FALL, LAST, HOP]: [Point, number, number, number] = [[2, -0.3, 5.35], 0.04408, 16, 3];
/** The last two places of the way out, x and z. */
const [NEAR, OUT] = [[-1.0647594752186587, 4.441198979591836], [-0.9999999999999996, 4.6]];
/** The beat of each catch. */
export const CATCH: number[] = [];
const toss = ((): Point[] => {
  const path: Point[] = [];
  const way = [OUT[0] - NEAR[0], OUT[1] - NEAR[1]];
  let from = WELL;
  for (const { at, fly } of [...HANDS, { at: [OUT[0] - HOP * way[0], 0, OUT[1] - HOP * way[1]] as Point, fly: LAST }]) {
    const give = CATCH.length < HANDS.length ? GIVE : 0;
    const put = (place: (j: number) => number) => path.push([place(0), place(1), place(2)]);
    // The speed of the throw, in units a beat; its height loses FALL at each beat in the air.
    const v = [0, 1, 2].map((j) => (at[j] - from[j] + (j === 1 ? (FALL * fly * (fly + give)) / 2 : 0)) / (fly + (give + THROW) / 2));
    const p = from;
    for (let k = 0; k < THROW; k++) put((j) => p[j] + (v[j] * k * k) / (2 * THROW));
    for (let k = 0; k < fly; k++) put((j) => p[j] + v[j] * (THROW / 2 + k) - (j === 1 ? (FALL * k * k) / 2 : 0));
    if (give) CATCH.push(path.length);
    for (let k = give; k > 0; k--) put((j) => at[j] - ((v[j] - (j === 1 ? FALL * fly : 0)) * k * k) / (2 * give));
    for (let k = 0; give && k < HOLD; k++) path.push(at);
    from = at;
  }
  for (let k = HOP; k >= 0; k--) path.push([OUT[0] - k * way[0], (FALL / 2) * k * (HOP - k), OUT[1] - k * way[1]]);
  return path;
})();

export default {
  id: 'livre-de-la-jungle',
  sides: { left: 'pot', right: 'bear' },
  walls: [
    { p: [[-4, 5], [-4, 8.1]] }, { p: [[-3.5, 3.06], [-3.44, 2.96]] }, //               the last one: the end of the arc is round
    { p: [[-1.97, 5.92], [-1.5, 6.1]] }, //                                             the Council Rock
    { p: [[0.95, 6.3], [1, 5], [2, 4.1], [3.1, 4.9], [3.1, 8]] }, //                     the ruined city
  ],
  arcs: [{ c: [0, 5], r: 4, a: [150, 180] }],
  parts: {
    trail: { kind: 'lane', p: [[-5, 6.4], [-4, 6.4]], aim: [-4.2, 9.6] },
    river: { kind: 'lane', p: [[3.1, 6.2], [4.2, 6.2]], aim: [3.4, 9.3] },
    kaaL: { kind: 'rail', mouth: [[-3.15, 8.7], [-1.45, 8.7]], wide: 1.1, solid: 0.75, max: 9, out: 5, swap: 'kaaR',
      path: [...WAY_IN, [-2.7, 1.5, 2.2], [-3.7, 1.5, 1.9], [-4.4, 1.42, 3.6], [-4.55, 1.32, 5.6], [-4.5, 1.2, 7.8], [-4.4, 1.1, 9.9], [-4.1, 0.98, 11.6],
        [-3.78, 0.9, 12.9], [-3.74, 0.66, 13.6], [-3.72, 0.41, 13.95], [-3.7, 0.08, 14.3]] },
    kaaR: { kind: 'rail', mouth: [[-3.15, 8.7], [-1.45, 8.7]], max: 9, out: 5, swap: 'kaaL', off: true,
      path: [...WAY_IN, [-2, 1.6, 2.2], [0, 1.72, 1.2], [2.2, 1.66, 1.6], [3.6, 1.52, 3.6], [3.75, 1.36, 6.6], [3.6, 1.15, 9.2], [3.3, 1, 11.2],
        [2.98, 0.9, 12.9], [2.94, 0.66, 13.6], [2.92, 0.41, 13.95], [2.9, 0.08, 14.3]] },
    lairs: { kind: 'hole', at: [2, 5.35], r: 0.5, hold: 0.8, to: 'toss', speed: 4 },
    toss: { kind: 'rail', ride: 4.2, beats: true, out: 4, path: toss },
    wolf1: { kind: 'drop', p: [[-1.45, 6.2], [-1.04, 6.37]] },
    wolf2: { kind: 'drop', p: [[-0.98, 6.4], [-0.57, 6.57]] },
    wolf3: { kind: 'drop', p: [[-0.51, 6.6], [-0.1, 6.77]] },
    lotus1: { kind: 'bumper', at: [-1, 2.6] },
    lotus2: { kind: 'bumper', at: [0.42, 3.05] },
    lotus3: { kind: 'bumper', at: [2.5, 2.6] },
    torch1: { kind: 'spot', at: [-1.9, 10.4], r: 0.6, off: true },
    torch2: { kind: 'spot', at: [0.35, 9.2], r: 0.6, off: true },
    torch3: { kind: 'spot', at: [2, 9.6], r: 0.6, off: true },
    tiger: { kind: 'target', p: [[-0.4, 8.1], [0.9, 8.45]], off: true },
  },
  groups: [{ id: 'wolves', ids: ['wolf1', 'wolf2', 'wolf3'], back: 8 }],
  story: [
    { id: 'council', goals: [{ id: 'wolf1' }, { id: 'wolf2' }, { id: 'wolf3' }], keep: ['wolves'] },
    { id: 'monkeys', goals: [{ id: 'lairs' }, { id: 'kaaL' }], inOrder: true },
    { id: 'flower', goals: [{ id: 'pot' }, { id: 'torch1' }, { id: 'torch2' }, { id: 'torch3' }], inOrder: true, on: ['torch1', 'torch2', 'torch3'] },
    { id: 'tiger', goals: [{ id: 'tiger', count: [2, 3, 4] }], on: ['tiger'], off: ['torch1', 'torch2', 'torch3'] },
  ],
} satisfies Table;
