/**
 * A board of squares seen by a seated player, shared by the board games. One square is one metre, the board is centred on the
 * origin, its top is at height 0. Column 0 is on the left (-x) and row 0 at the back (-z) for the player at the front.
 */
import type { Color } from '../../gl/types';
import { type CameraRig, createIsometricCamera, createRig } from '../camera';
import { multiply, perspective } from '../matrix';
import { pickCell, pickRay, project, projectWith } from '../picking';
import { type Solid, enterSolid } from '../solid';
import type { Area, Camera, MutableVec3, Renderer3D, Vec3 } from '../types';
import type { ShownPiece } from './playback';

export interface BoardSize {
  readonly columns: number;
  readonly rows: number;
}

/** From above, the frame is thin: on a phone the width belongs to the squares. A seated player sees more of it. */
const HIGH_RIM = 0.1;
const SEATED_RIM = 0.26;
const THICKNESS = 0.42;
/** From above: high enough to see the square behind a piece, low enough to know the piece by its outline. */
const HIGH_PITCH = (55 * Math.PI) / 180;
/** Tallest piece that stays in view on the last row, in squares. */
const TALLEST = 1.42;
/** Of a player on a chair: the far edge of the board is a quarter shorter than the near one. Lower, tall pieces hide too much. */
const SEATED_PITCH = (54 * Math.PI) / 180;
const SEATED_FOV = (40 * Math.PI) / 180;
/** The arrival at the table: from which height, in how many seconds. */
const ARRIVAL_PITCH = (80 * Math.PI) / 180;
const ARRIVAL = 0.8;
/** Radians per second, as a share of the angle left. */
const TURN_SPEED = 9;

export const columnX = ({ columns }: BoardSize, column: number): number => column - (columns - 1) / 2;
export const rowZ = ({ rows }: BoardSize, row: number): number => row - (rows - 1) / 2;

export interface BoardCamera extends CameraRig {
  /** Width of the frame that this camera leaves in view around the squares. */
  readonly rim: number;
  /** Gives the board to the player at the back, or at the front, and ends an arrival. Glides with a `dt`, jumps without. */
  face(back: boolean, dt?: number): void;
  /** True between the two positions. */
  isTurning(): boolean;
}

type ViewSize = { width: number; height: number };

function createFace(rig: CameraRig, rim: number, back: boolean, pitchAt: (dt?: number) => number): BoardCamera {
  let yaw = back ? Math.PI : 0;
  let pitch = pitchAt(0);
  rig.turnTo(yaw, pitch);
  return Object.assign(rig, {
    rim,
    face(toBack: boolean, dt?: number) {
      const goal = toBack ? Math.PI : 0;
      const nextPitch = pitchAt(dt);
      if (yaw === goal && pitch === nextPitch) return;
      pitch = nextPitch;
      yaw += (goal - yaw) * (dt === undefined ? 1 : 1 - Math.exp(-TURN_SPEED * dt));
      if (Math.abs(goal - yaw) < 0.004) yaw = goal;
      rig.turnTo(yaw, pitch);
    },
    isTurning: () => yaw !== 0 && yaw !== Math.PI,
  });
}

/** The board from above, in the width of `area`. Every square keeps the same size on the screen, near or far. */
export function createBoardCamera(view: ViewSize, size: BoardSize, area: Area, back = false): BoardCamera {
  const rig = createIsometricCamera(view, {
    area,
    target: [0, TALLEST / 2 - THICKNESS / 4, 0],
    pitch: HIGH_PITCH,
    show: { width: size.columns + 2 * HIGH_RIM, height: TALLEST + THICKNESS / 2, depth: size.rows + 2 * HIGH_RIM },
  });
  return createFace(rig, HIGH_RIM, back, () => HIGH_PITCH);
}

export interface SeatedCameraInit {
  /** Part of the view for the board, its frame and its pieces. The table around them fills the whole view. */
  fit: Area;
  back?: boolean;
  /** Starts from high above the board, then sits down while `face` is called, in less than a second. */
  arrives?: boolean;
}

