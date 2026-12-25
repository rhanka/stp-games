import type { Part } from '../model';
import type { Creature } from './creature';

const INK = 0x2a2233;
const WHITE = 0xfffaf0;

/** A pigeon in a striped scarf, its chest out. */
export const creature: Creature = {
  size: 2.3,
  crown: { column: 9, size: 0.62 },
  paint: { s: 0x8f9cc4, S: 0x6d79a6, g: 0x59b59a, v: 0xa56bb5, p: 0xff8f7a, y: 0xffcf45, t: 0xe8503f, k: INK, w: WHITE },
  rig: {
    columns: 12,
    body: {
      soft: [
        ['ball', 's', -0.06, 0.46, 0, 0.5, 0.31, 0.34], ['ball', 'w', 0.2, 0.42, 0, 0.27, 0.27, 0.27], ['box', 'S', -0.62, 0.46, 0, 0.4, 0.08, 0.3, 0.04], ['ball', 'g', 0.32, 0.72, 0, 0.19, 0.2, 0.19], ['ball', 'v', 0.33, 0.62, 0, 0.21, 0.1, 0.21],
        ['can', 't', 0.32, 0.66, 0, 0.225, 0.07], ['ball', 's', 0.38, 0.94, 0, 0.2, 0.19, 0.19], ['tip', 'y', 0.62, 0.92, 0, 0.06, 0.2, -1.57], ['ball', 'w', 0.55, 0.96, 0, 0.05, 0.04, 0.07],
        ...[-1, 1].flatMap((side): Part[] => [['ball', 'w', 0.48, 1, side * 0.13, 0.07, 0.08, 0.05], ['ball', 'k', 0.52, 1, side * 0.15, 0.035, 0.05, 0.035], ['can', 'p', 0.02, 0.12, side * 0.13, 0.04, 0.24], ['box', 'p', 0.08, 0.03, side * 0.13, 0.24, 0.05, 0.13, 0.02]]),
      ],
      cubes: [
        [0, 1, `
          ........sss.
          ........ssyy
          ........sss.
          .......ttt..
          ....sssggg..
          SSSsssssww..
          SSsssssswww.
          ...ssssswww.
          ....sssww...
          ............
          ............`],
        [2, 2, `
          .........k..
          ............
          ............
          ....ssss....
          ...sssssww..
          ...sssssww..
          ....ssss....
          ............
          ............`],
        [1, 1, `
          .....p......
          .....pp.....`],
      ],
    },
    // Its wings.
    limb: {
      pivot: [0.04, 0.6, 0.28],
      soft: [['ball', 'S', -0.12, 0.48, 0.33, 0.34, 0.2, 0.07], ['box', 'k', -0.34, 0.44, 0.35, 0.2, 0.05, 0.06, 0.02], ['box', 'k', -0.22, 0.36, 0.36, 0.2, 0.05, 0.05, 0.02]],
      cubes: [[3, 3, `
        ...SSSS.....
        ..kSSSS.....
        ..kkSS......
        ............
        ............
        ............`]],
    },
  },
};
