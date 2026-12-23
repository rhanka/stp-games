/** A harbour in the fresh light of the morning: cranes, containers, barges on the dock and belts that carry whoever stands on them. */
import type { Part } from '../art/model';
import { cubed, lift, long, spread, wheels } from './shared';
import type { Prop, WorldData } from './world';

/** On wheels in a street, on a pallet when a belt carries it. */
const cart = (size: number, kind: 1 | 2 | 3, belt: boolean): Prop => {
  const half = size / 2;
  /** Where the load begins, in metres then in cubes. */
  const foot = belt ? 0.12 : 0.3;
  const raise = (rows: string) => lift(rows, belt ? 1 : 2);
  const frame: Part[] = belt
    ? [['box', 'b', 0, 0.09, 0, size, 0.06, 0.76], ...[-0.3, 0, 0.3].map((z): Part => ['box', 'd', 0, 0.035, z, size - 0.04, 0.07, 0.1])]
    : [['box', 'S', 0, 0.24, 0, size, 0.12, 0.62], ...wheels(size, 'k', 's', 0.16)];
  /** The box behind the cab of the truck, or the whole pallet. */
  const cab = belt ? 0 : 0.42;
  const length = size - cab - (belt ? 0 : 0.05);
  const middle = -half + length / 2;
  const paint = belt ? 't' : 'r';
  const rib = belt ? 'T' : 'R';
  const load: Record<1 | 2 | 3, Part[]> = {
    1: [
      ['box', paint, middle, foot + 0.28, 0, length, 0.56, 0.74],
      ...spread(Math.round(length / 0.25), length - 0.12, (x): Part[] => [['box', rib, middle + x, foot + 0.28, 0, 0.05, 0.5, 0.77]]),
      ['box', 'w', middle, foot + 0.565, 0, length * 0.5, 0.02, 0.3],
      ...(belt ? [] : [
        ['box', 'w', half - 0.2, foot + 0.2, 0, 0.4, 0.44, 0.7, 0.08], ['box', 'n', half - 0.13, foot + 0.3, 0, 0.27, 0.16, 0.72],
        ['box', 'y', half - 0.03, foot + 0.02, 0.2, 0.06, 0.09, 0.12], ['box', 'y', half - 0.03, foot + 0.02, -0.2, 0.06, 0.09, 0.12],
      ] satisfies Part[]),
    ],
    2: spread(Math.round(size / 0.5), size - 0.5, (x, i): Part[] => [
      ['box', 'c', x, foot + 0.16, 0, 0.46, 0.32, 0.7], ['box', 'b', x, foot + 0.17, 0, 0.47, 0.07, 0.71],
      ['box', 'i', x, foot + 0.31, 0, 0.38, 0.06, 0.6],
      ['ball', i % 2 ? 'o' : 's', x, foot + 0.36, 0.14, 0.128, 0.05, 0.075], ['ball', i % 2 ? 's' : 'o', x + 0.02, foot + 0.36, -0.13, 0.128, 0.05, 0.075],
    ]),
    3: spread(Math.round(size / 0.5), size - 0.5, (x, i): Part[] => [
      ['can', i % 2 ? 'y' : 'u', x, foot + 0.27, 0, 0.23, 0.54], ['can', 'w', x, foot + 0.27, 0, 0.238, 0.1], ['can', i % 2 ? 'Y' : 'U', x, foot + 0.55, 0, 0.17, 0.03],
    ]),
  };
  const cargo = {
    1: belt
      ? [
        long(0, 3, size, raise(`
          tttttttttttt
          tTtttTtttTtt
          tTtttTtttTtt
          tTtttTtttTtt
          tTtttTtttTtt`)),
        long(0, 1, size, raise(`
          ..wwwwwwww..
          ............
          ............
          ............
          ............`)),
      ]
      : [
        long(0, 3, size, raise(`
          rrrrrrrr....
          rRrrrRrr.www
          rRrrrRrr.wnn
          rRrrrRrr.www
          rRrrrRrr.wwy`)),
        long(0, 1, size, raise(`
          .wwwwww.....
          ............
          ............
          ............
          ............`), 2, 6),
        long(0, 2, size, raise(`
          .........www
          .........wnn
          .........www
          ............`)),
      ],
    2: [
      long(0, 3, size, raise(`
        ccc.ccc.ccc.
        bbb.bbb.bbb.
        ccc.ccc.ccc.`)),
      long(0, 2, size, raise(`
        iii.iii.iii.
        ............
        ............
        ............`)),
      long(1, 2, size, raise(`
        oo...ss.oo..
        ............
        ............
        ............`)),
    ],
    3: [
      long(1, 3, size, raise(`
        uuu.yyy.uuu.
        uuu.yyy.uuu.
        www.www.www.
        uuu.yyy.uuu.`)),
    ],
  } as const;
  return {
    shade: [size, 0.8, 0.8],
    soft: [...frame, ...load[kind]],
    cubes: [
      ...(belt
        ? [long(0, 3, size, 'bbbbbbbbbbbb')]
        : [
          long(0, 2, size, `
            SSSSSSSSSSSS
            ............`),
          long(3, 3, size, `
            SkkSSSSSSkkS
            .kk......kk.`),
        ]),
      ...cargo[kind],
    ],
  };
};

