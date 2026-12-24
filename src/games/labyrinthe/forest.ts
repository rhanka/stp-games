/** The night forest around the garden, in both views: it goes on to the sides of the screen, and nothing of it lies over the garden. */
import type { Rect } from '../../core/contract';
import { mix, withAlpha } from '../../gl/color';
import type { Color, Renderer } from '../../gl/types';
import { bake } from '../../gl3d/bake';
import type { CameraRig } from '../../gl3d/camera';
import type { Light, Mood } from '../../gl3d/moods';
import { pickGround, project } from '../../gl3d/picking';
import { plate } from '../../gl3d/shapes';
import type { MutableVec3, Renderer3D, SceneLook, Vec3 } from '../../gl3d/types';
import { blade } from './figures';
import { HEDGE, type Layout, type MazeLayout } from './layout';
import { isIn, kept } from './meadow';
import { mushroom } from './mushroom';
import type { Maze } from './rules';

export interface ForestColors {
  /** Ground under the trees, then the mist far away. */
  dusk: Color;
  mist: Color;
  trunk: Color;
  /** Leaves in the moonlight, from the near ones to the far ones. */
  leaves: readonly [Color, Color, Color, Color];
  /** The distant lights. */
  lamp: Color;
  /** Mushrooms with their own light: their feet, then their caps. */
  words: Color;
  cap: Color;
}

/** The moon. A level face near the eye keeps its colour: a player and a test read the same garden as in 2D. The mist and the ground are those of night.ts, in linear light. */
const [UNDER, MIST]: Light[] = [[0.002, 0.006, 0.005], [0.01, 0.033, 0.063]];
const nightMood = (far: number): Mood => ({
  key: { direction: [-0.5, 0.78, -0.38], color: [0.86, 0.86, 0.86], soft: 0.08 },
  shadow: 0.6,
  sky: [0.3, 0.35, 0.43],
  bounce: [0.2, 0.24, 0.27],
  rim: { direction: [0.6, 0.3, -0.74], color: [0.5, 0.68, 1.05] },
  window: { direction: [-0.35, 0.66, -0.66], outer: 0.94, inner: 0.98, color: [0.7, 0.85, 1.1] },
  occlusion: { radius: 0.5, strength: 0.8 },
  exposure: 1, saturation: 1.03, vignette: 0.28, shine: 1,
  haze: { color: MIST, density: 0.13, start: far, most: 0.9, sun: [0, 0, 0] },
  backdrop: { top: MIST, middle: MIST, bottom: UNDER, horizon: 0.3 },
});

/** The same numbers each time, spread evenly, from 0 to 1. */
const spread = (i: number, by: number): number => (i * by + 0.37) % 1;
const [A, B, C] = [0.6180339, 0.7548777, 0.5698403];

/** Height of the ground under the trees. */
const GROUND = -0.12;
/** Metres free of trees around the last hedge: grass and ferns only. */
const EDGE = 0.75;

/** On a phone upright, the title and the message of the page over the box: their width, and all the height above. */
const TITLE: Rect = { x: 66, y: -1000, width: 228, height: 1000 };
/** Where no tree stands: the words, the title, and on a screen held flat all the column of the page, of the words and of the arrows. */
export const column = (room: Layout): Rect[] =>
  (room.wide ? [...kept(room), { x: 0, y: 0, width: Math.max(...room.buttons.map(({ x, width }) => x + width)), height: room.height }] : [TITLE, ...kept(room), ...room.buttons]);

