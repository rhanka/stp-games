/** The yard of a windmill: the board lies on an old millstone. The sails turn when a line of three takes a piece. */
import type { Ground, Layout } from '../../boards/types';
import { hex, mix } from '../../gl/color';
import type { Color, Renderer } from '../../gl/types';
import { TABLE_TOP } from '../../gl3d/board/board';
import { type Mesh, lathe } from '../../gl3d/shapes';
import type { Renderer3D } from '../../gl3d/types';
import { drawDot, isAtRest, lightOf } from '../../tiles/around';

const MEADOW = hex(0x6f8a4a);
const NIGHT = hex(0x2c4152);
const EARTH = hex(0xc09a68);
const MILLSTONE = hex(0xa39c90);
const FURROW = hex(0x7d766c);
const WHEAT = [hex(0xe0b24e), hex(0xd39f3c)];
const LIME = hex(0xf1e7d3);
const ROOF = hex(0x8c3f2f);
const WOOD = hex(0x6d4a32);
const SAIL = hex(0xfaf1dc);
const SACK = hex(0xd9c096);
const PANE = hex(0x3d5a6b);
const LIT = hex(0xffd27a);
const HEN = hex(0xb4562c);
const RED = hex(0xcf3a2c);
const BEAK = hex(0xf0b33c);
const PETALS = [hex(0xf6efe0), hex(0xe25b45), hex(0x5c7fc4)];

/** Seconds of one turn of the sails, which slow down. */
const TURN = 2.6;
/** The sails have the same four arms after a whole turn: at rest, always the same picture. */
const turnOf = (glad: number): number => 0.35 + (glad < TURN ? 2 * Math.PI * (1 - (1 - glad / TURN) ** 3) : 0);

const once = (make: () => Mesh) => {
  let mesh: Mesh | null = null;
  return () => (mesh ??= make());
};
/** Of the millstone, in cells: the arc of the view is on it. */
const RADIUS = 6.3;
const HEIGHT = 0.5;
const yard = once(() => lathe([[0, 0], [7.7, 0], [7.5, 0.04], [0, 0.04]], 64));
const stone = once(() => lathe([[0, 0], [RADIUS, 0], [RADIUS, HEIGHT - 0.12], [RADIUS - 0.12, HEIGHT], [0, HEIGHT]], 56));
const tower = once(() => lathe([[0, 0], [1.45, 0], [1.42, 0.25], [1.3, 0.3], [0.95, 3.5], [1.08, 3.55], [1.08, 3.7], [0, 3.7]], 20));
const roof = once(() => lathe([[0, 0], [1.16, 0], [0.75, 0.62], [0, 1.15]], 20));
const sack = once(() => lathe([[0, 0], [0.42, 0], [0.5, 0.2], [0.46, 0.62], [0.2, 0.86], [0.12, 0.92], [0.24, 1.08], [0, 1.04]], 14));
const sheaf = once(() => lathe([[0, 0], [0.2, 0], [0.3, 0.5], [0.44, 0.85], [0.3, 1.05], [0, 0.95]], 7));
const FURROWS = 16;

const at = (r3: Renderer3D, x: number, y: number, z: number, draw: () => void, turn = 0, size = 1) => {
  r3.push();
  r3.translate(x, y, z);
  if (turn) r3.rotateY(turn);
  if (size !== 1) r3.scale(size);
  draw();
  r3.pop();
};

function drawMill(r3: Renderer3D, angle: number): void {
  const night = r3.theme.dark;
  r3.material('matte');
  r3.mesh(tower(), 0, 0, 0, LIME);
  r3.material('wood');
  r3.box(0, 0.62, 1.2, 0.72, 1.24, 0.24, WOOD, 0.05);
  r3.push();
  if (night) r3.glow(0.9);
  for (const y of [1.95, 2.75]) r3.box(0.42, y, 1.05 - (y - 1.95) * 0.1, 0.34, 0.4, 0.16, night ? LIT : PANE, 0.03);
  r3.pop();
  r3.material('straw');
  r3.mesh(roof(), 0, 3.68, 0, ROOF);
  // The sails, in front of the cap.
  r3.translate(0, 3.55, 1.5);
  r3.rotateX(-0.12);
  r3.material('wood');
  r3.box(0, 0, -0.35, 0.18, 0.18, 0.8, WOOD, 0);
  r3.rotateZ(-angle);
  for (let i = 0; i < 4; i++) {
    r3.push();
    r3.rotateZ((i * Math.PI) / 2);
    r3.material('wood');
    r3.box(0, 1.3, 0, 0.1, 2.6, 0.08, WOOD, 0);
    r3.material('sail');
    r3.box(0.29, 1.62, 0.01, 0.46, 1.78, 0.03, SAIL, 0);
    r3.material('wood');
    for (let bar = 0; bar < 5; bar++) r3.box(0.28, 0.78 + bar * 0.42, 0.035, 0.54, 0.035, 0.03, WOOD, 0);
    r3.pop();
  }
  r3.box(0, 0, 0.05, 0.28, 0.28, 0.14, ROOF, 0.06);
}

