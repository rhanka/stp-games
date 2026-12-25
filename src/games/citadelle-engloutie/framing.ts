/** What is seen of a room: all of it on a wide screen; on an upright one the eye is closer and goes with her, but the whole height of the room, so of the tide, stays in view. */
import type { GameShape } from '../../core/contract';

/** The middle of what is seen, in metres, and logical units of one metre. The top of the room is at the top of the box of an upright screen. */
export interface Framing { x: number; y: number; tile: number }
export interface Framer {
  readonly now: Framing;
  /** `whole`: the player asks for the whole room. `still`: no glide. `look`: a place to look at instead of her; without glides, the whole room shows it. */
  step(x: number, face: number, whole: boolean, still: boolean, look?: number | null, y?: number): void;
  fit(shape: GameShape): void;
  /** In a new room: seen whole for a moment, then closer. */
  enter(): void;
}

/** How much larger she is on an upright screen than when the room is seen whole, as long as the height of the room stays in view. */
export const CLOSER = 2;
/** Metres of height that are always in view: a room that is higher goes up and down with her. */
export const HIGH = 12;
/** Steps: how long a room is seen whole when she comes in, and a passage from one to the other. */
const [SHOWN, GLIDE] = [70, 34];
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

export function createFramer(across: number, up: number): Framer {
  const now: Framing = { x: across / 2, y: up / 2, tile: 30 };
  let [width, height, wide, left, near, at, level] = [360, 540, false, SHOWN, 0, across / 2, up / 2];
  const place = () => {
    const whole = Math.min(width / across, height / up);
    const close = Math.min(((wide ? 1 : CLOSER) * width) / across, height / Math.min(up, HIGH));
    now.tile = whole + (close - whole) * near * near * (3 - 2 * near);
    const half = width / now.tile / 2;
    now.x = half * 2 >= across ? across / 2 : clamp(at, half, across - half);
    const seen = height / now.tile / 2;
    now.y = seen * 2 < up - 1e-6 ? clamp(level, seen, up - seen) : wide ? up / 2 : up - seen;
  };
  place();
  return {
    now,
    fit(shape) { [width, height, wide] = [shape.width, shape.height, shape.wide]; place(); },
    enter() { [left, near] = [SHOWN, 0]; place(); },
    step(x, face, whole, still, look = null, y = 0) {
      if (left > 0) left--;
      const goal = whole || left > 0 || (still && look !== null) ? 0 : 1;
      near = still ? goal : clamp(near + Math.sign(goal - near) / GLIDE, 0, 1);
      // A little ahead of where she looks; no jerk when she turns round.
      at += look === null || still ? (x + face * 1.4 - at) * 0.07 : (look - at) * 0.12;
      level += (y + 1.6 - level) * 0.08;
      place();
    },
  };
}
