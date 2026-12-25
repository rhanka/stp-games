/** Noon in the desert: pale dunes, a turquoise canal, blue doors in white walls. The sun burns, the shade moves, mirrors sweep the ground. */
import type { Part } from '../art/model';
import { cubed, lift, long, spread } from './shared';
import { creature } from '../art/giants/midi';
import { obstacles } from '../obstacles/midi';
import type { PlayWorld, Prop } from './world';

/** What crosses the tracks: a dromedary under a carpet, a barrow of melons, a donkey between two baskets. None of them has a driver. Red cloth and dark feet are
 * for them alone: what hits is red, what helps is purple, and what stands still is green, blue or grey. */
const cart = (size: number, kind: 1 | 2 | 3): Prop => {
  const half = size / 2;
  const legs = (color: string, high: number): Part[] => [-1, 1].flatMap((end) => [-1, 1].flatMap((side): Part[] => [
    ['box', color, end * (half - 0.5) - 0.1, high / 2, side * 0.18, 0.13, high, 0.13, 0.03], ['box', 'k', end * (half - 0.5) - 0.1, 0.06, side * 0.18, 0.16, 0.12, 0.16, 0.03],
  ]));
  if (kind === 1) {
    return {
      shade: [size, 0.6, 1],
      soft: [
        ...legs('c', 0.46), ['ball', 'c', -0.12, 0.62, 0, half - 0.3, 0.24, 0.27], ['ball', 'c', -0.12, 0.88, 0, 0.26, 0.24, 0.2], ['box', 'r', -0.12, 0.74, 0, 0.5, 0.3, 0.57, 0.1], ['box', 'y', -0.12, 0.62, 0, 0.52, 0.06, 0.59],
        ['box', 'c', half - 0.36, 0.82, 0, 0.16, 0.5, 0.16, 0.05], ['ball', 'c', half - 0.2, 1.08, 0, 0.2, 0.12, 0.12], ['box', 'k', half - 0.17, 1.13, 0, 0.05, 0.05, 0.25],
      ],
      cubes: [
        long(0, 1, size, `
          .........ccc
          ...yy....ckc
          ..rrrr...cc.
          .crrrrc..cc.
          ccyyyyccccc.
          ccrrrrcccc..
          .cc....cc...
          .c......c...
          .k......k...
          .k......k...`, 4, 5),
        long(2, 2, size, lift('...yyyy.....\n...rrrr.....', 4), 4, 5),
      ],
    };
  }
  if (kind === 2) {
    return {
      shade: [size, 0.76, 0.8],
      soft: [
        ['box', 'r', 0, 0.36, 0, size - 0.1, 0.24, 0.72, 0.05], ['box', 'w', 0, 0.42, 0, size - 0.08, 0.06, 0.74],
        ...[-1, 1].flatMap((end) => [-1, 1].map((side): Part => ['can', 'k', end * (half - 0.36), 0.17, side * 0.33, 0.17, 0.1, 'z'])),
        ...spread(Math.round(size / 0.46), size - 0.52, (x, i): Part[] => [['ball', i % 2 ? 'g' : 'j', x, 0.6, i % 2 ? 0.1 : -0.1, 0.23, 0.21, 0.22]]),
      ],
      cubes: [
        long(0, 2, size, `
          .ggjjggjjgg.
          .ggjjggjjgg.
          rrrrrrrrrrrr
          wwwwwwwwwwww
          rrrrrrrrrrrr
          ............`),
        long(2, 3, size, `
          .kk......kk.
          .kk......kk.`),
      ],
    };
  }
  return {
    shade: [size, 0.76, 0.8],
    soft: [
      ...legs('s', 0.36), ['ball', 'S', -0.1, 0.5, 0, half - 0.26, 0.2, 0.22], ['ball', 'S', half - 0.24, 0.74, 0, 0.22, 0.13, 0.13], ['box', 'S', half - 0.4, 0.62, 0, 0.18, 0.26, 0.18, 0.05],
      ...[-1, 1].flatMap((side): Part[] => [['box', 'S', half - 0.36, 0.95, side * 0.08, 0.07, 0.24, 0.05, 0.02], ['box', 'r', -0.1, 0.5, side * 0.3, 0.56, 0.32, 0.18, 0.05], ['ball', 'o', -0.24, 0.7, side * 0.3, 0.1, 0.1, 0.09], ['ball', 'o', 0.02, 0.7, side * 0.3, 0.1, 0.1, 0.09]]),
    ],
    cubes: [
      long(0, 1, size, `
        ........S...
        ........S...
        ........SSkS
        SSSSSSSSSSSS
        kSSSSSSSSS..
        .SSSSSSSSS..
        .S......S...
        .k......k...
        .k......k...`),
      long(2, 3, size, lift('...o.oo.o...\n...rrrrrr...\n...rwrrwr...\n...rrrrrr...', 2)),
    ],
  };
};

