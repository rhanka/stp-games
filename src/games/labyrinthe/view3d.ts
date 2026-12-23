/**
 * The same garden with real volumes, seen from a low window: one cell is one metre, the paths lie at height 0, row 0 is the
 * furthest. The camera looks at the whole garden in perspective and never moves, so no light and no moth is ever out of sight.
 * The renderer has one light and no shadow map: each hedge lays its shadow itself, on the side away from the light.
 */
import { mix, withAlpha } from '../../gl/color';
import type { Color, Renderer, Theme } from '../../gl/types';
import { createPerspectiveCamera, type CameraRig } from '../../gl3d/camera';
import { project } from '../../gl3d/picking';
import type { MutableVec3, Renderer3D, SceneLook, Vec3 } from '../../gl3d/types';
import { FIELD_HEIGHT, HEDGE, HUD_HEIGHT, VIEW } from './layout';
import {
  CAUGHT_TIME, cellIndex, mothMode, stirring, type Dir, type Maze, type Moth, type MothKind, type World,
} from './rules';
import { drawControls, paletteFor, piecesOf, scatter, type Palette } from './view';

const RADIANS = Math.PI / 180;
/** Low enough to see the front of the hedges, high enough to see the ground of the paths behind them. */
const PITCH = 50 * RADIANS;
const FOV = 38 * RADIANS;
/** Part of the view between the strip and the buttons. */
const AREA = { x: 0, y: HUD_HEIGHT, width: VIEW.width, height: FIELD_HEIGHT - HUD_HEIGHT };

/** Every horizontal surface has its own height, or two of them would flicker. In metres, from the bottom to the top. */
export const HEIGHTS = { slab: -0.12, path: 0, chequer: 0.006, shade: 0.014, blob: 0.024, body: 0.36, leaves: 0.44 } as const;
/** Depth of the strip of lawn behind the garden. */
const LAWN = 1.1;
/** The more cells, the larger the characters are drawn in theirs, so that a face or a wing keeps its size on the screen. */
const actorScale = (maze: Maze): number => Math.min(1.3, 1 + 0.06 * Math.max(0, maze.cols - 6));
/** How far the shadow of a hedge falls, to the right and towards the player: the light comes from the far left. */
const SHADE = { x: 0.13, z: 0.17 };
const LIGHT: Vec3 = [-0.5, 0.8, -0.42];
const TURN: Record<Dir, number> = { up: 0, left: Math.PI / 2, down: Math.PI, right: -Math.PI / 2 };
const KIND_ORDER: Record<MothKind, number> = { keeper: 0, tracker: 1, roamer: 2, lurker: 3 };

interface Colors extends Palette {
  look: SceneLook;
  ground: Color;
  chequer: Color;
  /** Ground in the shadow of a hedge. */
  shaded: Color;
  slab: Color;
  trunk: Color;
  glowBright: Color;
  wingGlass: Color;
}

function createColors(theme: Theme): Colors {
  const p = paletteFor(theme);
  return {
    ...p,
    look: { background: p.dusk, light: LIGHT, ambient: 0.42 },
    ground: p.path,
    chequer: p.pathAlt,
    shaded: p.shade(p.pathAlt, 0.3),
    slab: p.shade(mix(theme.pieces[1], theme.pieces[4], 0.35), 0.35),
    trunk: p.shade(theme.pieces[1], 0.5),
    glowBright: p.light(p.glow, 0.45),
    wingGlass: withAlpha(mix(theme.background, theme.inverse, theme.dark ? 0.75 : 0.12), 0.55),
  };
}

export interface View3D {
  draw(r3: Renderer3D): void;
  drawOver(r: Renderer, pressed: Dir | null): void;
}

/**
 * The camera that shows a garden as large as it can be: the near corners touch the sides, and what is left above and below is
 * shared equally.
 */
export function gardenCamera(cols: number, rows: number): CameraRig {
  const x = (cols + HEDGE) / 2 + 0.12;
  const z = (rows + HEDGE) / 2 + 0.12;
  const corners = [-z, z].flatMap((depth) => [HEIGHTS.path, HEIGHTS.leaves].map((height) => [height, depth] as const));
  const tan = Math.tan(FOV / 2);
  const [sin, cos] = [Math.sin(PITCH), Math.cos(PITCH)];
  let distance = 0;
  let aim = 0;
  for (let i = 0; i < 40; i++) {
    /** Height on the screen of a corner, from -1 to 1. */
    const place = ([height, depth]: readonly [number, number]) =>
      (height * cos - (depth - aim) * sin) / ((distance - height * sin - (depth - aim) * cos) * tan);
    const nearer = Math.max(...corners.map(([height, depth]) => height * sin + (depth - aim) * cos + x / (tan * (AREA.width / AREA.height))));
    const higher = Math.max(...corners.map(([height, depth]) => height * sin + (depth - aim) * cos + Math.abs(height * cos - (depth - aim) * sin) / tan));
    distance = Math.max(nearer, higher);
    const places = corners.map(place);
    aim -= ((Math.max(...places) + Math.min(...places)) / 2) * tan * distance * 0.5;
  }
  return createPerspectiveCamera(VIEW, {
    area: AREA, distance, fov: FOV, pitch: PITCH, target: [0, 0, aim], near: distance * 0.4, far: distance * 2.5,
  });
}