const barge = (size: number): Prop => {
  const end = size / 2 - 0.42;
  /** A plate with two round ends. */
  const plate = (color: string, y: number, radius: number, height: number): Part[] => [
    ['box', color, 0, y, 0, end * 2, height, radius * 2], ['can', color, end, y, 0, radius, height], ['can', color, -end, y, 0, radius, height],
  ];
  return {
    shade: [size - 0.1, 0.8, 0.12],
    soft: [
      ...plate('r', 0.04, 0.42, 0.34), ...plate('c', 0.09, 0.34, 0.3), ['box', 'w', 0, 0.12, 0, end * 2, 0.07, 0.86],
      ...spread(Math.round(size / 0.5), size - 0.7, (x): Part[] => [['box', 'b', x, 0.245, 0, 0.03, 0.014, 0.6]]),
      ...spread(Math.round(size), size - 1, (x): Part[] => [['can', 'k', x, 0.05, 0.44, 0.11, 0.07, 'z']]),
    ],
    cubes: [
      long(0, 2, size, `
        rrccbcccbcrr
        RrrrrrrrrrrR`),
      long(3, 3, size, `
        .rrrrrrrrrr.
        .wwkkwwkkww.`),
    ],
  };
};

const bollard: Prop = {
  shade: [0.7, 0.7, 0.5],
  soft: [
    ['box', 's', 0, 0.05, 0, 0.8, 0.1, 0.76], ['can', 'n', 0, 0.28, 0, 0.19, 0.4], ['can', 'y', 0, 0.3, 0, 0.197, 0.09],
    ['can', 'n', 0, 0.52, 0, 0.29, 0.13],
    ['can', 'e', 0.03, 0.14, 0.02, 0.32, 0.09],
  ],
  cubes: [
    [0, 3, 'sssssss'],
    [0, 2, `
      .eeeee.
      .......`],
    [0, 1, `
      ..nnn..
      ..yyy..
      ..nnn..
      .......
      .......`],
    [0, 2, `
      .nnnnn.
      .......
      .......
      .......
      .......`],
    [0, 1, `
      ..SSS..
      .......
      .......
      .......
      .......
      .......`],
  ],
};

const crates: Prop = {
  shade: [0.86, 0.76, 0.7],
  soft: [
    ['box', 'c', -0.08, 0.23, 0, 0.66, 0.46, 0.72], ['box', 'b', -0.08, 0.41, 0, 0.69, 0.08, 0.75], ['box', 'b', -0.08, 0.05, 0, 0.69, 0.08, 0.75],
    ['box', 'b', -0.08, 0.23, 0.36, 0.09, 0.3, 0.03],
    ['box', 'c', 0.32, 0.16, 0.12, 0.3, 0.32, 0.42], ['box', 'b', 0.32, 0.29, 0.12, 0.32, 0.06, 0.44],
    ['box', 'c', -0.12, 0.62, -0.06, 0.46, 0.34, 0.46], ['box', 'b', -0.12, 0.76, -0.06, 0.49, 0.07, 0.49], ['box', 'r', -0.12, 0.62, 0.17, 0.2, 0.16, 0.02],
  ],
  cubes: [
    [0, 3, `
      bbbbb..
      cbcbc..
      cbcbccc
      bbbbbbb`],
    [0, 2, `
      ccccc..
      .......
      .......
      .......`],
    [0, 1, `
      .cccc..
      .bbbb..
      .cccc..
      .......
      .......
      .......
      .......`],
    [2, 2, `
      .bbbb..
      .crrc..
      .bbbb..
      .......
      .......
      .......
      .......`],
  ],
};