interface Tree { x: number; z: number; tall: number; wide: number; far: number }
const forests = new WeakMap<CameraRig, Tree[]>();
/** The trees around a garden of so many cells, thick at its edge, then thinner in the mist. None stands behind the words nor the arrows that this camera shows over them. */
function treesOf(camera: CameraRig, room: Layout, { cols, rows }: Maze): Tree[] {
  const known = forests.get(camera);
  if (known) return known;
  const [halfX, halfZ] = [(cols + HEDGE) / 2, (rows + HEDGE) / 2];
  const words = column(room);
  const at: MutableVec3 = [0, 0, 0];
  const trees: Tree[] = [];
  for (let i = 0; trees.length < 48 && i < 4000; i++) {
    const [x, z] = [(spread(i, A) - 0.5) * (cols + 19), -halfZ - 9 + spread(i, B) * (rows + 9.6)];
    const wide = 0.45 + 0.4 * spread(i, C);
    const tall = 1.5 + 1.5 * spread(i * 3, C);
    // Its crown on the screen, from the ground to the tip of its last cone. Also past the edges of the box, where `project` says no: the title is there.
    const inWords = [0, 0.28, 0.56, 0.84, 1.1].some((up) => {
      project(camera, x + wide, GROUND + up * tall, z, at);
      const side = at[0];
      project(camera, x, GROUND + up * tall, z, at);
      return words.some(isIn(at[0], at[1], Math.abs(side - at[0]) * 1.15 + 4));
    });
    const away = Math.max(Math.abs(x) - halfX, -halfZ - z);
    // Beside the garden, a tree leans out of it on the screen: only its foot has to leave room.
    if (inWords || away < EDGE + wide * 0.8 || trees.some((tree) => Math.hypot(tree.x - x, tree.z - z) < (tree.wide + wide) * 0.62)) continue;
    trees.push({ x, z, wide, tall, far: Math.min(1, away / 7) });
  }
  forests.set(camera, trees);
  return trees;
}

interface Ring { x: number; z: number; size: number }
const rings = new WeakMap<CameraRig, Ring[]>();
/** Groups of mushrooms on the grass, away from the words and the arrows. They are low: they can stand in the column of a flat screen, where no tree does. */
function ringsOf(camera: CameraRig, room: Layout, { cols, rows }: Maze): Ring[] {
  const known = rings.get(camera);
  if (known) return known;
  const at: MutableVec3 = [0, 0, 0];
  const taken = [...kept(room), ...room.buttons, ...(room.wide ? [{ x: 0, y: 0, width: column(room).at(-1)!.width, height: room.height * 0.3 }] : [])];
  const found: Ring[] = [];
  for (let i = 0; found.length < 16 && i < 400; i++) {
    const [x, z] = [(spread(i, B) - 0.5) * (cols + 13), (spread(i, A) - 0.5) * (rows + 8) - 0.6];
    const away = Math.max(Math.abs(x) - (cols + HEDGE) / 2, Math.abs(z) - (rows + HEDGE) / 2);
    if (away < 0.65 || !project(camera, x, 0.1, z, at) || taken.some(isIn(at[0], at[1], 14)) || found.some((one) => Math.hypot(one.x - x, one.z - z) < 1.9)) continue;
    found.push({ x, z, size: 0.15 + 0.13 * spread(i, C) });
  }
  rings.set(camera, found);
  return found;
}

/** Higher than the eye over the largest garden: the top of a trunk is never seen. */
const TRUNK = 24;

/** Old trunks, whose crowns are far above the picture: dark, so that words and arrows stay clear in front of them. They rise out of the mist behind the garden and beside it. */
function drawTrunks(model: Renderer3D, c: ForestColors, { cols, rows }: Maze): void {
  const [halfX, halfZ] = [(cols + HEDGE) / 2, (rows + HEDGE) / 2];
  const found: { x: number; z: number }[] = [];
  for (let i = 0; found.length < 18 && i < 300; i++) {
    const [x, z] = [(spread(i, C) - 0.5) * (cols + 12), -halfZ - 5 + spread(i, A) * (rows + 3)];
    const away = Math.max(Math.abs(x) - halfX, -halfZ - z);
    if (away < 1 || found.some((one) => Math.hypot(one.x - x, one.z - z) < 1.7)) continue;
    found.push({ x, z });
    const wide = 0.22 + 0.2 * spread(i, B);
    model.material('wood', i);
    model.push();
    model.translate(x, GROUND, z);
    model.rotateZ(0.06 * Math.sin(i * 1.9));
    model.cylinder(0, TRUNK / 2, 0, wide, TRUNK, c.trunk);
    for (let k = 0; k < 3; k++) {
      model.push();
      model.rotateY(k * 2.1 + i);
      model.rotateX(1.05);
      model.cone(0, wide * 0.9, 0, wide * 0.4, 0.48, c.trunk);
      model.pop();
    }
    model.pop();
  }
}

