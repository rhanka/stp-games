/** A night market in the rain: warm paper lamps over dark wet stones, stalls that push their way back and forth, boats on the canal. */
import type { Part } from '../art/model';
import { ball, cubed, lift, long, spread, wheels } from './shared';
import type { Prop, WorldData } from './world';

/** Stalls on wheels. Both ends are the same: they go back without turning round. */
const cart = (size: number, kind: 1 | 2 | 3): Prop => {
  const frame: Part[] = [['box', 'b', 0, 0.28, 0, size, 0.12, 0.62, 0.04], ...wheels(size, 'd', 'c', 0.16)];
  const load: Record<1 | 2 | 3, Part[]> = {
    // A striped awning over a counter, and a lamp at both ends.
    1: [
      ['box', 'c', 0, 0.46, 0, size - 0.16, 0.28, 0.52], ['box', 'e', 0, 0.61, 0, size - 0.08, 0.05, 0.62],
      ...[-1, 1].flatMap((end): Part[] => [
        ['box', 'd', end * (size / 2 - 0.16), 0.76, 0.24, 0.05, 0.34, 0.05], ['box', 'd', end * (size / 2 - 0.16), 0.76, -0.24, 0.05, 0.34, 0.05],
        ['ball', 'l', end * (size / 2 - 0.02), 0.74, 0, 0.1, 0.12, 0.1],
      ]),
      ...spread(Math.round(size / 0.25), size - 0.25, (x, i): Part[] => [['box', i % 2 ? 'w' : 'r', x, 0.95, 0, 0.255, 0.1, 0.78, 0.03]]),
    ],
    // Fruits in heaps.
    2: spread(Math.round(size / 0.5), size - 0.5, (x, i): Part[] => {
      const color = ['o', 'g', 'y'][i % 3];
      return [
        ['box', 'e', x, 0.44, 0, 0.47, 0.22, 0.64], ['ball', color, x, 0.56, 0, 0.21, 0.17, 0.238],
        ['ball', color, x + 0.02, 0.71, 0.03, 0.1, 0.09, 0.1],
      ];
    }),
    // Big pots of soup, their lids on.
    3: spread(Math.round(size / 0.75), size - 0.72, (x, i): Part[] => [
      ['can', i % 2 ? 't' : 'v', x, 0.54, 0, 0.29, 0.4], ['can', 's', x, 0.76, 0, 0.31, 0.07], ['ball', 'l', x, 0.84, 0, 0.08, 0.07, 0.08],
    ]),
  };
  const cargo = {
    1: [
      long(0, 2, size, `
        .cccccccccc.
        .cccccccccc.
        ............
        ............
        ............`),
      long(2, 2, size, `
        .d........d.
        .d........d.
        ............
        ............
        ............
        ............
        ............`),
      long(0, 3, size, `
        wrrwwrrwwrrw
        ............
        ............
        ............
        ............
        ............
        ............
        ............`),
      long(0, 0, size, lift('l..........l\nl..........l', 5)),
    ],
    2: [
      long(0, 2, size, `
        eeeeeeeeeeee
        eeeeeeeeeeee
        ............
        ............`),
      long(0, 2, size, lift('.ooo.gg.yyy.', 4)),
      long(0, 1, size, lift('..o..gg..y..', 5)),
    ],
    3: [
      long(0, 2, size, `
        .vvvv.tttt..
        .wwww.wwww..
        .vvvv.tttt..
        ............
        ............
        ............`),
      long(0, 1, size, lift('..ss...ss...', 6)),
      long(0, 0, size, lift('..l.....l...', 7)),
    ],
  } as const;
  return {
    shade: [size, 0.78, 0.8],
    soft: [...frame, ...load[kind]],
    cubes: [
      long(0, 2, size, `
        bbbbbbbbbbbb
        ............
        ............`),
      long(3, 3, size, `
        .dd......dd.
        .dd......dd.`),
      ...cargo[kind],
    ],
  };
};

