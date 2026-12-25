import { lift } from '../../worlds/shared';
import type { View } from '../voxels';
import type { Creature } from './creature';

const INK = 0x2a2233;
const WHITE = 0xfffaf0;

/** A snail that carries a paper lamp for a shell. */
export const creature: Creature = {
  size: 2.4,
  crown: { column: 9, size: 0.62 },
  paint: { b: 0xd9b48c, B: 0xb98f6c, r: 0xe8503f, l: 0xffd06a, m: 0xfff0b8, d: 0x5b3a4a, k: INK, w: WHITE, p: 0xf09a80 },
  rig: {
    columns: 11,
    body: {
      soft: [
        ['ball', 'b', 0.04, 0.13, 0, 0.72, 0.14, 0.28], ['ball', 'B', -0.5, 0.08, 0, 0.3, 0.08, 0.2], ['ball', 'b', 0.5, 0.36, 0, 0.2, 0.32, 0.2],
        // The lamp: paper full of light between red hoops, a lid on each side.
        ['ball', 'l', -0.12, 0.62, 0, 0.5, 0.49, 0.42],
        ['can', 'r', -0.12, 0.62, 0, 0.515, 0.09, 'z'], ['can', 'r', -0.12, 0.62, 0.21, 0.455, 0.08, 'z'], ['can', 'r', -0.12, 0.62, -0.21, 0.455, 0.08, 'z'],
        ['can', 'd', -0.12, 0.62, 0, 0.2, 0.86, 'z'], ['can', 'r', -0.12, 0.62, 0, 0.12, 0.92, 'z'],
        ['ball', 'p', 0.64, 0.36, 0.14, 0.05, 0.05, 0.04], ['ball', 'p', 0.64, 0.36, -0.14, 0.05, 0.05, 0.04], ['box', 'd', 0.69, 0.28, 0, 0.03, 0.03, 0.12],
      ],
      cubes: [
        [0, 1, `
          ...........
          ........bb.
          ........bb.
          ........bb.
          .......bbb.
          bbbbbbbbbb.
          .BBBBBBBBB.`],
        [2, 2, `
          ........p..
          ...........
          ..bbbbbb...
          ...........`],
        // Stripes of paper and light, layer after layer, then the lid.
        ...['r', 'l', 'r', 'l'].map((color, layer): View => [layer, layer, lift([...(layer < 3 ? ['...ccc.....'] : []), '.ccccccc...', '.ccccccc...', '.ccccccc...', '.ccccccc...', ...(layer < 3 ? ['...ccc.....'] : [])].join('\n').replaceAll('c', color), layer < 3 ? 2 : 3)]),
        [4, 4, lift('...rrr.....\n...rdr.....\n...rrr.....', 3)],
      ],
    },
    // Its two eyes, which look around.
    limb: {
      pivot: [0.54, 0.6, 0.08],
      soft: [['can', 'b', 0.58, 0.8, 0.14, 0.045, 0.4], ['ball', 'w', 0.6, 1.04, 0.15, 0.1, 0.11, 0.1], ['ball', 'k', 0.68, 1.05, 0.15, 0.04, 0.06, 0.05]],
      cubes: [[1, 1, lift(`
        ........wk.
        ........ww.
        ........b..
        ........b..`, 5)]],
    },
  },
};
