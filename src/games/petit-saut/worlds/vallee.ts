/** A valley from before the first garden, at the end of a pink day: ferns, eggs, big animals on the march, and backs that dive. */
import type { Part } from '../art/model';
import { cubed, lift, long, spread } from './shared';
import type { Prop, WorldData } from './world';

/** Four short legs under a body of `size` columns. */
const legs = (size: number, color: string, reach: number): Part[] =>
  [-1, 1].flatMap((end) => [-1, 1].map((side): Part => ['box', color, end * reach * size - 0.04, 0.13, side * 0.2, 0.17, 0.26, 0.17]));

/** Animals of our own, made of simple shapes: a long neck, a crest with horns, a back of plates. */
const walker = (size: number, kind: 1 | 2 | 3): Prop => {
  const half = size / 2;
  const soft: Record<1 | 2 | 3, Part[]> = {
    1: [
      ...legs(size, 'T', 0.2),
      ['box', 't', -0.08, 0.43, 0, size * 0.62, 0.42, 0.58, 0.2],
      ['box', 't', -half + 0.24, 0.42, 0, 0.48, 0.16, 0.18, 0.07],
      ['box', 't', half - 0.4, 0.74, 0, 0.22, 0.62, 0.24, 0.1], ['box', 't', half - 0.23, 1.02, 0, 0.46, 0.25, 0.32, 0.11],
      ...spread(Math.round(size * 2), size * 0.44, (x): Part[] => [['box', 'y', x - 0.08, 0.645, 0, 0.15, 0.03, 0.22]]),
      ['box', 'k', half - 0.16, 1.07, 0.155, 0.06, 0.07, 0.03], ['box', 'k', half - 0.16, 1.07, -0.155, 0.06, 0.07, 0.03],
    ],
    2: [
      ...legs(size, 'O', 0.22),
      ['box', 'o', -0.12, 0.44, 0, size * 0.66, 0.46, 0.62, 0.2],
      ['box', 'o', -half + 0.17, 0.36, 0, 0.34, 0.15, 0.18, 0.07],
      ['box', 'v', half - 0.52, 0.66, 0, 0.12, 0.6, 0.82, 0.05], ['box', 'y', half - 0.47, 0.68, 0, 0.06, 0.42, 0.62],
      ['box', 'o', half - 0.27, 0.46, 0, 0.42, 0.34, 0.4, 0.13],
      ['tip', 'w', half - 0.24, 0.74, 0.14, 0.055, 0.3, -0.5], ['tip', 'w', half - 0.24, 0.74, -0.14, 0.055, 0.3, -0.5], ['tip', 'w', half - 0.09, 0.62, 0, 0.05, 0.16, -0.4],
      ['box', 'k', half - 0.2, 0.52, 0.2, 0.07, 0.08, 0.03], ['box', 'k', half - 0.2, 0.52, -0.2, 0.07, 0.08, 0.03],
    ],
    3: [
      ...legs(size, 'V', 0.22),
      ['box', 'v', -0.06, 0.4, 0, size * 0.7, 0.42, 0.6, 0.2],
      ['box', 'v', -half + 0.2, 0.34, 0, 0.4, 0.14, 0.16, 0.06],
      ['box', 'v', half - 0.22, 0.36, 0, 0.42, 0.24, 0.28, 0.1],
      ...spread(Math.round(size * 2), size * 0.6, (x, i): Part[] => [['box', i % 2 ? 'o' : 'z', x - 0.08, 0.7, i % 2 ? 0.08 : -0.08, 0.24, 0.32, 0.07]]),
      ['tip', 'w', -half + 0.16, 0.44, 0.08, 0.04, 0.2, 0.5], ['tip', 'w', -half + 0.16, 0.44, -0.08, 0.04, 0.2, 0.5],
      ['box', 'k', half - 0.13, 0.4, 0.145, 0.06, 0.07, 0.03], ['box', 'k', half - 0.13, 0.4, -0.145, 0.06, 0.07, 0.03],
    ],
  };
  const cubes = {
    1: [
      long(0, 1, size, `
        .........ttt
        .........ttt
        .........tt.
        .........tt.
        ..tttttttt..
        tttttttttt..
        ..ttttttt...
        ............
        ............`, 4, 7),
      long(2, 2, size, `
        ..ttttttt...
        ..ttttttt...
        ..TTTTTTT...
        ..TT...TT...
        ..TT...TT...`, 4, 7),
      long(0, 0, size, lift('...yyyyyy...', 4), 4, 7),
      long(1, 1, size, lift('..........k.', 7), 4, 7),
    ],
    2: [
      long(0, 1, size, `
        .......oo...
        ..oOoooooooo
        oooooooooooo
        ..oooooooooo
        ............
        ............`, 3, 6),
      long(2, 2, size, `
        ..oOooo.....
        ..oOooo.....
        ..OOOOO.....
        ..OO.OO.....
        ..OO.OO.....`, 3, 6),
      long(0, 3, size, `
        .......vv...
        .......vv...
        .......vv...
        .......vv...
        ............
        ............
        ............`, 3, 6),
      long(0, 0, size, lift('...........w', 5), 3, 6),
      long(0, 2, size, lift('........y...\n........y...', 4), 3, 6),
      long(1, 1, size, lift('...........w\n..........w.\n..........k.', 4), 3, 6),
    ],
    3: [
      long(0, 1, size, `
        ..vvvvvvv...
        .vvvvvvvvvvv
        vvvvvvvvvvvv
        ..vvvvvvv...
        ............`, 3, 7),
      long(2, 2, size, `
        ..vvvvvvv...
        ..vvvvvvv...
        ..VVVVVVV...
        ..VV...VV...
        ..VV...VV...`, 3, 7),
      long(0, 0, size, lift(`
        ...oo..zz...
        ..zzo.ozz...`, 5), 3, 7),
      long(1, 1, size, lift('..........k.', 3), 3, 7),
      long(1, 1, size, lift('ww..........', 3), 3, 7),
    ],
  } as const;
  return { shade: [size - 0.1, 0.62, kind === 1 ? 0.8 : 0.7], soft: soft[kind], cubes: cubes[kind] };
};

