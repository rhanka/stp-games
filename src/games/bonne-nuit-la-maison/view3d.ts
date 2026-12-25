import { createStageCamera } from '../../gl3d/stage';
import type { Renderer3D, SceneLook } from '../../gl3d/types';
import { drawDot, lightOf } from '../../tiles/around';
import type { Layout } from '../../tiles/layout';
import { hash } from '../../tiles/numbers';
import type { House } from './rules';
import { C, type Evening, type Front, type Ink, writeAlpha, writeMix } from './view2d';

const pitch = 0.29;
const rise = 1 / Math.cos(pitch);
const glassInk: Ink = [0, 0, 0, 1];
const bulbInk: Ink = [0, 0, 0, 1];
const haloInk: Ink = [0, 0, 0, 1];
const folds = [0.25, 0.72] as const;
const pose = { gap: 0, light: 0, yawn: 0 };

// Parallel projection keeps all sills on the touch grid. One floor is
// slightly taller than a bay to compensate for looking down from the street.
export function street(layout: Layout, eye: Front, h: House) {
  const { width, height } = h.board;
  const { x, y, size } = eye.grid;
  const camera = createStageCamera({ width: layout.width, height: layout.height }, {
    yaw: 0, pitch, lens: 0, scale: size, x: x + width*size/2, y: y + height*size/2,
  });
  const dusk = (dark: boolean): SceneLook => ({
    background: dark ? C.night : C.sky,
    mood: lightOf(dark, [1.46, 1.24, 1.5], [0.55, 0.55, 0.86]),
    stage: { min: [-6, -4, -6], max: [6, 5, 2] }, whole: true,
  });
  const day = dusk(false), night = dusk(true);
  const foot = -height*rise/2;
  return {
    camera,
    draw(r: Renderer3D, s: Evening) {
      r.begin(camera, r.theme.dark ? night : day);
      const end = s.finish(r.reducedMotion);
      r.material('matte');
      r.box(0, foot-0.25, 0, 60, 0.2, 40, C.hills, 0);
      r.push();
      r.glow(r.reducedMotion ? 0.3 : 0.3 + end);
      for (let i = 0; i < 48; i++) {
        drawDot(r, (hash(i*i+3)-0.5)*17, hash(i+27)*6-2, -6, 0.013 + hash(i*7)*0.015, C.milk);
      }
      r.pop();
      if (r.level !== 'low') {
        r.material('wood');
        for (let side = -1; side <= 1; side += 2) {
          for (let i = 0; i < 7; i++) {
            const at = side*(width/2 + 0.55 + i*0.86);
            const tall = 0.8 + 2.5*hash(i+side*4);
            r.box(at, foot + tall/2, -2, 0.12, tall, 0.12, C.wood, 0);
          }
        }
        r.material('leaf');
        for (let side = -1; side <= 1; side += 2) {
          for (let i = 0; i < 7; i++) {
            const at = side*(width/2 + 0.55 + i*0.86);
            const tall = 0.8 + 2.5*hash(i+side*4);
            r.cone(at, foot + tall, -2, 0.68, tall + 0.5, i%2 ? C.hills : C.hedge);
            drawDot(r, at, foot, -0.45, 0.51, C.hedge);
          }
        }
      }
      // Merge adjacent equal-height columns to avoid coplanar wall, eave and roof seams.
      for (let start = 0; start < width; ) {
        const floors = height - Number(h.board.tiles[start] === '#');
        let endCol = start + 1;
        while (endCol < width && height - Number(h.board.tiles[endCol] === '#') === floors) endCol++;
        const span = endCol - start;
        const top = foot + floors*rise;
        const mid = (start + endCol)/2 - width/2;
        const stepped = floors < height;
        r.material('stone');
        r.box(mid, foot + floors*rise/2, -0.99, stepped ? span - 0.004 : span, floors*rise+0.26, 1.6, C.wall, 0);
        r.material('wood');
        r.box(mid, top+0.073, -0.86, stepped ? span : span + 0.02, 0.11, 1.96, C.wood, 0.02);
        r.material('matte');
        for (let side = -1; side <= 1; side += 2) {
          r.push();
          r.translate(mid, top+0.245, -0.91+side*0.5);
          r.rotateX(side*0.29);
          r.box(0, 0, 0, span, 0.12, 1.1, C.roof, 0);
          r.pop();
        }
        start = endCol;
      }
      for (let col = 0; col < width; col++) {
        const floors = height - Number(h.board.tiles[col] === '#');
        const top = foot + floors*rise;
        const at = col + 0.5 - width/2;
        r.material('stone');
        for (let row = 0; row < floors; row++) {
          r.box(at-0.26, foot + row*rise, -0.185, 0.32, 0.073, 0.025, C.brick, 0);
        }
        if (col === 0) {
          r.box(at, top+0.34, -0.91, 0.28, 0.63, 0.32, C.brick, 0.02);
          r.box(at, top+0.66, -0.91, 0.36, 0.1, 0.4, C.wood, 0.02);
          if (end && !r.reducedMotion) for (let i = 0; i < 3; i++) {
            drawDot(r, at+end*(0.05+i*0.14), top+0.72+end*(0.15+i*0.13), -0.91, end*0.12, C.milk);
          }
        }
        r.material('matte');
        for (let side = -1; side <= 1; side += 2) {
          r.push();
          r.translate(at, top+0.245, -0.91+side*0.5);
          r.rotateX(side*0.29);
          for (let j = -2; j <= 2; j++) {
            r.box(0.2*j, 0.055, 0.02, 0.19, 0.11, 1.12, j%2 ? C.brick : C.tile, 0);
          }
          r.pop();
        }
      }
      for (const i of h.windows) {
        const cx = i%width + 0.5 - width/2;
        const cy = (height/2 - Math.floor(i/width) - 0.5)*rise;
        r.push();
        r.translate(cx, cy, 0);
        windowAt(r, s.room(i, r.reducedMotion, pose));
        r.pop();
      }
    },
  };
}