const barrels: Prop = {
  shade: [0.86, 0.7, 0.6],
  soft: [
    ['can', 'u', -0.2, 0.29, -0.08, 0.23, 0.58], ['can', 'w', -0.2, 0.29, -0.08, 0.238, 0.1], ['can', 'U', -0.2, 0.59, -0.08, 0.17, 0.03],
    ['can', 'o', 0.23, 0.25, 0.1, 0.21, 0.5], ['can', 'w', 0.23, 0.25, 0.1, 0.218, 0.09], ['can', 'O', 0.23, 0.51, 0.1, 0.15, 0.03],
  ],
  cubes: [
    [0, 1, `
      uuu....
      uuu.ooo
      www.www
      uuu.ooo
      uuu.ooo`],
    [0, 0, lift('.U.....', 4)],
    [0, 0, lift('.....O.', 3)],
  ],
};

/** A small container seen by its long side. */
const container = (main: string, rib: string, height: 1 | 2 = 1, top = main, topRib = rib): Prop => ({
  shade: [0.96, 0.9, 0.8 * height],
  soft: Array.from({ length: height }, (_, i): Part[] => {
    const [color, dark] = i === 0 ? [main, rib] : [top, topRib];
    return [
      ['box', color, 0, 0.36 + i * 0.7, 0, 0.94, 0.68, 0.86],
      ...[-0.3, 0, 0.3].map((x): Part => ['box', dark, x, 0.36 + i * 0.7, 0, 0.12, 0.56, 0.9]),
      ['box', 'w', 0, 0.705 + i * 0.7, 0, 0.3, 0.02, 0.24],
    ];
  }).flat(),
  cubes: Array.from({ length: height }, (_, i): Prop['cubes'][number][] => {
    const [color, dark] = i === 0 ? [main, rib] : [top, topRib];
    const line = `${dark}${color}${color}`.repeat(3).slice(0, 8);
    return [
      [0, 3, lift(`${dark}${color.repeat(6)}${dark}\n${line}\n${line}\n${line}\n${color.repeat(8)}`, i * 5)],
      [0, 0, lift('...ww...', i * 5 + 4)],
    ];
  }).flat(),
});

const lifebuoy: Prop = {
  shade: [0.6, 0.3, 0.8],
  soft: [
    ['box', 'b', 0, 0.42, 0, 0.1, 0.84, 0.1], ['box', 'w', 0, 0.72, 0.04, 0.62, 0.62, 0.06, 0.02],
    ['can', 'o', 0, 0.72, 0.1, 0.27, 0.09, 'z'], ['can', 'w', 0, 0.72, 0.11, 0.13, 0.09, 'z'],
    ['box', 'w', 0, 0.94, 0.12, 0.1, 0.12, 0.07], ['box', 'w', 0, 0.5, 0.12, 0.1, 0.12, 0.07],
    ['can', 'e', 0.22, 0.06, 0.18, 0.2, 0.12],
  ],
  cubes: [
    [0, 0, `
      ...bb...
      ...bb...
      ...bb...
      ...bb...`],
    [0, 0, lift(`
      ..owwo..
      .oooooo.
      .ww..ww.
      .ww..ww.
      .oooooo.
      ..owwo..`, 3)],
    [1, 2, '....eeee'],
  ],
};

/** A small crane of the quay, one metre wide. */
const derrick: Prop = {
  shade: [0.7, 0.5, 1.4],
  soft: [
    ['box', 'S', 0, 0.08, 0, 0.7, 0.16, 0.7], ['box', 'y', 0, 0.8, 0, 0.24, 1.4, 0.24],
    ['box', 'Y', 0, 0.4, 0, 0.26, 0.08, 0.26], ['box', 'Y', 0, 0.75, 0, 0.26, 0.08, 0.26], ['box', 'Y', 0, 1.1, 0, 0.26, 0.08, 0.26],
    ['box', 'w', 0, 1.36, 0.06, 0.4, 0.34, 0.42, 0.05], ['box', 'n', 0, 1.4, 0.2, 0.3, 0.16, 0.16],
    ['box', 'y', 0, 1.6, 0, 1.2, 0.13, 0.18], ['box', 'n', 0.5, 1.3, 0, 0.03, 0.5, 0.03], ['box', 'r', 0.5, 1, 0, 0.26, 0.2, 0.26], ['box', 'S', -0.48, 1.48, 0, 0.24, 0.2, 0.26],
  ],
  cubes: [
    [0, 2, 'SSSSSS..'],
    [0, 0, `
      yyyyyyyy
      SS.yy..n
      ...yy..n
      ...yy..n
      ...YY...
      ...yy...
      ...YY...
      ...yy...
      ...YY...
      ...yy...
      ........`],
    [0, 1, lift(`
      ..wwww..
      ..nnnn..
      ..wwww..`, 8)],
    [0, 1, lift(`
      ......rr
      ......rr`, 5)],
  ],
};

