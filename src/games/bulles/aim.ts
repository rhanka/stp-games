/** From the finger or the keys to an angle, and the way that this angle gives. */
import {
  canShoot, cellX, cellY, clampAngle, createPath, type GameState, LAUNCH, type Path, trace,
} from './rules';

/** Radians per second for a key held, at first and then once it has been held for `KEY_CALM` seconds. */
const KEY_SLOW = 0.35;
const KEY_FAST = 1.5;
const KEY_CALM = 0.35;
/** Metres above the slingshot under which a finger aims at nothing: letting go there gives up the shot. */
const REST = 0.7;

/** A finger gives the same angle, to the last digit, wherever it is read from: a fraction that no eye sees. */
const FINEST = 1 / 2048;

export interface Aim {
  /** What the dots show: the way of the next shot from the angle of the state. */
  readonly path: Path;
  /** Place where that bubble would hang, in metres. */
  readonly spot: { x: number; y: number };
  /** A finger is on the board, or the way has just been changed. */
  held: boolean;
  /** Points at a place of the board. False when it is too low to be aimed at. */
  point(x: number, y: number): boolean;
  /** Turns with the keys: -1, 0 or 1, for `dt` seconds. */
  turn(way: number, dt: number): void;
  /** Computes the way again: after any change of the round. */
  refresh(): void;
}

export function createAim(state: GameState): Aim {
  const path = createPath();
  const spot = { x: 0, y: 0 };
  let turning = 0;
  const refresh = () => {
    trace(state, state.angle, path);
    spot.x = cellX(state.board.parity, path.row, path.column);
    spot.y = cellY(path.row) + state.reef;
  };
  refresh();
  return {
    path,
    spot,
    held: false,
    point(x, y) {
      if (LAUNCH.y - y < REST) return false;
      state.angle = clampAngle(Math.round(Math.atan2(x - LAUNCH.x, LAUNCH.y - y) / FINEST) * FINEST);
      return true;
    },
    turn(way, dt) {
      if (way === 0) {
        turning = 0;
        return;
      }
      turning += dt;
      state.angle = clampAngle(state.angle + way * dt * (turning < KEY_CALM ? KEY_SLOW : KEY_FAST));
    },
    refresh,
  };
}

/** The dots are shown whenever a bubble can leave. */
export const isAiming = (state: GameState): boolean => canShoot(state);
