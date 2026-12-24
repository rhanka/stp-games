/** The pads of the pond, and how one goes away: it tips, turns slowly and leaves a ring in the water. */
import type { TileLook } from '../../boards/types';
import { hex, mix } from '../../gl/color';
import { roundOf } from '../../gl/options';
import type { Color, Renderer } from '../../gl/types';
import { type Mesh, type Point2, lathe, plate } from '../../gl3d/shapes';
import type { Renderer3D } from '../../gl3d/types';
import type { Pond } from './rules';

export const PAD = hex(0x86c24a);
const HEART = hex(0xa9d86a);
const VEIN = hex(0x5f9a35);
export const WATER = hex(0x1c5566);
const FOAM = hex(0xbfe6ea);

/** Seconds, and those of who wants no motion: the pad then only fades. */
const SINKING = 1.8;
const FADING = 0.25;
/** Half of the notch, in radians. */
const NOTCH = 0.24;
const RADIUS = 0.45;

/** How a pad that has left is shown: how far it has sunk, and how wide its ring is, from 0 to 1. */
const sinkOf = (gone: number, still: boolean) => {
  if (gone <= 0) return { down: 0, turn: 0, ring: 0 };
  const t = Math.min(1, gone / (still ? FADING : SINKING));
  return { down: t, turn: still ? 0 : 2.4 * t * (2 - t), ring: still || t === 1 ? 0 : t };
};
/** No two pads look the same way. */
const turnOf = (cell: number) => (cell * 2.4) % (2 * Math.PI);

const leaf = (radius: number): Point2[] => [[0, 0], ...Array.from({ length: 19 }, (_, i): Point2 => {
  const angle = NOTCH + ((2 * Math.PI - 2 * NOTCH) * i) / 18;
  return [radius * Math.cos(angle), radius * Math.sin(angle)];
})];
let meshes: { rim: Mesh; heart: Mesh; ring: Mesh } | null = null;
const make = () => ({ rim: plate(leaf(RADIUS), 0.05, 0.01), heart: plate(leaf(0.35), 0.05, 0.005), ring: lathe([[0.86, 0], [1, 0], [1, 0.015], [0.86, 0.015]], 28) });

function drawLeaf(r: Renderer, x: number, y: number, radius: number, turn: number, fade: number): void {
  const [rim, heart, vein] = [PAD, HEART, VEIN].map((color): Color => mix(color, WATER, fade));
  r.circle(x, y, radius, rim);
  r.circle(x, y, radius * 0.8, heart);
  for (const way of [1.1, 2.1, Math.PI, 4.2, 5.2]) r.line(x, y, x + Math.cos(turn + way) * radius * 0.74, y + Math.sin(turn + way) * radius * 0.74, Math.max(1, radius * 0.06), vein);
  const edge = (side: number) => [x + Math.cos(turn + side * NOTCH) * radius * 1.08, y + Math.sin(turn + side * NOTCH) * radius * 1.08];
  r.poly([x, y, ...edge(-1), ...edge(1)], WATER);
}

export const tiles: TileLook = {
  stands: (position, cell) => (position as Pond).pads[cell] === 1,
  drawFlat(r, x, y, size, cell, gone) {
    const { down, turn, ring } = sinkOf(gone, r.reducedMotion);
    if (down < 1) drawLeaf(r, x, y, size * RADIUS * (1 - 0.45 * down), turnOf(cell) + turn, down);
    else {
      // Two small waves: nothing to stand on.
      for (const side of [-1, 1]) r.line(x + side * size * 0.06 - size * 0.12, y + side * size * 0.07, x + side * size * 0.06 + size * 0.12, y + side * size * 0.07, 1.5, mix(WATER, FOAM, 0.3));
    }
    if (ring > 0) r.circle(x, y, size * (0.2 + 0.3 * ring), mix(FOAM, WATER, ring), roundOf(0, 2));
  },
  drawSolid(r3: Renderer3D, cell, gone) {
    const { down, turn, ring } = sinkOf(gone, r3.reducedMotion);
    const { rim, heart, ring: circle } = (meshes ??= make());
    if (down < 1) {
      r3.push();
      // It turns on the water first, one side under, then goes down.
      r3.translate(0, -0.025 - 0.04 * down - 0.4 * down ** 4, 0);
      r3.rotateY(turnOf(cell) + turn);
      r3.rotateX(-Math.PI / 2 + (r3.reducedMotion ? 0 : 0.24 * Math.min(1, down * 2)));
      r3.material('leaf');
      r3.mesh(rim, 0, 0, 0, mix(PAD, WATER, down * down));
      r3.mesh(heart, 0, 0, 0.006, mix(HEART, WATER, down * down));
      r3.pop();
    }
    if (ring === 0) return;
    r3.push();
    r3.translate(0, -0.05, 0);
    r3.scale(0.25 + 0.6 * ring, 1, 0.25 + 0.6 * ring);
    r3.material('matte');
    r3.mesh(circle, 0, 0, 0, mix(FOAM, WATER, ring));
    r3.pop();
  },
};