/** A trunk that floats, or the back of a quiet swimmer: it has a tail, two eyes, and it dives. */
const float = (size: number, dives: boolean): Prop => {
  const half = size / 2;
  if (!dives) {
    return {
      shade: [size, 0.7, 0.1],
      soft: [
        ['can', 'b', 0, -0.06, 0, 0.31, size, 'x'], ['can', 'e', 0, -0.06, 0, 0.25, size + 0.03, 'x'],
        ['box', 'd', -size * 0.1, 0.235, -0.08, size * 0.5, 0.035, 0.06], ['box', 'd', size * 0.16, 0.22, 0.1, size * 0.36, 0.035, 0.06],
        ['can', 'g', -size * 0.34, 0.2, 0.04, 0.17, 0.1], ['box', 'g', size * 0.3, 0.21, -0.1, 0.26, 0.08, 0.16],
      ],
      cubes: [
        long(0, 2, size, `
          ebbbbbbbbbbe
          ebbbbbbbbbbe`, 2, 10),
        long(3, 3, size, '.dddddddddd.'),
        long(1, 1, size, `
          ..dddd..dd..
          ............`, 2, 10),
        long(2, 2, size, `
          gg.....ggg..
          g...........`, 3, 7),
      ],
    };
  }
  return {
    shade: [size, 0.76, 0.1],
    soft: [
      ['box', 'u', -0.04, 0.03, 0, size - 0.7, 0.42, 0.8, 0.2], ['box', 'U', -0.04, 0.05, 0, size - 0.62, 0.24, 0.84],
      ['box', 'u', half - 0.3, 0.06, 0, 0.6, 0.26, 0.5, 0.12], ['box', 'u', -half + 0.3, 0.02, 0, 0.6, 0.16, 0.24],
      ['ball', 'w', half - 0.28, 0.23, 0.17, 0.08, 0.08, 0.08], ['ball', 'w', half - 0.28, 0.23, -0.17, 0.08, 0.08, 0.08],
      ['box', 'k', half - 0.22, 0.25, 0.17, 0.06, 0.07, 0.07], ['box', 'k', half - 0.22, 0.25, -0.17, 0.06, 0.07, 0.07],
      ...spread(Math.round(size * 2) - 2, size - 1.3, (x): Part[] => [['box', 'c', x - 0.06, 0.243, 0, 0.16, 0.03, 0.34]]),
    ],
    cubes: [
      long(0, 1, size, `
        ..uuuuuuuuuu
        uuuuuuuuuuuu`),
      long(2, 2, size, `
        ..uuuuuuu...
        ..uuuuuuuuu.`),
      long(3, 3, size, `
        ...uuuuu....
        ..UUUUUUU...`),
      long(0, 1, size, `
        ...cc..cc...
        ............`),
      long(1, 1, size, lift('.........wk.', 2)),
    ],
  };
};

