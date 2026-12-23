/**
 * A board of squares seen by a seated player, shared by the board games. One square is one metre, the board is centred on the
 * origin, its top is at height 0. Column 0 is on the left (-x) and row 0 at the back (-z) for the player at the front.
 */
import type { Color } from '../../gl/types';
import { multiply } from '../matrix';
import { createOrbit, type Orbit, type OrbitInit } from '../orbit';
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
const SEATED_CONVERGE = 0.75;

export const columnX = ({ columns }: BoardSize, column: number): number => column - (columns - 1) / 2;
export const rowZ = ({ rows }: BoardSize, row: number): number => row - (rows - 1) / 2;

/** The camera of a board, which the player turns. See `Orbit`. */
export interface BoardCamera extends Orbit, Camera {
  /** Width of the frame that this camera leaves in view around the squares. */
  readonly rim: number;
  /** Where the far edge of the table is drawn in the base view, in logical units. It stays there when the eye goes down. */
  readonly horizon: number;
  /** Where the near edge of the table is drawn, for every view: under the arc. */
  readonly ledge: number;
  /** The one of the scene, before it becomes flat. */
  readonly lens: number;
}

type ViewSize = { width: number; height: number };

export interface BoardCameraInit extends Pick<OrbitInit, 'back' | 'arrives' | 'flat'> {
  /** Part of the view for the board, its frame and its pieces. The arc needs 44 more under it. */
  fit: Area;
  /** Of the tallest piece, in squares. Default: 1.42. */
  tallest?: number;
}

/** Under the board, for the arc. */
const ARC_ROOM = 44;

/** Of a frame seen by its corner: the corners stick out, so less of them stays in view and the squares keep their size. */
const CORNER = 0.6;

function createCamera(view: ViewSize, size: BoardSize, init: BoardCameraInit, rim: number, pitch: number, converge: number): BoardCamera {
  const { fit, tallest = TALLEST, ...rest } = init;
  // The corners of the frame, on top and at the foot, then the heads of four pieces. Reused at each turn.
  const points: MutableVec3[] = Array.from({ length: 12 }, (_, i) => [0, i < 4 ? 0 : i < 8 ? -THICKNESS : tallest, 0]);
  const orbit = createOrbit({
    view,
    free: fit,
    points(yaw) {
      const shown = rim * (1 - CORNER * Math.sin(2 * yaw) ** 2);
      for (let i = 0; i < points.length; i++) {
        const out = i < 8 ? shown : -0.2;
        points[i][0] = (i & 1 ? 1 : -1) * (size.columns / 2 + out);
        points[i][2] = (i & 2 ? 1 : -1) * (size.rows / 2 + out);
      }
      return points;
    },
    pitch,
    converge,
    depth: size.rows + 2 * rim,
    ...rest,
  });
  // The base view of the player at the front, whatever is shown first.
  const base = createOrbit({ view, free: fit, points: () => points, pitch, converge, depth: size.rows + 2 * rim });
  project(base.camera, 0, -THICKNESS, -(size.rows / 2 + TABLE_FAR), foot);
  return Object.assign(orbit, { views: orbit.camera.views, rim, horizon: foot[1], ledge: fit.y + fit.height + ARC_ROOM, lens: base.camera.pose.lens });
}

/** The board from above, with parallel lines: every square keeps the same size on the screen, near or far. */
export const createBoardCamera = (view: ViewSize, size: BoardSize, init: BoardCameraInit): BoardCamera =>
  createCamera(view, size, init, HIGH_RIM, HIGH_PITCH, 1);

export interface SeatedCameraInit extends BoardCameraInit {
  /** Height of the eye above the horizon, in radians. Default: 54 degrees, for tall pieces. */
  pitch?: number;
  /** Far edge of the board / near edge. Default: 0.75. */
  converge?: number;
}

/** The board as a player sees it from a chair, in perspective: the near edge, frame included, takes the width of `fit`. */
export const createSeatedCamera = (view: ViewSize, size: BoardSize, { pitch = SEATED_PITCH, converge = SEATED_CONVERGE, ...init }: SeatedCameraInit): BoardCamera =>
  createCamera(view, size, init, SEATED_RIM, pitch, converge);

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

