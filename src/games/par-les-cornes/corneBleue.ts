/**
 * La Corne bleue: a black slope, a leap over the mouth of a glacier, a fork, a field of bumps, ice bends, a last leap over the village.
 * At the fork the great U is straight ahead and three quarters of the run wide; the tunnel of ice is a door on the left that one has to aim for.
 */
import type { TrackSpec } from './ribbon';

const LEAP = 372, FORK = 620, MEET = 980, HOP = 1226, LAST = 1742;
const open = (angle: number) => ({ r: 14, angle });
const bends = { r: [[980, 14], [1262, 14], [1302, 7.5], [1542, 7.5], [1606, 14]], angle: [[980, 26], [1262, 26], [1306, 74], [1538, 74], [1606, 26]], out: [[980, .5], [1252, .7], [1312, 3], [1532, 3], [1616, .2], [1716, -.6], [1860, .25]], far: [[980, .6], [1532, .9], [1716, -.5], [1880, .2]] } as const;
const half = { r: [[FORK, 12], [FORK + 40, 6.8], [MEET - 40, 6.8], [MEET, 12]], angle: [[FORK, 26], [FORK + 42, 85], [MEET - 44, 85], [MEET, 26]], vert: [[FORK + 20, 0], [FORK + 46, .5], [MEET - 50, .5], [MEET - 20, 0]] } as const;
const round = { r: [[FORK, 12], [FORK + 36, 4.8], [MEET - 36, 4.8], [MEET, 12]], angle: [[FORK, 26], [FORK + 42, 180], [MEET - 42, 180], [MEET, 26]] } as const;
export const CORNE_BLEUE: TrackSpec = {
  id: 'corne-bleue', length: 1960, after: 130,
  turn: [[0, 0], [70, 0], [150, 20], [235, -14], [310, 0], [560, 0], [660, 12], [800, -10], [930, 6], [1010, 0], [1250, 0], [1334, 46], [1422, -44], [1512, 30], [1592, 0], [2092, 0]],
  drop: [
    [0, 12], [22, 14], [50, 33], [214, 35], [300, 20], [LEAP - 30, 14], [LEAP, 14], [LEAP + 30, 25], [LEAP + 140, 27], [540, 22], [FORK, 18],
    [MEET - 20, 18], [MEET + 30, 19], [1190, 19], [HOP - 16, 15], [HOP, 15], [HOP + 30, 22], [1550, 21], [1612, 31], [LAST - 54, 29], [LAST - 26, 14], [LAST, 13], [LAST + 28, 24], [LAST + 125, 25], [1930, 12], [2000, 4], [2092, 1],
  ],
  ways: [
    {
      id: 'top', from: 0, to: FORK, flat: [[0, 7], [60, 8], [180, 7.5], [300, 9], [LEAP, 9], [LEAP + 60, 12], [520, 12], [600, 13], [FORK, 13]],
      left: { ...open(26), out: [[0, .6], [70, -.9], [300, -1.1], [480, -.5], [580, .5]], far: [[0, .9], [70, -1.3], [480, -1], [600, .7]] },
      right: { ...open(26), out: [[0, .6], [90, 1.5], [300, 1.2], [480, .6], [600, .5]], far: [[0, .8], [90, 1.1], [480, .9], [600, .7]] },
    },
    {
      id: 'tube', from: FORK, to: MEET, off: [[FORK, -9.6], [700, -33], [900, -33], [MEET, -9.6]], high: [[FORK, 0], [700, 2], [900, 2], [MEET, 0]],
      flat: [[FORK, 3.3], [FORK + 36, 1], [MEET - 36, 1], [MEET, 3.3]], guide: [[FORK, 1], [FORK + 40, .1], [MEET - 40, .1], [MEET, 1]], ice: [[FORK, .2], [FORK + 35, .9], [MEET - 35, .9], [MEET, .2]],
      left: { ...round, out: .8, far: .8 }, right: { ...round, out: .6, far: .2 },
    },
    {
      id: 'pipe', from: FORK, to: MEET, off: [[FORK, 3.3], [690, 12], [910, 12], [MEET, 3.3]],
      flat: [[FORK, 9.7], [FORK + 40, 3.2], [MEET - 38, 3.2], [MEET, 9.7]], guide: [[FORK, 1], [FORK + 42, .04], [MEET - 50, .04], [MEET, 1]], ice: .2,
      left: { ...half, out: .2, far: .3 }, right: { ...half, out: .5, far: .9 },
    },
    {
      id: 'end', from: MEET, to: 2090, flat: [[MEET, 13], [1030, 9], [1250, 9], [1302, 4.4], [1542, 4.4], [1610, 8.5], [LAST, 9], [LAST + 70, 13], [2090, 14]],
      ice: [[1262, 0], [1306, .85], [1538, .85], [1592, 0]], guide: [[1250, 1], [1306, .5], [1538, .5], [1592, 1]],
      left: bends, right: bends,
    },
  ],
  door: { id: 'tube', at: -6.3 },
  kicks: [
    { s: LEAP, long: 32, up: 5, pow: 1.75, a0: -10, a1: 10, big: true },
    { s: HOP, long: 15, up: 1.9, pow: 1.6, a0: -6.5, a1: 6.5 },
    { s: LAST, long: 32, up: 4.6, pow: 1.75, a0: -10, a1: 10, big: true },
  ],
  bumps: [{ from: 1022, to: 1202, long: 18, wide: 7.6, high: 1.1, way: 'end' }],
  gaps: [{ from: LEAP + .5, to: LEAP + 74, deep: 60, way: 'top' }, { from: LAST + .5, to: LAST + 62, deep: 26, way: 'end' }],
  gusts: [{ s: FORK + 50, long: 26, a0: -9, a1: 9, speed: 36, way: 'tube' }, { s: MEET - 74, long: 26, a0: -9, a1: 9, speed: 39, way: 'tube' }, { s: LEAP - 96, long: 22, a0: -9, a1: 9, speed: 27, way: 'top' }, { s: LAST - 92, long: 22, a0: -9, a1: 9, speed: 27, way: 'end' }],
};
export const MARKS = { leap: LEAP, fork: FORK, meet: MEET, hop: HOP, last: LAST, bumps: [1022, 1202], bends: [1300, 1545] } as const;
