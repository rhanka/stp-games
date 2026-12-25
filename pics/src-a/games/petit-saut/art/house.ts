/** The little house that fills up: a room cut open, and sixteen things for it. See model.ts for how to read the drawings. */
import type { ThingId } from '../path';
import type { Prop } from '../worlds/world';
import type { Paint, Part } from './model';

export const HOUSE_PAINT: Paint = {
  // Wood b, c, d; cloth r, R, u, p; paper w; leaves g, G; metal n, s; light y; sky i; clay o.
  b: 0xa8703f, c: 0xcf9a5e, d: 0x6f4632, r: 0xe0625a, R: 0xb9484c, u: 0x5b8ed6, U: 0x4470b4, p: 0xf3a5bd, w: 0xfff6e6, W: 0xe6d8c6, g: 0x6aae5a, G: 0x47864a, n: 0x3d4260,
  s: 0xa8b2c8, y: 0xffd766, Y: 0xe9b23f, i: 0xa9dcf0, o: 0xd9804a, k: 0x2a2233,
};

export interface Placed extends Prop {
  /** Where its middle stands in the room, in metres: the back wall is at z = -1.5, the open side in front. */
  readonly at: readonly [x: number, y: number, z: number];
}

const leaf = (x: number, z: number, tilt: number, turn: number): Part => ['tip', 'g', x, 0.52, z, 0.09, 0.46, tilt, turn];

