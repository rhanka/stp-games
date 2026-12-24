/**
 * The same garden with real volumes, seen from a low window: one cell is one metre, the paths lie at height 0, row 0 is the
 * furthest. The camera looks at the whole garden in perspective and never moves, so no light and no moth is ever out of sight.
 * The renderer has one light and no shadow map: each hedge lays its shadow itself, on the side away from the light.
 */
import { withAlpha } from '../../gl/color';
import { readable } from '../../gl/readable';
import type { Color, Renderer, Theme } from '../../gl/types';
import { bake } from '../../gl3d/bake';
import { createRig, type CameraRig } from '../../gl3d/camera';
import { perspective } from '../../gl3d/matrix';
import { project } from '../../gl3d/picking';
import type { MutableVec3, Renderer3D, SceneLook, Vec3 } from '../../gl3d/types';
import { HALO } from './cast';
import { mushroom } from './mushroom';
import { HEDGE, UPRIGHT, type Layout } from './layout';
import { drawMeadow3d, growMeadow } from './meadow';
import { cellIndex, DELTA, isOpen, type Dir, type Maze, type World } from './rules';
import type { Skin } from './skin';
import { drawControls, mothPose, paletteFor, piecesOf, playerPose, scatter, sleepsOn, type Palette } from './view';

const RADIANS = Math.PI / 180;
/** Low enough to see the front of the hedges, high enough to see the ground of the paths behind them: the one that shows the garden the largest. */
const PITCHES = [42, 44, 46, 48, 50, 52, 54, 56, 58, 60, 62].map((degrees) => degrees * RADIANS);
const FOV = 38 * RADIANS;

/** Every horizontal surface has its own height, or two of them would flicker. In metres, from the bottom to the top. */
export const HEIGHTS = { path: 0, chequer: 0.006, shade: 0.014, glow: 0.02, blob: 0.024, body: 0.36, leaves: 0.44 } as const;
/** Height of the heart of a light to gather: a moth flies over it. */
export const LIGHT_HEIGHT = 0.235;
/** Height of those who fly: low enough for the ground to tell which cell they are in, high enough to show over the hedge in front. */
const FLIGHT = { firefly: 0.23, moth: 0.34 };
/** A moth asleep has its wings folded: it is drawn that much larger, to be found on a small screen. It is back to its size as they open. */
const ASLEEP = 0.5;
export const mothSize = (open: number): number => 1 + ASLEEP * (1 - open);
/** In another look, those who hunt are never smaller than this on a phone: they decide the round. */
export const HUNTER = 1.25;
/** Those who fly lean towards the eye: their whole outline shows, and it needs no more width for it. */
const LEAN = 0.45;
/** How far the shadow of a hedge falls, to the right and towards the player: the light comes from the far left. */
const SHADE = { x: 0.13, z: 0.17 };
const LIGHT: Vec3 = [-0.5, 0.8, -0.42];
const TURN: Record<Dir, number> = { up: 0, left: Math.PI / 2, down: Math.PI, right: -Math.PI / 2 };

interface Colors extends Palette {
  ground: Color;
  chequer: Color;
  /** Ground in the shadow of a hedge. */
  shaded: Color;
  glowBright: Color;
  /** The light on the ground, and the one around a small star. */
  pool: Color;
  spark: Color;
}

function createColors(theme: Theme, skin: Skin | null): Colors {
  const p = paletteFor(theme, skin);
  return {
    ...p,
    ground: p.path,
    chequer: p.pathAlt,
    shaded: p.shade(p.pathAlt, 0.3),
    glowBright: p.light(p.glow, 0.45),
    pool: skin ? skin.beam : withAlpha(p.glow, theme.dark ? 0.9 : 1),
    spark: withAlpha(p.glow, 0.25),
  };
}

export interface View3D {
  draw(r3: Renderer3D): void;
  drawOver(r: Renderer, pressed: Dir | null): void;
  fit(layout: Layout): void;
  /** Outline of the garden on the screen: the feet of the hedges in front, and the tops of those at the back. */
  field(): number[];
}

