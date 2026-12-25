/** A wooden board on a checked cloth, with small wooden people for pegs. */
import type { Theme } from '../../gl/types';
import type { Renderer3D, SceneLook } from '../../gl3d/types';
import { isAtRest, lightOf, putAround } from '../../tiles/around';
import type { Shown, View } from '../../tiles/game';
import { ease } from '../../tiles/numbers';
import type { Board } from '../../tiles/rules';
import { isPeg, type Pegs } from './rules';
import { TEA_TIME } from './tea';
import { C, colorOf, drawCloth, drawFlat, jumpOf } from './view2d';

let looks: { theme: Theme; look: SceneLook } | null = null;
function lookFor(theme: Theme) {
  if (looks?.theme === theme) return looks.look;
  const { dark } = theme;
  looks = {
    theme,
    look: {
      background: dark ? C.night : C.cloth,
      mood: lightOf(dark, [2.1, 1.8, 1.35], [0.46, 0.46, 0.52]),
      stage: { min: [-7, -0.6, -10], max: [7, 1.8, 8] },
      ...(dark && { lamp: { at: [-3.3, 1.7, -3.4], color: [2.6, 1.6, 0.7], reach: 5 } as const }),
      whole: true,
    },
  };
  return looks.look;
}

export function pegsView(board: Board, rules: Pegs): View {
  const { width, height, tiles } = board;
  const [halfX, halfZ] = [width / 2, height / 2];
  const x3 = (cell: number) => (cell % width) + 0.5 - halfX;
  const z3 = (cell: number) => Math.floor(cell / width) + 0.5 - halfZ;
  const cells = Array.from({ length: tiles.length }, (_, cell) => cell).filter(rules.isHole);

  function drawPeg(r3: Renderer3D, x: number, y: number, z: number, kind: number, { size = 1, lean = 0, turn = 0, isKing = false, isAwake = false }) {
    r3.push();
    r3.translate(x, y, z);
    r3.rotateY(turn);
    r3.rotateX(lean);
    r3.scale(size);
    r3.material('enamel');
    r3.cylinder(0, 0.05, 0, 0.27, 0.1, C.dark[kind]);
    r3.push();
    r3.translate(0, 0.27, 0);
    r3.scale(1, 1.15, 1);
    r3.sphere(0, 0, 0, 0.245, C.pegs[kind]);
    r3.pop();
    r3.material('ceramic');
    r3.sphere(0, 0.6, 0, 0.2, C.face);
    for (const side of [-1, 1]) {
      r3.sphere(side * 0.07, 0.61, 0.18, isAwake ? 0.034 : 0.026, C.eye);
      r3.sphere(side * 0.125, 0.555, 0.14, 0.032, C.cheek);
    }
    r3.material(isKing ? 'brass' : 'felt');
    if (isKing) {
      r3.cylinder(0, 0.78, 0, 0.17, 0.09, C.gold);
      // 1.257: a fifth of a turn.
      for (let i = 0; i < 5; i++) r3.cone(Math.sin(i * 1.257) * 0.13, 0.88, Math.cos(i * 1.257) * 0.13, 0.05, 0.14, C.gold);
      r3.sphere(0, 0.8, 0.165, 0.035, C.pegs[0]);
    } else if (kind === 0) {
      // Four hats, so that the pegs differ without their colours.
      r3.cone(0, 0.85, 0, 0.18, 0.3, C.pegs[0]);
    } else if (kind === 1) {
      r3.cylinder(0, 0.73, 0, 0.24, 0.04, C.pegs[1]);
      r3.cylinder(0, 0.82, 0, 0.14, 0.18, C.pegs[1]);
    } else if (kind === 2) {
      r3.sphere(0, 0.71, -0.015, 0.175, C.pegs[2]);
      r3.sphere(0, 0.89, -0.015, 0.06, C.ring);
    } else {
      r3.cylinder(0, 0.75, 0, 0.19, 0.09, C.pegs[3]);
      r3.sphere(-0.11, 0.84, 0, 0.075, C.pegs[3]);
      r3.sphere(0.11, 0.84, 0, 0.075, C.pegs[3]);
    }
    r3.pop();
  }

  return {
    rim: 0.32,
    high: 0.8,
    draw3d(r3, s: Shown, begin) {
      begin(lookFor(r3.theme));
      const still = r3.reducedMotion;
      const { dark } = r3.theme;
      r3.material('cloth');
      r3.box(0, -0.5, 0, 60, 0.2, 60, dark ? C.night : C.cloth, 0);
      const check = [...(dark ? C.nightCheck : C.check).slice(0, 3), dark ? 0.5 : 0.42] as unknown as typeof C.check;
      for (let i = -8; i <= 8; i++) {
        r3.box(i * 1.5, -0.396, 0, 0.75, 0.006, 40, check, 0);
        r3.box(0, -0.392, i * 1.5, 40, 0.006, 0.75, check, 0);
      }
      putAround(r3, board, -0.39, TEA_TIME, s.time, 7);
      r3.material('wood', 5);
      r3.box(0, -0.24, 0, width + 0.64, 0.32, height + 0.64, C.edge, 0.12);
      r3.box(0, -0.1, 0, width + 0.44, 0.16, height + 0.44, C.board, 0.07);
      for (const cell of cells) {
        const [x, z] = [x3(cell), z3(cell)];
        r3.material('wood', cell % 5);
        r3.box(x, -0.02, z, 0.94, 0.06, 0.94, C.light, 0.03);
        if ('xO'.includes(tiles[cell])) {
          r3.material('brass');
          for (let i = 0; i < 5; i++) {
            r3.push();
            r3.translate(x, 0.014, z);
            r3.rotateY(i * 1.2566);
            r3.rotateX(-Math.PI / 2);
            r3.scale(1, 1, 0.05);
            r3.cone(0, 0.22, 0, 0.17, 0.44, C.star);
            r3.pop();
          }
        }
        r3.material('matte');
        r3.cylinder(x, 0.012, z, 0.16, 0.01, C.hole);
      }
      const isChosen = s.chosen >= 0 && isPeg(s.to, s.chosen);
      if (isChosen) for (const { to } of rules.jumps(s.to, s.chosen)) {
        const beat = still ? 0 : 0.03 * Math.sin(s.time * 5);
        r3.material('enamel');
        r3.cylinder(x3(to), 0.02, z3(to), 0.36 + beat, 0.02, C.ring);
        r3.material('matte');
        r3.cylinder(x3(to), 0.028, z3(to), 0.27 + beat, 0.02, C.hole);
      }
      const t = still ? 1 : ease(s.t);
      const jump = t < 1 ? jumpOf(s.from, s.to, board) : null;
      for (const cell of cells) {
        if (!isPeg(s.to, cell) || cell === jump?.to) continue;
        const [x, z] = [x3(cell), z3(cell)];
        const isMe = cell === s.chosen;
        const hop = still ? 0 : s.joy >= 0 ? Math.abs(Math.sin(s.joy * 9.4)) * 0.3 : isMe ? 0.06 + 0.04 * Math.sin(s.time * 6) : 0;
        // Each one looks around now and then.
        const turn = isAtRest(r3) || isMe ? 0 : 0.35 * Math.sin(s.time * 0.6 + cell * 1.7);
        drawPeg(r3, x, 0.01 + hop, z, colorOf(cell, width), { isKing: s.joy >= 0, isAwake: isMe, turn, size: isMe ? 1.08 : 1 });
        r3.shadow(x, 0.02, z, 0.7, 0.7);
      }
      if (jump) {
        const [x, z] = [x3(jump.from) + (x3(jump.to) - x3(jump.from)) * t, z3(jump.from) + (z3(jump.to) - z3(jump.from)) * t];
        const up = 4 * t * (1 - t);
        drawPeg(r3, x, 0.01 + 0.95 * up, z, colorOf(jump.to, width), { isAwake: true });
        r3.shadow(x, 0.02, z, 0.6, 0.6);
        // The other one ducks, then goes away.
        const left = t < 0.4 ? 1 : Math.max(0, 1 - (t - 0.4) * 2);
        if (left > 0.05) drawPeg(r3, x3(jump.over), 0.01, z3(jump.over), colorOf(jump.over, width), { size: left, turn: (1 - left) * 5 });
      }
      // A candle in the evening, beside the board.
      const [cx, cz] = [-halfX - 1.1, -halfZ + 0.2];
      if (dark) {
        r3.material('enamel');
        r3.cylinder(cx, -0.34, cz, 0.42, 0.08, C.gold);
        r3.material('ceramic');
        r3.cylinder(cx, 0, cz, 0.17, 0.62, C.ring);
        const flicker = isAtRest(r3) ? 0 : 0.03 * Math.sin(s.time * 11) + 0.02 * Math.sin(s.time * 17);
        r3.push();
        r3.glow(1);
        r3.cone(cx, 0.45, cz, 0.06, 0.24 + flicker, C.star);
        r3.pop();
        r3.halo(cx, 0.45, cz, 1.6 + flicker * 4, [1, 0.7, 0.3, 0.45]);
      }
    },
    ground2d: drawCloth,
    draw2d: (r, s, grid) => drawFlat(r, s, grid, board, rules),
  };
}