/** How fast a mark goes to its new place, per second: there in about 120 ms. */
const SPOT_SPEED = 25;

/**
 * Remembers the open spots of a few squares while nothing moves. After a turn of the camera they are looked up when it rests, so
 * that no mark jumps while the board turns.
 */
export interface OpenSpots {
  /** Call it once per frame before `at`: forgets every place when a piece or its height has changed. */
  refresh(): void;
  /** Writes in `out` the place of the mark of a square now. Returns false when nothing of the square shows. */
  at(square: number, out: MutableVec3): boolean;
  update(dt: number, reducedMotion: boolean): void;
}

export function createOpenSpots(camera: BoardCamera, size: BoardSize, pieces: BoardPieces): OpenSpots {
  const count = size.columns * size.rows;
  const solids = new Array<Solid | null>(count).fill(null);
  const lifts = new Float64Array(count);
  /** The two matrices of the eye for which the known places were looked up. */
  const eye = new Float64Array(32).fill(NaN);
  const known = new Uint8Array(count);
  const open = new Uint8Array(count);
  const shown = new Float64Array(2 * count);
  const goal = new Float64Array(2 * count);
  const spot: MutableVec3 = [0, 0, 0];
  const look = (square: number) => {
    open[square] = findOpenSpot(camera, size, square, pieces, spot) ? 1 : 0;
    goal[2 * square] = spot[0];
    goal[2 * square + 1] = spot[2];
  };
  /** Whether the eye has moved since the last call. */
  const eyeMoved = () => {
    const { projection, view } = camera.views[0];
    let moved = false;
    for (let i = 0; i < 16; i++) {
      if (eye[i] === projection[i] && eye[16 + i] === view[i]) continue;
      eye[i] = projection[i];
      eye[16 + i] = view[i];
      moved = true;
    }
    return moved;
  };
  return {
    refresh() {
      let changed = false;
      for (let square = 0; square < count; square++) {
        const solid = pieces.solidAt(square);
        const lift = pieces.liftAt ? pieces.liftAt(square) : 0;
        if (solids[square] === solid && lifts[square] === lift) continue;
        solids[square] = solid;
        lifts[square] = lift;
        changed = true;
      }
      if (changed) known.fill(0);
    },
    at(square, out) {
      if (!known[square]) {
        known[square] = 1;
        look(square);
        shown[2 * square] = goal[2 * square];
        shown[2 * square + 1] = goal[2 * square + 1];
      }
      out[0] = shown[2 * square];
      out[1] = 0;
      out[2] = shown[2 * square + 1];
      return open[square] === 1;
    },
    update(dt, reducedMotion) {
      const looks = camera.still && eyeMoved();
      const share = reducedMotion ? 1 : 1 - Math.exp(-SPOT_SPEED * dt);
      for (let square = 0; square < count; square++) {
        if (!known[square]) continue;
        if (looks) look(square);
        for (let i = 2 * square; i < 2 * square + 2; i++) shown[i] += (goal[i] - shown[i]) * share;
      }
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

/** The two sides of the board nearest to the eye: along x and along z, -1 or 1. For the coordinates. */
export interface NearSides { x: 1 | -1; z: 1 | -1 }
/** For the player at the front: the left side and the front. */
export const firstSides = (back = false): NearSides => (back ? { x: 1, z: -1 } : { x: -1, z: 1 });
/** Sine of the turn after which the other side is clearly nearer, by about 8 % of the distance of the eye. */
const CLEARLY = 0.33;
/** Follows the turns of the board. A side changes only when the other one is clearly nearer. */
export function followSides({ views }: BoardCamera, sides: NearSides): void {
  const { view } = views[0];
  const x = -view[8];
  const z = view[0];
  if (x * sides.x < -CLEARLY) sides.x = sides.x === 1 ? -1 : 1;
  if (z * sides.z < -CLEARLY) sides.z = sides.z === 1 ? -1 : 1;
  // In front of a player, always on the left.
  if (Math.abs(x) < 0.01) sides.x = sides.z === 1 ? -1 : 1;
}

/** Above this pitch, the front of the board is too thin for a sign: it goes up on the frame. */
const FACE_PITCH: readonly [from: number, to: number] = [(56 * Math.PI) / 180, (74 * Math.PI) / 180];
/** From the middle of a square to a sign in its corner. */
const CORNER_SIGN = 0.35;

/**
 * Writes in `out` the place of the coordinate of a column, along the side `sides.z` of the board, or of a row, along its side
 * `sides.x`, for the 2D renderer. From a chair: on the front of the board when this side faces the eye, on top of the frame when it
 * goes away from it. From above, the frame is too thin: in a corner of the squares, as on the 2D board.
 */
export function projectLabel(camera: BoardCamera, size: BoardSize, axis: 'x' | 'z', sides: NearSides, index: number, out: MutableVec3): boolean {
  const { view } = camera.views[0];
  const side = sides[axis];
  if (camera.rim < SEATED_RIM) {
    return axis === 'x'
      ? project(camera, side * (size.columns / 2 - 0.5 + CORNER_SIGN), 0, rowZ(size, index) - sides.z * CORNER_SIGN, out)
      : project(camera, columnX(size, index) - sides.x * CORNER_SIGN, 0, side * (size.rows / 2 - 0.5 + CORNER_SIGN), out);
  }
  const faces = Math.max(0, side * (axis === 'x' ? -view[8] : view[0]));
  const [from, to] = FACE_PITCH;
  const front = faces * (1 - Math.min(1, Math.max(0, (camera.camera.pose.pitch - from) / (to - from))));
  const away = (camera.rim / 2) * (1 + front);
  const y = (-THICKNESS / 2) * front;
  return axis === 'x'
    ? project(camera, side * (size.columns / 2 + away), y, rowZ(size, index), out)
    : project(camera, columnX(size, index), y, side * (size.rows / 2 + away), out);
}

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
/** What is seen of its front at most, in logical units: the name of the player is just under it. */
const TABLE_FRONT = 6;
const PLANK = 1.5;
/** Of the table around the squares: on each side, behind the board, and at least in front of it. */
const TABLE_SIDE = 2.75;
const TABLE_FAR = 4.75;
const TABLE_NEAR = 0.6;
/** Of a table seen from low down: far enough for any screen. */
const TABLE_MOST = 40;

/**
 * The table under the board of a seated player. It stays in front of the eye: it is the board that turns on it. Its planks go away
 * from the player, on either side of the board: they converge like the squares, and the board leaves its shadow on them.
 */
export function drawTable(r3: Renderer3D, camera: BoardCamera, size: BoardSize, { top, plank, side }: TableColors): void {
  const y = -THICKNESS;
  const { view } = camera.views[0];
  const { pitch, lens, scale, x: middle, y: centre } = camera.camera.pose;
  /** How far in front of the middle a point of the table is, to be drawn at this height. Beyond the horizon, Infinity. */
  const inFront = (height: number) => {
    const below = height - centre;
    const slope = scale * Math.sin(pitch) + below * lens * Math.cos(pitch);
    return slope > 0 ? (below * (1 - lens * y * Math.sin(pitch)) + scale * y * Math.cos(pitch)) / slope : -Infinity;
  };
  // Both edges keep their height on the screen when the eye goes up or down: the table is as long as it takes, and as wide.
  const near = Math.max(size.rows / 2 + TABLE_NEAR, inFront(camera.ledge));
  const far = Math.min(TABLE_MOST, Math.max(size.rows / 2 + TABLE_FAR, -inFront(camera.horizon)));
  const half = (Math.max(middle, r3.width - middle) / scale) * (1 + lens * (far * Math.cos(pitch) - y * Math.sin(pitch)));
  const planks = Math.ceil(Math.max(half, size.columns / 2 + TABLE_SIDE) / PLANK - 0.5);
  const depth = near + far;
  const thick = Math.min(TABLE_THICKNESS, TABLE_FRONT / (scale * Math.max(0.01, Math.cos(pitch))));
  const z = (near - far) / 2;
  r3.push();
  r3.rotateY(Math.atan2(-view[8], view[0]));
  r3.box(0, y - 0.04 - thick / 2, z, (2 * planks + 1) * PLANK + 0.04, thick, depth + 0.04, side, 0.06);
  for (let i = -planks; i <= planks; i++) r3.box(i * PLANK, y - 0.05, z, PLANK, 0.1, depth, i % 2 ? plank : top);
  r3.pop();
  const wide = size.columns + 2 * SEATED_RIM;
  const deep = size.rows + 2 * SEATED_RIM;
  // Away from the light, and a little all around, where the board touches the table.
  r3.shadow(wide / 2, y, 0.15, 1.2, deep + 0.9);
  r3.shadow(0.15, y, deep / 2, wide + 0.9, 0.9);
  r3.shadow(-wide / 2, y, 0, 0.4, deep + 0.4);
  r3.shadow(0, y, -deep / 2, wide + 0.4, 0.4);
}

/** The arc in front of the board: a part of a wide circle, in short bars, with a knob. */
const ARC_RADIUS = 9;
const ARC_HALF = 0.27;
const ARC_BARS = 12;
const ARC_AWAY = 0.62;

/**
 * Lies on the table, always on the side of the eye: it says that the table turns. Its knob is in the middle in the base view, and
 * goes to an end after half a turn. It is the first thing to go when the scene becomes flat, before the table leaves it.
 */
export function drawArc(r3: Renderer3D, camera: BoardCamera, size: BoardSize, color: Color, knob: Color): void {
  const { yaw, lens } = camera.camera.pose;
  const shown = 1 - 4 * (1 - lens / camera.lens);
  if (!(shown > 0)) return;
  const front = (size.rows / 2) * Math.abs(Math.cos(yaw)) + (size.columns / 2) * Math.abs(Math.sin(yaw)) + camera.rim + ARC_AWAY;
  const y = -THICKNESS + 0.02;
  const length = (2 * ARC_HALF * ARC_RADIUS) / ARC_BARS;
  r3.push();
  r3.rotateY(yaw);
  r3.translate(0, y, front - ARC_RADIUS);
  for (let i = 0; i < ARC_BARS; i++) {
    r3.push();
    r3.rotateY(((i + 0.5) / ARC_BARS - 0.5) * 2 * ARC_HALF);
    r3.box(0, 0, ARC_RADIUS, length + 0.02, 0.04, 0.09 * shown, color);
    r3.pop();
  }
  // From the base view, by the shortest way.
  const away = Math.atan2(Math.sin(yaw - camera.home), Math.cos(yaw - camera.home));
  r3.rotateY(-(away / Math.PI) * ARC_HALF);
  r3.cylinder(0, 0.03, ARC_RADIUS, 0.2 * shown, 0.08, color);
  r3.sphere(0, 0.1 * shown, ARC_RADIUS, 0.15 * shown, knob);
  r3.pop();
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

/** Of a tall piece that has become its 2D drawing: its length and how far its foot is from the middle, in squares, and what is left of its thickness. */
const FLAT_LENGTH = 0.8;
const FLAT_FOOT = 0.4;
const FLAT_THICKNESS = 0.3;

/**
 * Opens the group of a piece, its foot on the origin, and draws its shadow. Close it with `r3.pop()`.
 * `height` and `radius` are those of the piece, in squares. `flat`, from 0 to 1, lays a tall piece down on its square with its head
 * away from the player at `home`: seen from above, it is then its 2D drawing.
 */
export function pushPiece(r3: Renderer3D, size: BoardSize, pose: ShownPiece, height: number, radius: number, flat = 0, home = 0): void {
  const { column, row, lift, fall, yaw, flip, tip = 0, roll = 0 } = pose;
  let { scale } = pose;
  const x = columnX(size, column);
  const z = rowZ(size, row);
  // Over the edge, the shadow is on the table.
  const ground = tip > 0 && Math.abs(x) > size.columns / 2 + SEATED_RIM ? -THICKNESS : 0;
  drawShadow(r3, x, z, lift, height * scale * (1 - Math.max(fall, tip, flat)), radius * scale, ground);
  r3.push();
  r3.translate(x, lift, z);
  if (flat > 0 && fall === 0 && tip === 0) {
    r3.rotateY(home);
    r3.translate(0, radius * FLAT_THICKNESS * flat, FLAT_FOOT * flat);
    r3.rotateX((-flat * Math.PI) / 2);
    r3.scale(1, 1 + (FLAT_LENGTH / height - 1) * flat, 1 + (FLAT_THICKNESS - 1) * flat);
    r3.rotateY(-home);
  }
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
