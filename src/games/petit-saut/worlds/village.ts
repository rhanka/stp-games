/** A village in the snow, at night: a cold moon, warm lamps and windows, sleds on the lanes, floes on the river, and ice. */
import type { Part } from '../art/model';
import { ball, long, spread } from './shared';
import type { Prop, WorldData } from './world';

const sled = (size: number, kind: 1 | 2 | 3): Prop => {
  const half = size / 2;
  const frame: Part[] = [
    ...[-1, 1].flatMap((side): Part[] => [
      ['box', 'd', -0.04, 0.05, side * 0.3, size - 0.1, 0.07, 0.07],
      ['box', 'd', half - 0.05, 0.17, side * 0.3, 0.07, 0.26, 0.07],
      ['box', 'd', half * 0.5, 0.13, side * 0.3, 0.07, 0.14, 0.05], ['box', 'd', -half * 0.5, 0.13, side * 0.3, 0.07, 0.14, 0.05],
    ]),
    // A lamp in front: it comes through the night.
    ['box', 'y', half - 0.12, 0.42, 0, 0.16, 0.18, 0.16], ['box', 'd', half - 0.12, 0.54, 0, 0.2, 0.05, 0.2],
  ];
  const deck: Part = ['box', 'c', 0, 0.24, 0, size, 0.08, 0.68];
  const load: Record<1 | 2 | 3, Part[]> = {
    1: [deck, ...spread(Math.round(size / 0.5), size - 0.8, (x, i): Part[] => {
      const height = i % 2 ? 0.3 : 0.4;
      return [
        ['box', (['r', 'g', 'u'] as const)[i % 3], x - 0.1, 0.28 + height / 2, 0, 0.38, height, 0.5],
        ['box', 'y', x - 0.1, 0.285 + height / 2, 0, 0.07, height, 0.52],
        ['box', 'y', x - 0.1, 0.31 + height, 0, 0.2, 0.06, 0.12],
      ];
    })],
    2: [
      deck,
      ...[-0.2, 0, 0.2].map((z): Part => ['can', 'b', -0.1, 0.4, z, 0.12, size - 0.42, 'x']),
      ['can', 'e', -0.1, 0.4, 0.2, 0.085, size - 0.4, 'x'], ['can', 'e', -0.1, 0.4, 0, 0.085, size - 0.4, 'x'],
      ['box', 'w', -0.1, 0.54, 0, size - 0.6, 0.11, 0.4, 0.05],
      ['box', 'r', -half * 0.4, 0.42, 0, 0.06, 0.34, 0.64], ['box', 'r', half * 0.25, 0.42, 0, 0.06, 0.34, 0.64],
    ],
    3: [
      ['box', 'r', 0, 0.33, 0, size, 0.26, 0.68, 0.1],
      ['box', 'r', -half + 0.13, 0.58, 0, 0.26, 0.5, 0.66, 0.1],
      ['box', 'R', -0.02, 0.45, 0, size - 0.5, 0.06, 0.5],
      ['box', 'u', 0.05, 0.5, 0, size - 0.7, 0.16, 0.52, 0.07], ['box', 'w', -half + 0.42, 0.55, 0, 0.16, 0.16, 0.54, 0.07],
      ['box', 'y', 0, 0.33, 0.345, size - 0.24, 0.05, 0.02],
    ],
  };
  const cargo = {
    1: [
      long(0, 2, size, `
        rrr.ggg.uuu.
        rrr.ggg.uuu.
        rrr.ggg.uuu.
        ............
        ............`),
      long(0, 0, size, `
        yyy.yyy.yyy.
        ............
        ............
        ............
        ............`),
      long(0, 2, size, `
        .y...y...y..
        .y...y...y..
        .y...y...y..
        ............
        ............`),
    ],
    2: [
      long(0, 2, size, `
        ebbbbbbbbe..
        ebbbbbbbbe..
        ............
        ............`),
      long(1, 1, size, `
        bddddddddb..
        ............
        ............
        ............`),
      long(0, 1, size, `
        .wwwwwwww...
        ............
        ............
        ............
        ............`),
      long(0, 2, size, `
        ..r....r....
        ..r....r....
        ............
        ............`, 3, 6),
    ],
    3: [
      long(0, 3, size, `
        rr..........
        rrr.......rr
        rrrrrrrrrrrr
        rrrrrrrrrrrr
        ............`),
      long(0, 2, size, `
        rrwwuuuuu...
        ............
        ............
        ............`),
      long(3, 3, size, `
        .yyyyyyyyyy.
        ............
        ............`),
    ],
  } as const;
  return {
    shade: [size, 0.8, 0.6],
    soft: [...frame, ...load[kind]],
    cubes: [
      long(0, 3, size, `
        cccccccccccc
        ............`),
      long(3, 3, size, `
        ...........d
        ccccccccccc.
        dddddddddddd`),
      ...cargo[kind],
      long(0, 0, size, `
        ...........d
        ...........y
        ...........y
        ............
        ............`),
    ],
  };
};