/** Round leaves around a trunk. */
const crown = (count: number, reach: number, y: number, radius: number, height: number, even: string, odd: string): Part[] =>
  Array.from({ length: count }, (_, i): Part => {
    const angle = (i * Math.PI * 2) / count + 0.3;
    return ['can', i % 2 ? odd : even, Math.cos(angle) * reach, y + (i % 2) * 0.02, Math.sin(angle) * reach, radius, height];
  });

/** Leaves in a crown on a short trunk. */
const cycad: Prop = {
  shade: [0.86, 0.8, 0.7],
  soft: [
    ['can', 'b', 0, 0.16, 0, 0.16, 0.32],
    ...crown(4, 0.24, 0.36, 0.22, 0.07, 'g', 'G'), ...crown(3, 0.13, 0.45, 0.17, 0.06, 'j', 'j'),
    ['box', 'z', 0, 0.52, 0, 0.15, 0.15, 0.15],
  ],
  cubes: [
    [0, 1, `
      ..bbb..
      ..dbd..
      ..bbb..`],
    [0, 0, lift('ggggggg\ng.....g', 2)],
    [1, 1, lift('.jjjjj.', 3)],
    [2, 2, lift('g.ggg.g', 3)],
    [3, 3, lift('...g...\n...g...', 2)],
    [0, 1, lift('..jjj..', 4)],
    [0, 0, lift('...z...', 5)],
  ],
};

/** An old stone with a spiral shell in it. */
const fossil: Prop = {
  shade: [0.84, 0.7, 0.5],
  soft: [
    ['box', 's', -0.02, 0.27, -0.04, 0.72, 0.56, 0.56, 0.16], ['box', 'S', 0.24, 0.13, 0.16, 0.36, 0.26, 0.34, 0.1],
    ['can', 'w', -0.08, 0.3, 0.24, 0.19, 0.05, 'z'], ['can', 'S', -0.08, 0.3, 0.255, 0.13, 0.05, 'z'], ['can', 'w', -0.07, 0.29, 0.27, 0.07, 0.05, 'z'],
    ['can', 'j', -0.1, 0.545, -0.06, 0.19, 0.06],
  ],
  cubes: [
    [0, 2, `
      .sssss.
      sssssss
      sssssss
      sssssss
      sssssss`],
    [3, 3, `
      .wwww..
      .wSSw..
      .wSww..
      .sssSSS`],
    [0, 1, lift('.jjjj..', 4)],
  ],
};

/** Three eggs that wait. */
const nest: Prop = {
  shade: [0.86, 0.8, 0.4],
  soft: [
    ['can', 'e', 0, 0.09, 0, 0.42, 0.18], ['can', 'd', 0, 0.165, 0, 0.32, 0.05],
    ['ball', 'w', -0.13, 0.32, 0.03, 0.14, 0.19, 0.14], ['ball', 'z', 0.14, 0.31, 0.1, 0.13, 0.18, 0.13], ['box', 'w', 0.05, 0.3, -0.14, 0.24, 0.32, 0.24, 0.11],
    ['box', 'v', -0.14, 0.38, 0.15, 0.06, 0.06, 0.03], ['box', 'v', -0.07, 0.28, 0.16, 0.05, 0.05, 0.03],
  ],
  cubes: [
    [0, 2, `
      eeeeeee
      ddddddd`],
    [3, 3, `
      .eeeee.
      .ddddd.`],
    [0, 1, `
      .dddddd
      .......`],
    [1, 2, lift(`
      .ww....
      .ww.zz.
      .ww.zz.`, 2)],
    [0, 0, lift(`
      ...ww..
      ...ww..`, 2)],
  ],
};