export function createView3D(world: World): View3D {
  let camera = gardenCamera(world.maze.cols, world.maze.rows);
  let theme: Theme | null = null;
  let colors: Colors;
  const point: MutableVec3 = [0, 0, 0];
  let shownCols = world.maze.cols;
  let shownRows = world.maze.rows;

  return {
    draw(r3) {
      if (r3.theme !== theme) {
        theme = r3.theme;
        colors = createColors(theme);
      }
      const maze = world.maze;
      if (maze.cols !== shownCols || maze.rows !== shownRows) {
        shownCols = maze.cols;
        shownRows = maze.rows;
        camera = gardenCamera(maze.cols, maze.rows);
      }
      const wx = (col: number): number => col - (maze.cols - 1) / 2;
      const wz = (row: number): number => row - (maze.rows - 1) / 2;
      const reduced = r3.reducedMotion;
      r3.begin(camera, colors.look);
      drawGarden3d(r3, colors, maze);
      for (let row = 0; row < maze.rows; row++) {
        for (let col = 0; col < maze.cols; col++) {
          const cell = cellIndex(maze.cols, col, row);
          const x = wx(col);
          const z = wz(row);
          if (world.bonuses[cell]) drawFlower3d(r3, colors, world, x, z);
          if (!world.lights[cell]) continue;
          const seed = scatter(col, row);
          const pulse = reduced ? 1 : 1 + 0.16 * Math.sin(world.time * 3 + seed);
          const bob = reduced ? 0 : 0.04 * Math.sin(world.time * 2 + seed * 0.7);
          r3.shadow(x, HEIGHTS.blob, z, 0.3, 0.3);
          r3.push();
          r3.translate(x, 0.3 + bob, z);
          r3.scale(pulse);
          r3.cone(0, 0.09, 0, 0.17, 0.2, colors.glow);
          r3.push();
          r3.rotateX(Math.PI);
          r3.cone(0, 0.09, 0, 0.17, 0.2, colors.glowBright);
          r3.pop();
          r3.pop();
        }
      }
      drawPops3d(r3, colors, world);
      for (const moth of world.moths) drawMoth3d(r3, colors, world, moth, xOf(wx, moth), zOf(wz, moth));
      drawFirefly3d(r3, colors, world, wx(world.player.x), wz(world.player.y));
    },
    drawOver(r, pressed) {
      const maze = world.maze;
      const wx = (col: number): number => col - (maze.cols - 1) / 2;
      const wz = (row: number): number => row - (maze.rows - 1) / 2;
      for (const moth of world.moths) {
        if (mothMode(world, moth) !== 'nest') continue;
        if (project(camera, wx(moth.x), 1.05, wz(moth.y), point)) {
          r.text('z', point[0], point[1], 16, r.theme.text, { weight: 'bold' });
        }
      }
      drawControls(r, world, pressed);
    },
  };
}

/** A slab that lies with its top at `top`. */
const slab = (r3: Renderer3D, x: number, z: number, width: number, depth: number, top: number, thickness: number, color: Color): void =>
  r3.box(x, top - thickness / 2, z, width, thickness, depth, color);

