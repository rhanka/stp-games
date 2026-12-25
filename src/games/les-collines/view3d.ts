/** The meadow in spring: a lawn under the cards, a path that comes into flower, a marmot in its burrow, and round hills with trees far away. */
import type { Color, Theme } from '../../gl/types';
import type { BoardSize } from '../../gl3d/board/board';
import { lathe, type Mesh } from '../../gl3d/shapes';
import type { Renderer3D, SceneLook } from '../../gl3d/types';
import { DAYLIGHT, NIGHT } from '../../grids/outdoors';
import type { Setting } from '../../patience/view3d';
import { C, drawBoard, grown, HILL_X, MARMOT, outOf, PATH, SIGN } from './view';

/** Softer than on the grids: under a stronger sun the paper of a covered card looks as white as that of a free one. */
const NOON = { ...DAYLIGHT, key: { ...DAYLIGHT.key, color: [1.15, 0.99, 0.71] as const }, sky: [0.5, 0.54, 0.66] as const };
const EVENING = { ...NIGHT, key: { ...NIGHT.key, color: [0.57, 0.66, 1.05] as const }, sky: [0.51, 0.56, 0.95] as const };
/** Of the meadow around the lawn. */
const LOW = -0.07;

const once = (make: () => Mesh) => {
  let mesh: Mesh | null = null;
  return () => (mesh ??= make());
};
const hill = once(() => lathe([[0, 0], [1, 0], [0.88, 0.32], [0.55, 0.78], [0.2, 0.97], [0, 1]], 20));
const round = once(() => lathe([[0, 0], [0.7, 0.06], [1, 0.42], [0.8, 0.82], [0, 1]], 10));
/** Six petals around a heart, one unit wide. */
const petal = once(() => lathe([[0, 0], [1, 0.3], [0.7, 1], [0, 1]], 6));

function look({ dark }: Theme, { columns, rows }: BoardSize): SceneLook {
  return { mood: dark ? EVENING : NOON, whole: true, stage: { min: [-columns / 2 - 8, LOW, -rows / 2 - 7], max: [columns / 2 + 8, 3.6, rows / 2 + 3] } };
}

function put(r3: Renderer3D, mesh: Mesh, x: number, y: number, z: number, wide: number, high: number, deep: number, color: Color): void {
  r3.push();
  r3.translate(x, y, z);
  r3.scale(wide, high, deep);
  r3.mesh(mesh, 0, 0, 0, color);
  r3.pop();
}
function drawFlower(r3: Renderer3D, x: number, y: number, z: number, size: number, color: Color): void {
  for (let i = 0; i < 6; i++) put(r3, petal(), x + Math.cos(i * 1.047) * size * 0.6, y, z + Math.sin(i * 1.047) * size * 0.6, size * 0.4, size * 0.22, size * 0.4, color);
  put(r3, petal(), x, y + size * 0.1, z, size * 0.38, size * 0.3, size * 0.38, C.heart);
}
function drawTree(r3: Renderer3D, x: number, z: number, size: number): void {
  r3.material('wood', size * 7);
  r3.cylinder(x, LOW + 0.4 * size, z, 0.15 * size, 0.9 * size, C.trunk);
  r3.material('leaf', size * 9);
  put(r3, round(), x, LOW + 0.65 * size, z, 0.85 * size, 1.5 * size, 0.85 * size, C.leaf[0]);
  put(r3, round(), x - 0.3 * size, LOW + 1.1 * size, z + 0.25 * size, 0.55 * size, 1 * size, 0.55 * size, C.leaf[1]);
}

function still(r3: Renderer3D, { columns, rows }: BoardSize): void {
  r3.material('grass', 1);
  r3.box(0, LOW - 0.3, 0, 90, 0.6, 90, C.meadow, 0);
  for (const [x, z, wide, deep, high, color] of [[-9, -15, 8, 5, 3.2, 0], [5, -18, 10, 5, 3.8, 1], [17, -12, 7, 6, 2.6, 0], [-18, -3, 6, 7, 2.2, 1], [17, 6, 5, 6, 1.6, 0], [-16, 10, 5, 5, 1.4, 0]]) {
    put(r3, hill(), x, LOW - 0.1, z, wide, high, deep, color ? C.meadow : C.meadowDark);
  }
  const [side, back] = [columns / 2, rows / 2];
  for (let i = 0; i < 70; i++) {
    // Whole steps over two primes: no place comes twice before all have come.
    const [x, z] = [(((i * 137) % 101) / 101 - 0.5) * 26, (((i * 61) % 97) / 97 - 0.5) * 22];
    if (Math.abs(x) < side + 0.6 && Math.abs(z) < back + 0.5) continue;
    if (i % 3) r3.cone(x, LOW + 0.13, z, 0.09, 0.28, C.meadowDark);
    else drawFlower(r3, x, LOW + 0.05, z, 0.17, i % 2 ? C.white : C.petals[i % 5]);
  }
  for (const [x, z, size] of [[-side - 1.7, -3.6, 1.3], [-side - 3.4, -1.2, 1.6], [-side - 2.2, 2.2, 1.1], [side + 1.8, -2.6, 1.4], [side + 3.6, 0.6, 1.7], [side + 2, 3.4, 1], [-3.4, -back - 2, 1.2], [-1.2, -back - 3.4, 1.4], [3.2, -back - 1.9, 1.3]]) drawTree(r3, x, z, size);
  // The lawn, with a border of sand.
  r3.material('earth', 2);
  r3.box(0, -0.035, 0, columns + 0.26, 0.06, rows + 0.26, C.edge, 0.02);
  r3.material('felt', 3);
  r3.box(0, -0.028, 0, columns + 0.06, 0.056, rows + 0.06, C.lawn, 0);
}

