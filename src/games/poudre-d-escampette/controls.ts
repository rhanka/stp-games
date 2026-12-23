/**
 * From one thumb, or from the keys, to what a skier asks for. The anchor of the thumb comes from the kart (degringolade, controls.ts): the thumb is put
 * down anywhere, and the pull is the way from there. To be shared later.
 */
import type { InputEvent } from '../../core/contract';
import { clamp, DT, near } from './maths';
import type { Command } from './rules';

/** Logical size of the game: about that of the screen of a phone, under the header. */
export const VIEW = { width: 336, height: 494 };
/** Units of pull for the whole edge, then those that count as straight on. */
const FULL = 58;
const STILL = 9;
/** A flick: units upwards within so many seconds, and more upwards than sideways. */
const FLICK = { up: 30, time: 0.2 };
/** Of a pull in the air. */
const TWIST = 20;

export interface Hand {
  /** Around the anchor of the thumb. Null without one. */
  readonly ring: { readonly x: number; readonly y: number; readonly dx: number; readonly dy: number } | null;
  /** Something is held or pressed: the player is there. */
  readonly busy: boolean;
  input(event: InputEvent): void;
  /** Writes what is asked for in this step. */
  step(out: Command, air: boolean): void;
  release(): void;
}

export function createHand(): Hand {
  const ring = { x: 0, y: 0, dx: 0, dy: 0 };
  let thumb: { finger: 0 | 1; x: number; y: number } | null = null;
  let [flickFrom, flickAge] = [0, 0];
  let jump = false;
  let steer = 0;
  let wasAir = false;
  const down = { left: false, right: false, up: false, down: false, primary: false, secondary: false };

  return {
    get ring() {
      return thumb ? ring : null;
    },
    get busy() {
      return thumb !== null || down.left || down.right || down.up || down.down || down.primary;
    },
    input(event) {
      if (event.type === 'action') {
        const pressed = event.phase === 'down';
        if (pressed && event.action === 'primary' && !down.primary) jump = true;
        down[event.action] = pressed;
        return;
      }
      if (event.type === 'swipe') return;
      const { phase, x, y, finger = 0 } = event;
      if (phase === 'down') {
        if (thumb) return;
        thumb = { finger, x, y };
        ring.x = x;
        ring.y = y;
        ring.dx = ring.dy = 0;
        flickFrom = y;
        flickAge = 0;
        return;
      }
      if (thumb?.finger !== finger) return;
      if (phase !== 'move') {
        thumb = null;
        return;
      }
      thumb.x = x;
      thumb.y = y;
      // The anchor follows a long pull, so that coming back answers at once.
      ring.x = clamp(ring.x, x - FULL, x + FULL);
      ring.y = clamp(ring.y, y - FULL, y + FULL);
      ring.dx = x - ring.x;
      ring.dy = y - ring.y;
      if (flickFrom - y > FLICK.up && flickFrom - y > 1.2 * Math.abs(ring.dx)) {
        jump = true;
        flickFrom = y;
        flickAge = 0;
      }
      if (y > flickFrom) flickFrom = y;
    },
    step(out, air) {
      // In the air, the thumb starts again from where it is.
      if (air && !wasAir && thumb) {
        ring.x = thumb.x;
        ring.y = thumb.y;
        ring.dx = ring.dy = 0;
      }
      wasAir = air;
      flickAge += DT;
      if (thumb && flickAge > FLICK.time) {
        flickFrom = thumb.y;
        flickAge = 0;
      }
      out.jump = jump;
      jump = false;
      const keyX = Number(down.right) - Number(down.left);
      const keyY = Number(down.up) - Number(down.down);
      if (thumb) {
        const pull = clamp((Math.abs(ring.dx) - STILL) / (FULL - STILL), 0, 1);
        steer = Math.sign(ring.dx) * pull ** 1.2;
      } else {
        // A key bends little by little, and lets go at once.
        if (keyX === 0 || keyX * steer < 0) steer = 0;
        steer = near(steer, keyX, 7);
      }
      out.steer = Math.abs(steer) < 0.02 ? 0 : steer;
      out.tuck = thumb ? Math.abs(steer) < 0.3 : down.up;
      out.spin = out.flip = 0;
      if (!air) out.grab = false;
      else if (thumb) {
        const [across, up] = [Math.abs(ring.dx), Math.abs(ring.dy)];
        if (across > TWIST && across >= up) out.spin = Math.sign(ring.dx);
        else if (up > TWIST) out.flip = -Math.sign(ring.dy);
        out.grab = out.spin === 0 && out.flip === 0;
      } else {
        out.spin = keyX;
        out.flip = keyX === 0 ? keyY : 0;
        out.grab = down.primary;
      }
    },
    release() {
      thumb = null;
      steer = 0;
      jump = false;
      for (const key of Object.keys(down) as (keyof typeof down)[]) down[key] = false;
    },
  };
}
