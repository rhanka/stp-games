/** The garden at golden hour: low warm sun, long violet shadows, carts of the harvest, logs on the stream. */
import type { Part } from '../art/model';
import { cubed, long, spread, wheels } from './shared';
import type { Prop, WorldData } from './world';

const cart = (size: number, kind: 1 | 2 | 3): Prop => {
  const frame: Part[] = [
    ['box', 'b', 0, 0.29, 0, size, 0.13, 0.66, 0.05],
    ['box', 'd', 0, 0.4, 0.31, size - 0.08, 0.09, 0.05], ['box', 'd', 0, 0.4, -0.31, size - 0.08, 0.09, 0.05],
    ['box', 'd', size / 2 + 0.08, 0.27, 0, 0.2, 0.06, 0.3],
    ...wheels(size, 'd', 'e'),
  ];
  const cargo: Record<1 | 2 | 3, Part[]> = {
    1: [
      ['box', 'h', 0, 0.56, 0, size - 0.14, 0.42, 0.6, 0.17],
      ['box', 'i', -0.05, 0.78, -0.02, size - 0.6, 0.16, 0.36, 0.08],
      ...spread(2, size * 0.5, (x) => [['box', 'r', x, 0.565, 0, 0.07, 0.43, 0.61]]),
    ],
    2: spread(Math.round(size / 0.55), size - 0.56, (x, i) => [
      ['box', i % 2 ? 'q' : 'o', x, 0.56, i % 2 ? 0.04 : -0.04, 0.52, 0.42, 0.54, 0.2],
      ['box', 'g', x, 0.79, i % 2 ? 0.04 : -0.04, 0.06, 0.12, 0.06],
    ]),
    3: spread(Math.round(size / 0.5), size - 0.52, (x, i) => [
      ['box', 'e', x, 0.55, 0, 0.45, 0.38, 0.56],
      ['box', i % 2 ? 'a' : 'g', x, 0.75, 0, 0.36, 0.1, 0.46],
      ['box', 'b', x, 0.55, 0.285, 0.4, 0.07, 0.02],
    ]),
  };
  const load = {
    1: [
      long(0, 2, size, `
        .hhhhhhhhhh.
        hhhhhhhhhhhh
        hhhhhhhhhhhh
        ............
        ............
        ............`),
      long(0, 1, size, `
        ..iiiiiiii..
        ............
        ............
        ............
        ............
        ............
        ............`),
      long(0, 2, size, `
        ..rr....rr..
        ..rr....rr..
        ..rr....rr..
        ............
        ............
        ............`, 4, 8),
    ],
    2: [
      long(0, 1, size, `
        ooo.ooo.ooo.
        oooqoooqoooq
        ooqqooqqooqq
        ............
        ............
        ............`),
      long(2, 2, size, `
        ooo.ooo.ooo.
        ooqqooqqooqq
        ............
        ............
        ............`),
      long(0, 0, size, `
        .g...g...g..
        ............
        ............
        ............
        ............
        ............
        ............`),
    ],
    3: [
      long(0, 2, size, `
        eeebeeebeeeb
        eeebeeebeeeb
        eeebeeebeeeb
        ............
        ............
        ............`),
      long(0, 1, size, `
        aaa.ggg.aaa.
        ............
        ............
        ............
        ............
        ............
        ............`, 0, 8),
    ],
  } as const;
  return {
    shade: [size + 0.1, 0.85, 0.7],
    soft: [...frame, ...cargo[kind]],
    cubes: [
      long(0, 2, size, `
        bbbbbbbbbbbb
        ............
        ............`),
      ...load[kind],
      long(3, 3, size, `
        dddddddddddd
        bbbbbbbbbbbb
        ............
        ............`),
      long(3, 3, size, `
        .ddd....ddd.
        .ded....ded.
        .ddd....ddd.`),
    ],
  };
};