const net: Prop = {
  shade: [0.95, 0.8, 0.45],
  soft: [
    ['box', 'g', -0.08, 0.2, 0, 0.8, 0.4, 0.8, 0.19], ['box', 'G', 0.22, 0.14, 0.12, 0.5, 0.28, 0.56, 0.13],
    ['ball', 'o', -0.2, 0.4, 0.18, 0.08, 0.08, 0.08], ['ball', 'w', 0.12, 0.38, 0.26, 0.08, 0.08, 0.08], ['ball', 'o', 0.34, 0.24, 0.32, 0.08, 0.08, 0.08],
    ['ball', 'w', -0.36, 0.26, 0.32, 0.08, 0.08, 0.08],
  ],
  cubes: [
    [0, 3, `
      .gggggg.
      GGGGGGGG
      gggggggg`],
    [0, 1, lift('..gggg..', 3)],
    [2, 2, lift('..o..w..', 3)],
    [4, 4, `
      .w....o.
      GGGGGGGG`],
  ],
};

const crane: Prop = {
  shade: [1.8, 1, 2.4],
  soft: [
    ...[-0.75, 0.75].flatMap((x): Part[] => [-0.36, 0.36].flatMap((z): Part[] => [
      ['box', 'y', x, 1.1, z, 0.14, 2.2, 0.14], ['box', 'n', x, 0.08, z, 0.28, 0.16, 0.24],
    ])),
    ['box', 'y', -0.75, 0.9, 0, 0.1, 0.1, 0.7], ['box', 'y', 0.75, 0.9, 0, 0.1, 0.1, 0.7],
    ['box', 'y', 0, 2.25, 0.36, 2.3, 0.18, 0.14], ['box', 'y', 0, 2.25, -0.36, 2.3, 0.18, 0.14],
    ['box', 'Y', -0.5, 2.25, 0, 0.12, 0.12, 0.7], ['box', 'Y', 0.5, 2.25, 0, 0.12, 0.12, 0.7],
    ['box', 'w', -0.55, 2.5, 0, 0.5, 0.36, 0.62, 0.06], ['box', 'n', -0.55, 2.53, 0.02, 0.4, 0.16, 0.62],
    ['box', 'n', 0.1, 1.9, 0, 0.04, 0.6, 0.04], ['box', 'r', 0.1, 1.42, 0, 0.8, 0.42, 0.5], ['box', 'w', 0.1, 1.64, 0, 0.4, 0.02, 0.2],
  ],
  cubes: [
    [3, 3, `
      ................
      yyyyyyyyyyyyyyyy
      YYYYYYYYYYYYYYYY
      ..yy........yy..
      ..yy........yy..
      ..yy........yy..
      ..yy........yy..
      ..yy........yy..
      ..yy........yy..
      ..yy........yy..
      ..yy........yy..
      ..yy........yy..
      ..yy........yy..
      ..yy........yy..
      ..yy........yy..
      ..yy........yy..
      ..yy........yy..
      .nnnn......nnnn.
      .nnnn......nnnn.`],
    [0, 2, lift('....yy....yy....', 17)],
    [0, 0, lift(`
      .......nn.......
      .......nn.......
      .......nn.......
      .......nn.......`, 13)],
    [0, 2, lift(`
      ....rrrrrrrr....
      ....rRrRrRrR....
      ....rRrRrRrR....
      ....rrrrrrrr....`, 9)],
    [0, 2, lift(`
      .wwwww..........
      .wnnnw..........
      .wwwww..........`, 18)],
  ],
};