/** A flat boat with a paper lamp at the bow. */
const boat = (size: number): Prop => ({
  shade: [size - 0.1, 0.8, 0.12],
  soft: [
    ['box', 'b', 0, 0.03, 0, size - 0.5, 0.34, 0.82, 0.08], ['box', 'd', 0, 0.12, 0, size - 0.3, 0.12, 0.86, 0.05],
    ['box', 'c', 0, 0.17, 0, size - 0.62, 0.14, 0.68],
    ...spread(Math.round(size / 0.5), size - 0.9, (x): Part[] => [['box', 'b', x, 0.243, 0, 0.03, 0.012, 0.66]]),
    ...[-1, 1].map((end): Part => ['box', 'b', end * (size / 2 - 0.18), 0.13, 0, 0.34, 0.26, 0.5, 0.1]),
    ['can', 'd', size / 2 - 0.2, 0.36, 0.26, 0.025, 0.26], ['ball', 'l', size / 2 - 0.2, 0.52, 0.26, 0.1, 0.11, 0.1],
  ],
  cubes: [
    long(0, 2, size, `
      .bccbcccbccb
      .bbbbbbbbbb.`),
    long(3, 3, size, `
      ..dddddddd..
      ..dddddddd..`),
    long(2, 2, size, `
      ..........l.
      ..........d.
      ............
      ............`),
  ],
});

/** A round paper lamp on a short post. */
const lamp: Prop = {
  shade: [0.62, 0.6, 0.6],
  glow: 0.8,
  soft: [
    ['can', 's', 0, 0.06, 0, 0.27, 0.12], ['can', 'd', 0, 0.18, 0, 0.07, 0.2],
    ['ball', 'r', 0, 0.5, 0, 0.32, 0.26, 0.32], ['ball', 'l', 0.02, 0.52, 0.05, 0.27, 0.235, 0.29],
    ['can', 'd', 0, 0.75, 0, 0.13, 0.06], ['can', 'e', 0, 0.8, 0, 0.03, 0.1],
  ],
  cubes: [
    [0, 1, `
      ..ddd..
      .rrrrr.
      .rlllr.
      .rlllr.
      .rrrrr.
      ...d...
      ..sss..`],
    [2, 2, `
      ..rrr..
      ..lll..
      ..lll..
      ..rrr..
      .......
      .......`],
  ],
};

/** Baskets one on the other, the top one full. */
const baskets: Prop = {
  shade: [0.8, 0.76, 0.6],
  soft: [
    ['can', 'e', -0.06, 0.19, -0.02, 0.36, 0.38], ['can', 'c', -0.06, 0.34, -0.02, 0.375, 0.07],
    ['can', 'e', -0.08, 0.5, -0.04, 0.28, 0.24], ['can', 'c', -0.08, 0.6, -0.04, 0.295, 0.06],
    ['ball', 'o', -0.16, 0.67, 0.02, 0.12, 0.11, 0.12], ['ball', 'o', 0.03, 0.67, -0.06, 0.12, 0.11, 0.12], ['ball', 'g', -0.08, 0.68, -0.18, 0.11, 0.1, 0.11],
    ['ball', 'y', 0.33, 0.12, 0.2, 0.13, 0.12, 0.13],
  ],
  cubes: [
    [0, 2, `
      ccccc..
      eeeee..
      ccccc..`],
    [3, 3, `
      .ccc...
      .eee...
      .ccc...`],
    [0, 1, `
      .oogo..
      .cccc..
      .eeee..
      .......
      .......
      .......`],
    [1, 2, `
      .....yy
      .....yy`],
  ],
};

/** An open umbrella left to dry. */
const umbrella = (main: string, other: string): Prop => ({
  shade: [0.86, 0.84, 0.5],
  soft: [
    ['tip', main, 0, 0.36, 0, 0.45, 0.42], ['can', other, 0, 0.165, 0, 0.455, 0.05], ['tip', other, 0, 0.5, 0, 0.17, 0.17], ['can', 'd', 0, 0.62, 0, 0.03, 0.14],
    ['box', 'd', 0.3, 0.05, 0.3, 0.06, 0.1, 0.06], ['box', 'd', -0.3, 0.05, -0.2, 0.06, 0.1, 0.06],
  ],
  cubes: [
    [0, 3, `
      ${main}${other}${main}${other}${main}${other}${main}
      .......`],
    [0, 2, lift(`.${main}${other}${main}${other}${main}.`, 2)],
    [0, 1, lift(`..${other}${main}${other}..`, 3)],
    [0, 0, lift(`...d...\n...${main}...`, 4)],
  ],
});