const LEAF = plate(blade(1, 0.34, 1.2), 0.03, 0.008);
/** Large dark leaves that come in from the edges of the screen, low on the ground: the player looks into the clearing from between them. */
function drawLeaves(model: Renderer3D, c: ForestColors, camera: CameraRig, room: Layout, { cols, rows }: Maze): void {
  const at: MutableVec3 = [0, 0, 0];
  const { width, height } = room;
  const edges = [[0, 1], [1, 1], [0, 0.52], [1, 0.45], [0, 0.04], [1, 0.02]] as const;
  model.material('leaf', 3);
  for (const [i, [right, down]] of edges.entries()) {
    if (!pickGround(camera, right * (width - 2) + 1, down * (height - 2) + 1, at)) continue;
    const [x, , z] = at;
    // The room that is left between the edge and the garden.
    const free = Math.max(Math.abs(x) - (cols + HEDGE) / 2, Math.abs(z) - (rows + HEDGE) / 2) - 0.25;
    const long = Math.min(2.1, free);
    if (long < 0.5) continue;
    for (let k = 0; k < 5; k++) {
      model.push();
      model.translate(x, 0.05 + 0.03 * k, z);
      model.rotateY((k / 5) * Math.PI * 2 + i);
      model.rotateZ(0.12);
      model.rotateX(-Math.PI / 2);
      model.scale(long * (0.8 + 0.2 * spread(k, C)));
      model.mesh(LEAF, 0, 0, 0, k % 3 ? c.dusk : mix(c.dusk, c.leaves[0], 0.3));
      model.pop();
    }
  }
}

/** Trees, grass, mushrooms and stones: one model for a garden. */
function drawTrees(r3: Renderer3D, c: ForestColors, camera: CameraRig, room: Layout, maze: Maze): void {
  const { cols, rows } = maze;
  r3.still('forest', bake, (model) => {
    const [halfX, halfZ] = [(cols + HEDGE) / 2, (rows + HEDGE) / 2];
    model.material('grass');
    model.box(0, GROUND - 0.2, -6, 90, 0.4, 80, c.dusk);
    for (const [i, { x, z, wide, tall, far }] of treesOf(camera, room, maze).entries()) {
      const shade = c.leaves[Math.min(3, Math.floor(far * 3 + spread(i, C)))];
      model.material('wood', i);
      model.cylinder(x, GROUND + tall * 0.2, z, wide * 0.13, tall * 0.4, c.trunk);
      model.material('leaf', i);
      const leaning = 0.05 * Math.sin(i * 2.4);
      model.push();
      model.translate(x, GROUND, z);
      model.rotateZ(leaning);
      // Firs and round trees.
      if (i % 8) {
        for (let k = 0; k < 3; k++) {
          model.push();
          model.rotateY(i + k * 0.7);
          model.cone(0, tall * (0.42 + 0.24 * k), 0, wide * (1 - 0.25 * k), tall * (0.46 - 0.04 * k), k ? mix(shade, c.leaves[0], 0.12 * k) : shade);
          model.pop();
        }
      } else {
        for (const [dx, dy, dz, size] of [[0, 0.7, 0, 0.78], [0.42, 0.56, 0.2, 0.52], [-0.4, 0.6, 0.12, 0.5]] as const) {
          model.push();
          model.translate(dx * wide, tall * dy, dz * wide);
          model.scale(size * wide, size * wide * 0.86, size * wide);
          model.sphere(0, 0, 0, 1, dy > 0.65 ? mix(shade, c.leaves[0], 0.2) : shade);
          model.pop();
        }
      }
      model.pop();
    }
    drawTrunks(model, c, maze);
    drawLeaves(model, c, camera, room, maze);
    for (const [i, { x, z, size }] of ringsOf(camera, room, maze).entries()) {
      for (const [dx, dz, share] of [[0, 0, 1], [1.7, 0.7, 0.62], [-1.3, 1.1, 0.48]]) mushroom(model, c, x + dx * size * (i % 2 ? 1 : -1), GROUND, z + dz * size, size * share);
    }
    // The edge of the clearing: tufts, ferns and a few stones, low everywhere, also in front of the garden.
    for (let i = 0; i < 120; i++) {
      const [x, z] = [(spread(i, A) - 0.5) * (cols + 11), (spread(i, B) - 0.5) * (rows + 8)];
      const away = Math.max(Math.abs(x) - halfX, Math.abs(z) - halfZ);
      if (away < 0.42) continue;
      const size = 0.12 + 0.12 * spread(i, C);
      if (i % 13 === 0) {
        model.material('stone', i);
        model.push();
        model.translate(x, GROUND, z);
        model.rotateY(i);
        model.box(0, size * 0.3, 0, size * 2, size * 0.9, size * 1.4, mix(c.mist, c.trunk, 0.4));
        model.pop();
        continue;
      }
      model.material('leaf', i);
      for (let k = 0; k < 2; k++) {
        model.push();
        model.translate(x, GROUND, z);
        model.rotateY(i + k * 2.6);
        model.rotateX(0.55);
        model.cone(0, size * 0.8, 0, size * 0.3, size * 1.7, c.leaves[(i + k) % 3]);
        model.pop();
      }
    }
  }, camera);
}