const log = (size: number): Prop => ({
  shade: [size, 0.7, 0.1],
  soft: [
    ['can', 'b', 0, -0.06, 0, 0.31, size, 'x'],
    ['can', 'e', 0, -0.06, 0, 0.25, size + 0.03, 'x'],
    ['can', 'b', 0, -0.06, 0, 0.13, size + 0.05, 'x'],
    ['box', 'c', -size * 0.12, 0.235, -0.06, size * 0.5, 0.035, 0.07],
    ['box', 'c', size * 0.18, 0.215, 0.12, size * 0.34, 0.035, 0.06],
    ['can', 'm', -size * 0.36, 0.2, 0.06, 0.16, 0.1],
    ['can', 'm', size * 0.32, 0.2, -0.1, 0.13, 0.08],
    ['box', 'b', size * 0.2, 0.12, 0.33, 0.09, 0.09, 0.14],
    ['ball', 'g', size * 0.2, 0.17, 0.43, 0.12, 0.04, 0.09],
  ],
  cubes: [
    long(0, 2, size, `
      ebbbbbbbbbbe
      ebbbbbbbbbbe`, 2, 10),
    long(3, 3, size, `
      .dddddddddd.`),
    long(1, 1, size, `
      ..cccc..cc..
      ............`, 2, 10),
    long(2, 2, size, `
      mm.....mmm..
      m...........`, 3, 7),
  ],
});

/** A bush with a few flowers of the colour `flower`. */
const bush = (flower: string): Prop => ({
  shade: [0.86, 0.76, 0.7],
  soft: [
    ['box', 'G', -0.14, 0.25, 0.04, 0.6, 0.5, 0.64, 0.24],
    ['box', 'g', 0.2, 0.22, 0.06, 0.48, 0.44, 0.58, 0.21],
    ['ball', 'j', -0.01, 0.46, -0.06, 0.3, 0.27, 0.27],
    ['ball', flower, 0.2, 0.44, 0.24, 0.07, 0.07, 0.05], ['ball', flower, -0.26, 0.42, 0.28, 0.07, 0.07, 0.05],
    ['ball', flower, 0.02, 0.62, 0.17, 0.07, 0.06, 0.06], ['ball', flower, -0.02, 0.26, 0.37, 0.06, 0.06, 0.04],
  ],
  cubes: [
    [0, 3, `
      .gggggg
      GggggGg
      GGgGGGG`],
    [0, 2, `
      ..jjjj.
      .gjjgjg
      .......
      .......`],
    [0, 1, `
      ..jjj..
      .......
      .......
      .......
      .......`],
    [2, 2, `
      ..${flower}....
      .......
      .......
      .......`],
    [3, 3, `
      ....${flower}..
      .${flower}.....
      .....${flower}.`],
  ],
});

const stone: Prop = {
  shade: [0.84, 0.66, 0.5],
  soft: [
    ['box', 's', -0.07, 0.22, -0.02, 0.62, 0.46, 0.56, 0.17],
    ['box', 't', 0.24, 0.14, 0.14, 0.38, 0.28, 0.38, 0.12],
    ['can', 'm', -0.12, 0.44, -0.04, 0.17, 0.05],
    ['can', 'm', 0.26, 0.28, 0.12, 0.09, 0.04],
  ],
  cubes: [
    [0, 2, `
      .ssss..
      .sssss.
      sssssst
      sssssst`],
    [3, 3, `
      .......
      ..ssss.
      .sssttt`],
    [0, 1, `
      ..mmm..
      .......
      .......
      .......`],
    [2, 2, `
      .mm....
      .......
      .......
      .......`],
  ],
};

const stump: Prop = {
  shade: [0.74, 0.7, 0.5],
  soft: [
    ['can', 'b', 0, 0.22, 0, 0.31, 0.44],
    ['can', 'e', 0, 0.45, 0, 0.27, 0.03],
    ['can', 'b', 0, 0.465, 0, 0.17, 0.02],
    ['can', 'e', 0, 0.475, 0, 0.12, 0.02],
    ['can', 'b', 0.26, 0.06, 0.17, 0.1, 0.12], ['can', 'b', -0.27, 0.06, 0.15, 0.1, 0.12],
    ['can', 'b', 0.02, 0.06, 0.29, 0.09, 0.12],
    ['ball', 'm', -0.2, 0.32, 0.22, 0.1, 0.1, 0.08],
    ['ball', 'g', 0.2, 0.52, -0.1, 0.12, 0.03, 0.07],
  ],
  cubes: [
    [0, 2, `
      .eeeee.
      .bbbbb.
      .bbbbb.
      bbbbbbb`],
    [3, 3, `
      .......
      ..bbb..
      ..bbb..
      .bbbbb.`],
    [0, 1, `
      .ebbbe.
      .......
      .......
      .......`],
    [0, 0, `
      .ebebe.
      .......
      .......
      .......`],
    [3, 3, `
      .......
      ..m....
      ..mm...
      .......`],
  ],
};

