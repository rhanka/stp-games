/**
 * The same board with real volumes: one cell is one metre, columns along x,
 * rows along z (row 0 is the far side). The camera looks at the board from the
 * front and above, so screen directions are the board's directions.
 */
import { mix, withAlpha } from '../../gl/color';
import type { Color, Theme } from '../../gl/types';
import { createPerspectiveCamera, type CameraRig } from '../../gl3d/camera';
import { pickCell } from '../../gl3d/picking';
import type { Renderer3D, SceneLook } from '../../gl3d/types';
import type { BoardGeom } from './layout';
import { BAR_Y, HUD_HEIGHT, VIEW } from './layout';
import type { RunState } from './rules';
import { colOf, rowOf } from './rules';
import { createPalette, type DisplayFruit, type Palette } from './view';

export interface View3dHost {
  state(): RunState;
  display(): readonly DisplayFruit[];
  /** End state of the current animation, drawn when motion is reduced. */
  finalDisplay?: () => readonly DisplayFruit[];
  geom(): BoardGeom;
  selected(): ReadonlySet<number>;
  cursor(): number;
  hint(): ReadonlySet<number>;
  /** Cell under the finger right now, or -1. */
  pressed(): number;
}

export interface View3D {
  readonly camera: CameraRig;
  draw(r3: Renderer3D): void;
  /** Board cell under a logical point, or -1. */
  cellAtPoint(x: number, y: number): number;
}

interface Colors extends Palette {
  look: SceneLook;
  slabEven: Color;
  slabOdd: Color;
  basketFruit: readonly Color[];
}

// A steep, narrow lens: nearly top-down and weakly perspective, so every
// cell, the back row included, keeps almost the size the front row has. The
// board is then fitted into the whole strip between the HUD and the buttons.
const PITCH = (86.5 * Math.PI) / 180;
const FOV = (16 * Math.PI) / 180;

export function createView3d(host: View3dHost): View3D {
  const geom = host.geom();
  const state = host.state();
  const cols = geom.cols;
  const rows = geom.rows;
  const area = { x: 0, y: HUD_HEIGHT, width: VIEW.width, height: BAR_Y - HUD_HEIGHT };
  // Fit the whole board in its area: a hair of margin for the tray at the
  // sides, room above the back row for the fruit that stands on it.
  const aspect = area.width / area.height;
  const tanV = Math.tan(FOV / 2);
  const fitWidth = (cols + 0.18) / (2 * tanV * aspect);
  const fitHeight = (rows * Math.sin(PITCH) + 0.9 * Math.cos(PITCH) + 0.3) / (2 * tanV);
  // The front corners sit nearer the eye and loom larger than the target
  // plane the fit above measures; leave them room.
  const distance = Math.max(fitWidth, fitHeight) + 0.45;
  const camera = createPerspectiveCamera(VIEW, {
    area,
    target: [0, 0, 0],
    yaw: 0,
    pitch: PITCH,
    distance,
    fov: FOV,
    near: distance / 6,
    far: distance * 6,
  });
  let theme: Theme | null = null;
  let colors: Colors | null = null;
  const worldX = (cell: number) => colOf(state, cell) - (cols - 1) / 2;
  const worldZ = (cell: number) => rowOf(state, cell) - (rows - 1) / 2;

  return {
    camera,
    cellAtPoint(x, y) {
      return pickCell(camera, x, y, { columns: cols, rows, cell: 1, x: -cols / 2, z: -rows / 2, y: 0.3 });
    },
    draw(r3) {
      if (r3.theme !== theme || !colors) {
        theme = r3.theme;
        const p = createPalette(theme);
        colors = {
          ...p,
          look: { background: theme.background },
          slabEven: mix(theme.surface, theme.background, 0.35),
          slabOdd: mix(theme.surface, theme.background, 0.75),
          basketFruit: [theme.pieces[2], theme.pieces[4], theme.pieces[0]],
        };
      }
      const c = colors;
      const st = host.state();
      r3.begin(camera, c.look);
      for (let cell = 0; cell < cols * rows; cell++) {
        if (!st.playable[cell]) continue;
        const x = worldX(cell);
        const z = worldZ(cell);
        const even = (colOf(st, cell) + rowOf(st, cell)) % 2 === 0;
        r3.box(x, -0.09, z, 0.95, 0.18, 0.95, even ? c.slabEven : c.slabOdd, 0.04);
        if (st.moss[cell]) {
          r3.box(x, 0.025, z, 0.78, 0.05, 0.78, c.moss, 0.02);
          r3.box(x - 0.2, 0.06, z - 0.15, 0.3, 0.05, 0.3, c.mossLight, 0.02);
        }
      }
      // A low tray under the board so the holes in its shape read as holes.
      r3.box(0, -0.24, 0, cols + 0.16, 0.1, rows + 0.16, c.slabOdd);
      const shown = r3.reducedMotion && host.finalDisplay ? host.finalDisplay() : host.display();
      for (const f of shown) {
        // Display positions are centre-based (col + 0.5); world centres run from -(cols-1)/2.
        const x = f.x - cols / 2;
        const z = f.y - rows / 2;
        r3.shadow(x + 0.05, 0.012, z + 0.04, 0.66 * f.scale, 0.66 * f.scale);
        drawFruit3D(r3, c, f, x, z);
      }
      for (let cell = 0; cell < cols * rows; cell++) {
        if (!st.playable[cell] || st.crate[cell] === 0) continue;
        drawCrate3D(r3, c, worldX(cell), worldZ(cell), st.crate[cell]);
      }
      const mark = (cell: number, color: Color, y: number, size: number) => {
        if (cell < 0 || !st.playable[cell]) return;
        r3.box(worldX(cell), y, worldZ(cell), size, 0.05, size, color, 0.02);
      };
      for (const cell of host.selected()) mark(cell, withAlpha(r3.theme.accent, 0.55), 0.16, 1.0);
      for (const cell of host.hint()) mark(cell, withAlpha(r3.theme.warning, 0.5), 0.11, 1.04);
      mark(host.cursor(), withAlpha(r3.theme.text, 0.28), 0.06, 1.06);
      // The cell the finger is dragging towards, as in 2D.
      mark(host.pressed(), withAlpha(r3.theme.accent, 0.85), 0.21, 1.02);
    },
  };
}