/** The board as a player sees it from a chair, in perspective: the near edge, frame included, takes the width of `fit`. */
export function createSeatedCamera(view: ViewSize, size: BoardSize, { fit, back = false, arrives = false }: SeatedCameraInit): BoardCamera {
  const halfWidth = size.columns / 2 + SEATED_RIM;
  const halfDepth = size.rows / 2 + SEATED_RIM;
  const zoom = 1 / Math.tan(SEATED_FOV / 2);
  const across = (zoom * view.height) / view.width;
  const reach = fit.width / view.width;
  const room = (2 * fit.height) / view.height;
  const middle = 1 - (2 * fit.y + fit.height) / view.height;
  let low = 0;
  let high = 0;
  /** Finds the lowest and the highest point of the board and its pieces, for an eye at this distance. */
  const measure = (distance: number, yaw: number, pitch: number) => {
    low = Infinity;
    high = -Infinity;
    for (let corner = 0; corner < 8; corner++) {
      const x = corner & 1 ? halfWidth : -halfWidth;
      const z = corner & 2 ? halfDepth : -halfDepth;
      const y = corner & 4 ? TALLEST : -THICKNESS;
      const back = x * Math.sin(yaw) + z * Math.cos(yaw);
      const up = (zoom * (y * Math.cos(pitch) - back * Math.sin(pitch))) / (distance - y * Math.sin(pitch) - back * Math.cos(pitch));
      low = Math.min(low, up);
      high = Math.max(high, up);
    }
  };
  const area = { x: 0, y: 0, width: view.width, height: view.height };
  const rig = createRig({}, area, back ? Math.PI : 0, SEATED_PITCH, (projection, yaw, pitch) => {
    let distance = 0;
    for (let corner = 0; corner < 4; corner++) {
      const x = corner & 1 ? halfWidth : -halfWidth;
      const z = corner & 2 ? halfDepth : -halfDepth;
      const right = Math.abs(x * Math.cos(yaw) - z * Math.sin(yaw));
      distance = Math.max(distance, (right * across) / reach + (x * Math.sin(yaw) + z * Math.cos(yaw)) * Math.cos(pitch));
    }
    measure(distance, yaw, pitch);
    // A board deeper than the room goes further away. Each step comes closer to the right distance, from below.
    for (let i = 0; i < 8 && high - low > room; i++) {
      distance *= (high - low) / room;
      measure(distance, yaw, pitch);
    }
    perspective(projection, SEATED_FOV, view.width / view.height, distance / 4, distance * 4);
    projection[9] = (low + high) / 2 - middle; // slides the picture without turning the eye
    return distance;
  });
  let arrival = arrives ? 0 : 1;
  return createFace(rig, SEATED_RIM, back, (dt) => {
    arrival = dt === undefined ? 1 : Math.min(1, arrival + dt / ARRIVAL);
    const left = (1 - arrival) ** 3;
    return SEATED_PITCH + (ARRIVAL_PITCH - SEATED_PITCH) * left;
  });
}

// Touch ------------------------------------------------------------------------------------------------------------

const start: MutableVec3 = [0, 0, 0];
const along: MutableVec3 = [0, 0, 0];
const foot: MutableVec3 = [0, 0, 0];
const head: MutableVec3 = [0, 0, 0];
const toScreen = new Float64Array(16);

/** The pieces as they are drawn now, upright on the middle of their squares. */
export interface BoardPieces {
  /** Volume of the piece on a square, made by `createSolid` from its drawing, or null. */
  solidAt(square: number): Solid | null;
  /** How high it is held above the board, in squares. Default: 0. */
  liftAt?(square: number): number;
}

/** Part of the ray before it meets the piece on a square, or Infinity. */
function enterPiece(size: BoardSize, square: number, { solidAt, liftAt }: BoardPieces): number {
  const solid = solidAt(square);
  if (!solid) return Infinity;
  const x = start[0] - columnX(size, square % size.columns);
  const z = start[2] - rowZ(size, Math.floor(square / size.columns));
  const y = start[1] - (liftAt ? liftAt(square) : 0);
  // The board stops the ray.
  return enterSolid(solid, x, y, z, along[0], along[1], along[2], Math.min(1, -start[1] / along[1]));
}