const hedge: Prop = {
  shade: [0.95, 0.9, 0.6],
  soft: [
    ['box', 'G', 0, 0.26, 0, 0.96, 0.52, 0.9, 0.2],
    ['box', 'g', 0.02, 0.5, -0.06, 0.72, 0.2, 0.6, 0.1],
    ['ball', 'w', 0.2, 0.5, 0.36, 0.06, 0.06, 0.05], ['ball', 'w', -0.24, 0.36, 0.44, 0.06, 0.06, 0.05],
  ],
  cubes: [
    [0, 3, `
      GGGGGGGG
      GGGGGGGG
      GGGGGGGG
      GGGGGGGG`],
    [0, 2, `
      .gggggg.
      ........
      ........
      ........
      ........`],
    [1, 1, `
      ...jj...
      ........
      ........
      ........
      ........`],
    [3, 3, `
      ........
      ..w.....
      ........
      ........`],
  ],
};

const fence: Prop = {
  shade: [0.95, 0.3, 0.6],
  soft: [
    ...[-0.36, -0.12, 0.12, 0.36].flatMap((x): Part[] => [['box', 'w', x, 0.31, 0.2, 0.14, 0.62, 0.06]]),
    ['box', 'w', 0, 0.2, 0.15, 1, 0.07, 0.05], ['box', 'w', 0, 0.44, 0.15, 1, 0.07, 0.05],
    ['box', 'g', -0.2, 0.18, -0.16, 0.5, 0.44, 0.42, 0.18], ['box', 'j', 0.25, 0.22, -0.18, 0.46, 0.52, 0.42, 0.18],
    ['ball', 'a', 0.2, 0.5, -0.12, 0.09, 0.09, 0.09], ['ball', 'a', -0.24, 0.44, -0.12, 0.09, 0.09, 0.09],
  ],
  cubes: [
    [0, 1, `
      .a...a..
      .gg.jjj.
      ggg.jjjj
      gggGGjjj
      gggGGjjj`],
    [2, 2, `
      ........
      wwwwwwww
      ........
      wwwwwwww
      ........`],
    [2, 2, `
      w.w.w.w.
      w.w.w.w.
      w.w.w.w.
      w.w.w.w.
      w.w.w.w.`],
  ],
};

const tree: Prop = {
  shade: [1.5, 1.2, 1.8],
  soft: [
    ['can', 'b', 0, 0.5, 0, 0.14, 1],
    ['box', 'G', -0.2, 1.16, 0.06, 1.1, 0.84, 1.04, 0.4], ['box', 'g', 0.32, 1.24, 0, 0.92, 0.8, 0.96, 0.38], ['ball', 'j', 0, 1.6, -0.05, 0.5, 0.42, 0.46],
    ['ball', 'a', -0.3, 1.1, 0.58, 0.1, 0.1, 0.08], ['ball', 'a', 0.3, 1.32, 0.46, 0.1, 0.1, 0.08], ['ball', 'a', 0.02, 1.62, 0.4, 0.1, 0.1, 0.08],
  ],
  cubes: [
    [0, 0, `
      .....bb.....
      .....bb.....
      .....bb.....
      .....bb.....
      .....bb.....
      .....bb.....
      .....bb.....`],
    [0, 4, `
      ..gggggggg..
      .gggggggggg.
      .GGgggggGGg.
      .GGGgggGGGG.
      ..GGGGGGGG..
      ............
      ............
      ............
      ............
      ............
      ............`],
    [0, 3, `
      ...jjjjjj...
      ..jjjjjjjj..
      ..jjjjjjjj..
      ............
      ............
      ............
      ............
      ............
      ............
      ............
      ............
      ............
      ............
      ............`],
    [4, 4, `
      .......a....
      ...a........
      .........a..
      .....a......
      ............
      ............
      ............
      ............
      ............
      ............
      ............`],
  ],
};

