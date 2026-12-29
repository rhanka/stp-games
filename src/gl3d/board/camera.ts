/**
 * The eye of a seated player, without the wooden table of the board games: a game that is played elsewhere, on a rug or on the grass, takes this file alone.
 */
import { createOrbit, type Orbit, type OrbitInit } from '../orbit';
import type { StageCamera } from '../stage';
import type { Area, Camera, MutableVec3 } from '../types';

export interface BoardSize {
  readonly columns: number;
  readonly rows: number;
}

/** From above, the frame is thin: on a phone the width belongs to the squares. A seated player sees more of it. */
export const HIGH_RIM = 0.1;
export const SEATED_RIM = 0.26;
export const THICKNESS = 0.42;
/** From above: high enough to see the square behind a piece, low enough to know the piece by its outline. */
const HIGH_PITCH = (55 * Math.PI) / 180;
/** Tallest piece that stays in view on the last row, in squares. */
const TALLEST = 1.42;
/** Of a player on a chair: the far edge of the board is a quarter shorter than the near one. Lower, tall pieces hide too much. */
const SEATED_PITCH = (54 * Math.PI) / 180;
const SEATED_CONVERGE = 0.75;

/** The camera of a board, which the player turns. See `Orbit`. */
export interface BoardCamera extends Orbit, Camera {
  /** Width of the frame that this camera leaves in view around the squares. */
  readonly rim: number;
  /** From the middle to the far side of the board, as the things of the table count it. */
  readonly behind: number;
  /** The base view of the player at the front. */
  readonly base: StageCamera;
  /** The one of the scene, before it becomes flat. */
  readonly lens: number;
  /**
   * Fills another part of the view, from now on: what the page leaves free can be wider than the view. `view`: when the view itself has another size,
   * on a screen held flat. `pitch` and `converge`: a new base angle, for a shape that needs it. Make `seatColors` again after it.
   */
  fitTo(area: Area, view?: ViewSize, pitch?: number, converge?: number): void;
}

type ViewSize = { width: number; height: number };

export interface BoardCameraInit extends Pick<OrbitInit, 'back' | 'arrives' | 'flat'> {
  /** Part of the view for the board, its frame and its pieces. The arc needs 44 more under it. */
  fit: Area;
  /** Of the tallest piece, in squares. Default: 1.42. */
  tallest?: number;
  /** Room for what stands high: the things of the table are this far from the middle, and 2 to 7 more. Default: half of the rows. */
  behind?: number;
}

/** Of a frame seen by its corner: the corners stick out, so less of them stays in view and the squares keep their size. */
const CORNER = 0.6;

function createCamera(first: ViewSize, size: BoardSize, init: BoardCameraInit, rim: number, pitch: number, converge: number): BoardCamera {
  const view = { width: first.width, height: first.height };
  const { fit, tallest = TALLEST, behind = size.rows / 2, ...rest } = init;
  const free = { ...fit };
  // The corners of the frame, on top and at the foot, then the heads of four pieces. Reused at each turn.
  const points: MutableVec3[] = Array.from({ length: 12 }, (_, i) => [0, i < 4 ? 0 : i < 8 ? -THICKNESS : tallest, 0]);
  const orbit = createOrbit({
    view,
    free,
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
  const base = createOrbit({ view, free, points: () => points, pitch, converge, depth: size.rows + 2 * rim });
  const camera = Object.assign(orbit, {
    views: orbit.camera.views, rim, behind, base: base.camera, lens: base.camera.pose.lens,
    fitTo(area: Area, next?: ViewSize, pitch?: number, converge?: number) {
      Object.assign(free, area);
      if (next) for (const box of [view, orbit.camera.views[0].area, base.camera.views[0].area]) Object.assign(box, { width: next.width, height: next.height });
      if (pitch !== undefined) {
        orbit.setBasePitch?.(pitch, converge);
        base.setBasePitch?.(pitch, converge);
        Object.assign(orbit, { lens: base.camera.pose.lens });
      }
      orbit.update(0, false);
      base.update(0, true);
    },
  });
  return camera;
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

/** Seconds, longer than any movement that the camera ends by itself: a finger or a key held down does not keep a round open. */
const LONGEST_MOVE = 2;

/**
 * True once a round can give its outcome. Nothing is updated any more after it: the camera, a change of view included, has to be at its
 * end before. `waited`: seconds since the round could have ended.
 */
export function isSettled(camera: Orbit, waited: number): boolean {
  if (!camera.still && waited < LONGEST_MOVE) return false;
  camera.endChange();
  return true;
}