export interface BoardTouch {
  /** Half of the smallest comfortable touch target, in logical units. */
  reach: number;
  /** True for a square where a touch does something now. */
  isUseful(square: number): boolean;
  /** Leave it out while a piece is dragged: only squares count then. */
  pieces?: BoardPieces;
}

/** Above a head, a finger is already on another square: this far, in logical units, it still means the piece. */
const OVER_HEAD = 6;

/**
 * Square meant by a touch, or -1. The ray under the finger meets the pieces first, exactly as they are drawn, then the board: the
 * nearest useful one wins. The head of a piece means its own square, and the board seen beside its stem the square behind. When nothing useful is under the finger, the
 * nearest useful square answers, up to `reach` around its centre and along the piece that stands on it.
 */
export function pickSquare(camera: Camera, size: BoardSize, x: number, y: number, touch: BoardTouch): number {
  const { reach, isUseful, pieces } = touch;
  const count = size.columns * size.rows;
  const ground = pickCell(camera, x, y, size);
  let seen = ground;
  let useful = ground >= 0 && isUseful(ground) ? ground : -1;
  if (pickRay(camera, x, y, start, along) && pieces) {
    let nearest = Infinity;
    let nearestUseful = Infinity;
    for (let square = 0; square < count; square++) {
      const at = enterPiece(size, square, pieces);
      if (at < nearest) {
        nearest = at;
        seen = square;
      }
      if (at < nearestUseful && isUseful(square)) {
        nearestUseful = at;
        useful = square;
      }
    }
  }
  if (useful >= 0) return useful;

  let closest = seen;
  let distance = Infinity;
  const { projection, view, area } = camera.views[0];
  multiply(toScreen, projection, view);
  for (let square = 0; square < count; square++) {
    if (!isUseful(square)) continue;
    const footX = columnX(size, square % size.columns);
    const footZ = rowZ(size, Math.floor(square / size.columns));
    projectWith(toScreen, area, footX, 0, footZ, foot);
    const dx = Math.abs(x - foot[0]);
    const below = y - foot[1];
    if (dx > reach || below > reach) continue; // most squares: no need to look for the head
    projectWith(toScreen, area, footX, pieces?.solidAt(square)?.height ?? 0, footZ, head);
    const above = head[1] - y;
    const dy = Math.max(below, above, 0);
    if ((-below <= reach || above <= OVER_HEAD) && dx + dy < distance) {
      closest = square;
      distance = dx + dy;
    }
  }
  return closest;
}

/** Places of a mark on its square, from the middle to the sides, then to the far corners: to the right, and away from the player. */
const SPOTS = [[0, 0], [0.29, 0], [-0.29, 0], [0.29, 0.29], [-0.29, 0.29]] as const;

/**
 * Writes in `out` a place on an empty square that no piece hides now, for its mark: the middle, or else as near as possible to
 * it. A touch there means the square. Returns false when the whole square is hidden.
 */
export function findOpenSpot(camera: Camera, size: BoardSize, square: number, pieces: BoardPieces, out: MutableVec3): boolean {
  const { view } = camera.views[0];
  const x = columnX(size, square % size.columns);
  const z = rowZ(size, Math.floor(square / size.columns));
  for (let i = 0; i < SPOTS.length; i++) {
    const right = SPOTS[i][0];
    const away = SPOTS[i][1];
    // As for a badge: the first row of the view matrix is the right of the screen on the board.
    out[0] = x + view[0] * right + view[8] * away;
    out[1] = 0;
    out[2] = z + view[8] * right - view[0] * away;
    if (!isHidden(camera, size, out[0], out[2], square, pieces)) return true;
  }
  out[0] = x;
  out[2] = z;
  return false;
}

/** True when a piece hides a point of the board now. A piece on `square` itself does not count. */
function isHidden(camera: Camera, size: BoardSize, x: number, z: number, square: number, pieces: BoardPieces): boolean {
  project(camera, x, 0, z, foot);
  if (!pickRay(camera, foot[0], foot[1], start, along)) return false;
  for (let other = 0; other < size.columns * size.rows; other++) {
    if (other !== square && enterPiece(size, other, pieces) < 1) return true;
  }
  return false;
}