function fruitColors(c: Colors, type: number): Color {
  return c.fruits[Math.max(0, type) % 6];
}

function drawFruit3D(r3: Renderer3D, c: Colors, f: DisplayFruit, wx: number, wz: number): void {
  const color = withAlpha(fruitColors(c, f.type), f.alpha);
  const light = withAlpha(c.fruitsLight[Math.max(0, f.type) % 6], f.alpha);
  const leaf = withAlpha(c.leaf, f.alpha);
  const wood = withAlpha(c.woodDark, f.alpha);
  r3.push();
  r3.translate(wx, 0, wz);
  r3.scale(Math.max(0.05, f.scale));
  if (f.special === 'basket') {
    r3.cylinder(0, 0.2, 0, 0.37, 0.4, withAlpha(c.wood, f.alpha));
    r3.cylinder(0, 0.42, 0, 0.41, 0.1, wood);
    [-0.18, 0, 0.18].forEach((dx, i) => {
      r3.sphere(dx, 0.56, i === 1 ? -0.1 : 0.08, 0.18, withAlpha(c.basketFruit[i], f.alpha));
    });
    r3.box(-0.2, 0.66, 0, 0.3, 0.05, 0.07, wood);
    r3.box(0.2, 0.66, 0, 0.3, 0.05, 0.07, wood);
    r3.box(0, 0.78, 0, 0.07, 0.26, 0.07, wood);
    r3.pop();
    return;
  }
  switch (f.type) {
    case 0: // apple
      r3.push();
      r3.scale(1, 0.88, 1);
      r3.sphere(0, 0.38, 0, 0.34, color);
      r3.pop();
      r3.cylinder(0.03, 0.72, 0, 0.035, 0.2, wood);
      r3.push();
      r3.translate(0.14, 0.8, 0);
      r3.rotateY(0.5);
      r3.box(0.1, 0, 0, 0.3, 0.05, 0.17, leaf, 0.02);
      r3.pop();
      break;
    case 1: // pear
      r3.sphere(0, 0.3, 0, 0.31, color);
      r3.sphere(0, 0.64, 0, 0.2, color);
      r3.cylinder(0.02, 0.86, 0, 0.032, 0.16, wood);
      r3.push();
      r3.translate(0.12, 0.9, 0);
      r3.rotateY(-0.4);
      r3.box(0.09, 0, 0, 0.26, 0.05, 0.15, leaf, 0.02);
      r3.pop();
      break;
    case 2: // plum
      r3.push();
      r3.scale(0.88, 1.06, 0.88);
      r3.sphere(0, 0.36, 0, 0.34, color);
      r3.pop();
      r3.box(0, 0.38, 0.29, 0.055, 0.52, 0.05, withAlpha(c.dark, f.alpha));
      r3.sphere(-0.12, 0.48, 0.24, 0.07, light);
      break;
    case 3: // strawberry
      r3.push();
      r3.translate(0, 0.36, 0);
      r3.rotateX(Math.PI);
      r3.cone(0, 0, 0, 0.35, 0.74, color);
      r3.pop();
      r3.cone(0, 0.76, 0, 0.22, 0.2, leaf);
      r3.box(-0.12, 0.42, 0.27, 0.07, 0.07, 0.04, light);
      r3.box(0.13, 0.3, 0.24, 0.07, 0.07, 0.04, light);
      break;
    case 4: // cherry
      r3.sphere(-0.06, 0.3, 0, 0.28, color);
      r3.push();
      r3.translate(0.02, 0.52, 0);
      r3.rotateZ(-0.65);
      r3.cylinder(0, 0.2, 0, 0.032, 0.48, wood);
      r3.pop();
      r3.push();
      r3.translate(0.26, 0.78, 0);
      r3.rotateY(0.4);
      r3.box(0.1, 0, 0, 0.3, 0.05, 0.16, leaf, 0.02);
      r3.pop();
      r3.sphere(-0.16, 0.4, 0.22, 0.07, light);
      break;
    default: // grapes
      r3.sphere(-0.19, 0.24, 0.08, 0.2, color);
      r3.sphere(0.19, 0.24, 0.08, 0.2, color);
      r3.sphere(0, 0.24, -0.14, 0.2, color);
      r3.sphere(0, 0.5, -0.02, 0.2, color);
      r3.cylinder(0.02, 0.72, -0.02, 0.032, 0.18, wood);
      r3.push();
      r3.translate(0.13, 0.8, -0.02);
      r3.rotateY(0.6);
      r3.box(0.09, 0, 0, 0.28, 0.05, 0.16, leaf, 0.02);
      r3.pop();
      break;
  }
  if (f.leaf) {
    r3.push();
    r3.translate(0.3, 0.82, 0.14);
    r3.rotateY(0.6);
    r3.box(0.08, 0, 0, 0.26, 0.05, 0.15, withAlpha(c.gold, f.alpha), 0.02);
    r3.pop();
    r3.sphere(0.3, 0.86, 0.14, 0.05, withAlpha(c.gold, f.alpha));
  }
  if (f.special === 'row') {
    r3.box(0, 0.84, 0, 1.04, 0.1, 0.16, light);
    r3.push();
    r3.translate(-0.66, 0.84, 0);
    r3.rotateZ(Math.PI / 2);
    r3.cone(0, 0, 0, 0.13, 0.26, light);
    r3.pop();
    r3.push();
    r3.translate(0.66, 0.84, 0);
    r3.rotateZ(-Math.PI / 2);
    r3.cone(0, 0, 0, 0.13, 0.26, light);
    r3.pop();
  } else if (f.special === 'col') {
    r3.box(0, 0.84, 0, 0.16, 0.1, 1.04, light);
    r3.push();
    r3.translate(0, 0.84, -0.66);
    r3.rotateX(-Math.PI / 2);
    r3.cone(0, 0, 0, 0.13, 0.26, light);
    r3.pop();
    r3.push();
    r3.translate(0, 0.84, 0.66);
    r3.rotateX(Math.PI / 2);
    r3.cone(0, 0, 0, 0.13, 0.26, light);
    r3.pop();
  }
  r3.pop();
}

