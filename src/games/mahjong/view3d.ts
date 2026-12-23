/**
 * The same board with real volumes. The width of a tile is one metre, the table lies at y = 0, and the back of the board is at -z.
 *
 * The camera looks down from the front and leans to one side: a point at a height of one metre is drawn a quarter of a metre further
 * to the right. Every stack therefore shows its front and its left side, and a tile keeps its width on the screen, which a turn of the
 * camera would not allow.
 */
import type { Color, Renderer, Theme } from '../../gl/types';
import { createIsometricCamera } from '../../gl3d/camera';
import type { Camera, Renderer3D, SceneLook } from '../../gl3d/types';
import { type Mark, marksOf } from './art';
import { type Frame, type Look, VIEW } from './board';
import type { Spot } from './motion';
import { type Board, isFree } from './rules';
import { ART_SCALE, DIAMONDS, drawOver, frameWidth, type Palette, paletteOf, type Scene, type Style, styleOf } from './view';
import type { Kind } from './tiles';

const PITCH = Math.PI / 3;
const LEAN = 0.25;
/** Size of a tile, with the gap to the next one. */
export const HEIGHT = 0.45;
export const DEPTH = 1.28;
const GAP = 0.03;
const RADIUS = 0.07;
/** Height of the lowest mark over the tile, then of each next one over the one before. */
const RELIEF = 0.012;
const RELIEF_STEP = 0.004;
const THICK = 0.03;

export const LOOK_3D: Look = { depth: DEPTH * Math.sin(PITCH), liftX: LEAN * HEIGHT, liftY: HEIGHT * Math.cos(PITCH) };

/** The camera that draws the faces exactly where `faceAt` says. */
export function createTableCamera(frame: Frame): Camera {
  const { scale } = frame;
  const camera = createIsometricCamera(VIEW, {
    show: { width: VIEW.width / scale, height: 0, depth: 0 },
    target: [(VIEW.width / 2 - frame.x) / scale, 0, (VIEW.height / 2 - frame.y) / (scale * Math.sin(PITCH))],
    yaw: 0,
    pitch: PITCH,
  });
  // Height adds to the right on the screen. The camera never moves, so this holds for the whole round.
  camera.views[0].view[4] = LEAN;
  return camera;
}

/** What can be seen of each tile while the position does not change. */
interface Sight { tile: number; free: boolean; face: boolean; body: boolean; shadow: boolean }

function look(board: Board): Sight[] {
  const { slots, above, left } = board.layout;
  const filled = new Set<string>();
  const cell = (x: number, y: number, z: number) => `${x},${y},${z}`;
  board.slotOf.forEach((slot) => {
    if (slot < 0) return;
    const { x, y, z } = slots[slot];
    for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) filled.add(cell(x + i, y + j, z));
  });
  const has = (x: number, y: number, z: number) => filled.has(cell(x, y, z));
  return board.slotOf.flatMap((slot, tile): Sight[] => {
    if (slot < 0) return [];
    const { x, y, z } = slots[slot];
    const face = above[slot].length === 0 || !(has(x, y, z + 1) && has(x + 1, y, z + 1) && has(x, y + 1, z + 1) && has(x + 1, y + 1, z + 1));
    const front = !(has(x, y + 2, z) && has(x + 1, y + 2, z));
    const side = left[slot].length === 0 || !(has(x - 1, y, z) && has(x - 1, y + 1, z));
    // A shadow needs something to lie on, on the right of the tile.
    const open = !has(x + 2, y, z) && !has(x + 2, y + 1, z);
    const shadow = open && (z === 0 || (has(x + 2, y, z - 1) && has(x + 2, y + 1, z - 1)));
    return [{ tile, free: isFree(board, tile), face, body: face || front || side, shadow }];
  });
}

export interface View3D {
  draw(r3: Renderer3D, scene: Scene): void;
  drawOver(r: Renderer, scene: Scene): void;
}