const fern: Prop = {
  shade: [0.95, 0.8, 0.5],
  soft: [
    ['box', 'G', 0, 0.2, 0, 0.8, 0.4, 0.74, 0.18],
    ['tip', 'g', -0.28, 0.42, 0.12, 0.13, 0.5, 0.6], ['tip', 'g', 0.28, 0.42, 0.12, 0.13, 0.5, -0.6], ['tip', 'j', 0, 0.55, -0.04, 0.14, 0.56],
    ['tip', 'j', -0.16, 0.48, -0.2, 0.12, 0.48, 0.35], ['tip', 'g', 0.16, 0.48, -0.2, 0.12, 0.48, -0.35],
  ],
  cubes: [
    [0, 3, `
      GGGGGGGG
      GGGGGGGG`],
    [1, 1, lift('j......j\n.jj..jj.\n..jjjj..', 2)],
    [3, 3, lift('.g....g.\n..gggg..', 2)],
    [0, 0, lift('...jj...\n..gggg..\n..gggg..', 2)],
  ],
};

const rock: Prop = {
  shade: [0.95, 0.86, 0.7],
  soft: [['box', 's', -0.06, 0.32, 0, 0.8, 0.66, 0.8, 0.2], ['box', 'S', 0.24, 0.17, 0.12, 0.4, 0.34, 0.56], ['can', 'j', -0.12, 0.645, -0.05, 0.24, 0.07], ['box', 'z', 0.28, 0.44, 0.2, 0.09, 0.09, 0.09]],
  cubes: [
    [0, 3, `
      .sssss..
      .ssssss.
      sssssSSS
      sssssSSS
      sssssSSS`],
    [0, 2, lift('..jjj...', 4)],
    [2, 2, lift('......z.', 3)],
  ],
};

/** Ribs of a giant of older days. */
const ribs: Prop = {
  shade: [0.9, 0.7, 0.4],
  soft: [
    ...[-0.32, 0, 0.32].flatMap((x): Part[] => [
      ['box', 'w', x, 0.26, 0.3, 0.1, 0.52, 0.1], ['box', 'w', x, 0.26, -0.3, 0.1, 0.52, 0.1], ['box', 'w', x, 0.54, 0, 0.1, 0.1, 0.62],
    ]),
    ['box', 'w', 0, 0.6, 0, 0.94, 0.09, 0.12], ['box', 'G', 0.16, 0.06, 0, 0.3, 0.12, 0.3],
  ],
  cubes: [
    [0, 0, lift('wwwwwwww', 5)],
    [0, 2, lift('w..w..w.', 4)],
    [3, 3, `
      w..w..w.
      w..w..w.
      w..w..w.
      w..w..w.`],
  ],
};

const palm: Prop = {
  shade: [1.5, 1.2, 1.8],
  soft: [
    ['can', 'b', 0, 0.75, 0, 0.13, 1.5], ['can', 'd', 0, 0.4, 0, 0.145, 0.08], ['can', 'd', 0, 0.8, 0, 0.145, 0.08], ['can', 'd', 0, 1.2, 0, 0.145, 0.08],
    ...crown(6, 0.44, 1.5, 0.32, 0.1, 'g', 'G'), ...crown(3, 0.2, 1.62, 0.26, 0.1, 'j', 'g'),
  ],
  cubes: [
    [0, 0, `
      .....b.....
      .....b.....
      .....d.....
      .....b.....
      .....b.....
      .....d.....
      .....b.....
      .....b.....
      .....d.....
      .....b.....
      .....b.....`],
    [0, 1, lift(`
      .ggggggggg.
      gg.......gg
      g.........g`, 10)],
    [0, 3, lift('...ggggg...', 12)],
    [4, 5, lift('....ggg....\n....ggg....', 10)],
    [0, 2, lift('...jjjjj...', 13)],
  ],
};