function drawCrate3D(r3: Renderer3D, c: Colors, x: number, z: number, layers: number): void {
  const height = layers >= 2 ? 0.66 : 0.48;
  const wood = layers >= 2 ? c.woodDark : c.wood;
  r3.push();
  r3.translate(x, 0, z);
  for (const [dx, dz] of [[-0.42, -0.42], [0.42, -0.42], [-0.42, 0.42], [0.42, 0.42]] as const) {
    r3.box(dx, height / 2, dz, 0.1, height, 0.1, wood);
  }
  r3.box(0, height - 0.05, -0.42, 0.94, 0.1, 0.09, wood);
  r3.box(0, height - 0.05, 0.42, 0.94, 0.1, 0.09, wood);
  r3.box(-0.42, height - 0.05, 0, 0.09, 0.1, 0.94, wood);
  r3.box(0.42, height - 0.05, 0, 0.09, 0.1, 0.94, wood);
  r3.box(0, 0.12, 0.44, 0.94, 0.09, 0.06, wood);
  r3.box(0, 0.12, -0.44, 0.94, 0.09, 0.06, wood);
  if (layers >= 2) {
    r3.box(0, height / 2, 0.44, 0.94, 0.08, 0.06, wood);
    r3.box(0, height / 2, -0.44, 0.94, 0.08, 0.06, wood);
  }
  r3.pop();
}
