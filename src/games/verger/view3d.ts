/**
 * The same board with real volumes: one cell is one metre, columns along x,
 * rows along z (row 0 is the far side). The camera looks at the board from the
 * front and above at a real perspective pitch, so screen directions are the
 * board's directions and depth reads at first sight: near rows loom larger,
 * crates show their sides, and a garden stands behind the far edge.
 */
import { mix, withAlpha } from '../../gl/color';
import type { Color, Theme } from '../../gl/types';
import { createPerspectiveCamera, type CameraRig } from '../../gl3d/camera';
import { pickGround } from '../../gl3d/picking';
import type { MutableVec3 } from '../../gl3d/types';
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
  /** Crates as shown: they change when a harvest lands, not at the swap. Defaults to the live state. */
  crates?(): readonly number[];
  moss?(): readonly boolean[];
}

export interface View3D {
  readonly camera: CameraRig;
  draw(r3: Renderer3D): void;
  /** Board point under a logical point, in fractional cells at fruit height, or null. */
  boardPoint(x: number, y: number): { x: number; y: number } | null;
  /** Board cell under a logical point, or -1. */
  cellAtPoint(x: number, y: number): number;
}

interface Colors extends Palette {
  look: SceneLook;
  slabEven: Color;
  slabOdd: Color;
  basketFruit: readonly Color[];
  grass: Color;
  hedgeDark: Color;
  hedgeLight: Color;
}

/** Pushes a colour away from its own grey, for rich saturated fruit and garden greens. Built once per theme, never per frame. */
function vivid(color: Color, amount: number): Color {
  const grey = (color[0] + color[1] + color[2]) / 3;
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  return [clamp(grey + (color[0] - grey) * amount), clamp(grey + (color[1] - grey) * amount), clamp(grey + (color[2] - grey) * amount), color[3]];
}

