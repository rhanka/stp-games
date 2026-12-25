/** Evening on the roofs of a town that does not exist: warm tiles, blue zinc, the street far below. The signs light on the beat of the music. */
import type { Part } from '../art/model';
import { cubed, lift, long, spread, wheels } from './shared';
import { creature } from '../art/giants/toits';
import { obstacles } from '../obstacles/toits';
import type { PlayWorld, Prop } from './world';

/** What crosses the zinc: a long cat in a scarf, a trolley of flower pots, and a chimney brush that rolls home on its own. No sign carries a letter. */
const cart = (size: number, kind: 1 | 2 | 3): Prop => {
  const half = size / 2;
  if (kind === 1) {
    return {
      shade: [size, 0.6, 0.8],
      soft: [
        ...[-1, 1].flatMap((end) => [-1, 1].map((side): Part => ['box', 'o', end * (half - 0.42) - 0.06, 0.13, side * 0.16, 0.14, 0.28, 0.14, 0.04])),
        ['ball', 'o', -0.1, 0.4, 0, half - 0.2, 0.2, 0.24], ...spread(Math.round(size / 0.4), size - 1, (x): Part[] => [['box', 'O', x - 0.1, 0.5, 0, 0.1, 0.19, 0.42, 0.05]]),
        ['tip', 'o', -half + 0.12, 0.6, 0, 0.1, 0.62, 0.3], ['ball', 'o', half - 0.28, 0.58, 0, 0.24, 0.21, 0.24], ['ball', 'w', half - 0.12, 0.52, 0, 0.12, 0.09, 0.15],
        ...[-1, 1].flatMap((side): Part[] => [['tip', 'O', half - 0.3, 0.83, side * 0.13, 0.09, 0.2], ['ball', 'k', half - 0.09, 0.63, side * 0.1, 0.04, 0.05, 0.04]]),
        ['can', 't', half - 0.46, 0.44, 0, 0.21, 0.12, 'x'],
      ],
      cubes: [
        long(0, 1, size, `
          .........O.O
          o........ooo
          o........oko
          ooOoOoOotoow
          .oOoOoOotoo.
          .ooooooooo..
          .oo.....oo..
          .oo.....oo..`),
        long(2, 2, size, lift('.oOoOoOotoo.\n.ooooooooo..', 2)),
      ],
    };
  }
  if (kind === 2) {
    return {
      shade: [size, 0.76, 0.8],
      soft: [
        ['box', 'c', 0, 0.28, 0, size, 0.12, 0.64, 0.04], ...wheels(size, 'k', 'c', 0.16),
        ...spread(Math.round(size / 0.5), size - 0.52, (x, i): Part[] => [
          ['can', 'r', x, 0.46, 0, 0.19, 0.26], ['can', 'R', x, 0.58, 0, 0.22, 0.07], ['ball', 'g', x, 0.72, 0, 0.21, 0.15, 0.23],
          ['ball', i % 2 ? 'p' : 'w', x + 0.06, 0.84, 0.08, 0.09, 0.07, 0.09], ['ball', i % 2 ? 'p' : 'w', x - 0.08, 0.82, -0.06, 0.08, 0.07, 0.08],
        ]),
      ],
      cubes: [
        long(0, 2, size, `
          .rr.rrr.rrr.
          .rr.rrr.rrr.
          cccccccccccc
          ............
          ............`),
        long(0, 2, size, lift('.gg.ggg.ggg.', 5)),
        long(0, 1, size, lift('.pg.gwg.gpg.', 6)),
        long(3, 3, size, `
          .kk......kk.
          .kk......kk.`),
      ],
    };
  }
  // Bristles from one end to the other, a cap on each.
  return {
    shade: [size, 0.7, 0.7],
    soft: [
      ['can', 'k', 0, 0.36, 0, 0.2, size - 0.2, 'x'], ...spread(Math.round(size / 0.3), size - 0.42, (x, i): Part[] => [['can', i % 2 ? 'v' : 'V', x, 0.36, 0, 0.34, 0.15, 'x']]),
      ...[-1, 1].flatMap((end): Part[] => [['can', 'y', end * (half - 0.09), 0.36, 0, 0.16, 0.16, 'x']]),
    ],
    cubes: [
      long(0, 1, size, `
        ..vVvVvVvV..
        ..vVvVvVvV..
        .yvVvVvVvVy.
        .yvVvVvVvVy.
        ..vVvVvVvV..
        ..vVvVvVvV..`),
      long(2, 2, size, lift('..vVvVvVvV..\n..vVvVvVvV..\n..vVvVvVvV..\n..vVvVvVvV..', 1)),
    ],
  };
};