const floe = (size: number): Prop => ({
  shade: [size, 0.76, 0.1],
  soft: [
    ['box', 'i', 0, 0.04, 0, size, 0.24, 0.84],
    ['box', 'w', -0.02, 0.19, -0.01, size - 0.08, 0.12, 0.76, 0.06],
    ['box', 'W', size * 0.24, 0.245, 0.12, size * 0.26, 0.02, 0.2], ['box', 'W', -size * 0.26, 0.245, -0.14, size * 0.2, 0.02, 0.16],
  ],
  cubes: [
    long(0, 2, size, `
      wwwwwwwwwwww
      iiiiiiiiiiii`),
    long(3, 3, size, `
      .wwwwwwwwww.
      .iiiiiiiiii.`),
    long(1, 1, size, `
      ..WW....WWW.
      ............`),
  ],
});

const fir: Prop = {
  shade: [0.84, 0.76, 0.9],
  soft: [
    ['can', 'b', 0, 0.08, 0, 0.09, 0.16],
    ['tip', 'P', 0, 0.36, 0, 0.42, 0.46], ['tip', 'w', 0, 0.49, 0, 0.33, 0.36],
    ['tip', 'p', 0, 0.6, 0, 0.33, 0.42], ['tip', 'w', 0, 0.74, 0, 0.25, 0.32],
    ['tip', 'p', 0, 0.84, 0, 0.23, 0.36], ['tip', 'w', 0, 0.95, 0, 0.17, 0.26],
  ],
  cubes: [
    [0, 0, '...b...'],
    [0, 2, `
      PPPPPPP
      .......`],
    [3, 3, `
      .PPPPP.
      .......`],
    [0, 2, `
      wwwwwww
      .......
      .......`],
    [3, 3, `
      .pwwwp.
      .......
      .......`],
    [0, 2, `
      .ppppp.
      .......
      .......
      .......`],
    [0, 2, `
      .wwwww.
      .......
      .......
      .......
      .......`],
    [0, 1, `
      ..ppp..
      ..ppp..
      .......
      .......
      .......
      .......
      .......`],
    [0, 0, `
      ...w...
      .......
      .......
      .......
      .......
      .......
      .......
      .......`],
  ],
};

const woodpile: Prop = {
  shade: [0.86, 0.66, 0.5],
  soft: [
    ...[-0.24, 0, 0.24].map((z): Part => ['can', 'b', 0, 0.13, z, 0.13, 0.78, 'x']),
    ...[-0.12, 0.12].map((z): Part => ['can', 'b', 0, 0.34, z, 0.13, 0.74, 'x']),
    ['can', 'e', 0, 0.13, 0.24, 0.09, 0.8, 'x'], ['can', 'e', 0, 0.34, 0.12, 0.09, 0.76, 'x'],
    ['box', 'w', 0, 0.48, 0, 0.7, 0.12, 0.42, 0.06],
  ],
  cubes: [
    [0, 3, `
      ebbbbbe
      ebbbbbe`],
    [2, 2, `
      bdddddb
      .......`],
    [0, 1, `
      ebbbbbe
      .......
      .......`],
    [0, 1, `
      .wwwww.
      .......
      .......
      .......`],
    [2, 2, `
      .ww.ww.
      .......
      .......`],
  ],
};