export function createView3D(frame: Frame): View3D {
  const camera = createTableCamera(frame);
  let theme: Theme | null = null;
  let colors: Palette;
  let sceneLook: SceneLook;
  let sight: Sight[] = [];
  let version = -1;
  const spot: Spot = { x: 0, y: 0, z: 0 };

  return {
    draw(r3, scene) {
      if (r3.theme !== theme) {
        theme = r3.theme;
        colors = paletteOf(theme);
        sceneLook = { background: colors.table, light: [-0.5, 1, 0.45], ambient: 0.5 };
      }
      const { round: { board, selected, hint }, motion } = scene;
      if (board.version !== version) {
        version = board.version;
        sight = look(board);
      }
      const still = r3.reducedMotion;
      r3.begin(camera, sceneLook);
      for (const { tile, free, face, body, shadow } of sight) {
        // A tile on its way under others flies without its drawing: 144 of them at once would be too much to draw.
        const moves = !still && motion.moves(tile);
        if (!body && !moves) continue;
        const { x, y, z } = motion.pose(tile, tile === selected, hint?.includes(tile) ?? false, still, spot);
        if (shadow && !moves) {
          r3.shadow(x / 2 + 0.78, Math.floor(z) * HEIGHT + 0.004, (y / 2 + 0.5) * DEPTH, 1.1, DEPTH);
        }
        drawTile(r3, colors, board.kinds[tile], styleOf(scene, tile, free), free, face, x, y, z, 1);
      }
      if (still) return;
      for (const leaving of motion.leaving) {
        const size = motion.flight(leaving, spot);
        if (size > 0.02) drawTile(r3, colors, board.kinds[leaving.tile], 'free', true, true, spot.x, spot.y, spot.z, size);
      }
    },
    drawOver,
  };
}

/** The origin of the group is the middle of the face. */
function drawTile(
  r3: Renderer3D, c: Palette, kind: Kind, style: Style, free: boolean, face: boolean, x: number, y: number, z: number, size: number,
): void {
  r3.push();
  r3.translate(x / 2 + 0.5, (z + 1) * HEIGHT, (y / 2 + 0.5) * DEPTH);
  if (size !== 1) r3.scale(size);
  const width = 1 - GAP;
  const depth = DEPTH - GAP;
  // Two parts: the coloured back below, the face above.
  r3.box(0, -HEIGHT * 0.79, 0, width - 0.03, HEIGHT * 0.42, depth - 0.03, free ? c.back : c.backBlocked);
  r3.box(0, -HEIGHT * 0.31, 0, width, HEIGHT * 0.62, depth, free ? c.face : c.faceBlocked, RADIUS);
  if (face) {
    const inks = free ? c.inks : c.inksBlocked;
    const marks = marksOf(kind);
    for (let i = 0; i < marks.length; i++) drawMark(r3, marks[i], RELIEF + i * RELIEF_STEP, inks[marks[i].ink]);
    const line = frameWidth(style);
    if (line > 0) drawFrame(r3, width, depth, line, c.frames[style], style === 'hinted' || style === 'marked' ? DIAMONDS[style] : []);
  }
  r3.pop();
}

/** Four bars along the edges, with diamonds on them for a tile to look at. */
function drawFrame(r3: Renderer3D, width: number, depth: number, line: number, color: Color, diamonds: (typeof DIAMONDS)['hinted']): void {
  const x = width / 2 - RADIUS * 0.6;
  const z = depth / 2 - RADIUS * 0.6;
  for (let side = -1; side <= 1; side += 2) {
    r3.box(side * (x - line / 2), 0, 0, line, 0.05, 2 * z, color);
    r3.box(0, 0, side * (z - line / 2), 2 * (x - line), 0.05, line, color);
  }
  for (const [i, j] of diamonds) {
    r3.push();
    r3.translate(i * x, 0, j * z);
    r3.rotateY(Math.PI / 4);
    r3.box(0, 0, 0, 0.2, 0.14, 0.2, color);
    r3.pop();
  }
}

/** `top` is the height of the mark over the face. */
function drawMark(r3: Renderer3D, mark: Mark, top: number, color: Color): void {
  const half = ART_SCALE / 2;
  const x = mark.x * half;
  const z = mark.y * half;
  const y = top - THICK / 2;
  if (mark.shape === 'disc') {
    r3.cylinder(x, y, z, mark.r * half, THICK, color);
    return;
  }
  if (mark.shape === 'bar' && mark.turn === 0) {
    r3.box(x, y, z, mark.w * half, THICK, mark.h * half, color);
    return;
  }
  r3.push();
  r3.translate(x, y, z);
  r3.rotateY(-mark.turn);
  if (mark.shape === 'bar') {
    r3.box(0, 0, 0, mark.w * half, THICK, mark.h * half, color);
  } else {
    // A cone laid down and pressed flat is a triangle.
    const width = mark.w * half;
    r3.scale(1, THICK / width, 1);
    r3.rotateX(-Math.PI / 2);
    r3.cone(0, 0, 0, width / 2, mark.h * half, color);
  }
  r3.pop();
}