/** A window cleaner's cradle, which goes along the street between two roofs. */
const cradle = (size: number): Prop => ({
  shade: [size - 0.1, 0.84, 0.14],
  soft: [
    ['box', 'c', 0, 0.1, 0, size - 0.1, 0.24, 0.84, 0.05], ...spread(Math.round(size / 0.5), size - 0.6, (x): Part[] => [['box', 'C', x, 0.222, 0, 0.05, 0.02, 0.8]]),
    ...[-1, 1].flatMap((end): Part[] => [['box', 't', end * (size / 2 - 0.1), 0.16, 0, 0.14, 0.28, 0.88, 0.04], ['ball', 'l', end * (size / 2 - 0.1), 0.36, -0.3, 0.09, 0.09, 0.09]]),
  ],
  cubes: [
    long(0, 3, size, `
      tccCccccCcct
      tccCccccCcct`),
    long(2, 2, size, lift('l..........l', 2)),
  ],
});

/** Bricks, a rim, and two pots. */
const chimney: Prop = {
  shade: [0.78, 0.66, 0.9],
  soft: [
    ['box', 'r', 0, 0.3, 0, 0.72, 0.6, 0.6, 0.04], ['box', 'w', 0, 0.62, 0, 0.8, 0.1, 0.68, 0.03], ['box', 'R', -0.14, 0.18, 0.3, 0.24, 0.1, 0.02], ['box', 'R', 0.16, 0.34, 0.3, 0.24, 0.1, 0.02], ['box', 'R', -0.12, 0.48, 0.3, 0.2, 0.08, 0.02],
    ['can', 'O', -0.18, 0.76, 0, 0.13, 0.24], ['can', 'O', 0.18, 0.72, 0, 0.13, 0.16], ['can', 'k', -0.18, 0.88, 0, 0.09, 0.02], ['can', 'k', 0.18, 0.81, 0, 0.09, 0.02],
  ],
  cubes: [
    [0, 2, `
      wwwwwww
      rRrrrRr
      rrrRrrr
      rRrrrRr
      rrrRrrr`],
    [0, 1, lift('.OO.OO.\n.OO.OO.', 5)],
  ],
};

/** Flowers in a long box. */
const flowers: Prop = {
  shade: [0.86, 0.6, 0.6],
  soft: [
    ['box', 't', 0, 0.17, 0, 0.84, 0.34, 0.5, 0.05], ['box', 'T', 0, 0.32, 0, 0.88, 0.06, 0.54, 0.02],
    ...spread(4, 0.6, (x, i): Part[] => [['ball', 'g', x, 0.44, i % 2 ? 0.08 : -0.08, 0.15, 0.13, 0.18], ['ball', i % 2 ? 'p' : 'y', x, 0.56, i % 2 ? 0.1 : -0.06, 0.09, 0.08, 0.09]]),
  ],
  cubes: [[0, 2, `
    .g.g.g.
    ggggggg
    TTTTTTT
    ttttttt
    ttttttt`], [0, 1, lift('.p.y.p.', 5)]],
};

/** A water tank on short feet, with a pointed lid. */
const tank: Prop = {
  shade: [0.78, 0.78, 0.9],
  soft: [
    ...[-1, 1].flatMap((side) => [-1, 1].map((end): Part => ['box', 'k', side * 0.22, 0.09, end * 0.22, 0.08, 0.18, 0.08])),
    ['can', 'c', 0, 0.42, 0, 0.36, 0.5], ['can', 'C', 0, 0.3, 0, 0.37, 0.05], ['can', 'C', 0, 0.54, 0, 0.37, 0.05], ['tip', 'v', 0, 0.8, 0, 0.42, 0.28],
  ],
  cubes: [
    [0, 2, `
      vvvvvvv
      .ccccc.
      .CCCCC.
      .ccccc.
      .CCCCC.
      .k...k.`],
    [3, 3, lift('.vvvvv.\n..ccc..\n..CCC..\n..ccc..\n..CCC..', 1)],
    [0, 1, lift('..vvv..', 6)],
  ],
};

