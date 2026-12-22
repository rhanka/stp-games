/**
 * A board of squares seen by a seated player, shared by the board games. One square is one metre, the board is centred on the
 * origin, its top is at height 0. Column 0 is on the left (-x) and row 0 at the back (-z) for the player at the front.
 */
import type { Color } from '../../gl/types';
import { type CameraRig, createIsometricCamera } from '../camera';
import { pickCell, project } from '../picking';
import type { Area, MutableVec3, Renderer3D } from '../types';
import type { ShownPiece } from './playback';

export interface BoardSize {
  readonly columns: number;
  readonly rows: number;
}

/** Wood around the squares. Kept thin: on a phone the width belongs to the squares. */
const BORDER = 0.1;
const THICKNESS = 0.4;
/** High enough to see the square behind a piece, low enough to know the piece by its outline. */
const PITCH = (55 * Math.PI) / 180;
/** Tallest piece that stays in view on the last row, in squares. */
const TALLEST = 1.2;
/** Radians per second, as a share of the angle left. */
const TURN_SPEED = 9;

export const columnX = ({ columns }: BoardSize, column: number): number => column - (columns - 1) / 2;
export const rowZ = ({ rows }: BoardSize, row: number): number => row - (rows - 1) / 2;

export interface BoardCamera extends CameraRig {
  /** Gives the board to the player at the back, or at the front. Glides with a `dt`, jumps without. */
  face(back: boolean, dt?: number): void;
  /** True between the two positions. */
  isTurning(): boolean;
}

/** Fits the board in the width of `area`. Every square keeps the same size on the screen, near or far. */
export function createBoardCamera(view: { width: number; height: number }, size: BoardSize, area: Area, back = false): BoardCamera {
  let yaw = back ? Math.PI : 0;
  const rig = createIsometricCamera(view, {
    area,
    target: [0, TALLEST / 2 - THICKNESS / 4, 0],
    yaw,
    pitch: PITCH,
    show: { width: size.columns + 2 * BORDER, height: TALLEST + THICKNESS / 2, depth: size.rows + 2 * BORDER },
  });
  return Object.assign(rig, {
    face(toBack: boolean, dt?: number) {
      const goal = toBack ? Math.PI : 0;
      if (yaw === goal) return;
      yaw += (goal - yaw) * (dt === undefined ? 1 : 1 - Math.exp(-TURN_SPEED * dt));
      if (Math.abs(goal - yaw) < 0.004) yaw = goal;
      rig.turnTo(yaw, PITCH);
    },
    isTurning: () => yaw !== 0 && yaw !== Math.PI,
  });
}

// Touch ------------------------------------------------------------------------------------------------------------

/** Half of the width of a piece that answers to a touch, in squares: its body and its head, narrower than its foot. */
const BODY = 0.2;
/** Above its height, in squares: the back edge of its top, seen from above. */
const BRIM = 0.04;
const foot: MutableVec3 = [0, 0, 0];
const head: MutableVec3 = [0, 0, 0];

export interface BoardTouch {
  /** Half of the smallest comfortable touch target, in logical units. */
  reach: number;
  /** True for a square where a touch does something now. */
  isUseful(square: number): boolean;
  /** Height in squares of the piece on a square, 0 for none. Leave it out while a piece is dragged: only squares count then. */
  heightAt?(square: number): number;
}

/**
 * Square meant by a touch, or -1. What is seen under the finger wins: the head of a tall piece covers the near edge of the
 * square behind it, and there it still means its own square. When that piece is of no use now, the square behind it is meant.
 * Last, a useful square answers up to `reach` around its centre, as long as the touch means nothing else useful.
 */
export function pickSquare(camera: BoardCamera, size: BoardSize, x: number, y: number, { reach, isUseful, heightAt }: BoardTouch): number {
  const count = size.columns * size.rows;
  const centre = (square: number, height: number, out: MutableVec3) =>
    project(camera, columnX(size, square % size.columns), height, rowZ(size, Math.floor(square / size.columns)), out);

  const ground = pickCell(camera, x, y, size);
  let seen = ground;
  if (heightAt) {
    const units = squareUnits(camera);
    let nearest = Infinity;
    for (let square = 0; square < count; square++) {
      const height = heightAt(square);
      if (height <= 0) continue;
      // Upright on the screen whatever the turn of the board, so a box from its foot to its top.
      centre(square, 0, foot);
      centre(square, height, head);
      if (foot[2] < nearest && Math.abs(x - foot[0]) <= BODY * units && y <= foot[1] && y >= head[1] - BRIM * units) {
        nearest = foot[2];
        seen = square;
      }
    }
  }
  if (seen >= 0 && isUseful(seen)) return seen;
  if (ground >= 0 && isUseful(ground)) return ground;

  let closest = seen;
  let distance = Infinity;
  for (let square = 0; square < count; square++) {
    if (!isUseful(square)) continue;
    centre(square, 0, foot);
    const dx = Math.abs(x - foot[0]);
    const dy = Math.abs(y - foot[1]);
    if (dx <= reach && dy <= reach && dx + dy < distance) {
      closest = square;
      distance = dx + dy;
    }
  }
  return closest;
}

/** Logical units in the side of a square. The lines of the projection are parallel, so it is the same everywhere. */
export function squareUnits(camera: BoardCamera): number {
  const { projection, area } = camera.views[0];
  return (projection[0] * area.width) / 2;
}

// Over the scene ---------------------------------------------------------------------------------------------------

/** Badges sit in the far right corner of a square, clear of its piece. */
const BADGE = 0.34;