/** Mist between the trees. It does not move: a device that keeps the forest in a picture keeps it there. */
function drawMist(r3: Renderer3D, c: ForestColors, camera: CameraRig, room: Layout, maze: Maze): void {
  const { cols, rows } = maze;
  for (const { x, z, size } of ringsOf(camera, room, maze)) {
    r3.halo(x, GROUND + 0.02, z, size * 11, withAlpha(c.cap, 0.26), true);
    r3.halo(x, GROUND + size, z, size * 5, withAlpha(c.cap, 0.18));
  }
  const [halfX, halfZ] = [(cols + HEDGE) / 2, (rows + HEDGE) / 2];
  // Lights out of focus, at the edges.
  for (let i = 0; i < 10; i++) {
    const side = i % 2 ? 1 : -1;
    r3.halo(side * (halfX + 1.8 + 3 * spread(i, A)), 0.9 + spread(i, C), -halfZ - 2 + spread(i, B) * (rows + 3), 0.9 + 0.9 * spread(i, C), withAlpha(i % 3 ? c.cap : c.leaves[0], 0.16));
  }
  const mist = withAlpha(mix(c.mist, c.leaves[0], 0.45), 1);
  for (let i = 0; i < 16; i++) {
    const side = i % 2 ? 1 : -1;
    // Behind the garden, then beside it.
    if (i < 5) r3.halo((i - 2) * (cols / 3), 0.25, -halfZ - 2.4 - (i % 2) * 1.6, 4.4, mist, true);
    else r3.halo(side * (halfX + 2.7 + (i % 3) * 1.1), 0.25, -halfZ + spread(i, B) * rows, 4, mist, true);
  }
}

/** Lights far away: some wait, some wander. */
function drawLamps(r3: Renderer3D, c: ForestColors, { cols, rows }: Maze, time: number): void {
  const [halfX, halfZ] = [(cols + HEDGE) / 2, (rows + HEDGE) / 2];
  for (let i = 0; i < 20; i++) {
    const side = i % 2 ? 1 : -1;
    const drift = 0.25 * Math.sin(time * 0.5 + i * 1.7);
    const x = i % 3 ? side * (halfX + 1.1 + 5 * spread(i, A)) + drift : (spread(i, A) - 0.5) * (cols + 8) + drift;
    const z = i % 3 ? -halfZ - 2 + spread(i, B) * (rows + 1) : -halfZ - 1.2 - 5 * spread(i, C);
    const y = 0.5 + 0.7 * spread(i, C) + 0.08 * Math.sin(time * 0.8 + i);
    r3.halo(x, y, z, 0.75, withAlpha(c.lamp, 0.4 + 0.2 * Math.sin(time * 1.3 + i * 2.1)));
    r3.halo(x, y, z, 0.12, c.lamp);
  }
}