/** A low wall of bricks with a coping: one goes by its passages. */
const parapet: Prop = {
  shade: [1, 0.5, 0.6],
  soft: [['box', 'r', 0, 0.26, 0, 1, 0.52, 0.42], ['box', 'w', 0, 0.55, 0, 1, 0.09, 0.52, 0.03], ['box', 'R', -0.24, 0.16, 0.21, 0.28, 0.1, 0.02], ['box', 'R', 0.2, 0.36, 0.21, 0.28, 0.1, 0.02]],
  cubes: [[0, 1, `
    wwwwwwww
    rrRRrrrr
    rrrrrrRR
    rRRrrrrr`]],
};

/** The frame of a sign: what lights in it is drawn by the views. */
const sign: Prop = {
  shade: [2, 0.8, 0],
  soft: [['box', 'k', 0, -0.05, 0, 1.94, 0.12, 0.86, 0.05], ...[-1, 1].flatMap((end) => [-1, 1].map((side): Part => ['ball', 't', end * 0.86, 0.03, side * 0.34, 0.07, 0.07, 0.07]))],
  cubes: [[0, 3, 'kkkkkkkkkkkkkkkk'], [3, 3, 't..............t']],
};

/** A sheet between two pegs, three columns wide. */
const sheet: Prop = {
  shade: [3, 0.4, 0],
  soft: [
    ['box', 'w', 0, 0.42, 0, 2.86, 0.8, 0.12, 0.05], ['box', 't', 0, 0.2, 0, 2.87, 0.12, 0.13, 0.05], ['box', 't', 0, 0.62, 0, 2.87, 0.06, 0.13], ...[-1.2, 0, 1.2].map((x): Part => ['box', 'c', x, 0.86, 0, 0.07, 0.16, 0.16]),
  ],
  cubes: [[0, 0, `
    ..c........c........c..
    wwwwwwwwwwwwwwwwwwwwwww
    ttttttttttttttttttttttt
    wwwwwwwwwwwwwwwwwwwwwww
    wwwwwwwwwwwwwwwwwwwwwww
    ttttttttttttttttttttttt
    wwwwwwwwwwwwwwwwwwwwwww`]],
};

/** A garret window under its own small roof; its lamp is on. */
const garret = (color: 'r' | 'z'): Prop => ({
  shade: [1, 0.9, 1],
  soft: [
    ['box', 'e', 0, 0.42, 0, 0.8, 0.84, 0.7, 0.03], ['box', 'k', 0, 0.46, 0.35, 0.46, 0.5, 0.04], ['box', 'l', 0, 0.46, 0.375, 0.38, 0.42, 0.03], ['box', 'k', 0, 0.46, 0.395, 0.04, 0.42, 0.02], ['box', 'k', 0, 0.46, 0.395, 0.38, 0.04, 0.02],
    ['box', color, 0, 0.9, 0, 1, 0.16, 0.92, 0.05], ['box', color, 0, 1.03, 0, 0.66, 0.14, 0.7, 0.05],
  ],
  cubes: [
    [0, 3, `
      ..${color.repeat(4)}..
      ${color.repeat(8)}
      eeeeeeee
      eeklklee
      eekkkkee
      eeklklee
      eeeeeeee`],
  ],
});

/** Tiles or zinc in rows, for the many roofs behind the start: few shapes. */
const roof = (color: 'r' | 'z', line: 'R' | 'Z', top: readonly Part[] = [], pixels = `.${line.repeat(6)}.`): Prop => ({
  shade: [1, 0.86, 0.6],
  soft: [['box', color, 0, 0.25, 0, 0.98, 0.5, 0.94, 0.05], ['box', line, 0, 0.51, -0.2, 0.96, 0.03, 0.06], ['box', line, 0, 0.51, 0.16, 0.96, 0.03, 0.06], ...top],
  cubes: [[0, 3, `${color.repeat(8)}\n${line.repeat(8)}\n${color.repeat(8)}\n${color.repeat(8)}`], [0, 1, lift(pixels, 4)]],
});

