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
  let anchor: number | undefined, anchorY = 0, pull = 0, pullY = 0, lastX = 0, lastY = 0;
  let pressed = false, waitForPadRelease = true, wasAir = false, heldOnGround = false, airHold = 0;

  return {
    input(event: InputEvent, pixels: number) {
      if (event.type === 'action') {
        if (event.phase === 'down') {
          keys.add(event.action);
          // One-hand rule: a key ends any active finger touch cleanly without triggering a pop.
          if (anchor !== undefined) { anchor = undefined; pressed = false; airHold = 0; }
        } else keys.delete(event.action);
      } else if (event.type === 'pointer') {
        const { phase, x, y } = event;
        lastX = x; lastY = y;
        if (phase === 'down') {
          keys.clear();
          anchor = x; anchorY = y;
          heldOnGround = false; pull = pullY = airHold = 0;
        } else if (anchor !== undefined) {
          if (phase === 'move') {
            pull = (x - anchor) * pixels;
            pullY = (y - anchorY) * pixels;
          } else {
            anchor = undefined; airHold = 0;
            if (phase === 'cancel') pressed = false;
          }
        }
      }
    },
    read(air = false): HandInput {
      const pad = globalThis.navigator?.getGamepads?.().find(p => p?.connected && p.mapping === 'standard');
      const held = !!(pad?.buttons[0]?.pressed || pad?.buttons[7]?.pressed);
      if (!held) waitForPadRelease = false;
      const on = (k: Action, b: number) => keys.has(k) || !!pad?.buttons[b]?.pressed;
      const [left, right, up, down] = [on('left', 14), on('right', 15), on('up', 12), on('down', 13)];

      if (air && !wasAir && anchor !== undefined && heldOnGround) {
        anchor = lastX; anchorY = lastY; heldOnGround = false; pull = pullY = airHold = 0;
      }
      wasAir = air;
      if (!air && anchor !== undefined) heldOnGround = true;

      const steer = anchor !== undefined ? axis(pull / 69, 6 / 69) : (Number(right) - Number(left)) || axis(pad?.axes[0] ?? 0, .17);
      const crouch = anchor !== undefined || keys.has('down') || keys.has('primary') || held && !waitForPadRelease;
      const pop = pressed && !crouch;
      pressed = crouch;
      if (!air) return { steer, crouch, pop };

      let spin: -1 | 0 | 1 = 0, flip: -1 | 0 | 1 = 0, grab: GrabKind | null = null;
      if (anchor !== undefined) {
        const ax = Math.abs(pull), ay = Math.abs(pullY);
        if (ax >= 36 && ax >= ay * 1.25) { spin = pull > 0 ? 1 : -1; airHold = 0; }
        else if (ay >= 36 && ay > ax * 1.25) { flip = pullY < 0 ? -1 : 1; airHold = 0; }
        else if (Math.hypot(pull, pullY) < 12) { if (++airHold >= 6) grab = 'nose'; }
        else airHold = 0;
      } else if (keys.has('primary') || keys.has('secondary') || (held && !waitForPadRelease)) {
        grab = 'nose';
      } else {
        spin = (Number(right) - Number(left)) as -1 | 0 | 1;
        if (!spin) flip = (Number(down) - Number(up)) as -1 | 0 | 1;
      }
      return { steer, crouch, pop, spin, flip, grab };
    },
    release() {
      anchor = undefined; keys.clear();
      pressed = wasAir = false; waitForPadRelease = true; pull = pullY = airHold = 0;
    },
  };
}