const volcano: Prop = {
  shade: [2, 1.8, 1.6],
  glow: 1.3,
  soft: [
    ['can', 'S', 0, 0.2, 0, 0.98, 0.4], ['can', 'S', 0, 0.55, 0, 0.8, 0.4], ['can', 's', 0, 0.9, 0, 0.62, 0.4], ['can', 's', 0, 1.22, 0, 0.45, 0.32],
    ['can', 'f', 0, 1.375, 0, 0.33, 0.03], ['can', 'y', 0, 1.385, 0, 0.2, 0.03],
    ['box', 'f', 0.1, 1.1, 0.46, 0.14, 0.6, 0.1], ['box', 'f', 0.14, 0.62, 0.72, 0.14, 0.5, 0.16], ['ball', 'w', 0.1, 1.85, -0.1, 0.24, 0.18, 0.2],
  ],
  cubes: [
    [0, 7, 'SSSSSSSSSSSSSSS\nSSSSSSSSSSSSSSS\nSSSSSSSSSSSSSSS'],
    [0, 5, lift('..SSSSSSSSSSS..\n..SSSSSSSSSSS..\n..SSSSSSSSSSS..', 3)],
    [0, 4, lift('...sssssssss...\n...sssssssss...\n...sssssssss...', 6)],
    [0, 3, lift('....sssssss....\n....sssssss....', 9)],
    [0, 1, lift('......fff......', 10)],
    [3, 3, lift('.......ff......\n.......ff......', 9)],
    [4, 4, lift('.......ff......\n.......ff......\n.......ff......', 6)],
    [5, 5, lift('.......fff.....\n........ff.....', 4)],
  ],
};