/** It looks out of its burrow, then stands beside it. */
function drawMarmot(r3: Renderer3D, out: number, hop: number, turn: number, blink: boolean): void {
  const part = (x: number, y: number, z: number, wide: number, high: number, deep: number, color: Color) => put(r3, round(), x, y, z, wide, high, deep, color);
  r3.material('earth', 4);
  part(0, -0.04, 0, 0.55, 0.16, 0.42, C.mound);
  r3.material('matte');
  r3.cylinder(0, 0.1, 0.02, 0.32, 0.04, C.soil);
  r3.material('enamel');
  if (out === 0 && !blink) for (const side of [-1, 1]) r3.sphere(side * 0.11, 0.12, 0.02, 0.045, C.white);
  r3.push();
  r3.translate(0, [-0.62, -0.3, 0.1][out] + hop, 0.02);
  r3.rotateY(turn);
  // Its nose is up: it looks at who plays.
  r3.rotateX(-0.38);
  if (out > 0) {
    r3.material('fur');
    part(0, 0, 0, 0.27, 0.72, 0.24, C.fur);
    part(0, 0.08, 0.1, 0.18, 0.5, 0.18, C.belly);
    for (const side of [-1, 1]) {
      part(side * 0.23, 0.26, 0.08, 0.075, 0.27, 0.09, C.furDark);
      if (out === 2) part(side * 0.14, -0.02, 0.16, 0.1, 0.09, 0.16, C.furDark);
      part(side * 0.19, 0.93, 0, 0.08, 0.13, 0.06, C.furDark);
    }
    part(0, 0.56, 0.04, 0.26, 0.45, 0.25, C.fur);
    part(0, 0.6, 0.19, 0.15, 0.2, 0.13, C.belly);
    r3.material('enamel');
    for (const side of [-1, 1]) r3.box(side * 0.11, 0.83, 0.26, 0.06, blink ? 0.012 : 0.07, 0.03, C.ink, 0.01);
    r3.box(0, 0.755, 0.32, 0.07, 0.045, 0.03, C.ink, 0.01);
    r3.box(0, 0.655, 0.31, 0.06, 0.07, 0.02, C.white, 0);
  }
  r3.pop();
}

export const setting: Setting = {
  look,
  still,
  moving(r3, place, scene) {
    const { won, time, state } = scene;
    const calm = r3.reducedMotion;
    // `place` takes the corner of a card.
    const at = (x: number, y: number) => place(x - 24, y - 33);
    // The two hills are drawn on the lawn, under their cards.
    r3.material('felt', 6);
    for (const middle of HILL_X) for (const [k, color] of [[1, C.hill], [0.66, C.hillTop]] as const) {
      const [px, pz] = at(middle, 160);
      put(r3, hill(), px, k < 1 ? 0.012 : -0.002, pz, 1.62 * k, 0.008, 3 * k, color);
    }
    r3.material('earth', 5);
    PATH.forEach(({ x, y }, i) => {
      const next = PATH[i + 1];
      const [fromX, fromZ] = at(x, y);
      r3.cylinder(fromX, 0.005, fromZ, 0.18, 0.014, C.path);
      if (!next) return;
      const [toX, toZ] = at(next.x, next.y);
      r3.push();
      r3.translate((fromX + toX) / 2, 0.004 + (i % 2) * 0.002, (fromZ + toZ) / 2);
      r3.rotateY(-Math.atan2(toZ - fromZ, toX - fromX));
      r3.box(0, 0, 0, Math.hypot(toX - fromX, toZ - fromZ) + 0.02, 0.012, 0.36, C.path, 0);
      r3.pop();
    });
    r3.material('leaf', 2);
    PATH.forEach(({ x, y }, i) => {
      const [px, pz] = at(x, y);
      const kind = grown(i, scene);
      if (kind === 'bud') {
        put(r3, petal(), px, 0.01, pz, 0.08, 0.12, 0.08, C.bud);
        return;
      }
      const high = kind === 'flower' ? 0.16 + (won === null || calm ? 0 : 0.12 * Math.abs(Math.sin(won * 5 + i))) : 0.04;
      r3.cylinder(px, high / 2, pz, 0.035, high, C.bud);
      if (kind === 'flower') r3.shadow(px, 0.014, pz, 0.6, 0.6);
      drawFlower(r3, px, high, pz, kind === 'flower' ? 0.3 : 0.17, kind === 'flower' ? C.petals[i % 5] : C.white);
    });
    const [x, z] = at(MARMOT.x, MARMOT.y);
    r3.push();
    r3.translate(x, 0, z);
    drawMarmot(r3, won === null ? outOf(state) : 2, won === null || calm ? 0 : 0.3 * Math.abs(Math.sin(won * 6)), calm ? 0 : 0.35 * Math.sin(time * 0.9), !calm && time % 4.3 < 0.13);
    r3.pop();
  },
  over(r, at, scene) {
    const { x, y } = at(SIGN.x, SIGN.y);
    // The board always stands up: when the table is turned, it stays beside the open card and never over it.
    const open = at(180, SIGN.y);
    const aside = Math.abs(y - open.y) < 60 ? Math.max(80, Math.abs(x - open.x)) : Math.abs(x - open.x);
    drawBoard(r, open.x + (x < open.x ? -aside : aside), y, scene);
  },
};
