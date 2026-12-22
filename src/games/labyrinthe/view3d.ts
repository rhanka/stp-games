/**
 * The same maze with real volumes, whole and tilted towards the player:
 * one cell is one metre, row 0 lies far away, hedges stand between the paths.
 * The camera never moves, so the full maze stays readable at 360 x 640.
 */
import { mix, withAlpha } from '../../gl/color';
import type { Color, Renderer, Theme } from '../../gl/types';
import { createIsometricCamera } from '../../gl3d/camera';
import { project } from '../../gl3d/picking';
import type { MutableVec3, Renderer3D, SceneLook } from '../../gl3d/types';
import { FIELD_HEIGHT, VIEW } from './layout';
import {
  BONUS_TIME, CAUGHT_TIME, cellIndex, hedgeTiles, mothMode, type Dir, type Moth, type MothKind, type World,
} from './rules';
import { createPalette, drawControls, scatter, type Palette } from './view';

const PITCH = (62 * Math.PI) / 180;
const TURN: Record<Dir, number> = { up: 0, left: Math.PI / 2, down: Math.PI, right: -Math.PI / 2 };
const KIND_ORDER: Record<MothKind, number> = { direct: 0, ambush: 1, wander: 2, shy: 3 };

interface Colors extends Palette {
  look: SceneLook;
  ground: Color;
  trim: Color;
  glowBright: Color;
  wingGlass: Color;
}

function createColors(theme: Theme): Colors {
  const p = createPalette(theme);
  return {
    ...p,
    look: { background: p.dusk },
    ground: p.path,
    trim: p.hedgeDark,
    glowBright: p.light(p.glow, 0.45),
    wingGlass: withAlpha(mix(theme.background, theme.inverse, theme.dark ? 0.75 : 0.12), 0.55),
  };
}

export interface View3D {
  draw(r3: Renderer3D): void;
  drawOver(r: Renderer, pressed: Dir | null): void;
}