/**
 * Writes in `out` the place of a badge such as "?" on a square, for the 2D renderer. It follows a board that turns, always in
 * the corner that is far and on the right as seen now.
 */
export function projectBadge(camera: BoardCamera, size: BoardSize, square: number, out: MutableVec3): boolean {
  const { view } = camera.views[0];
  // First row of the view matrix: where the right of the screen is on the board. Away from the player is a quarter turn from it.
  const rightX = view[0];
  const rightZ = view[8];
  const centreX = columnX(size, square % size.columns);
  const centreZ = rowZ(size, Math.floor(square / size.columns));
  return project(camera, centreX + (rightX + rightZ) * BADGE, 0.05, centreZ + (rightZ - rightX) * BADGE, out);
}

/** 1 when row 0 is the furthest as the board is seen now, -1 when it is the nearest. For the coordinates along the edges. */
export const nearSide = (camera: BoardCamera): 1 | -1 => (camera.views[0].view[0] >= 0 ? 1 : -1);

// Drawing ----------------------------------------------------------------------------------------------------------

/** Squares are flat on top of one block; `colorOf` tells the colour of each, marks included. */
export function drawBoard(r3: Renderer3D, size: BoardSize, border: Color, colorOf: (square: number) => Color): void {
  const { columns, rows } = size;
  r3.box(0, -THICKNESS / 2 - 0.02, 0, columns + 2 * BORDER, THICKNESS, rows + 2 * BORDER, border, 0.05);
  for (let square = 0; square < columns * rows; square++) {
    r3.box(columnX(size, square % columns), -0.05, rowZ(size, Math.floor(square / columns)), 1, 0.1, 1, colorOf(square));
  }
}

/** Half of the width of a head, in squares, kept free at the end of a piece that lies down. */
const HEAD = 0.055;

/**
 * Opens the group of a piece, its foot on the origin, and draws its shadow. Close it with `r3.pop()`.
 * `height` and `radius` are those of the piece, in squares.
 */
export function pushPiece(r3: Renderer3D, size: BoardSize, pose: ShownPiece, height: number, radius: number): void {
  const { column, row, lift, fall, yaw, flip } = pose;
  let { scale } = pose;
  const x = columnX(size, column);
  const z = rowZ(size, row);
  const spread = 2.5 * radius * scale * (1 - 0.3 * Math.min(1, lift));
  r3.shadow(x + 0.04, 0, z, spread, spread);
  r3.push();
  r3.translate(x, lift, z);
  if (fall > 0) {
    // Lies along the diagonal, where its own square has the most room. A tall piece shrinks a little to stay on it.
    const angle = fall * (Math.PI / 2 - 0.12);
    const fit = Math.min(1, (Math.SQRT2 - 2 * HEAD) / (height + radius));
    // The foot goes back as fast as the head goes forward.
    const down = Math.sin(angle);
    scale *= 1 - down * (1 - fit);
    r3.rotateY((3 * Math.PI) / 4);
    r3.translate((-down * fit * (height - radius)) / 2, radius * down, 0);
    r3.rotateZ(-angle);
  }
  if (yaw !== 0) r3.rotateY(yaw);
  if (flip !== 0) {
    r3.translate(0, height / 2, 0);
    r3.rotateX(flip);
    r3.translate(0, -height / 2, 0);
  }
  if (scale !== 1) r3.scale(Math.max(scale, 0.001));
}

// Marks: each one has its own shape, so that none depends on its colour --------------------------------------------

/** A square that can be reached. */
export function drawDot(r3: Renderer3D, x: number, z: number, color: Color, edge: Color): void {
  r3.cylinder(x, 0.015, z, 0.2, 0.03, edge);
  r3.cylinder(x, 0.03, z, 0.155, 0.05, color);
}

const RING_SIDES = 16;
/** Around a piece that can be taken. */
export function drawRing(r3: Renderer3D, x: number, z: number, radius: number, width: number, height: number, color: Color): void {
  const length = 2 * (radius + width / 2) * Math.tan(Math.PI / RING_SIDES);
  for (let i = 0; i < RING_SIDES; i++) {
    r3.push();
    r3.translate(x, height / 2, z);
    r3.rotateY((i * 2 * Math.PI) / RING_SIDES);
    r3.box(0, 0, radius, length, height, width, color);
    r3.pop();
  }
}

/** Along the inner edge of a square. `inset` leaves room for another frame around it. */
export function drawFrame(r3: Renderer3D, x: number, z: number, width: number, height: number, color: Color, inset = 0): void {
  const side = 1 - 2 * inset;
  for (let end = -1; end <= 1; end += 2) {
    r3.box(x, height / 2, z + end * (side - width) / 2, side, height, width, color);
    r3.box(x + end * (side - width) / 2, height / 2, z, width, height, side - 2 * width, color);
  }
}

/** Four corners: where the last piece came from and went. */
export function drawCorners(r3: Renderer3D, x: number, z: number, color: Color): void {
  const width = 0.06;
  const length = 0.2;
  const edge = 0.46;
  for (let i = 0; i < 4; i++) {
    const sx = i & 1 ? 1 : -1;
    const sz = i & 2 ? 1 : -1;
    r3.box(x + sx * (edge - length / 2), 0.01, z + sz * (edge - width / 2), length, 0.03, width, color);
    r3.box(x + sx * (edge - width / 2), 0.01, z + sz * (edge - width - length / 2 + width / 2), width, 0.03, length - width, color);
  }
}