/** A tall house, its gable to the street. */
const house = (color: 'e' | 'v', lamp: string): Prop => ({
  shade: [1.9, 1.2, 2],
  soft: [
    ['box', color, 0, 0.6, 0, 1.7, 1.2, 1, 0.04], ['box', 'r', 0, 1.3, 0, 1.84, 0.22, 1.16, 0.05], ['box', 'r', 0, 1.5, 0, 1.3, 0.22, 0.86, 0.05], ['box', 'R', 0.46, 1.68, 0, 0.26, 0.42, 0.26],
    ...[-0.5, 0, 0.5].flatMap((x, i): Part[] => [['box', i === 1 ? 'k' : 'l', x, 0.84, 0.5, 0.28, 0.34, 0.04, 0.02], ['box', lamp, x, 0.32, 0.5, 0.28, 0.34, 0.04, 0.02]]),
  ],
  cubes: [
    [0, 4, `
      ..rrrrrrrrrrr..
      rrrrrrrrrrrrrrr
      ${color.repeat(15)}
      ${color}${color}ll${color}${color}${color}kk${color}${color}${color}ll${color}
      ${color}${color}ll${color}${color}${color}kk${color}${color}${color}ll${color}
      ${color.repeat(15)}
      ${color}${color}${lamp}${lamp}${color}${color}${color}${lamp}${lamp}${color}${color}${color}${lamp}${lamp}${color}
      ${color}${color}${lamp}${lamp}${color}${color}${color}${lamp}${lamp}${color}${color}${color}${lamp}${lamp}${color}
      ${color.repeat(15)}`],
    [0, 1, lift('..........RR...\n..........RR...', 9)],
  ],
});

/** A fan of thin bars that hums on its mast: it is nobody's aerial. */
const mast: Prop = cubed([0.9, 0.5, 1.4], [[0, 0, `
  s.s.s.s
  sssssss
  ...s...
  .s.s.s.
  .sssss.
  ...s...
  ...s...
  ...s...
  ..kkk..`]]);

