/** A small wooden quay in the morning, with the sea around it and a boat that waits for its crates. */
import { mix, withAlpha } from '../../gl/color';
import type { Color, Theme } from '../../gl/types';
import type { Renderer3D, SceneLook } from '../../gl3d/types';
import { isAtRest, lightOf, putAround } from '../../tiles/around';
import type { Shown, View } from '../../tiles/game';
import { ease, hash } from '../../tiles/numbers';
import type { Board } from '../../tiles/rules';
import type { Quay } from './rules';
import { drawGull, HARBOUR } from './harbour';
import { between, C, drawFlat, drawGround } from './view2d';

const HALF_TURN = Math.PI;
/** Angle of a figure that looks to the south at 0, for each way. */
const FACING = [HALF_TURN, HALF_TURN / 2, 0, -HALF_TURN / 2] as const;
let looks: { theme: Theme; look: SceneLook; sea: Color } | null = null;
function lookFor(theme: Theme) {
  if (looks?.theme === theme) return looks;
  const { dark } = theme;
  const sea = dark ? C.night : C.sea;
  looks = {
    theme, sea,
    look: {
      background: mix(sea, dark ? [0.02, 0.05, 0.12, 1] : [0.85, 0.95, 0.95, 1], 0.3),
      mood: lightOf(dark, [2.3, 1.95, 1.45]),
      stage: { min: [-7, -0.8, -10], max: [7, 2, 8] },
      // The lantern of the quay, in the evening.
      ...(dark && { lamp: { at: [-3.4, 1.9, -3.6], color: [2.4, 1.5, 0.6], reach: 4.5 } as const }),
      whole: true,
    },
  };
  return looks;
}

