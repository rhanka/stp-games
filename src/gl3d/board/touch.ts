/**
 * What a finger means among the pieces of a board, and where a mark is not hidden by them. Apart from the board itself: a game without
 * standing pieces, such as a table of cards, does not download it.
 */
import { multiply } from '../matrix';
import { pickCell, pickRay, project, projectWith } from '../picking';
import { type Solid, enterSolid } from '../solid';
import type { Camera, MutableVec3 } from '../types';
import { type BoardCamera, type BoardSize, columnX, rowZ } from './board';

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