/** Ground, hedges and their shadows. Each maze is dealt with its wave: its pieces are kept with it, never with the view. */
function drawGarden3d(r3: Renderer3D, c: Colors, maze: Maze): void {
  const left = -maze.cols / 2;
  const back = -maze.rows / 2;
  slab(r3, 0, -LAWN / 2, maze.cols + 1.1, maze.rows + 1.1 + LAWN, HEIGHTS.slab, 0.5, c.slab);
  // A row of trees behind the last hedge: they hide nothing, and tell at once how far the garden goes.
  const trees = Math.round(maze.cols / 1.5);
  for (let i = 0; i < trees; i++) {
    const seed = scatter(i, maze.cols);
    const x = ((i + 0.5) / trees - 0.5) * (maze.cols + 0.6);
    const z = back - 0.55 - LAWN * (0.4 + 0.004 * (seed % 40));
    const tall = 0.95 + 0.012 * (seed % 50);
    r3.shadow(x + 0.12, HEIGHTS.slab + 0.02, z + 0.1, 0.9, 0.7);
    r3.cylinder(x, HEIGHTS.slab + 0.1, z, 0.07, 0.2, c.trunk);
    r3.cone(x, HEIGHTS.slab + 0.15 + tall * 0.4, z, 0.42, tall * 0.8, c.hedgeDark);
    r3.cone(x, HEIGHTS.slab + 0.15 + tall * 0.75, z, 0.32, tall * 0.65, c.hedge[seed % 3]);
  }
  slab(r3, 0, 0, maze.cols + HEDGE + 0.3, maze.rows + HEDGE + 0.3, HEIGHTS.path, 0.3, c.ground);
  for (let row = 0; row < maze.rows; row++) {
    for (let col = row % 2; col < maze.cols; col += 2) slab(r3, left + col + 0.5, back + row + 0.5, 1, 1, HEIGHTS.chequer, 0.05, c.chequer);
  }
  const pieces = piecesOf(maze);
  for (let i = 0; i < pieces.length; i++) {
    const { x, y, width, height } = pieces[i];
    const cx = left + 0.5 + x + width / 2;
    const cz = back + 0.5 + y + height / 2;
    slab(r3, cx + SHADE.x, cz + SHADE.z, width, height, HEIGHTS.shade, 0.05, c.shaded);
    slab(r3, cx, cz, width, height, HEIGHTS.body, HEIGHTS.body, c.hedgeDark);
    slab(r3, cx, cz, width - 0.05, height - 0.05, HEIGHTS.leaves, 0.14, c.hedge[scatter(i, 1) % 3]);
    // Tufts and small flowers along the top.
    const long = Math.max(width, height);
    for (let at = 0.3, k = 0; at < long - 0.2; at += 0.8, k++) {
      const seed = scatter(i, k);
      const along = at - long / 2;
      const [tx, tz] = width >= height ? [cx + along, cz] : [cx, cz + along];
      if (seed % 3 === 0) r3.cone(tx, HEIGHTS.leaves + 0.07, tz, 0.1, 0.16, c.leafLight);
      else if (seed % 7 === 1) r3.box(tx, HEIGHTS.leaves + 0.03, tz, 0.1, 0.09, 0.1, c.petal);
    }
  }
}

const xOf = (wx: (v: number) => number, moth: Moth): number => wx(moth.x);
const zOf = (wz: (v: number) => number, moth: Moth): number => wz(moth.y);

function drawFlower3d(r3: Renderer3D, c: Colors, world: World, x: number, z: number): void {
  const reduced = r3.reducedMotion;
  const bob = reduced ? 0 : 0.03 * Math.sin(world.time * 2.2);
  const rotation = reduced ? 0.4 : world.time * 0.6;
  r3.shadow(x, HEIGHTS.blob, z, 0.8, 0.8);
  r3.cylinder(x, 0.16, z, 0.035, 0.32, c.hedgeDark);
  r3.cylinder(x, 0.34 + bob, z, 0.21, 0.04, c.petalDark);
  r3.push();
  r3.translate(x, 0.4 + bob, z);
  r3.rotateY(rotation);
  for (let i = 0; i < 6; i++) {
    r3.push();
    r3.rotateY((i * Math.PI) / 3);
    r3.box(0, 0, -0.24, 0.17, 0.05, 0.32, c.petal, 0.02);
    r3.pop();
  }
  r3.pop();
  r3.sphere(x, 0.44 + bob, z, 0.13, c.glowBright);
}

function drawPops3d(r3: Renderer3D, c: Colors, world: World): void {
  for (const pop of world.pops) {
    const t = Math.min(1, pop.t / 0.5);
    const alpha = (1 - t) * 0.9;
    const x = pop.x - (world.maze.cols - 1) / 2;
    const z = pop.y - (world.maze.rows - 1) / 2;
    const color = pop.kind === 'bonus' ? c.petal : pop.kind === 'caught' ? c.ink : c.glow;
    // Reduced motion: the ring is born at its final size, it only fades.
    const grow = r3.reducedMotion ? 1 : t;
    r3.cylinder(x, 0.04, z, 0.25 + grow * 1.1, 0.03, withAlpha(color, alpha));
    if (pop.kind === 'bonus') {
      for (let i = 0; i < 6; i++) {
        r3.push();
        r3.translate(x, 0.12, z);
        r3.rotateY((i * Math.PI) / 3 + grow * 1.4);
        r3.box(0, 0, -(0.3 + grow * 0.8), 0.1, 0.08, 0.22, withAlpha(color, alpha), 0.03);
        r3.pop();
      }
    }
  }
}