export function quayView(board: Board, rules: Quay): View {
  const { width, height } = board;
  const cells = Array.from({ length: width * height }, (_, cell) => cell);
  const x3 = (cell: number) => (cell % width) + 0.5 - width / 2;
  const z3 = (cell: number) => Math.floor(cell / width) + 0.5 - height / 2;
  const [halfX, halfZ] = [width / 2, height / 2];

  function drawCrate(r3: Renderer3D, x: number, z: number, isDone: boolean, lift: number) {
    const [wood, slat] = isDone ? [C.done, C.doneSlat] : [C.crate, C.slat];
    r3.push();
    r3.translate(x, lift, z);
    r3.material('wood', Math.floor(hash(Math.round(x * 7 + z * 31) + 400) * 9));
    r3.box(0, 0.39, 0, 0.72, 0.72, 0.72, wood, 0.01);
    for (const a of [-0.35, 0.35]) {
      for (const b of [-0.35, 0.35]) {
        r3.box(a, 0.39, b, 0.11, 0.78, 0.11, slat, 0.02);
        r3.box(0, 0.39 + a, b, 0.6, 0.1, 0.1, slat, 0.02);
        r3.box(a, 0.39 + b, 0, 0.1, 0.1, 0.6, slat, 0.02);
      }
    }
    // One plank across the front, and on the top a cross, or the round seal of a crate that has arrived.
    r3.push();
    r3.translate(0, 0.39, 0.355);
    r3.rotateZ(0.785);
    r3.box(0, 0, 0, 0.82, 0.09, 0.04, slat, 0.01);
    r3.pop();
    if (isDone) {
      r3.material('enamel');
      r3.cylinder(0, 0.765, 0, 0.2, 0.04, C.mark);
      r3.push();
      r3.translate(0, 0.79, 0);
      r3.rotateY(0.6);
      r3.box(-0.07, 0, 0.03, 0.06, 0.03, 0.12, C.tick, 0.01);
      r3.rotateY(-1.5);
      r3.box(0.05, 0, 0.05, 0.06, 0.03, 0.22, C.tick, 0.01);
      r3.pop();
    }
    r3.pop();
  }

  function drawPorter(r3: Renderer3D, s: Shown, x: number, z: number, isPushing: boolean) {
    const isWalking = s.t < 1 && !r3.reducedMotion;
    const swing = isWalking ? Math.sin((s.time * 13) % (2 * Math.PI)) : 0;
    const hop = s.joy >= 0 && !r3.reducedMotion ? Math.abs(Math.sin(s.joy * 9.4)) * 0.28 : 0;
    // A pale ring with a dark edge: on a large board of a phone, it shows at once where the small otter is.
    r3.material('matte');
    r3.cylinder(x, 0.028, z, 0.43, 0.012, C.eye);
    r3.cylinder(x, 0.034, z, 0.36, 0.014, C.jersey);
    r3.push();
    r3.translate(x, hop, z);
    r3.rotateY(s.joy >= 0 ? 0 : FACING[s.dir]);
    if (isPushing) r3.rotateX(0.16);
    r3.material('rubber');
    r3.sphere(-0.11, 0.07 + Math.max(0, swing) * 0.06, 0.03 + swing * 0.09, 0.085, C.boot);
    r3.sphere(0.11, 0.07 + Math.max(0, -swing) * 0.06, 0.03 - swing * 0.09, 0.085, C.boot);
    // A yellow oilskin, open on a striped jersey.
    r3.material('rubber');
    r3.push();
    r3.translate(0, 0.32, 0);
    r3.scale(1, 1.06, 0.92);
    r3.sphere(0, 0, 0, 0.23, C.coat);
    r3.pop();
    r3.cylinder(0, 0.15, 0, 0.225, 0.09, C.coat);
    r3.material('cloth');
    for (let i = 0; i < 4; i++) r3.cylinder(0, 0.475 + i * 0.03, 0.012, 0.155 - i * 0.006, 0.03, i % 2 ? C.stripe2 : C.jersey);
    const reach = isPushing ? 0.3 : 0.1;
    const lift = s.joy >= 0 ? 0.62 : isPushing ? 0.42 : 0.3;
    for (const side of [-1, 1]) {
      r3.material('rubber');
      r3.sphere(side * 0.22, 0.42, 0.05, 0.08, C.coat);
      r3.material('fur');
      r3.sphere(side * (s.joy >= 0 ? 0.28 : 0.22), lift, reach - side * swing * 0.05, 0.07, C.fur);
      r3.sphere(side * 0.185, 0.735, -0.01, 0.038, C.fur);
    }
    // The tail of an otter, long and thick.
    r3.push();
    r3.translate(0, 0.14, -0.2);
    r3.rotateX(-0.5);
    r3.rotateY(swing * 0.25);
    r3.scale(0.5, 0.42, 1.5);
    r3.sphere(0, 0, -0.1, 0.17, C.fur);
    r3.pop();
    r3.push();
    r3.translate(0, 0.69, 0.01);
    r3.scale(1.08, 0.92, 1);
    r3.sphere(0, 0, 0, 0.185, C.fur);
    r3.pop();
    // The pale face of a sea otter.
    r3.sphere(0, 0.675, 0.055, 0.155, C.furLight);
    for (const side of [-1, 1]) r3.sphere(side * 0.05, 0.645, 0.165, 0.062, C.jersey);
    r3.material('ceramic');
    r3.sphere(0, 0.685, 0.215, 0.034, C.nose);
    for (const side of [-1, 1]) r3.sphere(side * 0.085, 0.735, 0.185, 0.024, C.eye);
    // A yellow rain hat, lower on the neck: seen from above, nothing else on the quay has its shape nor its colour.
    r3.translate(0, 0.79, -0.05);
    r3.rotateX(-0.22);
    r3.material('rubber');
    r3.cylinder(0, 0, 0, 0.29, 0.03, C.coatDark);
    r3.cylinder(0, 0.02, 0, 0.275, 0.03, C.coat);
    r3.scale(1, 0.75, 1);
    r3.sphere(0, 0.05, 0, 0.18, C.coat);
    r3.pop();
  }

  function drawBoat(r3: Renderer3D, s: Shown) {
    const still = isAtRest(r3);
    // Once everything is on board, it leaves.
    const away = s.joy > 0.35 && !r3.reducedMotion ? ((s.joy - 0.35) / 0.65) ** 2 * 5 : 0;
    r3.push();
    r3.translate(0.4 + away, -0.42 + (still ? 0 : 0.035 * Math.sin(s.time * 1.3)), -halfZ - 1.55);
    r3.rotateZ(still ? 0 : 0.02 * Math.sin(s.time * 0.9));
    r3.material('enamel');
    r3.box(0, 0.18, 0, 2.5, 0.5, 0.95, C.hull, 0.18);
    r3.box(0, 0.42, 0, 2.62, 0.1, 1.05, C.stripe, 0.05);
    r3.box(1.32, 0.3, 0, 0.5, 0.42, 0.62, C.hull, 0.2);
    r3.box(-0.55, 0.78, 0, 0.8, 0.62, 0.66, C.cabin, 0.06);
    r3.box(-0.55, 1.12, 0, 0.94, 0.09, 0.8, C.roof, 0.04);
    r3.material('glass');
    for (const x of [-0.75, -0.38]) r3.box(x, 0.86, 0.33, 0.24, 0.22, 0.03, C.glass, 0.03);
    r3.material('enamel');
    r3.cylinder(-0.7, 1.34, 0, 0.12, 0.4, C.funnel);
    r3.cylinder(-0.7, 1.5, 0, 0.13, 0.08, C.stripe);
    r3.material('wood');
    r3.cylinder(0.55, 1.0, 0, 0.035, 1.2, C.post);
    r3.material('cloth');
    r3.box(0.72, 1.48 + (still ? 0 : 0.02 * Math.sin(s.time * 5)), 0, 0.32, 0.18, 0.02, C.flag, 0.01);
    if (s.joy >= 0 && !still) {
      r3.material('matte');
      for (let i = 0; i < 3; i++) {
        const age = s.joy * 3 - i * 0.6;
        if (age > 0 && age < 1.4) r3.sphere(-0.7 - age * 0.35, 1.6 + age * 0.45, 0, 0.09 + age * 0.09, C.smoke);
      }
    }
    r3.pop();
  }

  return {
    rim: 0.32,
    high: 0.75,
    draw3d(r3, s, begin) {
      const { look, sea } = lookFor(r3.theme);
      begin(look);
      const still = isAtRest(r3);
      r3.material('water');
      r3.box(0, -0.72, 0, 70, 0.2, 70, sea, 0);
      r3.material('matte');
      for (let i = 0; i < 9; i++) {
        // A line of foam that comes and goes.
        const swell = still ? 0.5 : 0.5 + 0.5 * Math.sin(s.time * 0.8 + i * 1.9);
        const [x, z] = [(hash(i + 3) - 0.5) * (width + 9), i % 2 ? halfZ + 0.9 + hash(i) * 2 : -halfZ - 2.9 - hash(i) * 3];
        r3.box(x, -0.612, z, 0.5 + swell * 0.5, 0.012, 0.05, withAlpha(C.foam, 0.3 + 0.4 * swell), 0);
      }
      drawBoat(r3, s);
      putAround(r3, board, -0.62, HARBOUR, s.time, 11);
      // One of the gulls watches from a post, and a rope hangs along the quay.
      r3.push();
      r3.translate(-halfX - 0.2, 0.39, -halfZ - 0.2);
      r3.rotateY(0.7 + (still ? 0 : 0.5 * Math.sin(s.time * 0.5)));
      drawGull(r3, null);
      r3.pop();
      r3.material('straw');
      for (let i = 0; i < 24; i++) {
        const at = (i + 0.5) / 12 - 1;
        const slope = 0.5 * at * Math.abs(at);
        r3.push();
        r3.translate(at * (halfX + 0.1), -0.02 - 0.32 * (1 - at * at), halfZ + 0.36);
        r3.rotateZ(slope);
        r3.box(0, 0, 0, (width + 0.4) / 23, 0.055, 0.055, C.rope, 0.02);
        r3.pop();
      }

      // The quay: planks from side to side, on posts.
      r3.material('wood', 2);
      for (const side of [-1, 1]) {
        r3.box(0, -0.14, side * (halfZ + 0.155), width + 0.62, 0.24, 0.31, C.beam, 0.03);
        r3.box(side * (halfX + 0.155), -0.14, 0, 0.31, 0.24, height + 0.62, C.beam, 0.03);
        for (const other of [-1, 1]) {
          r3.cylinder(side * (halfX + 0.2), -0.2, other * (halfZ + 0.2), 0.16, 1.1, C.post);
          r3.cylinder(side * (halfX + 0.2), 0.36, other * (halfZ + 0.2), 0.18, 0.06, C.slat);
        }
      }
      for (let row = 0; row < height; row++) {
        r3.material('wood', row + 1);
        for (let half = 0; half < 2; half++) {
          const z = row - halfZ + 0.25 + half * 0.5;
          r3.box(0, -0.08, z, width, 0.16, 0.485, C.plank[(row * 2 + half) % 3], 0.012);
        }
      }
      // Thin lines between the columns: the tiles can be counted.
      r3.material('matte');
      for (let column = 1; column < width; column++) r3.box(column - halfX, 0.002, 0, 0.018, 0.006, height, withAlpha(C.beam, 0.5), 0);

      for (const cell of cells) {
        const [x, z] = [x3(cell), z3(cell)];
        if (rules.isMark(cell)) {
          r3.material('matte');
          r3.box(x, 0.008, z, 0.84, 0.014, 0.84, C.markEdge, 0.005);
          r3.box(x, 0.016, z, 0.7, 0.014, 0.7, C.mark, 0.005);
          for (const turn of [0.785, -0.785]) {
            r3.push();
            r3.translate(x, 0.026, z);
            r3.rotateY(turn);
            r3.box(0, 0, 0, 0.66, 0.012, 0.13, C.markEdge, 0.004);
            r3.pop();
          }
        }
        if (rules.isFree(cell)) continue;
        const [tall, seed] = [0.5 + 0.12 * hash(cell + 11), hash(cell + 5)];
        r3.material('wood', cell % 7);
        r3.cylinder(x, tall / 2, z, 0.38, tall, mix(C.barrel, C.beam, seed * 0.45));
        r3.cylinder(x, tall / 2, z, 0.415, tall * 0.42, mix(C.barrel, C.beam, seed * 0.45));
        r3.cylinder(x, tall + 0.005, z, 0.31, 0.03, C.lid);
        r3.material('steel');
        for (const at of [0.16, 0.84]) r3.cylinder(x, tall * at, z, 0.4, 0.06, C.hoop);
      }

      const t = still ? 1 : ease(s.t);
      const { crates, porter } = between(s.from, s.to, t);
      let isPushing = false;
      crates.forEach(({ cell, to, t: way }, i) => {
        const isDone = rules.isMark(way > 0.5 ? to : cell);
        if (cell !== to) isPushing = true;
        const [x, z] = [x3(cell) + (x3(to) - x3(cell)) * way, z3(cell) + (z3(to) - z3(cell)) * way];
        const lift = s.joy >= 0 && !still ? Math.max(0, Math.sin((s.joy * 3 - i * 0.22) * Math.PI)) * (s.joy * 3 - i * 0.22 < 1 ? 0.16 : 0) : 0;
        drawCrate(r3, x, z, isDone, lift);
        r3.shadow(x, 0.02, z, 0.95, 0.95);
      });
      const [px, pz] = [x3(porter.cell) + (x3(porter.to) - x3(porter.cell)) * t, z3(porter.cell) + (z3(porter.to) - z3(porter.cell)) * t];
      r3.shadow(px, 0.02, pz, 0.6, 0.6);
      drawPorter(r3, s, px, pz, isPushing && s.t < 1);
    },

    ground2d: drawGround,
    draw2d: (r, s, grid) => drawFlat(r, s, grid, board, rules),
  };
}
