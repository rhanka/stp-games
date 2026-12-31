import type { Action, InputEvent } from '../../../core/contract';
import { clamp } from '../maths';
import type { GrabKind } from './tricks';

function axis(v: number, dead: number) {
  const amount = clamp((Math.abs(v) - dead) / (1 - dead), 0, 1);
  return Math.sign(v) * (.56 * amount + .44 * amount ** 3);
}

export interface HandInput {
  steer: number;
  crouch: boolean;
  pop: boolean;
  spin?: -1 | 0 | 1;
  flip?: -1 | 0 | 1;
  grab?: GrabKind | null;
}

export function createHand() {
  const keys = new Set<Action>();
  let anchor: number | undefined;
  let anchorY = 0;
  let pull = 0;
  let pullY = 0;
  let pressed = false;
  let waitForPadRelease = true;
  let wasAir = false;
  let heldOnGround = false;
  let airHold = 0;
  let airSlideX = 0;
  let airSlideY = 0;
  let lastX = 0;
  let lastY = 0;
  let lastPixels = 1;

  function resetAirGesture() {
    airHold = 0;
    airSlideX = 0;
    airSlideY = 0;
  }

  return {
    input(event: InputEvent, pixels: number) {
      lastPixels = pixels;
      if (event.type === 'action') {
        if (event.phase === 'down') keys.add(event.action);
        else keys.delete(event.action);
      } else if (event.type === 'pointer') {
        const { phase, x, y } = event;
        lastX = x;
        lastY = y;
        if (phase === 'down') {
          keys.clear();
          anchor = x;
          anchorY = y;
          heldOnGround = false;
          pull = 0;
          pullY = 0;
          resetAirGesture();
        } else if (anchor !== undefined) {
          if (phase === 'move') {
            pull = (x - anchor) * pixels;
            pullY = (y - anchorY) * pixels;
            airSlideX = pull;
            airSlideY = pullY;
          } else {
            anchor = undefined;
            resetAirGesture();
            if (phase === 'cancel') pressed = false;
          }
        }
      }
    },
    read(air = false): HandInput {
      const pad = globalThis.navigator?.getGamepads?.().find(p => p?.connected && p.mapping === 'standard');
      const held = !!(pad?.buttons[0]?.pressed || pad?.buttons[7]?.pressed);
      if (!held) waitForPadRelease = false;
      const left = keys.has('left') || pad?.buttons[14]?.pressed;
      const right = keys.has('right') || pad?.buttons[15]?.pressed;
      const up = keys.has('up') || pad?.buttons[12]?.pressed;
      const down = keys.has('down') || pad?.buttons[13]?.pressed;

      if (air && !wasAir && anchor !== undefined && heldOnGround) {
        // Re-anchor in the air only if the thumb was already read on snow before takeoff.
        anchor = lastX;
        anchorY = lastY;
        heldOnGround = false;
        pull = 0;
        pullY = 0;
        resetAirGesture();
      }
      wasAir = air;
      if (!air && anchor !== undefined) heldOnGround = true;

      const steer = anchor !== undefined ? axis(pull / 69, 6 / 69) : (Number(!!right) - Number(!!left)) || axis(pad?.axes[0] ?? 0, .17);
      const crouch = anchor !== undefined || keys.has('down') || keys.has('primary') || held && !waitForPadRelease;
      const pop = pressed && !crouch;
      pressed = crouch;

      if (!air) return { steer, crouch, pop };

      let spin: -1 | 0 | 1 = 0;
      let flip: -1 | 0 | 1 = 0;
      let grab: GrabKind | null = null;

      if (anchor !== undefined) {
        const dx = airSlideX;
        const dy = airSlideY;
        const ax = Math.abs(dx);
        const ay = Math.abs(dy);
        if (ax >= 36 && ax >= ay * 1.25) {
          spin = dx > 0 ? 1 : -1;
          airHold = 0;
        } else if (ay >= 36 && ay > ax * 1.25) {
          flip = dy < 0 ? -1 : 1;
          airHold = 0;
        } else if (Math.hypot(dx, dy) < 12) {
          airHold++;
          if (airHold >= 6) grab = 'nose';
        } else {
          // Neutral dead buffer (12–35 CSS px or diagonal): neither grab nor spin/flip fires.
          airHold = 0;
        }
      } else {
        const grabbing = keys.has('primary') || keys.has('secondary') || (held && !waitForPadRelease);
        if (grabbing) {
          grab = 'nose';
        } else {
          if (right && !left) spin = 1;
          else if (left && !right) spin = -1;
          else if (up && !down) flip = -1;
          else if (down && !up) flip = 1;
        }
      }
      void lastPixels;
      return { steer, crouch, pop, spin, flip, grab };
    },
    release() {
      anchor = undefined;
      keys.clear();
      pressed = false;
      waitForPadRelease = true;
      wasAir = false;
      resetAirGesture();
    },
  };
}