/** A carpet that flies high over the row: its shadow on the ground is the only cool place. Its own shade is drawn by the view. */
const carpet: Prop = {
  shade: [3, 0.9, 0],
  soft: [['box', 'v', 0, 0.05, 0, 2.2, 0.08, 0.4, 0.03], ['box', 'y', 0, 0.06, 0, 1.8, 0.09, 0.2], ...[-1, 1].map((side): Part => ['box', 'w', side * 1.18, 0.05, 0, 0.14, 0.05, 0.36])],
  cubes: [
    [0, 1, 'wvvvvvvvvvvvvvvvvvvw'],
    [0, 0, 'wvyyvvyyvvyyvvyyvvvw'],
  ],
};

/** A low wall across a burning row: under the carpets. */
const fence: Prop = {
  shade: [1, 0.5, 0.5],
  soft: [['box', 'w', 0, 0.24, 0, 1, 0.48, 0.44, 0.05], ['box', 'u', 0, 0.5, 0, 1, 0.08, 0.5, 0.03]],
  cubes: [[0, 1, `
    uuuuuuuu
    wwwwwwww
    wwwxwwww
    wwwwwwxw`]],
};

/** A ball of dry twigs, light: the wind makes it bounce. */
const weed: Prop = cubed([0.7, 0.7, 0.5], [
  [0, 1, `
    ..fbf..
    .f.e.b.
    fe.f.ef
    b.fbf.f
    fe.f.eb
    .b.e.f.
    ..fbf..`],
  [2, 2, `
    .......
    ..fbf..
    .fe.fb.
    .b.f.f.
    .fe.eb.
    ..fbf..
    .......`],
  [3, 3, `
    .......
    .......
    ..fe...
    ..bfb..
    ...ef..
    .......
    .......`],
], 0.02);

/** A round mirror on a mast, which turns to follow the sun. */
const mirror: Prop = {
  shade: [0.9, 0.3, 1],
  soft: [['box', 'b', 0, 0.4, 0, 0.1, 0.8, 0.1], ['can', 'y', 0, 0.86, 0, 0.42, 0.08, 'z'], ['can', 'w', 0, 0.86, 0.04, 0.34, 0.05, 'z']],
  cubes: [[0, 0, `
    ..yyy..
    .ywwwy.
    ywwwwwy
    ywwwwwy
    ywwwwwy
    .ywwwy.
    ..yyy..
    ...b...
    ...b...`]],
};

/** Bundles of reeds tied together. */
const raft = (size: number): Prop => ({
  shade: [size - 0.1, 0.84, 0.12],
  soft: [
    ...[-0.3, -0.1, 0.1, 0.3].map((z, i): Part => ['can', i % 2 ? 'e' : 'f', 0, 0.1, z, 0.14, size - 0.16 - (i % 3 === 0 ? 0.16 : 0), 'x']),
    ...spread(Math.round(size), size - 0.9, (x): Part[] => [['box', 'v', x, 0.12, 0, 0.1, 0.27, 0.84, 0.03]]),
  ],
  cubes: [
    long(0, 2, size, `
      eevfeevfeeve
      ffvffffvffvf`),
    long(3, 3, size, `
      .evfeevfeev.
      ............`),
  ],
});