interface Disc { x: number; y: number; radius: number; color: Color }
interface Above { x: number; y: number; width: number; height: number; colors: ForestColors; discs: Disc[]; isFree(x: number, y: number, radius: number): boolean }
/** For each room: worked out once for a garden, as in 3D. A picture only draws it. */
const above = new WeakMap<Layout, Above>();
function treesFromAbove(c: ForestColors, layout: Layout, garden: MazeLayout): Above {
  const known = above.get(layout);
  if (known && known.colors === c && known.x === garden.x && known.y === garden.y && known.width === garden.width && known.height === garden.height) return known;
  const { width, height } = layout;
  const words = column(layout);
  const [left, top, right, foot] = [garden.x - 7, garden.y - 7, garden.x + garden.width + 7, garden.y + garden.height + 7];
  const isFree = (x: number, y: number, radius: number) =>
    (x + radius < left || x - radius > right || y + radius < top || y - radius > foot) && !words.some(isIn(x, y, radius));
  const trees = Math.min(110, Math.round((width * height) / 3800));
  const shade = withAlpha(c.trunk, 0.4);
  const discs: Disc[] = [];
  // The far trees first, dark; then the crowns of the near ones, each with its lobes.
  for (const layer of [2, 1, 0]) {
    const [dark, clear] = [mix(c.leaves[1], c.dusk, 0.25 + 0.27 * layer), mix(c.leaves[0], c.dusk, 0.12 + 0.3 * layer)];
    for (let i = layer; i < trees; i += 3) {
      const [x, y, radius] = [spread(i, A) * (width + 40) - 20, spread(i, B) * (height + 40) - 20, 20 + 14 * spread(i, C) + layer * 3];
      if (!isFree(x, y, radius)) continue;
      discs.push({ x: x + 3, y: y + 4, radius: radius * 0.92, color: shade });
      for (let k = 0; k < 7; k++) discs.push({ x: x + radius * 0.56 * Math.cos(k * 0.9 + i), y: y + radius * 0.56 * Math.sin(k * 0.9 + i), radius: radius * (0.4 + 0.04 * ((k + i) % 2)), color: dark });
      for (let k = 0; k < 4; k++) discs.push({ x: x - 2 + radius * 0.34 * Math.cos(k * 1.57 + i), y: y - 3 + radius * 0.34 * Math.sin(k * 1.57 + i), radius: radius * 0.3, color: clear });
    }
  }
  const made = { x: garden.x, y: garden.y, width: garden.width, height: garden.height, colors: c, discs, isFree };
  above.set(layout, made);
  return made;
}

const glows = new WeakMap<ForestColors, [Color, Color]>();
/** The same forest from above. `garden`: the box that it leaves free. */
export function drawForest2d(r: Renderer, c: ForestColors, layout: Layout, garden: MazeLayout, time: number): void {
  const { width, height } = layout;
  const { discs, isFree } = treesFromAbove(c, layout, garden);
  r.clear(c.dusk);
  for (const { x, y, radius, color } of discs) r.circle(x, y, radius, color);
  let glow = glows.get(c);
  if (!glow) glows.set(c, (glow = [withAlpha(c.lamp, 0.1), withAlpha(c.lamp, 0.2)]));
  for (let i = 0; i < 16; i++) {
    const x = spread(i, B) * width + 5 * Math.sin(time * 0.5 + i);
    const y = spread(i, A) * height + 4 * Math.cos(time * 0.4 + i * 2);
    if (!isFree(x, y, 9)) continue;
    r.circle(x, y, 9, glow[0]);
    r.circle(x, y, 5, glow[1]);
    r.circle(x, y, 1.8, c.lamp);
  }
}

/** Far away at the left, as in the garden. */
const MOON: Vec3 = [-0.5, 0.8, -0.42];
const looks = new WeakMap<CameraRig, SceneLook>();
/** The mist starts where the garden ends, and shadows are drawn finely for it and its first trees only. */
function lookOf(camera: CameraRig, c: ForestColors, { cols, rows }: Maze): SceneLook {
  let look = looks.get(camera);
  if (!look) {
    // The camera of the garden has the distance of its eye in its projection.
    const { projection, view } = camera.views[0];
    const eye = [0, 4, 8].map((at) => -(view[at] * view[12] + view[at + 1] * view[13] + view[at + 2] * (view[14] - projection[15])));
    const far = Math.hypot(eye[0] - cols / 2, eye[1], eye[2] + rows / 2);
    look = {
      mood: nightMood(far), light: MOON, background: c.dusk, whole: true,
      stage: { min: [-cols / 2 - 3, -0.3, -rows / 2 - 3], max: [cols / 2 + 3, 2.5, rows / 2 + 2] },
    };
    looks.set(camera, look);
  }
  return look;
}

/** The forest with the garden in it. A clearing and its trees are models: they are made once for a maze. */
export function drawForest(r3: Renderer3D, c: ForestColors, camera: CameraRig, room: Layout, maze: Maze, time: number, garden: (r3: Renderer3D) => void, state: object): void {
  r3.begin(camera, lookOf(camera, c, maze));
  r3.still('garden', bake, garden, state);
  drawTrees(r3, c, camera, room, maze);
  r3.under(camera, (behind) => drawMist(behind, c, camera, room, maze));
  drawLamps(r3, c, maze, time);
}