// A real perspective: a 62-degree pitch and a 35-degree lens. High enough for
// the far rows to stay easy to touch, low enough for the far row to read at
// roughly four fifths of the near row and fruit volumes stand up
// from the board. The fit below keeps the whole board, front corners and
// garden included, inside the strip between the HUD and the buttons.
export const PITCH = (62 * Math.PI) / 180;
const FOV = (35 * Math.PI) / 180;
/** Height of a fruit's body: touches pick the volume the player sees, not the ground under it. */
export const FRUIT_PICK_Y = 0.38;
/** How far past a cell edge a touch may land and still be helped onto that cell's fruit. */
const PICK_HELP = 0.72;
const pickHit: MutableVec3 = [0, 0, 0];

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
  const cosP = Math.cos(PITCH);
  const sinP = Math.sin(PITCH);
  const halfDepth = rows / 2;
  // Width is fitted at the front edge, which sits nearer the eye by half the
  // board's depth along the view axis, so its corners stay in frame.
  const widthDist = (cols + 0.5) / 2 / (tanV * aspect) + halfDepth * cosP;
  // Height fits the projected depth, a fruit's height, garden headroom above
  // the back row and a foot of tray below the front row.
  const heightDist = (rows * sinP + cosP + 2.1) / (2 * tanV);
  const distance = Math.max(widthDist, heightDist) + 0.6;
  const camera = createPerspectiveCamera(VIEW, {
    area,
    // A touch behind the board centre: the board sits low, the garden gets the headroom.
    target: [0, 0.15, -0.45],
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

  const boardPoint = (x: number, y: number): { x: number; y: number } | null => {
    if (!pickGround(camera, x, y, pickHit, FRUIT_PICK_Y)) return null;
    const px = pickHit[0] + cols / 2;
    const py = pickHit[2] + rows / 2;
    if (px >= 0 && px < cols && py >= 0 && py < rows) return { x: px, y: py };
    // Missed the board: help the touch onto the centre of the nearest cell within reach.
    const cx = Math.min(cols - 1, Math.max(0, Math.floor(px))) + 0.5;
    const cy = Math.min(rows - 1, Math.max(0, Math.floor(py))) + 0.5;
    return Math.hypot(px - cx, py - cy) <= PICK_HELP ? { x: cx, y: cy } : null;
  };

  return {
    camera,
    boardPoint,
    cellAtPoint(x, y) {
      const at = boardPoint(x, y);
      return at ? Math.floor(at.y) * cols + Math.floor(at.x) : -1;
    },
    draw(r3) {
      if (r3.theme !== theme || !colors) {
        theme = r3.theme;
        const p = createPalette(theme);
        colors = {
          ...p,
          fruits: p.fruits.map((fruit) => vivid(fruit, 1.3)),
          fruitsLight: p.fruitsLight.map((fruit) => vivid(fruit, 1.2)),
          look: { background: mix(theme.background, p.gold, 0.16) },
          slabEven: mix(theme.surface, theme.background, 0.3),
          slabOdd: mix(theme.surface, theme.background, 0.68),
          basketFruit: [theme.pieces[2], theme.pieces[4], theme.pieces[0]],
          grass: vivid(mix(theme.pieces[4], p.leaf, 0.45), 1.25),
          hedgeDark: vivid(p.leafDark, 1.2),
          hedgeLight: vivid(p.mossLight, 1.3),
        };
      }
      const c = colors;
      const st = host.state();
      r3.begin(camera, c.look);
      drawGarden(r3, c, cols, rows);
      const shownMoss = host.moss?.() ?? st.moss;
      for (let cell = 0; cell < cols * rows; cell++) {
        if (!st.playable[cell]) continue;
        const x = worldX(cell);
        const z = worldZ(cell);
        const even = (colOf(st, cell) + rowOf(st, cell)) % 2 === 0;
        r3.box(x, -0.09, z, 0.95, 0.18, 0.95, even ? c.slabEven : c.slabOdd, 0.04);
        if (shownMoss[cell]) {
          r3.box(x, 0.025, z, 0.78, 0.05, 0.78, c.moss, 0.02);
          r3.box(x - 0.2, 0.06, z - 0.15, 0.3, 0.05, 0.3, c.mossLight, 0.02);
        }
      }
      // A low tray under the board so the holes in its shape read as holes.
      r3.box(0, -0.16, 0, cols + 0.16, 0.12, rows + 0.16, c.slabOdd);
      const shown = r3.reducedMotion && host.finalDisplay ? host.finalDisplay() : host.display();
      for (const f of shown) {
        // Display positions are centre-based (col + 0.5); world centres run from -(cols-1)/2.
        const x = f.x - cols / 2;
        const z = f.y - rows / 2;
        r3.shadow(x + 0.05, 0.012, z + 0.04, 0.66 * f.scale, 0.66 * f.scale);
        drawFruit3D(r3, c, f, x, z);
      }
      const crates = host.crates?.() ?? st.crate;
      for (let cell = 0; cell < cols * rows; cell++) {
        if (!st.playable[cell] || crates[cell] === 0) continue;
        const x = worldX(cell);
        const z = worldZ(cell);
        r3.shadow(x + 0.05, 0.012, z + 0.04, 0.98, 0.98);
        drawCrate3D(r3, c, x, z, crates[cell]);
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

/** The garden behind the board: lawn, a hedge along the far edge, three trees and flowers. Fixed counts, no allocation. */
function drawGarden(r3: Renderer3D, c: Colors, cols: number, rows: number): void {
  const backZ = -rows / 2;
  r3.box(0, -0.26, -1.4, cols + 9, 0.12, rows + 6, c.grass);
  // Hedge: squashed round balls along the far edge.
  const hedgeZ = backZ - 1.15;
  const hedgeCount = cols;
  const hedgeStep = cols / (hedgeCount - 1);
  for (let i = 0; i < hedgeCount; i++) {
    const x = -cols / 2 + i * hedgeStep;
    r3.push();
    r3.translate(x, i % 2 === 0 ? 0.4 : 0.48, hedgeZ);
    r3.scale(1, 0.78, 1);
    r3.sphere(0, 0, 0, 0.56, i % 2 === 0 ? c.hedgeDark : c.hedgeLight);
    r3.pop();
  }
  // Three trees behind the hedge: trunk and a crown of balls.
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * (cols / 2 + 1.1) + (i === 1 ? 0.3 : 0);
    const z = backZ - 1.9 - (i === 1 ? 0.35 : 0);
    r3.push();
    r3.translate(x, 0, z);
    r3.cylinder(0, 0.55, 0, 0.09, 1.1, c.woodDark);
    r3.sphere(0, 1.5, 0, 0.72, c.hedgeLight);
    r3.sphere(-0.48, 1.18, 0.12, 0.52, c.hedgeDark);
    r3.pop();
  }
  // Flowers dotted along the foot of the hedge.
  for (let i = 0; i < 3; i++) {
    const x = -cols / 2 + 0.4 + i * ((cols - 0.8) / 2);
    const z = backZ - 0.45 - (i % 2) * 0.28;
    r3.sphere(x, 0.02, z, 0.1, c.basketFruit[i % 3]);
  }
}

const BERRY_RADIUS = 0.31;
const BERRY_LENGTH = 0.72;
const BERRY_TILT = Math.PI * 0.6;
/** Seeds of the strawberry: distance along its axis from the middle, and turn around it from the top. */
const BERRY_SEEDS = [[-0.2, -0.5], [-0.2, 0.5], [-0.06, 0], [0.06, -0.6], [0.06, 0.6]] as const;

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
    r3.sphere(-0.18, 0.56, 0.08, 0.18, withAlpha(c.basketFruit[0], f.alpha));
    r3.sphere(0, 0.56, -0.1, 0.18, withAlpha(c.basketFruit[1], f.alpha));
    r3.sphere(0.18, 0.56, 0.08, 0.18, withAlpha(c.basketFruit[2], f.alpha));
    r3.box(-0.2, 0.66, 0, 0.3, 0.05, 0.07, wood);
    r3.box(0.2, 0.66, 0, 0.3, 0.05, 0.07, wood);
    r3.box(0, 0.78, 0, 0.07, 0.26, 0.07, wood);
    r3.pop();
    return;
  }
  switch (f.type) {
    case 0: // apple: wide and squashed, with a dimple on top
      r3.push();
      r3.scale(1.14, 0.84, 1);
      r3.sphere(0, 0.38, 0, 0.35, color);
      r3.pop();
      r3.cylinder(0, 0.6, 0, 0.11, 0.05, withAlpha(c.dark, f.alpha));
      r3.sphere(-0.19, 0.48, 0.2, 0.09, light);
      r3.cylinder(0.03, 0.68, 0, 0.035, 0.2, wood);
      r3.push();
      r3.translate(0.14, 0.76, 0);
      r3.rotateY(0.5);
      r3.box(0.1, 0, 0, 0.3, 0.05, 0.17, leaf);
      r3.pop();
      break;
    case 1: // pear: leaning back, so its slim neck shows above the round base
      r3.sphere(0, 0.27, 0.13, 0.27, color);
      r3.sphere(0, 0.5, -0.14, 0.16, color);
      r3.sphere(-0.11, 0.42, 0.28, 0.07, light);
      r3.push();
      r3.translate(0, 0.64, -0.27);
      r3.rotateX(-0.75);
      r3.cylinder(0, 0, 0, 0.03, 0.18, wood);
      r3.pop();
      break;
    case 2: // plum: tall oval; the groove is a thin oval of the same centre, so it hugs the skin
      r3.push();
      r3.translate(0, 0.42, 0);
      r3.push();
      r3.scale(0.82, 1.12, 0.82);
      r3.sphere(0, 0, 0, 0.34, color);
      r3.pop();
      r3.scale(0.35, 1.18, 0.87);
      r3.sphere(0, 0, 0, 0.34, withAlpha(c.dark, f.alpha));
      r3.pop();
      r3.sphere(-0.14, 0.52, 0.16, 0.07, light);
      break;
    case 3: // strawberry: lying on its side, tip towards the player, leaves at the back
      r3.push();
      r3.translate(0, 0.34, 0.03);
      r3.rotateX(BERRY_TILT);
      r3.cone(0, 0, 0, BERRY_RADIUS, BERRY_LENGTH, color);
      for (const [along, turn] of BERRY_SEEDS) {
        // Half sunk in the skin: at this height the cone is just this wide.
        const skin = BERRY_RADIUS * (0.5 - along / BERRY_LENGTH);
        r3.box(Math.sin(turn) * skin, along, -Math.cos(turn) * skin, 0.055, 0.08, 0.055, wood);
      }
      r3.translate(0, -BERRY_LENGTH / 2, 0);
      // The leaves cap the shoulder: a ring just wider than the fruit, and eight points.
      r3.cylinder(0, 0.04, 0, BERRY_RADIUS + 0.02, 0.12, leaf);
      r3.box(0, 0.03, 0, 0.47, 0.08, 0.47, leaf);
      r3.rotateY(Math.PI / 4);
      r3.box(0, 0.03, 0, 0.47, 0.08, 0.47, leaf);
      r3.cylinder(0, -0.08, 0, 0.035, 0.12, wood);
      r3.pop();
      break;
    case 4: // cherries: a pair of small balls on joining stems, unmistakable
      r3.sphere(-0.18, 0.24, 0.06, 0.22, color);
      r3.sphere(0.18, 0.24, -0.04, 0.22, color);
      r3.push();
      r3.translate(-0.08, 0.55, 0.03);
      r3.rotateZ(-0.62);
      r3.cylinder(0, 0, 0, 0.03, 0.34, wood);
      r3.pop();
      r3.push();
      r3.translate(0.1, 0.55, -0.02);
      r3.rotateZ(0.55);
      r3.cylinder(0, 0, 0, 0.03, 0.32, wood);
      r3.pop();
      r3.push();
      r3.translate(0.17, 0.74, 0);
      r3.rotateY(0.4);
      r3.box(0.1, 0, 0, 0.3, 0.05, 0.16, leaf);
      r3.pop();
      r3.sphere(-0.26, 0.32, 0.2, 0.07, light);
      break;
    default: // grapes
      r3.sphere(-0.19, 0.24, 0.08, 0.2, color);
      r3.sphere(0.19, 0.24, 0.08, 0.2, color);
      r3.sphere(0, 0.24, -0.14, 0.2, color);
      r3.sphere(0, 0.5, -0.02, 0.2, color);
      r3.sphere(-0.26, 0.32, 0.18, 0.07, light);
      r3.cylinder(0.02, 0.72, -0.02, 0.032, 0.18, wood);
      r3.push();
      r3.translate(0.13, 0.8, -0.02);
      r3.rotateY(0.6);
      r3.box(0.09, 0, 0, 0.28, 0.05, 0.16, leaf);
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
  // A floor with thickness, corner posts, and slatted sides all round: the
  // front and side walls read as walls from the pitched camera.
  r3.box(0, 0.04, 0, 0.9, 0.08, 0.9, wood);
  r3.box(-0.42, height / 2, -0.42, 0.11, height, 0.11, wood);
  r3.box(0.42, height / 2, -0.42, 0.11, height, 0.11, wood);
  r3.box(-0.42, height / 2, 0.42, 0.11, height, 0.11, wood);
  r3.box(0.42, height / 2, 0.42, 0.11, height, 0.11, wood);
  // Top rim, four sides.
  r3.box(0, height - 0.05, -0.43, 0.95, 0.1, 0.09, wood);
  r3.box(0, height - 0.05, 0.43, 0.95, 0.1, 0.09, wood);
  r3.box(-0.43, height - 0.05, 0, 0.09, 0.1, 0.95, wood);
  r3.box(0.43, height - 0.05, 0, 0.09, 0.1, 0.95, wood);
  // Mid slats, four sides.
  const midY = height * 0.46;
  r3.box(0, midY, 0.44, 0.95, 0.09, 0.07, wood);
  r3.box(0, midY, -0.44, 0.95, 0.09, 0.07, wood);
  r3.box(-0.44, midY, 0, 0.07, 0.09, 0.95, wood);
  r3.box(0.44, midY, 0, 0.07, 0.09, 0.95, wood);
  // Low slats, front and back.
  r3.box(0, 0.15, 0.44, 0.95, 0.09, 0.07, wood);
  r3.box(0, 0.15, -0.44, 0.95, 0.09, 0.07, wood);
  r3.pop();
}
