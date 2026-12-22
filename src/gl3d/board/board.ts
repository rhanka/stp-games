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

/** Radius of the part of a piece that answers to a touch, in squares: its body, narrower than its foot. */
const BODY = 0.2;
const foot: MutableVec3 = [0, 0, 0];
const head: MutableVec3 = [0, 0, 0];

/** Distance from a point to the segment between two others. */
function distanceTo(x: number, y: number, a: MutableVec3, b: MutableVec3): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const length = dx * dx + dy * dy;
  const along = length > 0 ? Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / length)) : 0;
  return Math.hypot(x - a[0] - dx * along, y - a[1] - dy * along);
}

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
    const radius = BODY * squareUnits(camera);
    let nearest = Infinity;
    for (let square = 0; square < count; square++) {
      const height = heightAt(square);
      if (height <= BODY) continue;
      centre(square, 0, foot);
      const depth = foot[2];
      // The body ends in a half disc, whose top is the top of the piece.
      centre(square, height - BODY, head);
      if (depth < nearest && distanceTo(x, y, foot, head) <= radius) {
        nearest = depth;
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

// Drawing ----------------------------------------------------------------------------------------------------------

/** Squares are flat on top of one block; `colorOf` tells the colour of each, marks included. */
export function drawBoard(r3: Renderer3D, size: BoardSize, border: Color, colorOf: (square: number) => Color): void {
  const { columns, rows } = size;
  r3.box(0, -THICKNESS / 2 - 0.02, 0, columns + 2 * BORDER, THICKNESS, rows + 2 * BORDER, border, 0.05);
  for (let square = 0; square < columns * rows; square++) {
    r3.box(columnX(size, square % columns), -0.05, rowZ(size, Math.floor(square / columns)), 1, 0.1, 1, colorOf(square));
  }
}

/**
 * Opens the group of a piece, its foot on the origin, and draws its shadow. Close it with `r3.pop()`.
 * `height` and `radius` are those of the piece, in squares.
 */
export function pushPiece(r3: Renderer3D, size: BoardSize, { column, row, lift, scale, fall }: ShownPiece, height: number, radius: number): void {
  const x = columnX(size, column);
  const z = rowZ(size, row);
  const spread = 2.5 * radius * scale * (1 - 0.3 * Math.min(1, lift));
  r3.shadow(x + 0.04, 0, z, spread, spread);
  r3.push();
  r3.translate(x, lift, z);
  if (fall > 0) {
    // Lies along the diagonal, where its own square has the most room.
    const angle = fall * (Math.PI / 2 - 0.12);
    r3.rotateY((3 * Math.PI) / 4);
    r3.translate(-fall * height * 0.45, radius * Math.sin(angle), 0);
    r3.rotateZ(-angle);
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