function drawSacks(r3: Renderer3D): void {
  r3.material('cloth');
  for (const [x, z, size] of [[0, 0, 1], [0.95, 0.1, 0.9], [0.45, 0.75, 0.82]]) at(r3, x, 0, z, () => {
    r3.mesh(sack(), 0, 0, 0, SACK);
    r3.cylinder(0, 0.9, 0, 0.15, 0.07, RED);
  }, x, size);
}

function drawHen(r3: Renderer3D): void {
  r3.material('fur');
  r3.push();
  r3.scale(1.25, 1, 0.9);
  drawDot(r3, 0, 0.42, 0, 0.32, HEN);
  r3.pop();
  drawDot(r3, 0.32, 0.72, 0, 0.17, HEN);
  r3.push();
  r3.translate(-0.4, 0.62, 0);
  r3.rotateZ(0.7);
  r3.box(0, 0, 0, 0.16, 0.4, 0.2, mix(HEN, WOOD, 0.5), 0.05);
  r3.pop();
  r3.material('satin');
  r3.box(0.34, 0.91, 0, 0.16, 0.11, 0.05, RED, 0.02);
  r3.box(0.51, 0.7, 0, 0.12, 0.06, 0.07, BEAK, 0.02);
  for (const side of [-1, 1]) {
    drawDot(r3, 0.41, 0.77, side * 0.13, 0.035, PANE);
    r3.box(0.02, 0.07, side * 0.12, 0.05, 0.16, 0.05, BEAK, 0);
  }
}

/** Of the evening: what is far from the board is darker, as the meadow. */
const toneOf = (dark: boolean) => (color: Color) => (dark ? mix(color, NIGHT, 0.5) : color);

/** Sheaves side by side, no two of the same height. `x` is the edge on the side of the mill's path, `way` where the field goes from there. */
function drawWheat(r3: Renderer3D, x: number, z: number, way: number): void {
  const tone = toneOf(r3.theme.dark);
  r3.material('straw');
  for (let row = 0; row < 7; row++) for (let i = 0; i < 9; i++) {
    const chance = ((row * 31 + i * 17) % 11) / 11;
    r3.push();
    r3.translate(x + way * (i * 0.78 + (row % 2) * 0.35), 0, z - row * 0.85 - chance * 0.2);
    r3.rotateY(chance * 3);
    r3.scale(1, 0.85 + chance * 0.4, 1);
    r3.mesh(sheaf(), 0, 0, 0, tone(WHEAT[(row + i) % 2]));
    r3.pop();
  }
}

/** Flowers in the grass, away from what is played. */
const FLOWERS = Array.from({ length: 34 }, (_, i) => {
  const [angle, away] = [i * 2.4, 8 + ((i * 37) % 50) / 10];
  return [Math.cos(angle) * away, Math.sin(angle) * away] as const;
});

/** 2D: the same things from above, in cells from the middle of the board. */
function drawFlatMill(r: Renderer, x: number, y: number, size: number, angle: number): void {
  r.circle(x + size * 0.12, y + size * 0.16, size * 0.62, [0, 0, 0, 0.22]);
  r.circle(x, y, size * 0.6, LIME);
  r.circle(x, y, size * 0.5, ROOF);
  for (let i = 0; i < 4; i++) {
    const turn = angle + (i * Math.PI) / 2;
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const point = (along: number, aside: number) => [x + (c * along - s * aside) * size, y + (s * along + c * aside) * size];
    r.poly([...point(0.3, 0), ...point(1.2, 0), ...point(1.2, 0.26), ...point(0.3, 0.26)], SAIL);
    for (const along of [0.45, 0.7, 0.95]) {
      const [[a, b], [e, f]] = [point(along, 0), point(along, 0.26)];
      r.line(a, b, e, f, size * 0.025, WOOD);
    }
    const [a, b] = point(1.24, 0);
    r.line(x, y, a, b, size * 0.06, WOOD);
  }
  r.circle(x, y, size * 0.1, WOOD);
}

function drawFlatHen(r: Renderer, x: number, y: number, size: number): void {
  r.circle(x, y + size * 0.1, size * 0.5, [0, 0, 0, 0.2]);
  r.line(x - size * 0.5, y, x + size * 0.1, y, size * 0.62, HEN);
  r.line(x - size * 0.8, y, x - size * 0.5, y, size * 0.3, mix(HEN, WOOD, 0.5));
  r.circle(x + size * 0.45, y, size * 0.26, HEN);
  r.line(x + size * 0.36, y, x + size * 0.56, y, size * 0.1, RED);
  r.line(x + size * 0.72, y, x + size * 0.8, y, size * 0.1, BEAK);
}