const well: Prop = {
  shade: [0.8, 0.74, 0.8],
  soft: [
    ['can', 's', 0, 0.17, 0, 0.35, 0.34], ['can', 't', 0, 0.35, 0, 0.36, 0.06], ['can', 'n', 0, 0.375, 0, 0.26, 0.03],
    ['box', 'd', -0.3, 0.55, 0, 0.07, 0.5, 0.07], ['box', 'd', 0.3, 0.55, 0, 0.07, 0.5, 0.07],
    ['box', 'r', 0, 0.82, 0, 0.86, 0.12, 0.5, 0.05], ['box', 'w', 0, 0.9, -0.03, 0.8, 0.12, 0.4, 0.06],
  ],
  cubes: [
    [0, 2, `
      ttttttt
      sssssss
      sssssss`],
    [3, 3, `
      .ttttt.
      .sstss.
      .tssst.`],
    [0, 1, `
      ..nnn..
      .......
      .......`],
    [0, 0, `
      d.....d
      d.....d
      .......
      .......
      .......`],
    [0, 2, `
      rrrrrrr
      .......
      .......
      .......
      .......
      .......`],
    [0, 1, `
      .wwwww.
      wwwwwww
      .......
      .......
      .......
      .......
      .......`],
  ],
};

const lamp: Prop = {
  shade: [0.34, 0.34, 1.1],
  glow: 1.15,
  soft: [
    ['can', 'n', 0, 0.06, 0, 0.17, 0.12], ['box', 'n', 0, 0.55, 0, 0.08, 1, 0.08],
    ['box', 'y', 0, 1.16, 0, 0.34, 0.32, 0.34, 0.07], ['box', 'M', 0, 1.16, 0, 0.2, 0.26, 0.35],
    ['box', 'n', 0, 1.35, -0.02, 0.24, 0.07, 0.24], ['box', 'w', 0, 1.41, -0.02, 0.18, 0.07, 0.18],
  ],
  cubes: [
    [0, 0, `
      .n.
      .n.
      .n.
      .n.
      .n.
      .n.
      nnn`],
    [1, 1, 'nnn'],
    [0, 1, `
      yMy
      yMy
      ...
      ...
      ...
      ...
      ...
      ...
      ...`],
    [0, 0, `
      .w.
      ...
      ...
      ...
      ...
      ...
      ...
      ...
      ...
      ...`],
  ],
};

const drift: Prop = {
  shade: [0.95, 0.8, 0.5],
  soft: [
    ['box', 'w', -0.1, 0.22, 0, 0.8, 0.46, 0.84, 0.22], ['box', 'W', 0.24, 0.16, 0.08, 0.5, 0.34, 0.7, 0.16],
    ['box', 'b', 0.2, 0.42, 0.1, 0.05, 0.34, 0.05], ['ball', 'r', 0.2, 0.6, 0.1, 0.06, 0.06, 0.06], ['ball', 'r', 0.27, 0.5, 0.12, 0.05, 0.05, 0.05],
  ],
  cubes: [
    [0, 3, `
      .wwww...
      wwwwwww.
      WwwwwwWW`],
    [0, 2, `
      ..www...
      ........
      ........
      ........`],
    [4, 4, `
      .WWWWW..`],
    [1, 1, `
      ......r.
      .....rb.
      ......b.
      ........
      ........`],
  ],
};