/** A closed stall with its awning, one metre wide. */
const stall = (main: string): Prop => ({
  shade: [0.98, 0.86, 1.1],
  glow: 1,
  soft: [
    ['box', 'b', 0, 0.32, 0, 0.92, 0.64, 0.74], ['box', 'e', 0, 0.62, 0.05, 0.98, 0.07, 0.84],
    ...[-0.36, -0.12, 0.12, 0.36].map((x, i): Part => ['box', i % 2 ? 'w' : main, x, 1.02, 0.02, 0.24, 0.12, 0.92, 0.03]),
    ['box', 'd', -0.42, 0.82, 0.3, 0.06, 0.36, 0.06], ['box', 'd', 0.42, 0.82, 0.3, 0.06, 0.36, 0.06], ['box', 'd', 0, 0.82, -0.3, 0.9, 0.36, 0.06],
    ['ball', 'l', 0, 0.82, 0.3, 0.11, 0.13, 0.11],
    ['ball', 'o', -0.24, 0.7, 0.24, 0.1, 0.09, 0.1], ['ball', 'g', 0.25, 0.7, 0.22, 0.1, 0.09, 0.1],
  ],
  cubes: [
    [0, 3, `
      eeeeeeee
      bbbbbbbb
      bbbbbbbb
      bbbbbbbb
      bbbbbbbb`],
    [2, 2, `
      d......d
      d......d
      d......d
      ........
      ........
      ........
      ........
      ........`],
    [0, 3, lift(`${main}${main}ww${main}${main}ww`, 8)],
    [1, 2, lift('.o.ll.g.', 5)],
  ],
});

/** The same awning seen from behind the start, where only its top shows: many of them, so few shapes. */
const awning = (main: string): Prop => ({
  shade: [0.98, 0.9, 1],
  soft: [['box', 'b', 0, 0.44, 0, 0.94, 0.88, 0.8], ['box', 'w', 0, 0.96, 0, 0.98, 0.12, 0.94], ['box', main, -0.24, 0.965, 0, 0.25, 0.13, 0.96], ['box', main, 0.24, 0.965, 0, 0.25, 0.13, 0.96]],
  cubes: [[0, 3, `
    w${main}${main}ww${main}${main}w
    bbbbbbbb
    bbbbbbbb
    bbbbbbbb
    bbbbbbbb
    bbbbbbbb
    bbbbbbbb
    bbbbbbbb`]],
});

const crates: Prop = {
  shade: [0.9, 0.8, 0.7],
  soft: [
    ['box', 'c', -0.1, 0.22, 0, 0.7, 0.44, 0.74], ['box', 'e', -0.1, 0.4, 0, 0.73, 0.07, 0.77], ['box', 'c', -0.04, 0.6, -0.04, 0.5, 0.32, 0.5],
    ['box', 'e', -0.04, 0.73, -0.04, 0.53, 0.06, 0.53], ['ball', 't', 0.36, 0.17, 0.16, 0.16, 0.17, 0.16],
  ],
  cubes: [
    [0, 3, `
      eeeeee..
      cbcbcb..
      cbcbcb..
      cccccc..`],
    [0, 1, lift('.eeee...\n.cccc...\n.cccc...', 4)],
    [1, 2, '......tt\n......tt'],
  ],
};

/** A tall house with lit windows. */
const house = (wall: string, roof: string): Prop => ({
  shade: [1.9, 1.2, 2.4],
  soft: [
    ['box', wall, 0, 0.95, 0, 1.7, 1.9, 1], ['box', roof, 0, 1.98, 0, 2, 0.18, 1.3, 0.04], ['box', roof, 0, 2.18, 0, 1.4, 0.24, 0.9, 0.06],
    ...[-0.5, 0, 0.5].flatMap((x): Part[] => [['box', 'l', x, 1.4, 0.5, 0.28, 0.4, 0.06], ['box', 'd', x, 1.4, 0.53, 0.03, 0.4, 0.05]]),
    ['box', 'l', -0.45, 0.5, 0.5, 0.42, 0.5, 0.06], ['box', 'd', 0.42, 0.42, 0.5, 0.42, 0.8, 0.06],
    ['ball', 'r', 0, 0.98, 0.68, 0.14, 0.15, 0.14],
  ],
  cubes: [
    [0, 4, `
      ................
      .${wall.repeat(14)}.
      .${wall}ll${wall}${wall}ll${wall}${wall}ll${wall}${wall}${wall}.
      .${wall}ll${wall}${wall}ll${wall}${wall}ll${wall}${wall}${wall}.
      .${wall}ll${wall}${wall}ll${wall}${wall}ll${wall}${wall}${wall}.
      .${wall.repeat(14)}.
      .${wall.repeat(14)}.
      .${wall.repeat(14)}.
      .${wall}llll${wall}${wall}${wall}dddd${wall}${wall}.
      .${wall}llll${wall}${wall}${wall}dddd${wall}${wall}.
      .${wall}llll${wall}${wall}${wall}dddd${wall}${wall}.
      .${wall.repeat(8)}dddd${wall}${wall}.
      .${wall.repeat(8)}dddd${wall}${wall}.`],
    [0, 5, lift(roof.repeat(16), 12)],
    [0, 3, lift(`..${roof.repeat(12)}..`, 13)],
  ],
});