function windowAt(r: Renderer3D, { gap, light, yawn }: ReturnType<Evening['room']>) {
  r.material('wood');
  r.box(0, 0, -0.14, 0.88, 0.91, 0.15, C.wood, 0.035);
  r.push();
  r.material('matte');
  r.glow(r.reducedMotion ? 0 : light * 0.7);
  r.box(0, 0, -0.057, 0.76, 0.78, 0.024, writeMix(glassInk, C.fold, r.reducedMotion ? C.quietGlass : C.light, light), 0);
  r.pop();
  if (gap > 0) {
    const drop = (1-light)*0.12;
    r.box(0, 0.345-drop/2, -0.015, 0.018, 0.095+drop, 0.016, C.wood, 0);
    r.push();
    r.glow(r.reducedMotion ? 0 : light);
    drawDot(r, 0, 0.295-drop, -0.01, 0.064, writeMix(bulbInk, C.wood, C.milk, light));
    r.pop();
    // In the recess, a bear in a nightshirt leans on the sill.
    r.push();
    r.material('felt');
    r.translate(0, -0.04-yawn*0.035, -0.023);
    r.scale(1, 1, 0.31);
    drawDot(r, 0, -0.27, 0, 0.21, C.hedge);
    for (let side = -1; side <= 1; side += 2) {
      drawDot(r, side*0.145, 0.15, 0, 0.09, C.fur);
      drawDot(r, side*0.145, 0.15, 0.05, 0.055, C.milk);
      drawDot(r, side*0.18, -0.28, 0.17, 0.067, C.fur);
    }
    drawDot(r, 0, 0, 0, 0.21, C.fur);
    drawDot(r, 0, -0.08, 0.163, 0.11, C.milk);
    for (let side = -1; side <= 1; side += 2) {
      if (yawn > 0.25) r.box(side*0.09, 0.035, 0.2, 0.08, 0.023, 0.04, C.ink, 0);
      else drawDot(r, side*0.09, 0.035, 0.19, 0.032, C.ink);
    }
    drawDot(r, 0, -0.052, 0.27, 0.031, C.ink);
    drawDot(r, 0, -0.126, 0.27, 0.014+0.045*yawn, C.ink);
    r.pop();
  }
  const w = 0.39 - 0.31*gap;
  r.material('cloth');
  for (let side = -1; side <= 1; side += 2) {
    r.box(side*(0.39-w/2), 0, 0.092, w, 0.79, 0.04, r.reducedMotion ? C.quietCloth : C.cloth, 0);
    for (const f of folds) r.box(side*(0.39-w*f), 0, 0.12, 0.27*w, 0.78, 0.038, C.fold, 0);
  }
  r.material('wood');
  r.box(0, -0.385, 0, 0.92, 0.085, 0.4, C.milk, 0.018);
  if (light && !r.reducedMotion) r.halo(0, 0.21, 0.15, 0.87, writeAlpha(haloInk, C.light, 0.17*light));
}