export const jardin: WorldData = {
  id: 'jardin',
  course: { springs: 0.4, traps: ['gates', 'pads'] },
  texts: {
    fr: {
      name: 'Jardin doré',
      record: 'au jardin',
      ahead: {
        meadow: 'Prairie devant : un endroit sûr.',
        path: 'Chemin devant : évite les charrettes.',
        stream: 'Ruisseau devant : saute sur un tronc.',
        special: 'Chemin devant : évite les charrettes.',
      },
      traps: { gates: 'Portillon : attends qu’il s’ouvre.', pads: 'Nénuphars : choisis ta colonne.' },
      chapters: { twist: 'Champignons', veil: 'La nuit tombe' },
      giant: 'Hérisson géant',
      splash: 'Plouf ! Tout va bien, ça flotte.',
      twist: 'Au jardin, le champignon violet te lance par-dessus la rangée suivante.',
    },
    en: {
      name: 'Golden garden',
      record: 'in the garden',
      ahead: {
        meadow: 'Meadow ahead: a safe place.',
        path: 'Path ahead: keep clear of the carts.',
        stream: 'Stream ahead: hop onto a log.',
        special: 'Path ahead: keep clear of the carts.',
      },
      traps: { gates: 'Garden gate: wait until it opens.', pads: 'Lily pads: choose your column.' },
      chapters: { twist: 'Mushrooms', veil: 'Night is falling' },
      giant: 'Giant hedgehog',
      splash: 'Splash! All is well, it floats.',
      twist: 'In the garden, the purple mushroom throws you over the next row.',
    },
  },
  light: {
    sun: [-0.8, 0.75, -0.35], ambient: 0.6, sky: 0xffd9a0, fog: { near: 20, far: 33 }, shadow: 0x4a2c52, shadowStrength: 0.34, glow: 0xffd66b,
  },
  veil: 0x3d2c5e,
  ground: {
    meadow: { base: 0xa9c65c, other: 0x9cbb52, side: 0x86a848, mark: 0x7d9e42, pattern: 'patches' },
    path: { base: 0xe3b577, other: 0xdaa968, side: 0xcb9a5c, mark: 0xc48f52, pattern: 'ruts' },
    stream: { base: 0x4fa9b4, other: 0x489fae, side: 0x3f91a2, mark: 0xb9e6dc, pattern: 'waves' },
  },
  dust: 0xf2dcae,
  bank: 0xa8744c,
  drop: 0xc9f0ea,
  air: { color: 0xfff2b8, count: 16, size: 0.05, fall: -0.12, drift: 0.25 },
  paint: {
    // Wood: b plain, c light, d dark, e cut. Leaves: G dark, g plain, j light, m moss.
    b: 0xa8683c, c: 0xc78a54, d: 0x6e4130, e: 0xe9c08a, G: 0x5d9142, g: 0x78ac49, j: 0x9cc655, m: 0x8db84a,
    // Hay h and i, its ropes r, pumpkins o and q, apples a, stones s and t, white w, roses z.
    h: 0xf5cc55, i: 0xfbdd7c, r: 0xc7704a, o: 0xf08a35, q: 0xdb7228, a: 0xe4504a, s: 0xb3a6a8, t: 0xcfc3bf, w: 0xfff4e0, z: 0xff8fa0,
    // Mushroom: v cap, V its shade, u spots and foot. Butterfly: x wings.
    v: 0x9b6bd6, V: 0x7d50b8, u: 0xffeccf, x: 0xff9f4a, k: 0x2a2233,
  },
  blocks: { 1: bush('z'), 2: stone, 3: stump },
  cart,
  float: log,
  traps: {
    gates: cubed([0.9, 0.2, 0.6], [[0, 0, `
      ..cccc..
      .cbccbc.
      cbbccbbc
      cbbccbac
      cbbccbbc
      cbbccbbc`]]),
    pads: cubed([1, 0.9, 0.1], [
      [0, 2, `
        ggggggggg
        ..GGGGG..`],
      [3, 3, `
        .ggggggg.
        .........`],
      [4, 4, `
        ..ggggg..
        .........`],
      [0, 0, `
        jjjjj....
        .........`],
      [2, 2, `
        .z.......
        .........
        .........`],
    ]),
  },
  wall: fence,
  decor: [
    {
      shade: [0, 0, 0],
      soft: [['tip', 'G', -0.09, 0.09, 0, 0.045, 0.18, -0.35], ['tip', 'g', 0, 0.12, 0.02, 0.05, 0.25], ['tip', 'G', 0.09, 0.09, 0, 0.045, 0.18, 0.35]],
      cubes: [[0, 0, `
        .g.
        GgG`]],
    },
    {
      shade: [0, 0, 0],
      soft: [
        ['box', 'G', 0, 0.08, 0, 0.035, 0.16, 0.035], ['ball', 'w', 0, 0.18, 0, 0.1, 0.035, 0.1], ['ball', 'L', 0, 0.205, 0, 0.045, 0.03, 0.045],
      ],
      cubes: [[0, 0, `
        wLw
        .G.`], [1, 1, `
        .w.
        ...`]],
    },
    {
      shade: [0, 0, 0],
      soft: [
        ['box', 'G', -0.06, 0.07, 0, 0.03, 0.14, 0.03], ['ball', 'z', -0.06, 0.17, 0, 0.06, 0.06, 0.06],
        ['box', 'G', 0.08, 0.05, 0.05, 0.03, 0.1, 0.03], ['ball', 'z', 0.08, 0.12, 0.05, 0.05, 0.05, 0.05],
      ],
      cubes: [[0, 0, `
        z..
        G.z`]],
    },
  ],
  sides: [hedge, fence, bush('w'), hedge],
  behind: [hedge],
  far: [tree, bush('z'), tree],
  spring: {
    shade: [0.8, 0.76, 0.4],
    soft: [
      ['can', 'u', 0, 0.14, 0, 0.15, 0.28],
      ['ball', 'V', 0, 0.28, 0, 0.42, 0.1, 0.42],
      ['ball', 'v', 0, 0.32, 0, 0.42, 0.2, 0.42],
      ['ball', 'u', 0.05, 0.5, 0.06, 0.11, 0.04, 0.11], ['ball', 'u', -0.24, 0.43, 0.14, 0.08, 0.05, 0.08],
      ['ball', 'u', 0.26, 0.42, 0.14, 0.07, 0.05, 0.07], ['ball', 'u', 0.02, 0.4, 0.33, 0.08, 0.06, 0.06], ['ball', 'u', -0.05, 0.46, -0.22, 0.09, 0.05, 0.08],
    ],
    cubes: [
      [0, 0, `
        ..uuu..
        ..uuu..`],
      [1, 1, `
        ..uuu..
        ..uuu..`],
      [0, 3, `
        .vvvvv.
        .......
        .......`],
      [0, 2, `
        vvvvvvv
        .......
        .......`],
      [0, 2, `
        .vvvvv.
        .......
        .......
        .......`],
      [0, 1, `
        ..uu...
        .......
        .......
        .......`],
      [2, 2, `
        .u..u..
        .......
        .......
        .......`],
      [3, 3, `
        ...uu..
        .......
        .......`],
    ],
  },
  // A butterfly.
  flyer: {
    height: 1.7, speed: 0.9, flap: 13, size: 0.9,
    rig: {
      columns: 5,
      body: { soft: [['ball', 'k', 0, 0, 0, 0.17, 0.045, 0.045]], cubes: [[0, 0, `
        .kkk.`]] },
      limb: {
        pivot: [0, 0, 0.03],
        soft: [['ball', 'x', 0.07, 0, 0.16, 0.13, 0.02, 0.15], ['ball', 'h', -0.1, 0, 0.13, 0.1, 0.02, 0.11]],
        cubes: [[1, 2, `
          .hxx.`]],
      },
    },
  },
};