export const toits: PlayWorld = {
  id: 'toits',
  tempo: 150,
  // One beat is then 0.4 s, and 64 of them bring all the traffic back.
  course: { steady: 15 / 16, traps: ['gutters', 'signs', 'sheets'] },
  texts: {
    fr: {
      ahead: {
        meadow: 'Toit devant : un endroit sûr.',
        path: 'Terrasse devant : évite les chats.',
        stream: 'Rue devant : saute sur une nacelle.',
        special: 'Terrasse devant : évite les chats.',
      },
      traps: { gutters: 'Gouttière : sors avant le bout rouge.', signs: 'Enseignes : saute sur la plus claire.', sheets: 'Linge devant : passe hors de l’ombre.' },
      chapters: { twist: 'Glissades', veil: 'Brume du soir' },
      giant: 'Pigeon géant',
      splash: 'Hop ! Un store rayé t’a rattrapé.',
    },
    en: {
      ahead: {
        meadow: 'Roof ahead: a safe place.',
        path: 'Terrace ahead: mind the cats.',
        stream: 'Street ahead: hop onto a cradle.',
        special: 'Terrace ahead: mind the cats.',
      },
      traps: { gutters: 'Gutter: leave before the red end.', signs: 'Signs: hop onto the brightest one.', sheets: 'Washing ahead: keep off its shadow.' },
      chapters: { twist: 'Slides', veil: 'Evening mist' },
      giant: 'Giant pigeon',
      splash: 'Oops! A striped awning caught you.',
    },
  },
  light: { sun: [-0.6, 0.85, -0.3], ambient: 0.68, sky: 0xe58a86, fog: { near: 21, far: 35 }, shadow: 0x1d1740, shadowStrength: 0.38, glow: 0xffc861, night: true, beam: { rim: 0x2b1a3c, body: 0xffd868 } },
  veil: 0xb98aa8,
  ground: {
    meadow: { base: 0xc9715a, other: 0xbd6552, side: 0x9c4f49, mark: 0xe08c6c, pattern: 'patches' },
    path: { base: 0x8792b8, other: 0x7d88af, side: 0x5f698f, mark: 0x6a749c, pattern: 'planks' },
    stream: { base: 0x33305e, other: 0x3b376a, side: 0x2a2750, mark: 0xb98a6a, pattern: 'waves' },
  },
  dust: 0xf3d9c4,
  bank: 0x5a3b54,
  drop: 0xaee4f5,
  air: { color: 0xffd9a0, count: 14, size: 0.03, fall: 0.05, drift: 0.3 },
  paint: {
    // Tiles and bricks r, their joints R; zinc z, Z; walls e, w; wood c, C; cat o, O; brush v, V, y; cloth t, T; leaves g; flowers p, y; lamps l; metal s, k.
    r: 0xb8503f, R: 0x8f3b38, z: 0x8792b8, Z: 0x6a749c, e: 0xe9c49a, w: 0xfff4e2, c: 0xb67a4a, C: 0x8a5636, o: 0xf09a45, O: 0xc9662f, v: 0x7a4f9c, V: 0x5d3a80, y: 0xffcf45,
    t: 0x2fa7a0, T: 0x1f7f80, g: 0x59a85a, p: 0xff7fa6, l: 0xffdc7a, s: 0x4c4a70, k: 0x2b2544,
  },
  blocks: { 1: chimney, 2: flowers, 3: tank },
  cart,
  float: cradle,
  gait: 0.03,
  obstacles,
  creature,
  traps: { signs: sign, sheets: sheet },
  wall: parapet,
  decor: [
    { shade: [0, 0, 0], soft: [['box', 'R', 0, 0.015, 0, 0.34, 0.03, 0.2, 0.01]], cubes: [[0, 0, 'RRR']] },
    { shade: [0, 0, 0], soft: [['ball', 'g', 0, 0.03, 0, 0.12, 0.05, 0.09], ['ball', 'p', 0.05, 0.07, 0.02, 0.04, 0.03, 0.04]], cubes: [[0, 1, 'gpg']] },
    { shade: [0, 0, 0], soft: [['box', 'l', 0, 0.012, 0, 0.26, 0.024, 0.2], ['box', 'k', 0, 0.02, 0, 0.03, 0.024, 0.2]], cubes: [[0, 1, 'lkl']] },
  ],
  sides: [garret('r'), mast, garret('z'), chimney, garret('r')],
  behind: [roof('r', 'R'), roof('z', 'Z'), roof('r', 'R', [['box', 'e', 0.2, 0.62, 0, 0.26, 0.26, 0.26]], '....ee..'), roof('z', 'Z', [['box', 'l', 0, 0.52, 0, 0.36, 0.04, 0.4]], '..llll..')],
  far: [house('e', 'l'), mast, house('v', 'k')],
  // A mattress on the roof.
  spring: {
    shade: [0.84, 0.82, 0.34],
    soft: [
      ['box', 't', 0, 0.13, 0, 0.82, 0.24, 0.78, 0.1], ['box', 'w', 0, 0.28, 0, 0.84, 0.12, 0.8, 0.06], ['box', 'p', 0, 0.345, 0, 0.2, 0.02, 0.8], ['ball', 'w', -0.28, 0.38, 0, 0.13, 0.09, 0.28],
    ],
    cubes: [[0, 3, `
      wwwwwww
      ttttttt
      ttttttt`], [0, 2, lift('w.pp...', 3)]],
  },
  // A swallow.
  flyer: {
    height: 1.8, speed: 1.5, flap: 8, size: 0.9,
    rig: {
      columns: 6,
      body: {
        soft: [['ball', 's', 0, 0, 0, 0.2, 0.08, 0.08], ['ball', 'w', 0.04, -0.03, 0, 0.15, 0.06, 0.06], ['tip', 's', -0.26, 0, 0.06, 0.04, 0.26, 1.57], ['tip', 's', -0.26, 0, -0.06, 0.04, 0.26, 1.57]],
        cubes: [[0, 0, `
          s..sss
          .ssww.`]],
      },
      limb: {
        pivot: [0, 0.02, 0.06],
        soft: [['box', 's', 0, 0.02, 0.18, 0.18, 0.03, 0.24], ['box', 'k', -0.05, 0.02, 0.38, 0.12, 0.03, 0.2]],
        cubes: [[1, 2, '..ss..'], [3, 3, '.ks...']],
      },
    },
  },
};