/**
 * The camera that shows a garden as large as it can be: the near corners touch the sides, and what is left above and below is
 * shared equally.
 */
export function gardenCamera(cols: number, rows: number, layout = UPRIGHT): CameraRig {
  const cameras = PITCHES.map((pitch) => cameraAt(cols, rows, layout, pitch));
  const shares = cameras.map((camera) => areaOf(fieldOf(camera, cols, rows)));
  return cameras[shares.indexOf(Math.max(...shares))];
}

const corner: MutableVec3 = [0, 0, 0];
function fieldOf(camera: CameraRig, cols: number, rows: number): number[] {
  const [x, z] = [(cols + HEDGE) / 2, (rows + HEDGE) / 2];
  return ([[-x, HEIGHTS.leaves, -z], [x, HEIGHTS.leaves, -z], [x, HEIGHTS.path, z], [-x, HEIGHTS.path, z]] as const).flatMap(([right, up, near]) => {
    project(camera, right, up, near, corner);
    return [corner[0], corner[1]];
  });
}
/** Of four corners, the first two at one height and the last two at another. */
const areaOf = ([ax, ay, bx, , cx, cy, dx]: readonly number[]): number => ((bx - ax + cx - dx) / 2) * (cy - ay);

function cameraAt(cols: number, rows: number, layout: Layout, pitch: number): CameraRig {
  const area = layout.solid;
  const x = (cols + HEDGE) / 2 + 0.12;
  const z = (rows + HEDGE) / 2 + 0.12;
  const corners = [-z, z].flatMap((depth) => [HEIGHTS.path, HEIGHTS.leaves].map((height) => [height, depth] as const));
  const tan = Math.tan(FOV / 2);
  const [sin, cos] = [Math.sin(pitch), Math.cos(pitch)];
  let distance = 0;
  let aim = 0;
  for (let i = 0; i < 40; i++) {
    /** Height on the screen of a corner, from -1 to 1. */
    const place = ([height, depth]: readonly [number, number]) =>
      (height * cos - (depth - aim) * sin) / ((distance - height * sin - (depth - aim) * cos) * tan);
    const nearer = Math.max(...corners.map(([height, depth]) => height * sin + (depth - aim) * cos + x / (tan * (area.width / area.height))));
    const higher = Math.max(...corners.map(([height, depth]) => height * sin + (depth - aim) * cos + Math.abs(height * cos - (depth - aim) * sin) / tan));
    distance = Math.max(nearer, higher);
    const places = corners.map(place);
    aim -= ((Math.max(...places) + Math.min(...places)) / 2) * tan * distance * 0.5;
  }
  // The garden is framed in its room, but the meadow goes on under the words and the arrows: the eye of the room is stretched over the whole box.
  const { width, height } = layout;
  const [wide, tall] = [area.width / width, area.height / height];
  const [right, up] = [(2 * area.x + area.width) / width - 1, 1 - (2 * area.y + area.height) / height];
  return createRig({ target: [0, 0, aim] }, { x: 0, y: 0, width, height }, 0, pitch, (projection) => {
    perspective(projection, FOV, area.width / area.height, distance * 0.3, distance * 3);
    for (let column = 0; column < 16; column += 4) {
      projection[column] = projection[column] * wide + projection[column + 3] * right;
      projection[column + 1] = projection[column + 1] * tall + projection[column + 3] * up;
    }
    // The distance of the eye goes into the projection, as in stage.ts: the still picture of fluid.ts is lost with an ordinary perspective, whose last number is 0.
    for (let row = 0; row < 4; row++) projection[12 + row] -= distance * projection[8 + row];
    return 0;
  });
}