export function createView3D(world: World): View3D {
  const { maze } = world;
  const camera = createIsometricCamera(VIEW, {
    area: { x: 0, y: 0, width: VIEW.width, height: FIELD_HEIGHT },
    show: { width: maze.cols + 2.4, height: 1.6, depth: maze.rows + 2.4 },
    yaw: 0,
    pitch: PITCH,
    target: [0, 0, 0],
  });
  let theme: Theme | null = null;
  let colors: Colors;
  const point: MutableVec3 = [0, 0, 0];
  const tiles = hedgeTiles(maze);
  const wx = (col: number): number => col - (maze.cols - 1) / 2;
  const wz = (row: number): number => row - (maze.rows - 1) / 2;

  return {
    draw(r3) {
      if (r3.theme !== theme) {
        theme = r3.theme;
        colors = createColors(theme);
      }
      const reduced = r3.reducedMotion;
      r3.begin(camera, colors.look);
      r3.box(wx((maze.cols - 1) / 2), -0.1, wz((maze.rows - 1) / 2), maze.cols + 1.8, 0.2, maze.rows + 1.8, colors.trim, 0.06);
      r3.box(wx((maze.cols - 1) / 2), -0.02, wz((maze.rows - 1) / 2), maze.cols + 1.2, 0.04, maze.rows + 1.2, colors.ground);
      for (let ty = 0; ty < tiles.height; ty++) {
        for (let tx = 0; tx < tiles.width; tx++) {
          if (!tiles.hedge[ty * tiles.width + tx]) continue;
          const x = (tx - maze.cols) * 0.5;
          const z = (ty - maze.rows) * 0.5;
          const seed = scatter(tx, ty);
          r3.box(x, 0.26, z, 0.5, 0.52, 0.5, colors.hedge[seed % 3]);
          if (seed % 4 === 0) r3.box(x, 0.56, z, 0.32, 0.09, 0.32, colors.leafLight);
          else if (seed % 9 === 0) r3.cone(x, 0.62, z, 0.09, 0.24, colors.leafLight);
          else if (seed % 11 === 0) r3.box(x, 0.56, z, 0.12, 0.09, 0.12, colors.petal);
        }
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
          const bob = reduced ? 0 : 0.04 * Math.sin(world.time * 2 + seed * 0.7);
          r3.shadow(x, 0.01, z, 0.3, 0.3);
          r3.push();
          r3.translate(x, 0.24 + bob, z);
          r3.scale(pulse);
          r3.cone(0, 0.08, 0, 0.15, 0.18, colors.glow);
          r3.push();
          r3.rotateX(Math.PI);
          r3.cone(0, 0.08, 0, 0.15, 0.18, colors.glowBright);
          r3.pop();
          r3.pop();
        }
      }
      drawPops3d(r3, colors, world);
      for (const moth of world.moths) drawMoth3d(r3, colors, world, moth, xOf(wx, moth), zOf(wz, moth));
      drawFirefly3d(r3, colors, world, wx(world.player.x), wz(world.player.y));
    },
    drawOver(r, pressed) {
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

const xOf = (wx: (v: number) => number, moth: Moth): number => wx(moth.x);
const zOf = (wz: (v: number) => number, moth: Moth): number => wz(moth.y);

function drawFlower3d(r3: Renderer3D, c: Colors, world: World, x: number, z: number): void {
  const reduced = r3.reducedMotion;
  const bob = reduced ? 0 : 0.03 * Math.sin(world.time * 2.2);
  const rotation = reduced ? 0.4 : world.time * 0.6;
  r3.shadow(x, 0.01, z, 0.8, 0.8);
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
    r3.cylinder(x, 0.04, z, 0.25 + t * 1.1, 0.03, withAlpha(color, alpha));
    if (pop.kind === 'eat' || pop.kind === 'bonus') {
      for (let i = 0; i < 6; i++) {
        r3.push();
        r3.translate(x, 0.12, z);
        r3.rotateY((i * Math.PI) / 3 + t * 1.4);
        r3.box(0, 0, -(0.3 + t * 0.8), 0.1, 0.08, 0.22, withAlpha(color, alpha), 0.03);
        r3.pop();
      }
    }
  }
}

function drawMoth3d(r3: Renderer3D, c: Colors, world: World, moth: Moth, x: number, z: number): void {
  const mode = mothMode(world, moth);
  const reduced = r3.reducedMotion;
  const phase = KIND_ORDER[moth.kind] * 1.7;
  r3.shadow(x, 0.01, z, 0.95, 0.95);
  if (mode === 'eaten') {
    const spin = reduced ? 1 : world.time * 6;
    r3.push();
    r3.translate(x, 0.3, z);
    r3.rotateY(TURN[moth.heading]);
    r3.rotateX(spin);
    r3.push();
    r3.scale(1, 0.92, 1.3);
    r3.sphere(0, 0, 0, 0.3, c.cocoon);
    r3.pop();
    for (const offset of [-0.17, 0, 0.17]) {
      r3.push();
      r3.translate(0, 0, offset);
      r3.rotateX(Math.PI / 2);
      r3.cylinder(0, 0, 0, 0.31, 0.055, c.shade(c.cocoon, 0.4));
      r3.pop();
    }
    r3.pop();
    return;
  }
  const bob = reduced || mode === 'nest' ? 0 : 0.045 * Math.sin(world.time * 7 + phase);
  const flapSpeed = mode === 'flee' ? 5 : 14;
  const flap = reduced ? 0.4 : Math.sin(world.time * flapSpeed + phase);
  const wingAngle = mode === 'nest' ? 1.15 : mode === 'flee' ? -0.3 + flap * 0.08 : 0.45 + flap * 0.5;
  const sweep = mode === 'nest' ? 1.0 : mode === 'flee' ? 0.75 : 0.15 * flap;
  const wingColor = c.mothWing[moth.kind];
  const dark = c.shade(wingColor, 0.5);
  r3.push();
  r3.translate(x, 0.34 + bob, z);
  r3.rotateY(TURN[moth.heading]);
  for (const side of [-1, 1] as const) {
    r3.push();
    r3.rotateZ(side * wingAngle);
    r3.rotateY(side * sweep);
    r3.push();
    r3.translate(side * 0.44, 0.04, 0.1);
    r3.scale(1.5, 0.2, 0.95);
    r3.sphere(0, 0, 0, 0.3, wingColor);
    r3.pop();
    if (moth.kind === 'direct') {
      for (const [dx, dz] of [[-0.18, -0.06], [0.05, 0.08], [0.28, -0.04]] as const) {
        r3.push();
        r3.translate(side * (0.44 + dx), 0.11, 0.1 + dz);
        r3.scale(1, 0.35, 1);
        r3.sphere(0, 0, 0, 0.06, dark);
        r3.pop();
      }
    } else if (moth.kind === 'ambush') {
      for (const dx of [-0.22, 0, 0.22]) {
        r3.box(side * (0.44 + dx), 0.1, 0.1, 0.07, 0.04, 0.44, dark);
      }
    } else if (moth.kind === 'wander') {
      for (const [dx, dz] of [[-0.2, -0.1], [0, 0.12], [0.2, -0.08], [0.34, 0.08]] as const) {
        r3.push();
        r3.translate(side * (0.44 + dx), 0.11, 0.1 + dz);
        r3.scale(1, 0.35, 1);
        r3.sphere(0, 0, 0, 0.075, c.light(wingColor, 0.55));
        r3.pop();
      }
    } else {
      for (const dz of [-0.16, 0, 0.16]) {
        r3.push();
        r3.translate(side * 0.86, 0.06, 0.1 + dz);
        r3.rotateZ(-side * Math.PI / 2);
        r3.cone(0, 0, 0, 0.09, 0.18, wingColor);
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
    r3.sphere(side * 0.16, 0.17, -0.06, 0.08, c.light(c.mothBody[moth.kind], 0.3));
    r3.sphere(side * 0.16, 0.17, 0.14, 0.08, c.light(c.mothBody[moth.kind], 0.3));
  }
  r3.sphere(0, 0.04, -0.33, 0.17, c.mothBody[moth.kind]);
  for (const side of [-1, 1] as const) {
    if (mode === 'chase') {
      r3.sphere(side * 0.09, 0.09, -0.46, 0.04, c.ink);
    } else {
      r3.box(side * 0.09, 0.09, -0.47, 0.1, 0.03, 0.03, c.ink);
    }
    r3.push();
    r3.translate(side * 0.08, 0.16, -0.4);
    r3.rotateX(mode === 'chase' ? -0.9 : -0.25);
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
  r3.shadow(x, 0.01, z, 0.7, 0.7);
  if (world.bonusTimeLeft > 0) {
    const fraction = Math.max(0, Math.min(1, world.bonusTimeLeft / BONUS_TIME));
    r3.cylinder(x, 0.03, z, 0.34 + fraction * 0.26, 0.025, withAlpha(c.glow, 0.55));
  }
  const bob = reduced || caught ? 0 : 0.035 * Math.sin(world.time * 10);
  r3.push();
  r3.translate(x, 0.06 + bob, z);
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
  r3.box(0, 0.5, 0.1, 0.46, 0.05, 0.07, c.shade(c.fireflyBody, 0.4));
  r3.box(0, 0.52, -0.06, 0.5, 0.05, 0.07, c.shade(c.fireflyBody, 0.4));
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