const lighthouse: Prop = {
  shade: [1.1, 1, 2.2],
  soft: [
    ['can', 's', 0, 0.12, 0, 0.62, 0.24],
    ['can', 'w', 0, 0.5, 0, 0.46, 0.52], ['can', 'r', 0, 0.98, 0, 0.42, 0.46], ['can', 'w', 0, 1.42, 0, 0.38, 0.44], ['can', 'r', 0, 1.82, 0, 0.34, 0.38],
    ['can', 'n', 0, 2.04, 0, 0.46, 0.08], ['can', 'M', 0, 2.22, 0, 0.26, 0.32], ['tip', 'r', 0, 2.52, 0, 0.36, 0.32],
    ['box', 'n', 0, 0.46, 0.45, 0.24, 0.42, 0.05],
  ],
  cubes: [
    [0, 4, `
      sssssssss
      sssssssss`],
    ...[2, 3].map((reach): Prop['cubes'][number] => {
      const row = (letter: string) => (reach === 2 ? `.${letter.repeat(7)}.` : `..${letter.repeat(5)}..`);
      return [0, reach, lift([...'rrrwwwwrrrrwwww'].map(row).join('\n'), 2)];
    }),
    [3, 3, `
      ...nnn...
      ...nnn...
      ...nnn...
      .........
      .........`],
    [0, 3, lift('.nnnnnnn.', 17)],
    [0, 1, lift('...MMM...\n...MMM...', 18)],
    [0, 2, lift('..rrrrr..', 20)],
    [0, 1, lift('...rrr...', 21)],
  ],
};