function drawFlat(r: Renderer, layout: Layout, glad: number): void {
  const { dark } = r.theme;
  const tone = toneOf(dark);
  const { cell } = layout;
  const [x, y] = [layout.x + 3 * cell, layout.y + 3 * cell];
  r.clear(tone(MEADOW));
  const wide = r.width > r.height;
  const top = wide ? 0 : y - 5.7 * cell;
  if (!wide) {
    for (let row = 0; row < 9; row++) r.rect(x + cell * 0.2, top - row * 13 - 32, r.width, 9, tone(WHEAT[row % 2]), { radius: 4 });
  }
  for (const [across, away] of FLOWERS) r.circle(x + across * cell * 0.7, y + away * cell * 0.78, 3, tone(PETALS[Math.abs(Math.round(across * 7)) % 3]));
  r.circle(x, y, cell * 5.9, tone(EARTH));
  r.circle(x, y + 5, cell * 5.2, [0, 0, 0, 0.2]);
  r.circle(x, y, cell * 5.2, tone(MILLSTONE));
  for (let i = 0; i < FURROWS * 2; i++) {
    const angle = (i * Math.PI) / FURROWS;
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    r.line(x + c * cell * 3, y + s * cell * 3, x + c * cell * 5, y + s * cell * 5, 2, tone(FURROW));
  }
  const angle = turnOf(r.reducedMotion ? Infinity : glad);
  if (wide) {
    drawFlatMill(r, r.width - 34, r.height - 34, 27, angle);
    return;
  }
  drawFlatMill(r, 66, top - 34, 50, angle);
  const foot = y + 5.9 * cell;
  drawFlatHen(r, 292, foot + 12, 24);
  drawFlatHen(r, 60, foot + 34, 20);
  for (const [i, [across, down]] of [[0, 0], [26, 6], [12, 24]].entries()) {
    r.circle(168 + across, foot + down + 14, 15, [0, 0, 0, 0.18]);
    r.circle(168 + across, foot + down + 11, 14, tone(SACK));
    r.circle(168 + across, foot + down + 11, 5 - i * 0.3, tone(RED));
  }
}

export const ground: Ground = {
  look: ({ dark }) => ({
    mood: lightOf(dark, [1.9, 1.7, 1.35]),
    stage: { min: [-9, TABLE_TOP - HEIGHT, -11], max: [9, 4, 8] },
    follows: true,
    whole: true,
    background: dark ? NIGHT : hex(0xbcd8e4),
    ambient: dark ? 0.36 : 0.5,
  }),
  drawFlat,
  drawSolid(r3, { views }, glad) {
    // The stone turns with the board; the yard stays around who looks.
    const foot = TABLE_TOP - HEIGHT;
    r3.push();
    r3.material('stone', 4);
    r3.mesh(stone(), 0, foot, 0, MILLSTONE);
    for (let i = 0; i < FURROWS; i++) {
      r3.push();
      r3.rotateY((i * Math.PI) / FURROWS);
      r3.box(0, TABLE_TOP, 0, 2 * RADIUS - 0.5, 0.012, 0.07, FURROW, 0);
      r3.pop();
    }
    r3.pop();
    const tone = toneOf(r3.theme.dark);
    r3.push();
    r3.translate(0, foot, 0);
    r3.rotateY(Math.atan2(-views[0].view[8], views[0].view[0]));
    r3.material('grass');
    r3.box(0, -0.3, 0, 90, 0.5, 90, tone(MEADOW), 0);
    r3.material('earth');
    r3.mesh(yard(), 0, -0.03, 0, EARTH);
    r3.box(-3.4, -0.045, -8.6, 1.6, 0.08, 6, EARTH, 0);
    // A flat screen shows less behind the board, and more beside it: under the message of the page.
    const wide = r3.width > r3.height;
    const mill = () => drawMill(r3, turnOf(isAtRest(r3) ? Infinity : glad));
    if (wide) at(r3, -7.2, 0, -0.2, mill, 0.45, 0.62);
    else at(r3, -3.3, 0, -9.2, mill, 0.25);
    at(r3, 0.3, 0, -8.3, () => drawSacks(r3));
    drawWheat(r3, 1.9, -9.6, 1);
    drawWheat(r3, -5.8, -8, -1);
    at(r3, wide ? 7.4 : -0.7, 0, wide ? 3.4 : 7.5, () => drawHen(r3), 0.4);
    for (const [x, z, turn] of [[0.55, 0.2, 2.7], [1.2, -0.3, 3.6]]) at(r3, (wide ? 6.4 : -0.7) + x, 0, (wide ? 4.6 : 7.5) + z, () => drawHen(r3), turn, 0.5);
    if (wide) at(r3, 7.4, 0, 1, () => drawSacks(r3), 0.6);
    r3.material('leaf');
    for (const [i, [x, z]] of FLOWERS.entries()) {
      r3.box(x, 0.02, z, 0.06, 0.3, 0.06, MEADOW, 0);
      drawDot(r3, x, 0.22, z, 0.12, PETALS[i % 3]);
    }
    r3.pop();
  },
};