/** A round cactus in flower. */
const cactus: Prop = {
  shade: [0.74, 0.7, 0.7],
  soft: [
    ['ball', 'g', 0, 0.36, 0, 0.34, 0.36, 0.34],
    ['box', 'G', 0, 0.36, 0, 0.7, 0.5, 0.05, 0.02], ['box', 'G', 0, 0.36, 0, 0.05, 0.5, 0.7, 0.02],
    ['ball', 'p', 0.03, 0.72, 0.02, 0.15, 0.08, 0.15], ['ball', 'y', 0.03, 0.78, 0.02, 0.06, 0.05, 0.06], ['ball', 'p', 0.26, 0.58, 0.16, 0.08, 0.06, 0.08],
  ],
  cubes: [
    [0, 2, `
      .gGgGg.
      gGgGgGg
      gGgGgGg
      gGgGgGg
      .gGgGg.`],
    [0, 1, lift('..ppp..\n..gGg..', 5)],
    [0, 0, lift('...y...', 7)],
  ],
};

/** Water jars, blue on white. */
const jars: Prop = {
  shade: [0.8, 0.7, 0.6],
  soft: [
    ['ball', 'w', -0.16, 0.28, -0.04, 0.26, 0.28, 0.26], ['can', 'u', -0.16, 0.3, -0.04, 0.264, 0.08], ['can', 'w', -0.16, 0.58, -0.04, 0.12, 0.12], ['can', 'u', -0.16, 0.65, -0.04, 0.15, 0.05],
    ['ball', 'o', 0.24, 0.2, 0.12, 0.2, 0.2, 0.2], ['can', 'o', 0.24, 0.4, 0.12, 0.09, 0.08], ['can', 'y', 0.24, 0.45, 0.12, 0.12, 0.04],
  ],
  cubes: [
    [0, 2, `
      wwww...
      uuuuooo
      wwwwooo
      .ww.ooo`],
    [0, 1, `
      .uuu...
      .ww....
      wwwwyy.
      .......
      .......
      .......
      .......`],
  ],
};

/** A small tower of flat stones that shows the way. */
const cairn: Prop = {
  shade: [0.78, 0.74, 0.6],
  soft: [
    ['box', 'm', 0, 0.12, 0, 0.74, 0.24, 0.7, 0.09], ['box', 'n', 0.03, 0.31, 0.02, 0.58, 0.18, 0.54, 0.07], ['box', 'm', -0.03, 0.47, 0, 0.44, 0.17, 0.42, 0.07], ['box', 'n', 0.01, 0.62, 0.01, 0.3, 0.15, 0.3, 0.06],
    ['box', 'u', 0.01, 0.72, 0.01, 0.18, 0.09, 0.18, 0.04],
  ],
  cubes: [
    [0, 2, `
      .nnnnn.
      mmmmmmm
      mmmmmmm`],
    [0, 1, `
      ..uu...
      ..nnn..
      .mmmm..
      .......
      .......
      .......`],
    [3, 3, '.mmmmm.'],
  ],
};

/** A white wall with a blue door or a window. */
const wall = (door: boolean): Prop => ({
  shade: [1, 0.86, 0.9],
  soft: [
    ['box', 'w', 0, 0.44, 0, 1, 0.88, 0.8, 0.06], ['box', 'x', 0, 0.06, 0, 1.01, 0.12, 0.82],
    ...(door ? ([['box', 'u', 0, 0.36, 0.4, 0.36, 0.6, 0.06, 0.03], ['box', 'y', 0.1, 0.36, 0.44, 0.05, 0.05, 0.04]] satisfies Part[]) : ([['box', 'u', 0, 0.5, 0.4, 0.3, 0.3, 0.06], ['box', 'p', 0, 0.32, 0.45, 0.4, 0.12, 0.12, 0.05]] satisfies Part[])),
    ...[-0.36, 0, 0.36].map((x): Part => ['box', 'w', x, 0.94, 0, 0.22, 0.14, 0.7, 0.03]),
  ],
  cubes: [
    [0, 3, `
      ww.ww.ww
      wwwwwwww
      wwwwwwww
      ${door ? 'wwwuuwww' : 'wwuuuuww'}
      ${door ? 'wwuuuuww' : 'wwuuuuww'}
      ${door ? 'wwuuuuww' : 'wwppppww'}
      ${door ? 'wwuuuuww' : 'wwwwwwww'}
      xxxxxxxx`],
  ],
});