/** Wing stretch per kind, in the moth's own frame: round, long, middling, short and wide. */
const WING_SCALE_3D: Record<MothKind, readonly [number, number, number]> = {
  keeper: [1.25, 0.2, 1.1],
  tracker: [1.85, 0.18, 0.72],
  roamer: [1.5, 0.2, 0.95],
  lurker: [1.3, 0.22, 1.2],
};

function drawMoth3d(r3: Renderer3D, c: Colors, world: World, moth: Moth, x: number, z: number): void {
  const mode = mothMode(world, moth);
  const reduced = r3.reducedMotion;
  const phase = KIND_ORDER[moth.kind] * 1.7;
  r3.shadow(x, HEIGHTS.blob, z, 0.95, 0.95);
  const bob = reduced || mode !== 'awake' ? 0 : 0.045 * Math.sin(world.time * 7 + phase);
  // Nested or asleep by a flower: no bob, no flap, wings tucked flat.
  // About to wake up, the wings lift halfway and tremble.
  const stirs = stirring(world, moth);
  const flap = reduced || mode !== 'awake' ? -0.2 : Math.sin(world.time * 14 + phase);
  const tremble = stirs && !reduced ? 0.14 * Math.sin(world.time * 40) : 0;
  const wingAngle = stirs ? 0.7 + tremble : mode === 'nest' ? 1.15 : mode === 'sleep' ? 0.95 : 0.45 + flap * 0.5;
  const sweep = mode === 'nest' ? 1.0 : mode === 'sleep' ? 0.85 : 0.15 * flap;
  const wingColor = c.mothWing[moth.kind];
  const dark = c.mothWingDark[moth.kind];
  const pale = c.mothWingLight[moth.kind];
  const [wingX, wingY, wingZ] = WING_SCALE_3D[moth.kind];
  r3.push();
  r3.translate(x, 0.42 + bob, z);
  r3.scale(actorScale(world.maze));
  r3.rotateY(TURN[moth.heading]);
  for (const side of [-1, 1] as const) {
    r3.push();
    r3.rotateZ(side * wingAngle);
    r3.rotateY(side * sweep);
    r3.push();
    r3.translate(side * 0.44, 0.04, 0.1);
    r3.scale(wingX, wingY, wingZ);
    r3.sphere(0, 0, 0, 0.3, wingColor);
    r3.pop();
    // Patterns first, colour second, and big enough to read at 360 px:
    // flattened spheres of about 0.22 m across, thick pale stripes, big cones.
    if (moth.kind === 'keeper') {
      for (const [dx, dz] of [[-0.2, -0.07], [0.06, 0.09], [0.3, -0.05]] as const) {
        r3.push();
        r3.translate(side * (0.44 + dx), 0.12, 0.1 + dz);
        r3.scale(1, 0.35, 1);
        r3.sphere(0, 0, 0, 0.11, dark);
        r3.pop();
      }
    } else if (moth.kind === 'tracker') {
      for (const dx of [-0.26, 0.02, 0.3]) {
        r3.box(side * (0.44 + dx), 0.11, 0.1, 0.11, 0.05, 0.52, pale);
      }
    } else if (moth.kind === 'roamer') {
      for (const [dx, dz] of [[-0.22, -0.12], [0.02, 0.14], [0.22, -0.1], [0.38, 0.1]] as const) {
        r3.push();
        r3.translate(side * (0.44 + dx), 0.12, 0.1 + dz);
        r3.scale(1, 0.35, 1);
        r3.sphere(0, 0, 0, 0.115, dark);
        r3.pop();
      }
    } else {
      for (const dz of [-0.2, 0, 0.2]) {
        r3.push();
        r3.translate(side * 0.95, 0.07, 0.1 + dz);
        r3.rotateZ(-side * Math.PI / 2);
        r3.cone(0, 0, 0, 0.13, 0.26, pale);
        r3.pop();
      }
    }
    r3.pop();
  }
  r3.push();
  r3.scale(0.85, 0.8, 1.5);
  r3.sphere(0, 0, 0.03, 0.27, c.mothBody[moth.kind]);
  r3.pop();
  for (const side of [-1, 1] as const) {
    r3.sphere(side * 0.16, 0.17, -0.06, 0.08, c.mothBodyLight[moth.kind]);
    r3.sphere(side * 0.16, 0.17, 0.14, 0.08, c.mothBodyLight[moth.kind]);
  }
  r3.sphere(0, 0.04, -0.33, 0.17, c.mothBody[moth.kind]);
  for (const side of [-1, 1] as const) {
    if (mode === 'awake') {
      r3.sphere(side * 0.09, 0.09, -0.46, 0.04, c.ink);
    } else {
      r3.box(side * 0.09, 0.09, -0.47, 0.1, 0.03, 0.03, c.ink);
    }
    r3.push();
    r3.translate(side * 0.08, 0.16, -0.4);
    r3.rotateX(mode === 'awake' ? -0.9 : -0.25);
    r3.rotateZ(side * -0.45);
    r3.cone(0, 0.15, 0, 0.055, 0.32, c.ink);
    r3.pop();
  }
  r3.pop();
}