export interface OpenSpots {
  /** Call it once per frame before `find`: forgets every place when a piece, its height or the camera has changed. */
  refresh(): void;
  /** Same answer as `findOpenSpot`, which runs only for the first question about a square. */
  find(square: number, out: MutableVec3): boolean;
}

/** Remembers the open places of a board while nothing moves. */
export function createOpenSpots(camera: Camera, size: BoardSize, pieces: BoardPieces): OpenSpots {
  const count = size.columns * size.rows;
  const solids = new Array<Solid | null>(count).fill(null);
  const lifts = new Float64Array(count);
  /** The two matrices of the eye. NaN differs from everything: the first `refresh` starts afresh. */
  const eye = new Float64Array(32).fill(NaN);
  const places = new Float64Array(count * 3);
  /** 0 when not known yet, 1 for an open square, 2 for a hidden one. */
  const states = new Uint8Array(count);
  return {
    refresh() {
      const { projection, view } = camera.views[0];
      let changed = false;
      for (let i = 0; i < 16; i++) {
        if (eye[i] === projection[i] && eye[16 + i] === view[i]) continue;
        eye[i] = projection[i];
        eye[16 + i] = view[i];
        changed = true;
      }
      for (let square = 0; square < count; square++) {
        const solid = pieces.solidAt(square);
        const lift = pieces.liftAt ? pieces.liftAt(square) : 0;
        if (solids[square] === solid && lifts[square] === lift) continue;
        solids[square] = solid;
        lifts[square] = lift;
        changed = true;
      }
      if (changed) states.fill(0);
    },
    find(square, out) {
      if (!states[square]) {
        states[square] = findOpenSpot(camera, size, square, pieces, out) ? 1 : 2;
        for (let i = 0; i < 3; i++) places[square * 3 + i] = out[i];
      }
      for (let i = 0; i < 3; i++) out[i] = places[square * 3 + i];
      return states[square] === 1;
    },
  };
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

/** From the left, a little behind the board: shadows fall towards the player, and the sides of the board stand out. */
export const BOARD_LIGHT: Vec3 = [-0.62, 1, -0.3];

/** Squares are flat on top of one block; `colorOf` tells the colour of each, marks included. `rim` is the one of the camera. */
export function drawBoard(r3: Renderer3D, size: BoardSize, border: Color, colorOf: (square: number) => Color, rim = HIGH_RIM): void {
  const { columns, rows } = size;
  r3.box(0, -THICKNESS / 2 - 0.02, 0, columns + 2 * rim, THICKNESS - 0.04, rows + 2 * rim, border, 0.05);
  for (let square = 0; square < columns * rows; square++) {
    r3.box(columnX(size, square % columns), -0.05, rowZ(size, Math.floor(square / columns)), 1, 0.1, 1, colorOf(square));
  }
}

export interface TableColors {
  top: Color;
  /** Every second plank. */
  plank: Color;
  side: Color;
}

const TABLE_THICKNESS = 0.4;
const PLANK = 1.5;
/** Of the table around the squares: on each side, behind the board, and in front of it. */
const TABLE_SIDE = 2.75;
const TABLE_FAR = 4.75;
const TABLE_NEAR = 1.12;
/**
 * The table under the board of a seated player. Its planks go away from the player, on either side of the board: they converge
 * like the squares, and the board leaves its shadow on them.
 */
export function drawTable(r3: Renderer3D, camera: BoardCamera, size: BoardSize, { top, plank, side }: TableColors): void {
  const y = -THICKNESS;
  const count = Math.round((size.columns + 2 * TABLE_SIDE) / PLANK);
  const { view } = camera.views[0];
  // Room for the corners of a board that turns.
  const near = TABLE_NEAR + Math.abs(view[8]) * (Math.hypot(size.columns, size.rows) / 2 - size.rows / 2);
  const depth = size.rows + TABLE_FAR + near;
  const z = (near - TABLE_FAR) / 2;
  r3.push();
  r3.rotateY(Math.atan2(-view[8], view[0]));
  r3.box(0, y - 0.04 - TABLE_THICKNESS / 2, z, count * PLANK + 0.04, TABLE_THICKNESS, depth + 0.04, side, 0.06);
  for (let i = 0; i < count; i++) r3.box((i - (count - 1) / 2) * PLANK, y - 0.05, z, PLANK, 0.1, depth, i % 2 ? plank : top);
  r3.pop();
  const wide = size.columns + 2 * SEATED_RIM;
  const deep = size.rows + 2 * SEATED_RIM;
  // Away from the light, and a little all around, where the board touches the table.
  r3.shadow(wide / 2, y, 0.15, 1.2, deep + 0.9);
  r3.shadow(0.15, y, deep / 2, wide + 0.9, 0.9);
  r3.shadow(-wide / 2, y, 0, 0.4, deep + 0.4);
  r3.shadow(0, y, -deep / 2, wide + 0.4, 0.4);
}

/** Half of the width of a head, in squares, kept free at the end of a piece that lies down. */
const HEAD = 0.055;

/** Of the shadow of a thing one square tall, in squares: where its top falls. */
const SHADOW_X = -BOARD_LIGHT[0] / BOARD_LIGHT[1];
const SHADOW_Z = -BOARD_LIGHT[2] / BOARD_LIGHT[1];
const SHADOW_LENGTH = Math.hypot(SHADOW_X, SHADOW_Z);
const SHADOW_TURN = Math.atan2(-SHADOW_Z, SHADOW_X);

/** Falls away from the light, as long as the piece is tall, and leaves its foot when the piece is lifted. */
function drawShadow(r3: Renderer3D, x: number, z: number, lift: number, height: number, radius: number, ground = 0): void {
  if (radius <= 0) return;
  const wide = 2.5 * radius * (1 + 0.25 * Math.min(2, lift));
  r3.push();
  r3.translate(x + SHADOW_X * (lift - ground), ground, z + SHADOW_Z * (lift - ground));
  r3.rotateY(SHADOW_TURN);
  r3.shadow((SHADOW_LENGTH * height) / 2, 0.001, 0, SHADOW_LENGTH * height + wide, wide);
  r3.pop();
}

/**
 * Opens the group of a piece, its foot on the origin, and draws its shadow. Close it with `r3.pop()`.
 * `height` and `radius` are those of the piece, in squares.
 */
export function pushPiece(r3: Renderer3D, size: BoardSize, pose: ShownPiece, height: number, radius: number): void {
  const { column, row, lift, fall, yaw, flip, tip = 0, roll = 0 } = pose;
  let { scale } = pose;
  const x = columnX(size, column);
  const z = rowZ(size, row);
  // Over the edge, the shadow is on the table.
  const ground = tip > 0 && Math.abs(x) > size.columns / 2 + SEATED_RIM ? -THICKNESS : 0;
  drawShadow(r3, x, z, lift, height * scale * (1 - Math.max(fall, tip)), radius * scale, ground);
  r3.push();
  r3.translate(x, lift, z);
  if (tip > 0) {
    // Lies across its way, and turns around its own axis.
    const angle = (tip * Math.PI) / 2;
    r3.translate(0, radius * scale * Math.sin(angle), (-height / 2) * scale * Math.sin(angle));
    r3.rotateX(angle);
    r3.rotateY(roll);
  }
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

const PUFFS = 9;
const puff: [number, number, number, number] = [0, 0, 0, 0];
/** Small clouds that spread around the foot of a piece that lands. `dust` is the one of its pose. */
export function drawDust(r3: Renderer3D, size: BoardSize, { column, row, dust = 0 }: ShownPiece, radius: number, color: Color): void {
  if (dust <= 0 || dust >= 1) return;
  const x = columnX(size, column);
  const z = rowZ(size, row);
  for (let i = 0; i < 3; i++) puff[i] = color[i];
  puff[3] = 0.55 * (1 - dust);
  const out = 1 - (1 - dust) ** 2;
  for (let i = 0; i < PUFFS; i++) {
    const angle = (i * 2 * Math.PI) / PUFFS;
    const far = radius * (1.05 + (0.6 + 0.25 * (i % 2)) * out);
    r3.sphere(x + Math.cos(angle) * far, 0.05 + 0.1 * out, z + Math.sin(angle) * far, 0.05 + 0.05 * out, puff);
  }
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
