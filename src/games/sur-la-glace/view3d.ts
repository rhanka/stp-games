/** A frozen lake among the snow: firs, fish, an igloo with its light, and a penguin on its belly. */
import { mix, withAlpha } from '../../gl/color';
import type { Color, Theme } from '../../gl/types';
import type { Renderer3D, SceneLook } from '../../gl3d/types';
import type { Shown, View } from '../../tiles/game';
import { type Board, cellAt } from '../../tiles/rules';
import type { Ice } from './rules';
import { C, drawFlat, drawSnow, hash, isGoneNow, placeOf } from './view2d';

const HALF_TURN = Math.PI;
const FACING = [HALF_TURN, HALF_TURN / 2, 0, -HALF_TURN / 2] as const;
let looks: { theme: Theme; look: SceneLook } | null = null;
function lookFor(theme: Theme) {
  if (looks?.theme === theme) return looks.look;
  const { dark } = theme;
  looks = {
    theme,
    look: {
      background: dark ? C.night : mix(C.snow, C.snowShade, 0.35),
      light: dark ? [0.5, 0.85, 0.3] : [-0.6, 0.7, 0.45],
      stage: { min: [-6.5, -0.6, -7], max: [6.5, 2, 6.5] },
      fog: { near: 9, far: 28 },
      whole: true,
    },
  };
  return looks.look;
}

