/** What is rarely found on the way. See model.ts for how to read the drawings. */
import type { Renderer3D } from '../../../gl3d/types';
import { drawModel, type Model, type Paint, type Part } from './model';
import { build, type Look, type Twin } from './twin';

export const RARE_PAINT: Paint = { r: 0xf0605c, y: 0xffcf4a, u: 0x3fa7c9, w: 0xfff6e6, b: 0x7a4f3a, n: 0xb87848, g: 0x7ccf5c, G: 0x55a848 };

/** A paper kite. The soft one is a square, turned on its tip when it is drawn: a slanted edge cannot be written as a box. */
export const KITE: Twin = {
  soft: [
    ...([['r', 1, 1], ['y', -1, 1], ['u', -1, -1], ['w', 1, -1]] as const).map(([color, x, y]): Part => ['box', color, x * 0.24, y * 0.24, 0, 0.47, 0.47, 0.05, 0.02]),
    ['box', 'b', 0, 0, 0.035, 0.05, 1, 0.03], ['box', 'b', 0, 0, 0.035, 1, 0.05, 0.03],
  ],
  cubes: [[0, 0, `
    ....r....
    ...rrr...
    ..yrrru..
    .yyyrwuu.
    yyyybuuuu
    .yyybuuu.
    ..yywuu..
    ...www...
    ...www...
    ....w....`]],
};

/** A seed with its two first leaves, in a pot of light: whoever takes it grows. */
export const SEED: Twin = {
  soft: [
    ['ball', 'b', 0, 0.26, 0, 0.27, 0.27, 0.27], ['ball', 'n', 0.05, 0.3, 0.09, 0.2, 0.2, 0.2], ['box', 'w', 0.12, 0.38, 0.24, 0.07, 0.09, 0.04],
    ['can', 'g', 0, 0.58, 0, 0.035, 0.2],
    ['ball', 'g', 0.17, 0.74, 0, 0.17, 0.05, 0.1], ['ball', 'G', -0.17, 0.74, 0, 0.17, 0.05, 0.1],
  ],
  cubes: [[0, 1, `
    ..bbb..
    .bnnbb.
    .bnnbb.
    ..bbb..`], [2, 2, `
    ..nwb..
    ..bnb..
    .......`], [0, 0, `
    GG...gg
    .GG.gg.
    ...g...
    .......
    .......
    .......
    .......`], [1, 1, `
    .G...g.
    .......
    .......
    .......
    .......
    .......`]],
};

export const buildKite = (look: Look): Model => build(KITE, look);

/** Bows of the tail. */
const BOWS = 4;
const HEIGHT = 1.25;

/** The kite around the origin of the group, with its face to +z and its tail below. `sway` moves the tail. */
export function drawKite(r3: Renderer3D, model: Model, look: Look, sway: number): void {
  r3.push();
  if (look === 'doux') {
    r3.scale(0.86, 1.12, 1);
    r3.rotateZ(Math.PI / 4);
  } else {
    r3.translate(0, -HEIGHT / 2, 0);
  }
  drawModel(r3, model);
  r3.pop();
  const [red, yellow] = [model.colors[0], model.colors[1]];
  for (let i = 0; i < BOWS; i++) {
    const x = Math.sin(sway + i * 0.9) * 0.05 * (i + 1);
    r3.box(x, -HEIGHT / 2 - 0.14 - i * 0.2, 0, 0.18 - i * 0.02, 0.08, 0.05, i % 2 === 0 ? red : yellow);
    r3.box(x, -HEIGHT / 2 - 0.05 - i * 0.2, 0, 0.03, 0.16, 0.03, yellow);
  }
}