export const port: WorldData = {
  id: 'port',
  course: { belts: 0.45, traps: ['waves', 'cranes'] },
  texts: {
    fr: {
      name: 'Port du matin',
      record: 'au port',
      ahead: {
        meadow: 'Quai devant : un endroit sûr.',
        path: 'Voie devant : évite les chariots.',
        stream: 'Bassin devant : saute sur une barge.',
        special: 'Tapis devant : il t’emporte !',
      },
      traps: { waves: 'Cale : passe entre deux vagues.', cranes: 'Grue : monte, elle revient.' },
      chapters: { twist: 'Tapis roulants', veil: 'Brume du matin' },
      giant: 'Crabe géant',
      splash: 'Plouf ! Une mouette te salue.',
      twist: 'Au port, le tapis roulant t’emporte avec les caisses, dans le sens des flèches.',
    },
    en: {
      name: 'Morning harbour',
      record: 'in the harbour',
      ahead: {
        meadow: 'Quay ahead: a safe place.',
        path: 'Track ahead: keep clear of the carts.',
        stream: 'Dock ahead: hop onto a barge.',
        special: 'Belt ahead: it carries you!',
      },
      traps: { waves: 'Slipway: go between two waves.', cranes: 'Crane: step on, it comes back.' },
      chapters: { twist: 'Moving belts', veil: 'Morning mist' },
      giant: 'Giant crab',
      splash: 'Splash! A gull says hello.',
      twist: 'In the harbour, the moving belt carries you with the crates, the way the arrows point.',
    },
  },
  light: {
    sun: [-0.8, 0.75, -0.35], ambient: 0.63, sky: 0xc6e9f2, fog: { near: 21, far: 36 }, shadow: 0x1f3358, shadowStrength: 0.32, glow: 0xffe08a,
    beam: { rim: 0x1f2d52, body: 0xffe27a },
  },
  veil: 0xdfeaf0,
  ground: {
    meadow: { base: 0xe0d3ba, other: 0xd5c6aa, side: 0xbfaf95, mark: 0xa8987f, pattern: 'patches' },
    path: { base: 0x8594a8, other: 0x95a3b5, side: 0x74839a, mark: 0x56637c, pattern: 'ruts' },
    stream: { base: 0x2696ae, other: 0x35a6bb, side: 0x2087a2, mark: 0xa6e4e6, pattern: 'waves' },
    special: { base: 0x4a5270, other: 0xffcf4d, side: 0x434b67, mark: 0x353c56, pattern: 'planks' },
  },
  dust: 0xf0e6d2,
  bank: 0x938777,
  drop: 0xd4f4f4,
  air: { color: 0xffffff, count: 12, size: 0.045, fall: -0.08, drift: 0.5 },
  paint: {
    // Paints of the containers, each with its shade in capitals.
    r: 0xe25a48, R: 0xb8433f, t: 0x35a79c, T: 0x24837f, u: 0x3f7ed0, U: 0x2d5fa8, y: 0xffc33d, Y: 0xd99a28, o: 0xff8a3c, O: 0xd56a28,
    // Metal s and S, navy n, tyres k, white w, ice i.
    s: 0xa9b6c6, S: 0x5c6880, n: 0x2d3a60, k: 0x2b2f42, w: 0xfdf8ee, i: 0xdff4fb,
    // Wood b, c, d; rope e; nets g and G.
    b: 0xa9754a, c: 0xd6a56c, d: 0x7a5038, e: 0xe9cf98, g: 0x3f9a86, G: 0x2f7d72,
  },
  blocks: { 1: bollard, 2: crates, 3: barrels },
  cart,
  float: barge,
  traps: {
    cranes: cubed([2.5, 0.85, 0.1], [
      long(0, 3, 2.5, `
        cccccccccccc
        SSSSSSSSSSSS`),
      long(3, 3, 2.5, `
        ynynynynynyn
        SSSSSSSSSSSS`),
    ]),
  },
  decor: [
    { shade: [0, 0, 0], soft: [['can', 'e', 0, 0.02, 0, 0.15, 0.05], ['box', 'b', 0, 0.03, 0, 0.1, 0.05, 0.1]], cubes: [[0, 1, 'eee'], [0, 0, 'ebe']] },
    // A crab out for a walk.
    {
      shade: [0, 0, 0],
      soft: [['ball', 'r', 0, 0.06, 0, 0.11, 0.07, 0.09], ['box', 'r', -0.14, 0.07, 0.07, 0.07, 0.06, 0.07], ['box', 'r', 0.14, 0.07, 0.07, 0.07, 0.06, 0.07]],
      cubes: [[0, 0, 'rrr'], [1, 1, 'r.r']],
    },
    { shade: [0, 0, 0], soft: [['box', 's', 0, 0.01, 0, 0.3, 0.03, 0.22], ['box', 'S', 0, 0.02, 0, 0.22, 0.03, 0.03], ['box', 'S', 0, 0.02, 0.06, 0.22, 0.03, 0.03]], cubes: [[0, 1, 'sss'], [0, 0, 'SSS']] },
  ],
  sides: [derrick, container('t', 'T'), lifebuoy, net, container('r', 'R')],
  behind: [container('t', 'T'), container('r', 'R'), container('u', 'U')],
  far: [crane, lighthouse, container('u', 'U', 2, 'y', 'Y')],
  // An air cushion for unloading.
  spring: {
    shade: [0.86, 0.84, 0.35],
    soft: [
      ['box', 'O', 0, 0.12, 0, 0.84, 0.24, 0.8, 0.12], ['box', 'o', 0, 0.27, 0, 0.76, 0.18, 0.72, 0.09],
      ['box', 'w', 0, 0.355, 0, 0.42, 0.03, 0.4, 0.012], ['box', 'o', 0, 0.37, 0, 0.26, 0.03, 0.24, 0.012], ['can', 's', 0.4, 0.12, 0.24, 0.06, 0.1, 'x'],
    ],
    cubes: [
      [0, 3, `
        ooooooo
        OOOOOOO`],
      [0, 2, `
        .ooooo.
        .......
        .......`],
      [0, 1, `
        ..www..
        .......
        .......`],
      [0, 0, `
        ..wow..
        .......
        .......`],
      [3, 3, `
        owwowwo
        OOOOOOO`],
    ],
  },
  // A gull.
  flyer: {
    height: 2, speed: 1.5, flap: 4, size: 1,
    rig: {
      columns: 6,
      body: {
        soft: [
          ['ball', 'w', 0, 0, 0, 0.26, 0.1, 0.1], ['ball', 'w', 0.24, 0.06, 0, 0.1, 0.09, 0.09], ['tip', 'o', 0.37, 0.05, 0, 0.035, 0.12, -1.57],
          ['box', 's', -0.28, 0.01, 0, 0.14, 0.03, 0.14],
        ],
        cubes: [[0, 0, `
          ....wo
          swwww.`]],
      },
      limb: {
        pivot: [0, 0.03, 0.07],
        soft: [['box', 'w', 0.02, 0.03, 0.26, 0.18, 0.03, 0.38], ['box', 's', -0.02, 0.03, 0.5, 0.13, 0.03, 0.2], ['box', 'n', -0.04, 0.03, 0.62, 0.09, 0.03, 0.08]],
        cubes: [[1, 2, '..ww..'], [3, 3, '..ss..'], [4, 4, '..n...']],
      },
    },
  },
};