export function iceView(board: Board, rules: Ice): View {
  const { width, height, tiles } = board;
  const [halfX, halfZ] = [width / 2, height / 2];
  const x3 = (cell: number) => (cell % width) + 0.5 - halfX;
  const z3 = (cell: number) => Math.floor(cell / width) + 0.5 - halfZ;
  const home = tiles.indexOf('x');

  function drawFir(r3: Renderer3D, x: number, y: number, z: number, size: number, turn: number) {
    r3.push();
    r3.translate(x, y, z);
    r3.rotateY(turn);
    r3.scale(size);
    r3.material('wood');
    r3.cylinder(0, 0.08, 0, 0.09, 0.18, C.trunk);
    r3.material('leaf');
    for (const [at, radius, high] of [[0.33, 0.42, 0.42], [0.58, 0.33, 0.38], [0.81, 0.23, 0.34]]) r3.cone(0, at, 0, radius, high, at === 0.58 ? C.firLight : C.fir);
    // Snow on the branches.
    r3.material('matte');
    r3.cone(0, 0.93, 0, 0.12, 0.17, C.igloo);
    for (let i = 0; i < 4; i++) r3.sphere(Math.sin(i * 1.7) * 0.27, 0.27, Math.cos(i * 1.7) * 0.27, 0.075, C.igloo);
    r3.pop();
  }

  function drawFish3d(r3: Renderer3D, x: number, z: number, s: Shown, cell: number) {
    const time = r3.reducedMotion ? 0 : s.time;
    r3.push();
    r3.translate(x, 0.32 + 0.05 * Math.sin(time * 2.4 + cell), z);
    r3.rotateY(0.5 * Math.sin(time * 1.3 + cell));
    r3.material('enamel');
    r3.push();
    r3.scale(1.25, 0.85, 0.5);
    r3.sphere(0.04, 0, 0, 0.21, C.fish);
    r3.pop();
    r3.push();
    r3.translate(-0.3, 0, 0);
    r3.rotateZ(-HALF_TURN / 2);
    r3.scale(1, 1, 0.35);
    r3.cone(0, 0, 0, 0.16, 0.2, C.fin);
    r3.pop();
    r3.box(0.02, 0.17, 0, 0.16, 0.08, 0.03, C.fin, 0.01);
    r3.material('ceramic');
    for (const side of [-1, 1]) r3.sphere(0.2, 0.04, side * 0.075, 0.028, C.eye);
    r3.pop();
    r3.shadow(x, 0.012, z, 0.5, 0.35);
  }

  function drawIgloo(r3: Renderer3D, x: number, z: number, isReady: boolean) {
    r3.push();
    r3.translate(x, 0, z);
    r3.material('matte');
    r3.push();
    r3.scale(1, 0.92, 1);
    r3.sphere(0, 0, 0, 0.47, C.igloo);
    r3.pop();
    for (const [y, radius] of [[0.13, 0.462], [0.27, 0.392]]) r3.cylinder(0, y, 0, radius, 0.014, C.block);
    for (let i = 0; i < 7; i++) {
      r3.push();
      r3.rotateY(i * 0.9 + 0.45);
      r3.box(0, 0.2, 0.432, 0.012, 0.13, 0.012, C.block, 0);
      r3.pop();
    }
    r3.cylinder(0, 0.1, 0.4, 0.2, 0.24, C.igloo);
    r3.push();
    r3.translate(0, 0.12, 0.55);
    r3.rotateX(HALF_TURN / 2);
    r3.cylinder(0, 0, 0, 0.17, 0.1, C.block);
    r3.pop();
    r3.push();
    r3.translate(0, 0.12, 0.602);
    r3.rotateX(HALF_TURN / 2);
    if (isReady) r3.glow(0.9);
    r3.cylinder(0, 0, 0, 0.125, 0.012, isReady ? C.glow : C.door);
    r3.pop();
    r3.pop();
    if (isReady) r3.halo(x, 0.14, z + 0.68, 1.1, [1, 0.75, 0.3, 0.4]);
  }

  function drawPenguin(r3: Renderer3D, s: Shown, x: number, z: number) {
    const still = r3.reducedMotion;
    const isJoy = s.joy >= 0;
    const isSliding = s.t < 1 && !still;
    // It lies down for the slide and gets up at the end of it.
    const lie = isSliding ? Math.min(1, s.t * 6, (1 - s.t) * 5) : 0;
    const wave = still ? 0 : isJoy ? Math.sin(s.joy * 30) : 0.12 * Math.sin(s.time * 2);
    r3.push();
    r3.translate(x, isJoy && !still ? Math.abs(Math.sin(s.joy * 9.4)) * 0.3 : 0, z);
    r3.rotateY(isJoy ? 0 : FACING[s.dir]);
    r3.translate(0, lie * 0.17, -lie * 0.2);
    r3.rotateX(lie * 1.35);
    r3.material('satin');
    r3.push();
    r3.translate(0, 0.3, 0);
    r3.scale(1, 1.28, 0.95);
    r3.sphere(0, 0, 0, 0.225, C.back);
    r3.sphere(0, -0.01, 0.05, 0.19, C.belly);
    r3.pop();
    r3.sphere(0, 0.64, 0, 0.17, C.back);
    for (const side of [-1, 1]) {
      r3.sphere(side * 0.06, 0.645, 0.078, 0.105, C.belly);
      r3.push();
      r3.translate(side * 0.21, 0.45, 0);
      r3.rotateZ(side * (isJoy ? 1.9 + 0.4 * wave : 0.35 + lie * 0.7 + 0.2 * wave));
      r3.scale(0.4, 1.4, 0.9);
      r3.sphere(0, -0.09, 0, 0.12, C.back);
      r3.pop();
    }
    r3.material('ceramic');
    for (const side of [-1, 1]) {
      r3.sphere(side * 0.068, 0.68, 0.17, 0.024, C.eye);
      r3.box(side * 0.1, 0.03, 0.08, 0.14, 0.05, 0.2, C.beak, 0.02);
    }
    r3.push();
    r3.translate(0, 0.625, 0.22);
    r3.rotateX(HALF_TURN / 2);
    r3.cone(0, 0, 0, 0.05, 0.15, C.beak);
    r3.pop();
    // A green scarf that flies behind.
    r3.material('cloth');
    r3.cylinder(0, 0.515, 0, 0.175, 0.085, C.scarf);
    r3.push();
    r3.translate(0.09, 0.5, -0.16);
    r3.rotateX(isSliding ? 0.2 : 0.5 + 0.1 * wave);
    r3.box(0, -0.1, 0, 0.1, 0.24, 0.035, C.scarf, 0.01);
    r3.box(0, -0.2, 0, 0.102, 0.05, 0.037, C.scarfDark, 0.01);
    r3.pop();
    r3.pop();
    r3.shadow(x, 0.012, z, 0.62, 0.62);
  }

  return {
    rim: 0.32,
    high: 0.9,
    draw3d(r3, s, begin) {
      begin(lookFor(r3.theme));
      const still = r3.reducedMotion;
      const { dark } = r3.theme;
      const snow: Color = dark ? C.nightSnow : C.snow;
      r3.material('matte');
      r3.box(0, -0.3, 0, 70, 0.2, 70, dark ? C.night : mix(C.snow, C.snowShade, 0.35), 0);
      // The bank around the lake, and firs further away.
      for (const side of [-1, 1]) {
        r3.box(0, -0.06, side * (halfZ + 0.19), width + 0.68, 0.36, 0.34, snow, 0.12);
        r3.box(side * (halfX + 0.19), -0.06, 0, 0.34, 0.36, height + 0.68, snow, 0.12);
      }
      for (let i = 0; i < 9; i++) {
        const side = i % 2 ? 1 : -1;
        if (i < 6) drawFir(r3, side * (halfX + 1.1 + hash(i) * 1.8), -0.2, -halfZ - 1.6 + (i * (height + 2)) / 6, 1.15 + 0.5 * hash(i + 4), i);
        else drawFir(r3, (i - 7) * 2.1 + 0.4, -0.2, -halfZ - 1.3 - hash(i), 1.2 + 0.4 * hash(i), i);
      }
      const at = placeOf(s, width, still);
      for (let cell = 0; cell < tiles.length; cell++) {
        const [x, z, tile] = [x3(cell), z3(cell), tiles[cell]];
        if (tile === 't') {
          if (isGoneNow(s, rules, cell, at, still, 0.6)) {
            r3.material('water');
            r3.box(x, -0.12, z, 0.98, 0.04, 0.98, C.water, 0);
            r3.material('matte');
            for (let i = 0; i < 3; i++) {
              r3.push();
              r3.translate(x + (hash(cell + i) - 0.5) * 0.55, -0.085 + (still ? 0 : 0.012 * Math.sin(s.time * 2 + i)), z + (hash(cell + i + 40) - 0.5) * 0.55);
              r3.rotateY(hash(cell + i + 9) * 3);
              r3.box(0, 0, 0, 0.22, 0.03, 0.16, C.thin, 0.01);
              r3.pop();
            }
            continue;
          }
          r3.material('ceramic');
          r3.box(x, -0.06, z, 0.985, 0.12, 0.985, C.thin, 0.01);
          r3.material('matte');
          for (const [dx, dz, turn, long] of [[-0.2, -0.13, 1.1, 0.42], [-0.03, 0.18, -0.2, 0.44], [0.2, 0.04, -1.3, 0.44], [0.13, -0.22, 0.25, 0.4]]) {
            r3.push();
            r3.translate(x + dx, 0.002, z + dz);
            r3.rotateY(turn);
            r3.box(0, 0, 0, 0.03, 0.008, long, C.crack, 0);
            r3.pop();
          }
          continue;
        }
        r3.material('ceramic');
        r3.box(x, -0.06, z, 0.985, 0.12, 0.985, C.ice[Math.floor(hash(cell + 7) * 3)], 0.01);
        if (tile === '#') drawFir(r3, x, 0, z, 0.98, hash(cell) * 3);
        else if (tile === 's') {
          r3.material('matte');
          for (const [dx, dz, radius] of [[-0.16, -0.12, 0.28], [0.18, -0.08, 0.26], [0, 0.17, 0.29], [0.02, 0, 0.3]]) {
            r3.push();
            r3.translate(x + dx, 0, z + dz);
            r3.scale(1, 0.42, 1);
            r3.sphere(0, 0, 0, radius, C.igloo);
            r3.pop();
          }
        } else if (tile === 'f' && !isGoneNow(s, rules, cell, at, still)) drawFish3d(r3, x, z, s, cell);
        else if (hash(cell + 31) < 0.4 && tile === '.') {
          r3.push();
          r3.translate(x, 0.002, z);
          r3.rotateY(0.8);
          r3.box(-0.1, 0, 0, 0.04, 0.004, 0.42, withAlpha(C.shine, 0.7), 0);
          r3.box(0.02, 0, 0.05, 0.03, 0.004, 0.24, withAlpha(C.shine, 0.7), 0);
          r3.pop();
        }
      }
      drawIgloo(r3, x3(home), z3(home) - 0.02, rules.fish.every((one) => isGoneNow(s, rules, one, at, still)));
      // At home, it comes out in front of the igloo; else it stands on the way.
      const [x, z] = [at.x + 0.5 - halfX, at.y + 0.5 - halfZ];
      const isHome = cellAt(s.to, 0) === home && s.t > 0.7 && rules.isDone(s.to);
      drawPenguin(r3, s, x, z + (isHome ? 0.72 : 0));
      if (!still) for (let i = 0; i < 24; i++) {
        const y = 3 - ((hash(i + 200) * 3 + s.time * (0.35 + 0.25 * hash(i))) % 3.2);
        r3.sphere((hash(i + 100) - 0.5) * (width + 5) + 0.2 * Math.sin(s.time + i), y, (hash(i + 150) - 0.5) * (height + 4), 0.022, C.igloo);
      }
    },
    ground2d: drawSnow,
    draw2d: (r, s, grid) => drawFlat(r, s, grid, board, rules),
  };
}
