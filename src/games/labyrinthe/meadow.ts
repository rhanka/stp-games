/** The meadow around the garden, in both views: grass, daisies and a few trees. It hides nothing, and leaves the words and the arrows on plain grass. */
import { mix, withAlpha } from '../../gl/color';
import type { Color, Renderer } from '../../gl/types';
import type { CameraRig } from '../../gl3d/camera';
import { project } from '../../gl3d/picking';
import type { MutableVec3, Renderer3D } from '../../gl3d/types';
import type { Rect } from '../../core/contract';
import { FIELD_HEIGHT, HEDGE, HUD_HEIGHT, LIVES, type Layout, type MazeLayout } from './layout';

export interface MeadowColors {
  meadow: Color;
  /** Blades of grass, on the meadow. */
  blade: Color;
  daisy: Color;
  glow: Color;
  hedge: readonly [Color, Color, Color];
  hedgeDark: Color;
  trunk: Color;
}

/** Height of the grass, under the paths. */
const GROUND = -0.12;
/** The same numbers each time, spread evenly, from 0 to 1. They begin at 0.37 and not at 0, where the first thing would stand on the edge. */
export const spread = (i: number, by: number): number => (i * by + 0.37) % 1;
/** By what: the golden ratio less one for one line of things, and for a plane 1 / p and 1 / p², where p³ = p + 1. */
const PLANE = 1 / (Math.cbrt((9 + Math.sqrt(69)) / 18) + Math.cbrt((9 - Math.sqrt(69)) / 18));
export const [A, B, C] = [(Math.sqrt(5) - 1) / 2, PLANE, PLANE ** 2];

/** What is written or pressed over the picture. */
export const kept = ({ wide, hud, width, buttons }: Layout): Rect[] => (wide ? [{ ...hud, ...LIVES }, ...buttons] : [{ x: 0, y: 0, width, height: HUD_HEIGHT }]);
export const isIn = (x: number, y: number, by: number) => (box: Rect) => x > box.x - by && x < box.x + box.width + by && y > box.y - by && y < box.y + box.height + by;

const tallOf = (size: number): number => 0.75 + 0.45 * size;

interface Plant { x: number; z: number; size: number }
export interface Meadow { tufts: Plant[]; daisies: Plant[]; trees: Plant[] }

/** One object for a garden and a screen: the model is made again for another one. What grows around a garden of so many cells, clear of the words that this camera shows over it. */
export function growMeadow(camera: CameraRig, layout: Layout, cols: number, rows: number): Meadow {
  const [halfX, halfZ] = [(cols + HEDGE) / 2, (rows + HEDGE) / 2];
  const words = kept(layout);
  const at: MutableVec3 = [0, 0, 0];
  const plants = (count: number, room: number): Plant[] => Array.from({ length: count }, (_, i) => ({ x: (spread(i, A) - 0.5) * (cols + 15), z: (spread(i, B) - 0.5) * (rows + 7) - 1, size: spread(i, C) }))
    .filter(({ x, z }) => Math.max(Math.abs(x) - halfX, Math.abs(z) - halfZ) > room && project(camera, x, GROUND, z, at) && !words.some(isIn(at[0], at[1], 12)));
  const trees = Array.from({ length: cols }, (_, i): Plant => ({ x: ((i + 0.5) / cols - 0.5) * (cols + 9), z: -halfZ - 0.75 - 1.1 * spread(i, B), size: spread(i, C) }))
    // Its top and both sides of its foot.
    .filter(({ x, z, size }) => ([[0, 0.3 + 1.1 * tallOf(size)], [-0.5, 0.15], [0.5, 0.15]] as const)
      .every(([aside, up]) => project(camera, x + aside, GROUND + up, z, at) && !words.some(isIn(at[0], at[1], 6))));
  // A flat screen shows more grass, with fewer things in it: a large picture costs enough by itself.
  return { tufts: plants(layout.wide ? 90 : 130, 0.3), daisies: plants(layout.wide ? 40 : 60, 0.45).filter((_, i) => i % 2 === 0), trees };
}

/** The grass itself is the background of the scene: a ground of the size of the screen would be lit point by point, for one colour. The rest is made of flat boxes. */
export function drawMeadow3d(r3: Renderer3D, c: MeadowColors, { tufts, daisies, trees }: Meadow): void {
  for (const { x, z, size } of trees) {
    const tall = tallOf(size);
    r3.cylinder(x, GROUND + 0.1, z, 0.07, 0.2, c.trunk);
    r3.cone(x, GROUND + 0.15 + tall * 0.4, z, 0.45, tall * 0.8, c.hedgeDark);
    r3.cone(x, GROUND + 0.15 + tall * 0.75, z, 0.34, tall * 0.65, c.hedge[Math.floor(size * 3)]);
  }
  for (const { x, z, size } of tufts) {
    const tall = 0.1 + 0.08 * size;
    for (const side of [-1, 1]) {
      r3.push();
      r3.translate(x + side * 0.03, GROUND, z);
      r3.rotateZ(-side * 0.35);
      r3.box(0, tall / 2, 0, 0.022, tall, 0.012, c.blade, 0);
      r3.pop();
    }
  }
  for (const { x, z } of daisies) {
    r3.box(x, GROUND + 0.05, z, 0.14, 0.01, 0.045, c.daisy, 0);
    r3.box(x, GROUND + 0.052, z, 0.045, 0.01, 0.14, c.daisy, 0);
    r3.box(x, GROUND + 0.06, z, 0.045, 0.014, 0.045, c.glow, 0);
  }
}

/** The same meadow from above. */
export function drawMeadow2d(r: Renderer, c: MeadowColors, layout: Layout, garden: MazeLayout): void {
  const { width, height, wide } = layout;
  r.clear(c.meadow);
  const [soft, light] = [withAlpha(c.blade, 0.1), withAlpha(mix(c.meadow, c.daisy, 0.4), 0.14)];
  // Large and seen through: on a phone upright they would lie under the garden, and cost more than all the rest to a device without a graphics card.
  if (wide) for (let i = 0; i < 16; i++) for (const share of [1, 0.75, 0.5]) r.circle(spread(i, A) * width, spread(i, B) * height, (40 + 50 * spread(i, C)) * share, i % 2 ? soft : light);
  const taken = [{ x: garden.x - 8, y: garden.y - 8, width: garden.width + 16, height: garden.height + 16 }, ...kept(layout),
    ...(wide ? [] : [{ x: 0, y: FIELD_HEIGHT, width, height: height - FIELD_HEIGHT }])];
  for (let i = 0; i < (width * height) / 2600; i++) {
    const [x, y] = [spread(i, A) * width, spread(i, B) * height];
    if (taken.some(isIn(x, y, 7))) continue;
    if (i % 5 === 0) {
      // 1.257: a fifth of a turn.
      for (let k = 0; k < 5; k++) r.circle(x + 3 * Math.cos(k * 1.257 + i), y + 3 * Math.sin(k * 1.257 + i), 2, c.daisy);
      r.circle(x, y, 1.7, c.glow);
    } else for (const lean of [-3, 0, 3]) r.line(x, y + 3, x + lean, y - 4 + Math.abs(lean) * 0.5, 1.3, c.blade);
  }
}
