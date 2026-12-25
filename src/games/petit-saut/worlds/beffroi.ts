/**
 * FIRST LOOK, not offered to the player yet: it has no name, no music, no part. Inside a great clock that stands nowhere: oak beams, brass, red enamel, and the dark
 * well of the weights far below.
 */
import { ball, cubed, lift, long } from './shared';
import type { PlayWorld, Prop } from './world';
import { obstacles } from '../obstacles/beffroi';

/** Toys that go by themselves, each with its key: a snail, a wagon of springs, and the drum of a music box. */
const cart = (size: number, kind: 1 | 2 | 3): Prop => {
  if (kind === 1) return cubed([size, 0.7, 0.8], [
    long(0, 1, size, `
      ...rrrr.....
      ..rRRRRr.g.g
      .rRwwRRRrggg
      .rRwRrRRrgkg
      .rRRRRRRrggg
      ..rrrrrr.gg.
      .ggggggggg..`),
    long(2, 2, size, lift('...rrrr.....\n..rrrrrr....\n..rrrrrr....\n...rrrr.....', 2)),
    long(3, 3, size, lift('....yy......\n...yyyy.....\n....yy......', 2)),
  ]);
  if (kind === 2) return cubed([size, 0.8, 0.7], [
    long(0, 3, size, `
      tttttttttttt
      tyttyttyttyt
      tttttttttttt
      .kk......kk.
      .kk......kk.`),
    long(0, 1, size, lift('.s.ss.ss.ss.\n.s.ss.ss.ss.', 5)),
    long(0, 1, size, lift('.y.yy.yy.yy.', 7)),
  ]);
  return cubed([size, 0.8, 0.6], [
    long(0, 1, size, `
      .bybbybbybb.
      kbbybbybbybk
      kybbybbybbyk
      kbybbybbybbk
      kbbybbybbybk
      .ybbybbybby.`),
    long(2, 2, size, lift('.bybbybbybb.\n.bbybbybbyb.\n.ybbybbybby.\n.bybbybbybb.', 1)),
  ]);
};

/** A counterweight that crosses the well: a tray of cold steel between two chains. Brass is kept for what one gathers. */
const tray = (size: number): Prop => cubed([size - 0.1, 0.84, 0.14], [
  long(0, 3, size, `
    vVVvVVVVvVVv
    vvvvvvvvvvvv`),
  long(3, 3, size, lift('ss........ss\nss........ss', 2)),
]);

const gear: Prop = cubed([0.8, 0.5, 0.9], [
  [0, 1, `
    ..i..i..
    .iiiiii.
    iiIIIIii
    .iIkkIi.
    .iIkkIi.
    iiIIIIii
    .iiiiii.
    ..i..i..`],
  [2, 2, 'cccccccc'],
]);
const spool: Prop = cubed([0.8, 0.8, 0.8], [
  [0, 2, `
    .ccccc.
    .rrrrr.
    .rRrRr.
    .rrrrr.
    .rRrRr.
    .ccccc.`],
  [3, 3, `
    .......
    ..rrr..
    ..RrR..
    ..rrr..
    ..RrR..
    .......`],
  [0, 1, lift('..kkk..', 6)],
]);
const oil: Prop = cubed([0.8, 0.6, 0.9], [
  [0, 1, `
    ......tt
    .....t..
    ...tt...
    ..tttt..
    .tttttt.
    .tyyyyt.
    .tttttt.
    .tttttt.`],
  [2, 2, lift('..tttt..\n.tttttt.\n.tttttt.', 0)],
]);
/** Panelling with a small dial, and a post. */
const panel = (dial: string): Prop => cubed([1, 0.6, 1], [
  [0, 1, `
    CCCCCCCC
    cccccccc
    cc${dial}${dial}${dial}${dial}cc
    cc${dial}k${dial}${dial}cc
    cc${dial}kk${dial}cc
    cc${dial}${dial}${dial}${dial}cc
    cccccccc
    CCCCCCCC`],
]);
const post: Prop = cubed([0.7, 0.6, 1.5], [
  [0, 1, `
    .CCCC.
    ..cc..
    ..cc..
    .bbbb.
    ..cc..
    ..cc..
    ..cc..
    ..cc..
    ..cc..
    .CCCC.
    .CCCC.`],
]);
/** The large wheel of the clock, standing against the wall. */
const great = (body: string, hub: string): Prop => cubed([1.9, 0.8, 2], [
  [0, 1, `
    .....bb..bb.....
    ..bb.bbbbbb.bb..
    ..bbbbbbbbbbbb..
    ...bbb....bbb...
    .bbb..b..b..bbb.
    .bbb...bb...bbb.
    ..bb..${hub}${hub}${hub}${hub}..bb..
    bbbbbb${hub}kk${hub}bbbbbb
    bbbbbb${hub}kk${hub}bbbbbb
    ..bb..${hub}${hub}${hub}${hub}..bb..
    .bbb...bb...bbb.
    .bbb..b..b..bbb.
    ...bbb....bbb...
    ..bbbbbbbbbbbb..
    ..bb.bbbbbb.bb..
    .....bb..bb.....`.replaceAll('b', body)],
  [2, 2, 'CCCCCCCCCCCCCCCC\nCCCCCCCCCCCCCCCC'],
]);
const floor = (line: string, top: string): Prop => cubed([1, 0.8, 0.6], [[0, 3, `${'c'.repeat(8)}\n${line.repeat(8)}\n${'c'.repeat(8)}\n${'c'.repeat(8)}`], [0, 1, lift(top, 4)]]);
/** Black iron with a red belt: the only thing of these colours, and the only one that strikes on its row. */
const weight = ball('nnrrrnn', '.nrrrn.');
const bird: Prop = cubed([0.7, 0.4, 0], [
  [0, 1, `
    ..www..
    ..wkw..
    ..wwwrr
    t.www..
    tttww..
    .ttww..
    ..ww...`],
  [2, 2, `
    .......
    ..www..
    ..www..
    ..www..
    .tttw..
    ..tww..
    .......`],
]);