/** A flat roof seen from above, for the rows behind the start: many of them, so few shapes. */
const terrace = (wall: 'w' | 'x', height: number, top: readonly Part[], pixels: string): Prop => {
  const rows = Math.round(height * 8);
  return {
    shade: [1, 0.86, height],
    soft: [['box', wall, 0, height / 2, 0, 0.98, height, 0.94, 0.05], ['box', 't', 0, height, 0, 0.82, 0.02, 0.78], ...top.map(([shape, color, x, y, z, ...rest]) => [shape, color, x, y + height, z, ...rest] as unknown as Part)],
    cubes: [
      [0, 3, Array.from({ length: rows }, () => wall.repeat(8)).join('\n')],
      [0, 2, lift(pixels, rows)],
    ],
  };
};
// Bare roofs in between, so that the eye stays on the hero.
const terraces: readonly Prop[] = [
  terrace('w', 0.62, [['box', 'u', 0, 0.03, 0, 0.54, 0.05, 0.56], ['box', 'y', 0, 0.035, 0, 0.54, 0.05, 0.14]], '.uuyyuu.'),
  terrace('x', 0.5, [], '.tttttt.'),
  terrace('w', 0.8, [['ball', 'u', 0, 0, 0, 0.3, 0.28, 0.3]], '..uuuu..\n..uuuu..'),
  terrace('x', 0.62, [], '.tttttt.'),
  terrace('w', 0.56, [['box', 'o', 0.24, 0.08, 0.14, 0.18, 0.16, 0.18], ['box', 'g', 0.24, 0.22, 0.14, 0.24, 0.14, 0.24]], '.....gg.\n.tttttt.'),
  terrace('w', 0.7, [], '.tttttt.'),
  terrace('x', 0.5, [['box', 'v', 0, 0.03, 0, 0.5, 0.05, 0.34]], '..vvvv..'),
];

const tent: Prop = {
  shade: [1, 0.9, 0.8],
  soft: [
    ['tip', 'u', 0, 0.62, 0, 0.56, 0.56], ['can', 'w', 0, 0.2, 0, 0.46, 0.4], ['can', 'u', 0, 0.37, 0, 0.5, 0.1], ['box', 'd', 0, 0.18, 0.44, 0.24, 0.34, 0.08, 0.03], ['ball', 'y', 0, 0.92, 0, 0.06, 0.07, 0.06],
  ],
  cubes: [
    [0, 3, `
      uuuuuuuu
      wuwwwwuw
      wuwddwuw
      wuwddwuw`],
    [0, 2, lift('.uwuuwu.', 4)],
    [0, 1, lift('...yy...\n..uuuu..', 5)],
  ],
};

/** A palm with a curved trunk. */
const palm: Prop = {
  shade: [1, 0.96, 1.5],
  soft: [
    ['box', 'b', -0.1, 0.24, 0, 0.17, 0.5, 0.17, 0.05], ['box', 'c', -0.05, 0.66, 0, 0.15, 0.44, 0.15, 0.04], ['box', 'b', 0.02, 1.04, 0, 0.13, 0.4, 0.13, 0.04],
    ...[0, 1, 2, 3, 4, 5].map((i): Part => ['tip', i % 2 ? 'g' : 'G', 0.05 + Math.cos(i * 1.047) * 0.3, 1.2, Math.sin(i * 1.047) * 0.3, 0.13, 0.66, 1.85, -i * 1.047]),
    ['ball', 'o', 0.12, 1.12, 0.1, 0.07, 0.08, 0.07], ['ball', 'o', -0.02, 1.12, 0.12, 0.07, 0.08, 0.07],
  ],
  cubes: [
    [0, 0, `
      .gggggg.
      ggG.bGgg
      g...b..g
      ....c...
      ....c...
      ...bb...
      ...b....
      ...cc...
      ...bb...
      ..bbb...`],
    [1, 2, lift('..gGGg..\n.g.oo.g.', 8)],
    [3, 4, lift('...gG...\n...G.g..', 7)],
  ],
};