function drawFirefly3d(r3: Renderer3D, c: Colors, world: World, x: number, z: number): void {
  const player = world.player;
  const reduced = r3.reducedMotion;
  const caught = world.phase === 'caught';
  r3.shadow(x, HEIGHTS.blob, z, 0.7, 0.7);
  if (world.bonusTimeLeft > 0) {
    const fraction = Math.max(0, Math.min(1, world.bonusTimeLeft / world.config.flowerTime));
    r3.cylinder(x, 0.03, z, 0.34 + fraction * 0.26, 0.025, withAlpha(c.glow, 0.55));
  }
  const bob = reduced || caught ? 0 : 0.035 * Math.sin(world.time * 10);
  r3.push();
  r3.translate(x, 0.08 + bob, z);
  r3.scale(actorScale(world.maze));
  if (caught) {
    const t = reduced ? 1 : Math.min(1, world.phaseTime / CAUGHT_TIME);
    r3.rotateY(TURN[player.facing] + t * Math.PI * 2);
    r3.push();
    r3.scale(1, 0.9, 1.1);
    r3.sphere(0, 0.28, 0, 0.3, c.fireflyBody);
    r3.pop();
    for (const side of [-1, 1] as const) {
      r3.box(side * 0.3, 0.18, 0.12, 0.34, 0.04, 0.2, c.wingGlass, 0.02);
      r3.box(side * 0.1, 0.24, -0.3, 0.09, 0.03, 0.03, c.ink);
    }
    r3.sphere(0, 0.26, -0.22, 0.16, c.fireflyFace);
    r3.pop();
    return;
  }
  r3.rotateY(TURN[player.facing]);
  const flap = reduced ? 0.5 : 0.55 + 0.45 * Math.sin(world.time * 22);
  for (const side of [-1, 1] as const) {
    r3.push();
    r3.rotateZ(side * flap);
    r3.box(side * 0.36, 0.42, 0.18, 0.56, 0.03, 0.3, c.wingGlass, 0.05);
    r3.pop();
    for (const at of [-0.14, 0.02, 0.18]) {
      r3.push();
      r3.translate(side * 0.26, 0.1, at);
      r3.rotateY(side * 0.5);
      r3.box(0, 0, 0, 0.18, 0.04, 0.05, c.ink);
      r3.pop();
    }
  }
  r3.push();
  r3.translate(0, 0.26, 0.24);
  r3.scale(1, 0.85, 1.3);
  r3.sphere(0, 0, 0, 0.18, c.glowBright);
  r3.pop();
  r3.push();
  r3.scale(1, 0.82, 1.35);
  r3.sphere(0, 0.3, 0, 0.28, c.fireflyBody);
  r3.pop();
  r3.box(0, 0.5, 0.1, 0.46, 0.05, 0.07, c.fireflyDark);
  r3.box(0, 0.52, -0.06, 0.5, 0.05, 0.07, c.fireflyDark);
  r3.sphere(0, 0.33, -0.32, 0.18, c.fireflyFace);
  r3.box(0, 0.29, -0.47, 0.13, 0.12, 0.13, c.fireflyFace, 0.05);
  r3.sphere(0, 0.3, -0.54, 0.045, c.ink);
  for (const side of [-1, 1] as const) {
    r3.sphere(side * 0.1, 0.4, -0.44, 0.04, c.ink);
    r3.push();
    r3.translate(side * 0.09, 0.47, -0.36);
    r3.rotateX(-0.8);
    r3.rotateZ(side * -0.5);
    r3.cylinder(0, 0.13, 0, 0.02, 0.27, c.ink);
    r3.sphere(0, 0.28, 0, 0.05, c.glowBright);
    r3.pop();
  }
  r3.pop();
}