export const HOUSE: Readonly<Record<ThingId, Placed>> = {
  tapis: {
    at: [-0.1, 0, 0.35], shade: [0, 0, 0],
    soft: [['can', 'r', 0, 0.015, 0, 0.72, 0.03], ['can', 'w', 0, 0.025, 0, 0.58, 0.03], ['can', 'u', 0, 0.035, 0, 0.42, 0.03], ['can', 'y', 0, 0.045, 0, 0.18, 0.03]],
    cubes: [[0, 3, 'rrrrrrrrrrr'], [4, 4, '.rrrrrrrrr.'], [5, 5, '...rrrrr...']],
  },
  lampe: {
    at: [1.55, 0, -1.1], shade: [0.4, 0.4, 0.9], glow: 0.7,
    soft: [['can', 'd', 0, 0.03, 0, 0.17, 0.06], ['can', 'd', 0, 0.45, 0, 0.03, 0.84], ['can', 'y', 0, 0.98, 0, 0.22, 0.28], ['can', 'w', 0, 0.98, 0, 0.225, 0.08]],
    cubes: [[0, 0, `
      ..d..
      ..d..
      ..d..
      ..d..
      ..d..
      ..d..
      .ddd.`], [1, 1, '.ddd.'], [0, 1, `
      .yyy.
      yywyy
      yyyyy
      .....
      .....
      .....
      .....
      .....
      .....
      .....`]],
  },
  lit: {
    at: [-1.25, 0, -0.85], shade: [1.1, 1.3, 0.5],
    soft: [
      ['box', 'c', 0, 0.16, 0, 1, 0.2, 1.24, 0.05], ['box', 'c', 0, 0.36, -0.6, 1, 0.7, 0.1, 0.05], ['box', 'c', 0, 0.24, 0.6, 1, 0.4, 0.1, 0.05],
      ['box', 'w', 0, 0.3, -0.36, 0.72, 0.16, 0.34, 0.08], ['box', 'u', 0, 0.32, 0.18, 0.96, 0.18, 0.8, 0.08], ['box', 'w', 0, 0.38, -0.16, 0.97, 0.1, 0.14, 0.04],
    ],
    cubes: [[0, 4, `
      uuuuuuuu
      uuuuuuuu
      cccccccc`], [5, 5, `
      cccccccc
      cccccccc
      c......c`]],
  },
  plante: {
    at: [1.6, 0, 0.75], shade: [0.6, 0.6, 0.7],
    soft: [['can', 'o', 0, 0.15, 0, 0.18, 0.3], ['can', 'd', 0, 0.3, 0, 0.15, 0.03], leaf(0, 0, 0, 0), leaf(0.12, 0.06, 0.6, 0.4), leaf(-0.12, 0.05, 0.6, 2.8), leaf(0, 0.14, 0.7, -1.57)],
    cubes: [[0, 1, `
      .ooo.
      .ooo.`], [0, 0, `
      g.g.g
      .ggg.
      .GgG.
      .....
      .....`], [1, 1, `
      ..g..
      g.G.g
      .....
      .....`]],
  },
  table: {
    at: [0.15, 0, 0.35], shade: [0.8, 0.6, 0.4],
    soft: [['box', 'b', 0, 0.36, 0, 0.84, 0.07, 0.6, 0.03], ...[-1, 1].flatMap((x) => [-1, 1].map((z): Part => ['box', 'd', x * 0.34, 0.16, z * 0.22, 0.07, 0.33, 0.07]))],
    cubes: [[0, 2, `
      bbbbbbb
      .......
      .......`], [2, 2, `
      .......
      d.....d
      d.....d`]],
  },
  theiere: {
    at: [0.12, 0.39, 0.35], shade: [0.3, 0.3, 0.2],
    soft: [['ball', 'r', 0, 0.12, 0, 0.15, 0.12, 0.15], ['ball', 'w', 0, 0.25, 0, 0.04, 0.04, 0.04], ['tip', 'r', 0.19, 0.16, 0, 0.05, 0.16, 0.9], ['box', 'R', -0.18, 0.13, 0, 0.05, 0.14, 0.04]],
    cubes: [[0, 1, `
      .rr..
      .....`], [0, 0, `
      ..w..
      Rrrrr
      Rrrr.`]],
  },
  tableau: {
    at: [-1.2, 1.25, -1.44], shade: [0, 0, 0],
    soft: [['box', 'b', 0, 0, 0, 0.72, 0.54, 0.05], ['box', 'i', 0, 0, 0.02, 0.6, 0.42, 0.04], ['box', 'g', 0, -0.13, 0.03, 0.6, 0.16, 0.04], ['ball', 'y', 0.16, 0.1, 0.04, 0.07, 0.07, 0.02]],
    cubes: [[0, 0, `
      bbbbbbb
      biiiyib
      biiiiib
      bgggggb
      bbbbbbb`]],
  },
  etagere: {
    at: [0.55, 1.05, -1.36], shade: [0, 0, 0],
    soft: [
      ['box', 'c', 0, 0, 0, 1, 0.06, 0.24], ['box', 'r', -0.38, 0.16, 0, 0.1, 0.26, 0.18], ['box', 'u', -0.26, 0.14, 0, 0.09, 0.22, 0.18], ['box', 'y', -0.15, 0.17, 0, 0.08, 0.28, 0.18],
      ['box', 'g', 0.02, 0.13, 0, 0.12, 0.2, 0.18], ['ball', 'o', 0.3, 0.12, 0, 0.11, 0.1, 0.1],
    ],
    cubes: [[0, 0, `
      r.y.....
      ruyg.oo.
      ruyg.oo.
      cccccccc`], [1, 1, 'cccccccc']],
  },
  coussin: {
    at: [-0.95, 0, 0.8], shade: [0.6, 0.5, 0.2],
    soft: [['box', 'p', 0, 0.12, 0, 0.56, 0.24, 0.5, 0.12], ['ball', 'w', 0, 0.24, 0, 0.05, 0.03, 0.05]],
    cubes: [[0, 1, `
      ppppp
      ppppp`], [2, 2, '.ppp.'], [0, 0, `
      ..w..
      .....`]],
  },
  poele: {
    at: [0.75, 0, -1.05], shade: [0.6, 0.6, 0.8], glow: 0.55,
    soft: [
      ['can', 'n', 0, 0.36, 0, 0.25, 0.6], ['can', 'n', 0, 0.68, 0, 0.28, 0.06], ['box', 'y', 0, 0.36, 0.24, 0.2, 0.2, 0.06, 0.02], ['box', 'o', 0, 0.32, 0.265, 0.12, 0.1, 0.03],
      ['can', 'n', 0, 1.1, -0.06, 0.07, 0.8],
    ],
    cubes: [[0, 1, `
      nnnnn
      .nnn.
      .nnn.
      .nnn.
      .nnn.
      .n.n.`], [2, 2, `
      nnnnn
      .nnn.
      .yoy.
      .yyy.
      .nnn.
      .....`], [0, 0, `
      ..n..
      ..n..
      ..n..
      ..n..
      ..n..
      .....
      .....
      .....
      .....
      .....
      .....`]],
  },
  horloge: {
    at: [-0.35, 1.4, -1.42], shade: [0, 0, 0],
    soft: [['can', 'd', 0, 0, 0, 0.22, 0.07, 'z'], ['can', 'w', 0, 0, 0.03, 0.18, 0.05, 'z'], ['box', 'k', 0, 0.05, 0.06, 0.025, 0.12, 0.02], ['box', 'k', 0.04, 0, 0.06, 0.1, 0.025, 0.02]],
    cubes: [[0, 0, `
      .ddd.
      dwkwd
      dwkkd
      dwwwd
      .ddd.`]],
  },
  jardiniere: {
    at: [0.55, 1.5, -1.36], shade: [0, 0, 0],
    soft: [
      ['box', 'i', 0, 0.06, -0.08, 0.9, 0.5, 0.04], ['box', 'w', 0, 0.06, -0.05, 0.06, 0.5, 0.04], ['box', 'w', 0, 0.34, -0.05, 0.98, 0.07, 0.06], ['box', 'o', 0, -0.2, 0.03, 0.9, 0.14, 0.18],
      ...[-0.3, 0, 0.3].flatMap((x): Part[] => [['ball', 'g', x, -0.08, 0.03, 0.12, 0.07, 0.08], ['ball', x === 0 ? 'y' : 'p', x, 0, 0.07, 0.06, 0.06, 0.05]]),
    ],
    cubes: [[0, 0, `
      wwwwwwww
      wiiwiiiw
      wiiwiiiw
      p.gy.gpg
      oooooooo`], [1, 1, `
      .p..y.p.
      oooooooo`]],
  },
  guirlande: {
    at: [0, 1.95, -1.4], shade: [0, 0, 0],
    soft: Array.from({ length: 11 }, (_, i): Part => ['box', (['r', 'y', 'u', 'g'] as const)[i % 4], -1.6 + i * 0.32, -0.12 + 0.02 * (i - 5) ** 2 * 0.25, 0, 0.17, 0.2, 0.03]),
    cubes: [[0, 0, `
      ry......................gr
      .yu.gr................yu..
      .....r.yu.gr..ry.ug.ry....
      .......yu.gr..ry.ug.......`]],
  },
  musique: {
    at: [-1.72, 0.0, 0.3], shade: [0.5, 0.5, 0.5],
    soft: [['box', 'b', 0, 0.2, 0, 0.42, 0.4, 0.42, 0.04], ['box', 'c', 0, 0.42, 0, 0.46, 0.05, 0.46], ['tip', 'Y', 0.02, 0.66, 0, 0.24, 0.4, 2.4], ['can', 'Y', -0.02, 0.5, 0, 0.03, 0.16]],
    cubes: [[0, 1, `
      ccccc
      bbbbb
      bbbbb`], [2, 2, `
      .bbb.
      .bbb.`], [0, 1, `
      ..YYY
      ..YY.
      .....
      .....
      .....`], [0, 0, `
      .Y...
      .....
      .....
      .....`]],
  },
  globe: {
    at: [1.62, 0, -0.2], shade: [0.5, 0.5, 0.6],
    soft: [['can', 'd', 0, 0.03, 0, 0.16, 0.06], ['can', 'd', 0, 0.16, 0, 0.03, 0.24], ['ball', 'u', 0, 0.48, 0, 0.23, 0.23, 0.23], ['ball', 'g', 0.07, 0.52, 0.13, 0.12, 0.12, 0.1], ['ball', 'g', -0.13, 0.42, 0.12, 0.08, 0.09, 0.08]],
    cubes: [[0, 0, `
      ..d..
      ..d..
      .ddd.`], [0, 1, `
      .uuu.
      uggug
      uugug
      .uuu.
      .....
      .....`], [2, 2, `
      .ggu.
      .ugu.
      .....
      .....
      .....`]],
  },
  lunette: {
    at: [0.95, 0, 0.95], shade: [0.6, 0.5, 0.7],
    soft: [
      ['box', 'd', -0.12, 0.26, 0.08, 0.04, 0.54, 0.04], ['box', 'd', 0.12, 0.26, 0.08, 0.04, 0.54, 0.04], ['box', 'd', 0, 0.26, -0.14, 0.04, 0.54, 0.04],
      ['can', 'U', 0, 0.62, 0, 0.09, 0.62, 'x'], ['can', 'Y', 0.3, 0.62, 0, 0.11, 0.08, 'x'], ['can', 'Y', -0.3, 0.62, 0, 0.07, 0.08, 'x'],
    ],
    cubes: [[0, 0, `
      YUUUUUY
      YUUUUUY
      ...d...
      ...d...
      ...d...
      ...d...`], [1, 1, `
      ..d.d..
      .d...d.
      .d...d.`]],
  },
};