/** A house with a dome. */
const dome: Prop = {
  shade: [1.9, 1.3, 1.9],
  soft: [
    ['box', 'w', 0, 0.55, 0, 1.8, 1.1, 1.1, 0.08], ['ball', 'u', 0, 1.12, 0, 0.62, 0.56, 0.52], ['ball', 'y', 0, 1.7, 0, 0.08, 0.1, 0.08], ['box', 'x', 0, 0.08, 0, 1.82, 0.16, 1.12],
    ['box', 'u', 0, 0.4, 0.55, 0.42, 0.76, 0.06, 0.03], ['box', 'u', -0.6, 0.66, 0.55, 0.26, 0.3, 0.06], ['box', 'u', 0.6, 0.66, 0.55, 0.26, 0.3, 0.06],
  ],
  cubes: [
    [0, 4, `
      wwwwwwwwwwwwwww
      wwwwwwwwwwwwwww
      wwwwwwwwwwwwwww
      wuuwwwuuuwwwuuw
      wuuwwuuuuuwwuuw
      wwwwwuuuuuwwwww
      wwwwwuuuuuwwwww
      xxxxxuuuuuxxxxx`],
    [0, 3, lift(`
      .....uuuuu.....
      ....uuuuuuu....
      ....uuuuuuu....`, 8)],
    [0, 1, lift(`
      .......y.......
      ......uuu......`, 11)],
  ],
};