export const vallee: WorldData = {
  id: 'vallee',
  course: { dives: 0.5, traps: ['jets', 'leaps'] },
  texts: {
    fr: {
      name: 'Vallée d’avant',
      record: 'dans la vallée',
      ahead: {
        meadow: 'Clairière devant : un endroit sûr.',
        path: 'Piste devant : évite les géants.',
        stream: 'Rivière devant : saute sur un tronc.',
        special: 'Dos qui plongent : guette les bulles.',
      },
      traps: { jets: 'Geysers : évite le trou qui bout.', leaps: 'Rivière : un poisson va bondir.' },
      chapters: { twist: 'Dos qui plongent', veil: 'Poussière du volcan' },
      giant: 'Long-cou géant',
      splash: 'Plouf ! Les nageurs te font signe.',
      twist: 'Dans la vallée, certains dos plongent un instant. Des bulles préviennent : change de place.',
    },
    en: {
      name: 'Valley of long ago',
      record: 'in the valley',
      ahead: {
        meadow: 'Clearing ahead: a safe place.',
        path: 'Trail ahead: keep clear of the giants.',
        stream: 'River ahead: hop onto a trunk.',
        special: 'Diving backs ahead: watch for bubbles.',
      },
      traps: { jets: 'Geysers: avoid the hole that boils.', leaps: 'River: a fish is about to leap.' },
      chapters: { twist: 'Diving backs', veil: 'Volcano dust' },
      giant: 'Giant long-neck',
      splash: 'Splash! The swimmers wave at you.',
      twist: 'In the valley, some backs dive for a moment. Bubbles tell you first: change places.',
    },
  },
  light: {
    sun: [-0.8, 0.75, -0.35], ambient: 0.6, sky: 0xf6b7a4, fog: { near: 20, far: 33 }, shadow: 0x43204e, shadowStrength: 0.34, glow: 0xffa14f,
  },
  veil: 0x7a4650,
  ground: {
    meadow: { base: 0xdcb869, other: 0xd1ab5c, side: 0xb98f4c, mark: 0xa67f42, pattern: 'patches' },
    path: { base: 0xb8694a, other: 0xa95d42, side: 0x9c553e, mark: 0x8f4a38, pattern: 'prints' },
    stream: { base: 0x3f9f8d, other: 0x4bae99, side: 0x358c7d, mark: 0xb5e8cf, pattern: 'waves' },
  },
  dust: 0xf0cf98,
  bank: 0x94553f,
  drop: 0xd0f2e2,
  air: { color: 0xffb35c, count: 18, size: 0.05, fall: 0.22, drift: 0.2 },
  paint: {
    // Animals: teal t, orange o, violet v, each with its shade in capitals; swimmers u, U and c.
    t: 0x3fae9a, T: 0x2d877c, o: 0xf08c4a, O: 0xc4683a, v: 0x8c68b8, V: 0x6a4c93, u: 0x5b86b8, U: 0x456a99, c: 0x8fb4d6,
    // Leaves G, g, j; wood b, d, e; stones s, S; bone and shell w; flowers z, spots y, lava f, eyes k.
    G: 0x2f7360, g: 0x3f9470, j: 0x83bf6c, b: 0x96604a, d: 0x6d4238, e: 0xe4b888, s: 0xa38b94, S: 0x7f6a7c, w: 0xfff1dc, z: 0xff7f7a, y: 0xffd467, f: 0xff7038, k: 0x2b1f36,
  },
  blocks: { 1: cycad, 2: fossil, 3: nest },
  cart: walker,
  gait: 0.06,
  float,
  traps: {
    jets: cubed([0, 0, 0], [[0, 3, '.sssss.'], [0, 2, 'sSSSSSs'], [0, 1, 'sSkkkSs']]),
    leaps: cubed([0.9, 0.4, 0.3], [
      [0, 1, `
        ...oo....
        O.oooooo.
        OOooooooo
        O.wwwwww.`],
      [0, 0, `
        ..zzzz...
        .........
        .........
        .........
        .........`],
      [1, 1, `
        ......k..
        .........
        .........`],
    ]),
  },
  decor: [
    {
      shade: [0, 0, 0],
      soft: [['tip', 'G', -0.09, 0.09, 0, 0.045, 0.2, 0.5], ['tip', 'g', 0, 0.12, 0.02, 0.05, 0.26], ['tip', 'G', 0.09, 0.09, 0, 0.045, 0.2, -0.5]],
      cubes: [[0, 0, `
        g.g
        .G.`]],
    },
    { shade: [0, 0, 0], soft: [['box', 's', 0, 0.03, 0, 0.17, 0.08, 0.14], ['box', 'S', 0.12, 0.02, 0.06, 0.1, 0.06, 0.1]], cubes: [[0, 0, 'ssS']] },
    {
      shade: [0, 0, 0],
      soft: [['box', 'w', 0, 0.03, 0, 0.24, 0.05, 0.05], ['box', 'w', -0.13, 0.03, 0, 0.07, 0.07, 0.13], ['box', 'w', 0.13, 0.03, 0, 0.07, 0.07, 0.13]],
      cubes: [[0, 0, 'wwww'], [1, 1, 'w..w']],
    },
  ],
  sides: [fern, rock, cycad, ribs],
  behind: [fern, fern, rock],
  far: [palm, volcano, palm],
  // A big fat bud, as springy as a cushion.
  spring: {
    shade: [0.82, 0.8, 0.4],
    soft: [
      ['box', 'G', 0.26, 0.06, 0.18, 0.34, 0.06, 0.24, 0.03], ['box', 'G', -0.28, 0.06, 0.1, 0.34, 0.06, 0.24, 0.03], ['box', 'G', 0.02, 0.06, -0.3, 0.26, 0.06, 0.3, 0.03],
      ['ball', 'z', 0, 0.23, 0, 0.36, 0.22, 0.36], ['ball', 'w', 0, 0.37, 0, 0.22, 0.09, 0.22], ['ball', 'y', 0, 0.44, 0, 0.11, 0.05, 0.11],
    ],
    cubes: [
      [0, 3, `
        G.....G
        .......`],
      [0, 2, `
        .zzzzz.
        zzzzzzz
        .zzzzz.`],
      [3, 3, `
        .zzzzz.
        GG...GG`],
      [0, 1, `
        .zwwwz.
        .......
        .......`],
      [0, 0, `
        ..wyw..
        .......
        .......`],
    ],
  },
  // A flying reptile, high and slow.
  flyer: {
    height: 2, speed: 1.2, flap: 3, size: 1.1,
    rig: {
      columns: 8,
      body: {
        soft: [
          ['ball', 'v', 0, 0, 0, 0.24, 0.09, 0.09], ['tip', 'y', 0.42, 0.06, 0, 0.055, 0.32, -1.57], ['box', 'v', 0.24, 0.07, 0, 0.16, 0.13, 0.12, 0.05], ['tip', 'z', 0.08, 0.15, 0, 0.05, 0.26, 1.1],
        ],
        cubes: [[0, 0, `
          ..zz....
          ....vyyy
          .vvvv...`]],
      },
      limb: {
        pivot: [0, 0.03, 0.07],
        soft: [['box', 'v', 0.02, 0.03, 0.24, 0.26, 0.03, 0.34], ['box', 'V', -0.02, 0.03, 0.5, 0.18, 0.03, 0.22]],
        cubes: [[1, 2, '.vvvv...'], [3, 3, '..VVV...'], [4, 4, '..VV....']],
      },
    },
  },
};