const fence: Prop = {
  shade: [0.95, 0.24, 0.6],
  soft: [
    ...[-0.36, 0, 0.36].flatMap((x): Part[] => [['box', 'b', x, 0.27, 0.1, 0.12, 0.54, 0.1], ['box', 'w', x, 0.56, 0.1, 0.17, 0.09, 0.15]]),
    ['box', 'c', 0, 0.2, 0.1, 1, 0.08, 0.05], ['box', 'c', 0, 0.4, 0.1, 1, 0.08, 0.05], ['box', 'w', 0, 0.46, 0.1, 0.98, 0.05, 0.08],
    ['box', 'w', 0, 0.1, -0.22, 0.96, 0.22, 0.4, 0.1],
  ],
  cubes: [
    [0, 1, `
      wwwwwwww
      WWWWWWWW`],
    [2, 2, `
      w..ww..w
      bwwbbwwb
      bccbbccb
      b..bb..b
      bccbbccb`],
  ],
};

const cottage: Prop = {
  shade: [1.9, 1.5, 1.6],
  glow: 1.7,
  soft: [
    ['box', 'c', 0, 0.45, 0, 1.6, 0.9, 1.2], ['box', 'd', 0, 0.06, 0, 1.68, 0.14, 1.28],
    ['box', 'r', 0, 0.98, 0, 1.84, 0.18, 1.44], ['box', 'w', 0, 1.12, 0, 1.76, 0.22, 1.32, 0.1], ['box', 'w', 0, 1.3, 0, 1.4, 0.24, 0.8, 0.11],
    ['box', 's', 0.5, 1.5, -0.1, 0.24, 0.4, 0.24], ['box', 'w', 0.5, 1.73, -0.1, 0.28, 0.08, 0.28],
    ['box', 'y', -0.42, 0.52, 0.6, 0.34, 0.34, 0.04], ['box', 'd', -0.42, 0.52, 0.625, 0.05, 0.34, 0.02], ['box', 'd', -0.42, 0.52, 0.625, 0.34, 0.05, 0.02],
    ['box', 'r', 0.3, 0.36, 0.6, 0.34, 0.6, 0.05], ['box', 'y', 0.42, 0.38, 0.63, 0.05, 0.05, 0.02],
  ],
  cubes: [
    [0, 4, `
      .cccccccccccc.
      .cccccccccccc.
      .cccccccccccc.
      .cccccccccccc.
      .cccccccccccc.
      .dddddddddddd.`],
    [5, 5, `
      ..............
      ..yyyy...rrr..
      ..yyyy...rrr..
      ..yyyy...rrr..
      .........rrr..
      ..............`],
    [0, 5, `
      rrrrrrrrrrrrrr
      ..............
      ..............
      ..............
      ..............
      ..............
      ..............`],
    [0, 4, `
      .wwwwwwwwwwww.
      ..............
      ..............
      ..............
      ..............
      ..............
      ..............
      ..............`],
    [0, 2, `
      ..wwwwwwwwww..
      ..............
      ..............
      ..............
      ..............
      ..............
      ..............
      ..............
      ..............`],
    [0, 0, `
      .........www..
      .........sss..
      .........sss..
      ..............
      ..............
      ..............
      ..............
      ..............
      ..............
      ..............
      ..............
      ..............`],
  ],
};

const bigFir: Prop = {
  shade: [1.4, 1.2, 1.9],
  soft: [
    ['can', 'b', 0, 0.16, 0, 0.13, 0.32],
    ['tip', 'P', 0, 0.68, 0, 0.72, 0.8], ['tip', 'w', 0, 0.9, 0, 0.54, 0.6],
    ['tip', 'p', 0, 1.12, 0, 0.56, 0.74], ['tip', 'w', 0, 1.34, 0, 0.42, 0.54],
    ['tip', 'p', 0, 1.56, 0, 0.4, 0.66], ['tip', 'w', 0, 1.75, 0, 0.29, 0.46],
  ],
  cubes: [
    [0, 0, `
      .....b.....
      .....b.....`],
    [0, 4, `
      .PPPPPPPPP.
      PPPPPPPPPPP
      ...........
      ...........`],
    [0, 3, `
      ..wpwwwpw..
      ...........
      ...........
      ...........
      ...........`],
    [0, 3, `
      ..ppppppp..
      ..ppppppp..
      ...........
      ...........
      ...........
      ...........
      ...........`],
    [0, 2, `
      ...wwpww...
      ...........
      ...........
      ...........
      ...........
      ...........
      ...........
      ...........`],
    [0, 2, `
      ...ppppp...
      ...ppppp...
      ...........
      ...........
      ...........
      ...........
      ...........
      ...........
      ...........
      ...........`],
    [0, 1, `
      ....www....
      ...........
      ...........
      ...........
      ...........
      ...........
      ...........
      ...........
      ...........
      ...........
      ...........`],
    [0, 0, `
      .....w.....
      ....www....
      ....ppp....
      ...........
      ...........
      ...........
      ...........
      ...........
      ...........
      ...........
      ...........
      ...........
      ...........`],
  ],
};