/** Two posts and a garland: the door of the market. */
const garland: Prop = {
  shade: [1.8, 0.5, 2],
  soft: [
    ['can', 'd', -0.85, 1, 0, 0.07, 2], ['can', 'd', 0.85, 1, 0, 0.07, 2], ['box', 'r', 0, 1.98, 0, 2.1, 0.14, 0.2, 0.05],
    ...[-0.6, -0.2, 0.2, 0.6].map((x, i): Part => ['ball', i % 2 ? 'l' : 'y', x, 1.66 - (i % 3 === 0 ? 0 : 0.1), 0, 0.15, 0.17, 0.15]),
  ],
  cubes: [[0, 0, `
    rrrrrrrrrrrrrrrrr
    .d.d....d....d.d.
    .d.yy..ll..yy.ld.
    .d.yy..ll..yy.ld.
    .d.............d.
    .d.............d.
    .d.............d.
    .d.............d.
    .d.............d.
    .d.............d.
    .d.............d.
    .d.............d.
    .d.............d.
    .d.............d.
    .d.............d.`]],
};

export const marche: WorldData = {
  id: 'marche',
  course: { turns: 0.4, traps: ['bridges', 'slants'] },
  texts: {
    fr: {
      name: 'Marché sous la pluie',
      record: 'au marché',
      ahead: {
        meadow: 'Place devant : un endroit sûr.',
        path: 'Rue devant : évite les étals.',
        stream: 'Canal devant : saute sur une barque.',
        special: 'Étals qui font demi-tour devant !',
      },
      traps: { bridges: 'Pont-levis : attends qu’il descende.', slants: 'Rue en pente : les pastèques roulent.' },
      chapters: { twist: 'Demi-tours', veil: 'Grosse averse' },
      giant: 'Escargot géant',
      splash: 'Plouf ! De toute façon, il pleuvait.',
      twist: 'Au marché, des étals font demi-tour : un rond de lumière montre de quel côté ils vont repartir.',
    },
    en: {
      name: 'Market in the rain',
      record: 'at the market',
      ahead: {
        meadow: 'Square ahead: a safe place.',
        path: 'Street ahead: mind the stalls.',
        stream: 'Canal ahead: hop onto a boat.',
        special: 'Stalls that turn back ahead!',
      },
      traps: { bridges: 'Drawbridge: wait until it comes down.', slants: 'Sloping street: melons roll down.' },
      chapters: { twist: 'There and back', veil: 'Heavy shower' },
      giant: 'Giant snail',
      splash: 'Splash! It was raining anyway.',
      twist: 'At the market, some stalls turn back: a ring of light shows which way they will go next.',
    },
  },
  light: {
    sun: [-0.7, 0.8, -0.35], ambient: 0.66, sky: 0x2b2350, fog: { near: 20, far: 33 }, shadow: 0x0f0c26, shadowStrength: 0.42, glow: 0xffb14a, night: true,
  },
  veil: 0x3a3f6b,
  ground: {
    meadow: { base: 0x655a86, other: 0x5b5079, side: 0x483f66, mark: 0x7d72a0, pattern: 'patches' },
    path: { base: 0x3f4468, other: 0x4b5179, side: 0x343858, mark: 0x596190, pattern: 'cobbles' },
    stream: { base: 0x1f6474, other: 0x277585, side: 0x1a5565, mark: 0xffc27a, pattern: 'waves' },
    special: { base: 0x5a3a5e, other: 0xffb85c, side: 0x4a2f50, mark: 0x7a4f78, pattern: 'returns' },
  },
  dust: 0xa9b6dc,
  bank: 0x3d3457,
  drop: 0xbfe0f0,
  air: { color: 0xa9c4ea, count: 46, size: 0.022, fall: 6.5, drift: 0, long: 0.34 },
  paint: {
    // Wood b, c, d, e; paper r and w, its light l; metal s; pots t and v; fruits o, g, y.
    b: 0x8a5344, c: 0xb87650, d: 0x3f2a42, e: 0xe0aa68, r: 0xe8503f, w: 0xffeed2, l: 0xffd06a, s: 0x9aa0c4, t: 0x2fa39a, v: 0xc65b86,
    o: 0xff8f3a, g: 0x8fc84f, y: 0xffcf45, p: 0x6a4f8c, q: 0x4c5f98, h: 0xb58a74, k: 0x241a38, G: 0x3f8a4a,
  },
  blocks: { 1: lamp, 2: baskets, 3: umbrella('v', 'w') },
  cart,
  float: boat,
  traps: {
    // One leaf out of two.
    bridges: cubed([1.5, 0.8, 0.1], [
      [0, 3, `
        cbccbccbccbc
        dddddddddddd`],
      [3, 3, `
        eeeeeeeeeeee
        dddddddddddd`],
    ]),
    slants: ball('gGgGgGg', '.GgGgG.'),
  },
  decor: [
    // A puddle that keeps the light of a lamp.
    { shade: [0, 0, 0], soft: [['can', 'q', 0, 0.008, 0, 0.33, 0.016], ['box', 'h', 0.05, 0.012, 0.04, 0.09, 0.012, 0.34], ['box', 'l', 0.05, 0.016, 0.02, 0.04, 0.012, 0.16]], cubes: [[0, 1, 'qqqq'], [1, 1, '.h..']] },
    { shade: [0, 0, 0], soft: [['can', 'q', -0.08, 0.008, 0, 0.2, 0.016], ['can', 'q', 0.16, 0.008, 0.1, 0.13, 0.016]], cubes: [[0, 1, 'qqq.'], [1, 2, '..qq']] },
    { shade: [0, 0, 0], soft: [['box', 'w', 0, 0.02, 0, 0.2, 0.02, 0.14], ['box', 'r', 0.02, 0.03, 0, 0.1, 0.02, 0.06]], cubes: [[0, 0, 'wrw']] },
  ],
  sides: [stall('r'), crates, stall('t'), umbrella('y', 'r'), stall('v')],
  behind: [awning('r'), awning('t'), awning('v')],
  far: [house('p', 'q'), garland, house('q', 'v')],
  // A big drum.
  spring: {
    shade: [0.84, 0.82, 0.4],
    soft: [
      ['can', 'r', 0, 0.2, 0, 0.4, 0.36], ['can', 'e', 0, 0.06, 0, 0.42, 0.07], ['can', 'e', 0, 0.35, 0, 0.42, 0.07], ['can', 'w', 0, 0.39, 0, 0.36, 0.04],
      ['can', 'l', 0, 0.41, 0, 0.13, 0.02],
    ],
    cubes: [
      [0, 2, `
        eeeeeee
        rrrrrrr
        eeeeeee`],
      [3, 3, `
        .eeeee.
        .rrrrr.
        .eeeee.`],
      [0, 2, lift('.wwwww.', 3)],
      [0, 0, lift('...l...', 3)],
    ],
  },
  // A moth that likes the lamps.
  flyer: {
    height: 1.7, speed: 0.8, flap: 11, size: 0.9,
    rig: {
      columns: 5,
      body: { soft: [['ball', 'e', 0, 0, 0, 0.17, 0.06, 0.06]], cubes: [[0, 0, '.eee.']] },
      limb: {
        pivot: [0, 0, 0.03],
        soft: [['ball', 'w', 0.05, 0, 0.17, 0.14, 0.02, 0.16], ['ball', 'l', 0.05, 0.012, 0.18, 0.05, 0.02, 0.05]],
        cubes: [[1, 2, '.www.']],
      },
    },
  },
};