export const midi: PlayWorld = {
  id: 'midi',
  course: { traps: ['shades', 'tumbles', 'mirrors', 'mimes'] },
  texts: {
    fr: {
      ahead: {
        meadow: 'Dune devant : un endroit sûr.',
        path: 'Piste devant : évite la caravane.',
        stream: 'Canal devant : saute sur un radeau.',
        special: 'Piste devant : évite la caravane.',
      },
      traps: { shades: 'Soleil devant : reste à l’ombre.', tumbles: 'Vent devant : la boule rebondit.', mirrors: 'Miroir devant : suis le rayon.', mimes: 'Scarabée : il fait ton pas à l’envers.' },
      chapters: { twist: 'Midi pile', veil: 'Vent de sable' },
      giant: 'Tatou géant',
      splash: 'Plouf ! Ah, un peu de fraîcheur.',
    },
    en: {
      ahead: {
        meadow: 'Dune ahead: a safe place.',
        path: 'Track ahead: let the caravan pass.',
        stream: 'Canal ahead: hop onto a raft.',
        special: 'Track ahead: let the caravan pass.',
      },
      traps: { shades: 'Sun ahead: stay in the shade.', tumbles: 'Wind ahead: the ball bounces.', mirrors: 'Mirror ahead: follow the beam.', mimes: 'Beetle: it takes your step in reverse.' },
      chapters: { twist: 'High noon', veil: 'Blowing sand' },
      giant: 'Giant armadillo',
      splash: 'Splash! Ah, how fresh.',
    },
  },
  light: {
    sun: [-0.3, 1, -0.12], ambient: 0.66, sky: 0x9fe0ea, fog: { near: 21, far: 36 }, shadow: 0x4b3a78, shadowStrength: 0.34, glow: 0xffe27a,
    beam: { rim: 0x5a2405, body: 0xffd868 },
  },
  veil: 0xf0d49a,
  ground: {
    meadow: { base: 0xf8e6b8, other: 0xf2dba4, side: 0xe6c98c, mark: 0xd9b878, pattern: 'patches' },
    path: { base: 0xb08a96, other: 0xa58090, side: 0xa58090, mark: 0x8e6a7c, pattern: 'ruts' },
    stream: { base: 0x22b2ae, other: 0x34c0b8, side: 0x1c9f9e, mark: 0xc4f4e6, pattern: 'waves' },
  },
  dust: 0xfff0c8,
  bank: 0xd29a5c,
  drop: 0xd0fbf0,
  air: { color: 0xfff2c4, count: 16, size: 0.04, fall: 0.02, drift: 0.9 },
  paint: {
    // Wood b, c, d; reeds e, f; walls w, their foot x; blue u; cloth r, v, y, o; metal S, wheels and feet k; sand s, t; stones m, n; cactus g, G, j; flowers p.
    b: 0x9a6346, c: 0xd29a64, d: 0x5e3b44, e: 0xe9cc7c, f: 0xd3b05e, w: 0xfffaf0, x: 0xe7c9a6, u: 0x2f6fd0, r: 0xe5303c, v: 0xb0489a, y: 0xffc93c, o: 0xf08a4a,
    S: 0x5d6a8c, k: 0x33344f, s: 0xd8a67c, t: 0xecc49a, m: 0x8d93ab, n: 0xb4b9cc, g: 0x4fae74, G: 0x37925f, j: 0x8fcf6c, p: 0xff6fa3,
  },
  blocks: { 1: cactus, 2: jars, 3: cairn },
  cart,
  float: raft,
  gait: 0.06,
  obstacles,
  creature,
  traps: { shades: carpet, tumbles: weed, mirrors: mirror },
  wall: fence,
  decor: [
    { shade: [0, 0, 0], soft: [['ball', 't', 0, 0.03, 0, 0.12, 0.06, 0.1], ['ball', 's', 0.14, 0.02, 0.08, 0.07, 0.05, 0.06]], cubes: [[0, 1, 'tts']] },
    { shade: [0, 0, 0], soft: [['tip', 'j', -0.06, 0.09, 0, 0.05, 0.18, -0.4], ['tip', 'g', 0.04, 0.1, 0.02, 0.05, 0.2, 0.2], ['ball', 'p', 0.06, 0.2, 0.03, 0.05, 0.04, 0.05]], cubes: [[0, 0, `
      .p.
      jgj`]] },
    // Ripples of the sand.
    { shade: [0, 0, 0], soft: [['box', 'x', 0, 0.01, 0.06, 0.5, 0.02, 0.05], ['box', 'x', 0.08, 0.01, -0.1, 0.4, 0.02, 0.05]], cubes: [[1, 1, 'xxxx']] },
  ],
  sides: [wall(true), palm, wall(false), tent, wall(false)],
  behind: terraces,
  far: [dome, palm, dome],
  // A buffer on a spring.
  spring: {
    shade: [0.8, 0.8, 0.4],
    soft: [
      ['box', 'b', 0, 0.05, 0, 0.8, 0.1, 0.8, 0.02], ['can', 'S', 0, 0.14, 0, 0.26, 0.05], ['can', 'S', 0, 0.22, 0, 0.26, 0.05], ['can', 'S', 0, 0.18, 0, 0.17, 0.2],
      ['can', 'v', 0, 0.34, 0, 0.38, 0.12], ['can', 'w', 0, 0.405, 0, 0.26, 0.02], ['can', 'v', 0, 0.42, 0, 0.13, 0.02],
    ],
    cubes: [
      [0, 3, 'bbbbbbb'],
      [0, 1, '..SSS..\n.......'],
      [0, 3, lift('.vvvvv.', 2)],
      [0, 1, lift('..wvw..', 3)],
    ],
  },
  // A hoopoe with its crest.
  flyer: {
    height: 1.8, speed: 1.2, flap: 6, size: 0.95,
    rig: {
      columns: 6,
      body: {
        soft: [['ball', 'o', 0, 0, 0, 0.22, 0.09, 0.09], ['ball', 'o', 0.22, 0.06, 0, 0.09, 0.08, 0.08], ['tip', 'k', 0.38, 0.05, 0, 0.025, 0.18, -1.57], ['tip', 'y', 0.16, 0.18, 0, 0.05, 0.18, 0.6], ['box', 'k', -0.27, 0, 0, 0.18, 0.03, 0.12]],
        cubes: [[0, 0, `
          ...y..
          .oooSk
          k.oo..`]],
      },
      limb: {
        pivot: [0, 0.03, 0.07],
        soft: [['box', 'k', 0.02, 0.03, 0.18, 0.2, 0.03, 0.2], ['box', 'w', 0.02, 0.03, 0.31, 0.2, 0.03, 0.08], ['box', 'k', 0.01, 0.03, 0.41, 0.17, 0.03, 0.12]],
        cubes: [[1, 1, '..kk..'], [2, 2, '..ww..'], [3, 3, '..kk..']],
      },
    },
  },
};