export function createView3D(world: World, skin: Skin | null = null): View3D {
  let layout = UPRIGHT;
  let camera = gardenCamera(world.maze.cols, world.maze.rows);
  let meadow = growMeadow(camera, layout, world.maze.cols, world.maze.rows);
  // One object for a maze, a theme and a frame: the model of the garden is made again for another one. Every wave deals a new maze, often of the same size.
  let garden = { maze: world.maze };
  let look = lookOf(world.maze);
  let theme: Theme | null = null;
  let colors: Colors;
  const point: MutableVec3 = [0, 0, 0];
  let shownCols = world.maze.cols;
  let shownRows = world.maze.rows;

  return {
    fit(next) {
      layout = next;
      camera = gardenCamera(shownCols, shownRows, layout);
      meadow = growMeadow(camera, layout, shownCols, shownRows);
      garden = { ...garden };
    },
    field: () => fieldOf(camera, shownCols, shownRows),
    draw(r3) {
      if (r3.theme !== theme) {
        theme = r3.theme;
        colors = createColors(theme, skin);
        meadow = { ...meadow };
        garden = { ...garden };
      }
      const maze = world.maze;
      if (garden.maze !== maze) garden = { maze };
      if (maze.cols !== shownCols || maze.rows !== shownRows) {
        shownCols = maze.cols;
        shownRows = maze.rows;
        camera = gardenCamera(maze.cols, maze.rows, layout);
        meadow = growMeadow(camera, layout, maze.cols, maze.rows);
        look = lookOf(maze);
      }
      const wx = (col: number): number => col - (maze.cols - 1) / 2;
      const wz = (row: number): number => row - (maze.rows - 1) / 2;
      const reduced = r3.reducedMotion;
      if (skin) skin.around(r3, camera, layout, maze, reduced ? 0 : world.time, (model) => drawGarden3d(model, colors, maze), garden);
      else {
        look.background = colors.meadow;
        r3.begin(camera, look);
        // Both are models, made once for a maze, a screen and a theme: a frame draws what moves.
        r3.still('meadow', bake, (model) => drawMeadow3d(model, colors, meadow), meadow);
        r3.still('garden', bake, (model) => drawGarden3d(model, colors, maze), garden);
      }
      for (let row = 0; row < maze.rows; row++) {
        for (let col = 0; col < maze.cols; col++) {
          const cell = cellIndex(maze.cols, col, row);
          const x = wx(col);
          const z = wz(row);
          if (world.bonuses[cell]) drawFlower3d(r3, colors, world, x, z);
          if (!world.lights[cell]) continue;
          const seed = scatter(col, row);
          const pulse = reduced ? 1 : 1 + 0.16 * Math.sin(world.time * 3 + seed);
          const bob = reduced ? 0 : 0.02 * Math.sin(world.time * 2 + seed * 0.7);
          r3.halo(x, LIGHT_HEIGHT + bob, z, 0.56, colors.spark);
          r3.push();
          r3.translate(x, LIGHT_HEIGHT + bob, z);
          r3.scale(pulse);
          r3.glow(0.4);
          r3.cone(0, 0.0425, 0, 0.06, 0.085, colors.glow);
          r3.push();
          r3.rotateX(Math.PI);
          r3.cone(0, 0.0425, 0, 0.06, 0.085, colors.glowBright);
          r3.pop();
          r3.pop();
        }
      }
      drawPops3d(r3, colors, world);
      for (const moth of world.moths) {
        const [x, z] = [wx(moth.x), wz(moth.y)];
        const pose = mothPose(world, moth, reduced);
        r3.shadow(x, HEIGHTS.blob, z, 0.32, 0.32);
        if (pose.awake) r3.halo(x, FLIGHT.moth, z, HALO.moth * 2, withAlpha(colors.mothWing[moth.kind], 0.6));
        // A light rim, on the ground around it: its shape is seen on a dark path, asleep too.
        if (skin) r3.halo(x, HEIGHTS.glow, z, 0.78, withAlpha(colors.mothEdge[moth.kind], pose.awake ? 0.55 : 0.35), true);
        r3.push();
        r3.translate(x, FLIGHT.moth + (pose.awake ? 0.012 * pose.beat : 0), z);
        r3.rotateX(LEAN);
        r3.rotateY(TURN[moth.heading]);
        r3.scale(Math.max(mothSize(pose.open), skin && layout.player > 1 ? HUNTER : 1));
        colors.cast.moths[moth.kind].solid(r3, colors, pose);
        r3.pop();
      }
      drawPlayer3d(r3, colors, world, wx(world.player.x), wz(world.player.y), layout.player);
    },
    drawOver(r, pressed) {
      const maze = world.maze;
      const wx = (col: number): number => col - (maze.cols - 1) / 2;
      const wz = (row: number): number => row - (maze.rows - 1) / 2;
      for (const moth of world.moths) {
        if (!sleepsOn(world, moth)) continue;
        if (project(camera, wx(moth.x) + 0.16, 0.6, wz(moth.y), point)) {
          r.text('z', point[0], point[1], readable(r, 16), paletteFor(r.theme, skin).words, { weight: 'bold' });
        }
      }
      drawControls(r, world, pressed, layout, skin);
    },
  };
}