export const beffroi: Omit<PlayWorld, 'id' | 'creature'> = {
  course: { traps: ['cogs', 'pendulums', 'cuckoos'] },
  texts: {
    fr: {
      ahead: { meadow: 'Plancher devant : un endroit sûr.', path: 'Rail devant : évite les automates.', stream: 'Puits devant : saute sur un plateau.', special: 'Rail devant : évite les automates.' },
      traps: { cogs: 'Engrenage : il avance à chaque tic.', pendulums: 'Balancier : passe quand il est au bout.', cuckoos: 'Coucous : saute sur une planche.' },
      chapters: { twist: 'Rouages', veil: 'Poussière dorée' }, giant: 'Coucou géant', splash: 'Hop ! Un filet t’a rattrapé.',
    },
    en: {
      ahead: { meadow: 'Floor ahead: a safe place.', path: 'Rail ahead: mind the wind-up toys.', stream: 'Well ahead: hop onto a tray.', special: 'Rail ahead: mind the wind-up toys.' },
      traps: { cogs: 'Cogwheel: it moves at every tick.', pendulums: 'Pendulum: cross when it is at its end.', cuckoos: 'Cuckoos: hop onto a plank.' },
      chapters: { twist: 'Wheels', veil: 'Golden dust' }, giant: 'Giant cuckoo', splash: 'Oops! A net caught you.',
    },
  },
  light: { sun: [-0.6, 0.85, -0.3], ambient: 0.7, sky: 0x6b4a34, fog: { near: 21, far: 35 }, shadow: 0x2a1609, shadowStrength: 0.36, glow: 0xffd070 },
  veil: 0xd9a45c,
  ground: {
    meadow: { base: 0xcfb48f, other: 0xc3a680, side: 0x7a5636, mark: 0xdcc6a4, pattern: 'planks' },
    path: { base: 0x7b6a55, other: 0x71614d, side: 0x5a4a39, mark: 0xa8946f, pattern: 'ruts' },
    stream: { base: 0x17302f, other: 0x1b3735, side: 0x122625, mark: 0x3f6a60, pattern: 'waves' },
  },
  dust: 0xf2dcae, bank: 0x4a2c18, drop: 0xf6d98c,
  air: { color: 0xffe6a6, count: 16, size: 0.03, fall: 0.03, drift: 0.12 },
  // Oak c, C; brass b, B, y; bronze o; iron i, I, n; cold steel v, V; red enamel r, R, d; green enamel t; springs s; dials w; a snail g.
  paint: { c: 0xa8703c, C: 0x6e4424, b: 0xd9a63a, B: 0xf5d06a, y: 0xffe08a, r: 0xc93b3b, R: 0x96282f, d: 0xb5343a, t: 0x2c8f86, s: 0xb9c4c9, w: 0xfff6e0, g: 0x9cc06a, k: 0x2a1b14, o: 0x6b4a2a, i: 0x56616b, I: 0x7d8a94, n: 0x2b323a, v: 0x6f8a8c, V: 0x93abab },
  blocks: { 1: gear, 2: spool, 3: oil },
  cart, float: tray, obstacles,
  traps: { cogs: gear, pendulums: weight, cuckoos: bird },
  decor: [cubed([0, 0, 0], [[0, 1, 'CC']]), cubed([0, 0, 0], [[0, 0, 'k']]), cubed([0, 0, 0], [[0, 0, 'CC']])],
  sides: [panel('w'), post, panel('w'), gear, panel('B')],
  behind: [floor('C', '..cccc..'), floor('C', '..bbbb..'), floor('C', '........')],
  far: [great('b', 'r'), post, great('B', 't')],
  spring: cubed([0.84, 0.82, 0.34], [[0, 3, `
    rrrrrrr
    .s.s.s.
    s.s.s.s`]]),
  flyer: { height: 1.8, speed: 1.2, flap: 10, size: 0.8, rig: { columns: 6, body: { soft: [['ball', 't', 0, 0, 0, 0.2, 0.1, 0.1]], cubes: [[0, 0, '..ttk\n.tttt']] }, limb: { pivot: [0, 0.02, 0.06], soft: [['box', 'y', 0, 0.02, 0.18, 0.18, 0.03, 0.24]], cubes: [[1, 2, '..yy..']] } } },
};
