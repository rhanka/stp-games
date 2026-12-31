import type { Action, InputEvent } from '../../../core/contract';
import { clamp } from '../maths';

function axis(v: number, dead: number) {
  const amount = clamp((Math.abs(v) - dead) / (1 - dead), 0, 1);
  return Math.sign(v) * (.56 * amount + .44 * amount ** 3);
}

export function createHand() {
  const keys = new Set<Action>();
  let anchor: number | undefined;
  let pull = 0;
  let pressed = false;
  let waitForPadRelease = true;
  return {
    input(event: InputEvent, pixels: number) {
      if (event.type === 'action') {
        if (event.phase === 'down') keys.add(event.action);
        else keys.delete(event.action);
      } else if (event.type === 'pointer') {
        const { phase, x } = event;
        if (phase === 'down') {
          keys.clear();
          anchor = x;
          pull = 0;
        } else if (anchor !== undefined) {
          if (phase === 'move') pull = (x - anchor) * pixels;
          else {
            anchor = undefined;
            if (phase === 'cancel') pressed = false;
          }
        }
      }
    },
    read() {
      const pad = globalThis.navigator?.getGamepads?.().find(p => p?.connected && p.mapping === 'standard');
      const held = !!(pad?.buttons[0]?.pressed || pad?.buttons[7]?.pressed);
      if (!held) waitForPadRelease = false;
      const left = keys.has('left') || pad?.buttons[14]?.pressed;
      const right = keys.has('right') || pad?.buttons[15]?.pressed;
      const steer = anchor !== undefined ? axis(pull / 69, 6 / 69) : (Number(!!right) - Number(!!left)) || axis(pad?.axes[0] ?? 0, .17);
      const crouch = anchor !== undefined || keys.has('down') || keys.has('primary') || held && !waitForPadRelease;
      const pop = pressed && !crouch;
      pressed = crouch;
      return { steer, crouch, pop };
    },
    release() {
      anchor = undefined;
      keys.clear();
      pressed = false;
      waitForPadRelease = true;
    },
  };
}