/** The meadow goes on to the sides of the screen. Shadows are drawn finely, for the garden and its first trees only. */
const lookOf = ({ cols, rows }: Maze): SceneLook => ({
  light: LIGHT, ambient: 0.42, whole: true, stage: { min: [-cols / 2 - 2, -0.3, -rows / 2 - 2.5], max: [cols / 2 + 2, 1.6, rows / 2 + 1] },
});

/** A slab that lies with its top at `top`. */
const slab = (r3: Renderer3D, x: number, z: number, width: number, depth: number, top: number, thickness: number, color: Color): void =>
  r3.box(x, top - thickness / 2, z, width, thickness, depth, color);

/** Ground, hedges and their shadows. Each maze is dealt with its wave: its pieces are kept with it, never with the view. */
function drawGarden3d(r3: Renderer3D, c: Colors, maze: Maze): void {
  const left = -maze.cols / 2;
  const back = -maze.rows / 2;
  slab(r3, 0, 0, maze.cols + HEDGE + 0.3, maze.rows + HEDGE + 0.3, HEIGHTS.path, 0.3, c.ground);
  for (let row = 0; row < maze.rows; row++) {
    for (let col = row % 2; col < maze.cols; col += 2) slab(r3, left + col + 0.5, back + row + 0.5, 1, 1, HEIGHTS.chequer, 0.05, c.chequer);
  }
  const pieces = piecesOf(maze);
  for (let i = 0; i < pieces.length; i++) {
    const { x, y, width, height } = pieces[i];
    const cx = left + 0.5 + x + width / 2;
    const cz = back + 0.5 + y + height / 2;
    // Another look brings its own lights, and the shadows that go with them.
    if (!c.skin) slab(r3, cx + SHADE.x, cz + SHADE.z, width, height, HEIGHTS.shade, 0.05, c.shaded);
    slab(r3, cx, cz, width, height, HEIGHTS.body, HEIGHTS.body, c.hedgeDark);
    slab(r3, cx, cz, width - 0.05, height - 0.05, HEIGHTS.leaves, 0.14, c.hedge[scatter(i, 1) % 3]);
    // Tufts and small flowers along the top.
    const long = Math.max(width, height);
    for (let at = 0.3, k = 0; at < long - 0.2; at += 0.8, k++) {
      const seed = scatter(i, k);
      const along = at - long / 2;
      const [tx, tz] = width >= height ? [cx + along, cz] : [cx, cz + along];
      if (seed % 3 === 0) r3.cone(tx, HEIGHTS.leaves + 0.07, tz, 0.1, 0.16, c.leafLight);
      else if (seed % 7 === 1 && c.skin) mushroom(r3, c.skin.colors, tx, HEIGHTS.leaves, tz, 0.075);
      else if (seed % 7 === 1) r3.box(tx, HEIGHTS.leaves + 0.03, tz, 0.1, 0.09, 0.1, c.petal);
    }
  }
}