export const village: WorldData = {
  id: 'village',
  course: { ice: 0.35, traps: ['rollers', 'gusts'] },
  texts: {
    fr: {
      name: 'Village sous la neige',
      record: 'au village',
      ahead: {
        meadow: 'Neige devant : un endroit sûr.',
        path: 'Rue devant : évite les traîneaux.',
        stream: 'Rivière devant : saute sur la glace.',
        special: 'Verglas devant : de côté, ça glisse !',
      },
      traps: { rollers: 'Pente : gare aux boules de neige.', gusts: 'Rue du vent : il pousse d’une case.' },
      chapters: { twist: 'Tout en verglas', veil: 'Rafale de neige' },
      giant: 'Chouette géante',
      splash: 'Plouf ! Vite, une boisson chaude.',
      twist: 'Au village, un pas de côté sur le verglas glisse de deux cases.',
    },
    en: {
      name: 'Snowy village',
      record: 'in the village',
      ahead: {
        meadow: 'Snow ahead: a safe place.',
        path: 'Street ahead: keep clear of the sleds.',
        stream: 'River ahead: hop onto a floe.',
        special: 'Ice ahead: a side step slides!',
      },
      traps: { rollers: 'Slope: mind the snowballs.', gusts: 'Windy street: it pushes you one cell.' },
      chapters: { twist: 'All ice', veil: 'Snow flurry' },
      giant: 'Giant owl',
      splash: 'Splash! Quick, a warm drink.',
      twist: 'In the village, a side step on the ice slides two cells.',
    },
  },
  light: {
    sun: [-0.8, 0.75, -0.35], ambient: 0.62, sky: 0x232c5e, fog: { near: 20.5, far: 34 }, shadow: 0x0e1444, shadowStrength: 0.42, glow: 0xffb33e, night: true,
  },
  veil: 0xb9c8ee,
  ground: {
    meadow: { base: 0xa3b7e6, other: 0x97abdd, side: 0x7f93c9, mark: 0x7084bd, pattern: 'patches' },
    path: { base: 0x646ea6, other: 0x7580b6, side: 0x565f96, mark: 0x505990, pattern: 'ruts' },
    stream: { base: 0x234b86, other: 0x2d5a98, side: 0x1f4279, mark: 0x5c93c9, pattern: 'waves' },
    special: { base: 0x7fd3e6, other: 0xb4ecf4, side: 0x62aecb, mark: 0xeafcff, pattern: 'glass' },
  },
  dust: 0xf4f8ff,
  bank: 0x5f6fae,
  drop: 0xc4e6ff,
  air: { color: 0xf4f8ff, count: 34, size: 0.06, fall: -0.55, drift: 0.3 },
  paint: {
    // Snow w and its shade W, ice i, stone s and t, iron n.
    w: 0xf3f7ff, W: 0xc6d4f4, i: 0x8fc8ea, s: 0x8088b4, t: 0xa3abd0, n: 0x2c3160,
    // Wood: b plain, c light, d dark, e cut. Firs p and P.
    b: 0x8f5d4c, c: 0xc08660, d: 0x5b3b46, e: 0xe8bd8c, p: 0x3f8079, P: 0x316a6c,
    // Warm things: r red, R its shade, y lamps, g green, u blue, o beak.
    r: 0xe0495c, R: 0xa8344e, y: 0xffd05a, g: 0x46a377, u: 0x5b86e0, o: 0xf2994a, h: 0xb9a3a0, H: 0x8d7a86,
  },
  blocks: { 1: fir, 2: woodpile, 3: well },
  cart: sled,
  float: floe,
  traps: { rollers: ball('wwWwwww', '.wwwWw.') },
  decor: [
    { shade: [0, 0, 0], soft: [['can', 'W', 0, 0.01, 0, 0.15, 0.05], ['can', 'W', 0.13, 0.01, 0.07, 0.08, 0.05]], cubes: [[0, 1, '.WWW.'], [0, 0, 'WWWWW']] },
    {
      shade: [0, 0, 0],
      soft: [['box', 'b', 0, 0.1, 0, 0.035, 0.2, 0.035], ['ball', 'r', 0.04, 0.2, 0, 0.05, 0.05, 0.05], ['ball', 'r', -0.05, 0.14, 0.03, 0.045, 0.045, 0.045]],
      cubes: [[0, 0, `
        .r
        rb`]],
    },
    { shade: [0, 0, 0], soft: [['ball', 's', 0, 0.03, 0, 0.12, 0.08, 0.1], ['ball', 'w', 0, 0.09, 0, 0.09, 0.03, 0.07]], cubes: [[0, 0, `
      w.
      ss`]] },
  ],
  sides: [fir, lamp, fence, drift],
  behind: [fir],
  far: [cottage, bigFir, bigFir],
  // A big drum: its skin throws whoever lands on it.
  spring: {
    shade: [0.8, 0.8, 0.4],
    soft: [
      ['can', 'r', 0, 0.17, 0, 0.36, 0.3], ['can', 'y', 0, 0.05, 0, 0.385, 0.07], ['can', 'y', 0, 0.31, 0, 0.385, 0.07], ['can', 'w', 0, 0.355, 0, 0.34, 0.04],
      ['can', 'u', 0, 0.38, 0, 0.12, 0.02],
      ...[-1.1, -0.4, 0.4, 1.1].map((a): Part => ['box', 'y', Math.sin(a) * 0.36, 0.18, Math.cos(a) * 0.36, 0.05, 0.22, 0.05]),
    ],
    cubes: [
      [0, 2, `
        yyyyyyy
        rrrrrrr
        yyyyyyy`],
      [3, 3, `
        .yyyyy.
        .rwrwr.
        .yyyyy.`],
      [0, 2, `
        .wwwww.
        .......
        .......`],
      [0, 1, `
        .wuuuw.
        .......
        .......`],
    ],
  },
  // An owl.
  flyer: {
    height: 1.8, speed: 1.1, flap: 5, size: 0.95,
    rig: {
      columns: 6,
      body: {
        soft: [
          ['ball', 'h', 0, 0, 0, 0.24, 0.15, 0.14], ['ball', 'h', 0.24, 0.07, 0, 0.14, 0.14, 0.15],
          ['ball', 'y', 0.35, 0.1, 0.07, 0.04, 0.05, 0.05], ['ball', 'y', 0.35, 0.1, -0.07, 0.04, 0.05, 0.05], ['ball', 'o', 0.38, 0.05, 0, 0.04, 0.03, 0.03],
          ['box', 'H', -0.27, 0, 0, 0.18, 0.04, 0.16],
        ],
        cubes: [[0, 0, `
          ....ho
          Hhhhh.`], [1, 1, `
          ....hy
          .hhhh.`]],
      },
      limb: {
        pivot: [0, 0.05, 0.1],
        soft: [['box', 'H', 0, 0.05, 0.3, 0.26, 0.04, 0.42, 0.02], ['box', 'h', -0.03, 0.05, 0.54, 0.18, 0.035, 0.16]],
        cubes: [[2, 3, `
          .HHH..`], [4, 4, `
          .hh...`]],
      },
    },
  },
};