function drawFlower3d(r3: Renderer3D, c: Colors, world: World, x: number, z: number): void {
  const reduced = r3.reducedMotion;
  const bob = reduced ? 0 : 0.02 * Math.sin(world.time * 2.2);
  const rotation = reduced ? 0.4 : world.time * 0.6;
  r3.shadow(x, HEIGHTS.blob, z, 0.4, 0.4);
  r3.cylinder(x, 0.11, z, 0.014, 0.22, c.hedgeDark);
  r3.push();
  r3.translate(x, 0.23 + bob, z);
  r3.rotateY(rotation);
  for (let i = 0; i < 6; i++) {
    r3.push();
    r3.rotateY((i * Math.PI) / 3);
    r3.rotateX(0.3);
    r3.translate(0, 0, -0.13);
    r3.scale(0.052, 0.014, 0.1);
    r3.sphere(0, 0, 0, 1, c.petal);
    r3.pop();
  }
  r3.cylinder(0, 0.008, 0, 0.066, 0.03, c.petalDark);
  r3.sphere(0, 0.025, 0, 0.05, c.glowBright);
  r3.pop();
}

function drawPops3d(r3: Renderer3D, c: Colors, world: World): void {
  for (const pop of world.pops) {
    const t = Math.min(1, pop.t / 0.5);
    const alpha = (1 - t) * 0.9;
    const x = pop.x - (world.maze.cols - 1) / 2;
    const z = pop.y - (world.maze.rows - 1) / 2;
    const color = pop.kind === 'bonus' ? c.petal : pop.kind === 'caught' ? c.words : c.glow;
    // Reduced motion: the ring is born at its final size, it only fades.
    const grow = r3.reducedMotion ? 1 : t;
    // A light that is gathered fades in a soft gleam: only a flower or a catch draws a ring.
    if (pop.kind === 'light') r3.halo(x, HEIGHTS.glow, z, 0.5 + grow * 0.6, withAlpha(color, alpha * 0.7), true);
    else r3.cylinder(x, 0.04, z, 0.12 + grow * 0.4, 0.03, withAlpha(color, alpha * 0.7));
    if (pop.kind === 'bonus') {
      for (let i = 0; i < 6; i++) {
        r3.push();
        r3.translate(x, 0.12, z);
        r3.rotateY((i * Math.PI) / 3 + grow * 1.4);
        r3.box(0, 0, -(0.15 + grow * 0.4), 0.05, 0.04, 0.11, withAlpha(color, alpha), 0.015);
        r3.pop();
      }
    }
  }
}

function drawPlayer3d(r3: Renderer3D, c: Colors, world: World, x: number, z: number, grown: number): void {
  const pose = playerPose(world, r3.reducedMotion);
  // Its light tells where it is, not its size. The hedges stop it.
  r3.halo(x, HEIGHTS.glow, z, HALO.player * 2.6 * grown, withAlpha(c.pool, c.pool[3] * pose.light), true);
  r3.halo(x, FLIGHT.firefly, z, HALO.player * 1.6 * grown, withAlpha(c.pool, 0.4 * pose.light));
  if (c.skin && pose.open > 0) {
    const { x: px, y: py, facing } = world.player;
    const { x: right, y: near } = DELTA[facing];
    const [col, row] = [Math.round(px), Math.round(py)];
    for (const [ahead, size] of [[0.42, 0.6], [0.8, 0.95]]) {
      // A hedge stops the beam too.
      const further = Math.round(px + right * ahead) !== col || Math.round(py + near * ahead) !== row;
      if (further && !isOpen(world.maze, col, row, facing)) break;
      r3.halo(x + right * ahead, HEIGHTS.glow, z + near * ahead, size, withAlpha(c.pool, 0.7 * c.pool[3] * pose.light), true);
    }
  }
  r3.shadow(x, HEIGHTS.blob, z, 0.22, 0.22);
  if (world.bonusTimeLeft > 0) {
    const fraction = Math.max(0, Math.min(1, world.bonusTimeLeft / world.config.flowerTime));
    r3.cylinder(x, 0.03, z, 0.13 + fraction * 0.12, 0.02, withAlpha(c.petal, 0.6));
  }
  r3.push();
  r3.translate(x, FLIGHT.firefly + (r3.reducedMotion || pose.open === 0 ? 0 : 0.015 * Math.sin(world.time * 6)), z);
  r3.rotateX(LEAN);
  r3.rotateY(TURN[world.player.facing] - pose.turned);
  r3.scale(grown);
  c.cast.player.solid(r3, c, pose);
  r3.pop();
}
