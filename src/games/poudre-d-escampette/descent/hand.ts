import type { Action, InputEvent } from '../../../core/contract';
import { clamp } from '../maths';

function axis(v: number, dead: number) {
  const amount = clamp((Math.abs(v) - dead) / (1 - dead), 0, 1);
  return Math.sign(v) * (.56 * amount + .44 * amount ** 3);
}

export function createHand() {
  const keys = new Set<Action>();
  let thumb: { x: number; dx: number } | undefined;
  let pressed = false;
  let waitForPadRelease = true;
  return {
    input(event: InputEvent, pixels: number) {
      if (event.type === 'action') {
        if (event.phase === 'down') keys.add(event.action);
        else keys.delete(event.action);
      } else if (event.type === 'pointer') {
        if (event.phase === 'down') {
          keys.clear();
          thumb = { x: event.x, dx: 0 };
        } else if (event.phase === 'move') {
          if (thumb) thumb.dx = (event.x - thumb.x) * pixels;
        } else if (thumb) {
          thumb = undefined;
          if (event.phase === 'cancel') pressed = false;
        }
      }
    },
    read() {
      const pad = globalThis.navigator?.getGamepads?.().find(p => p?.connected && p.mapping === 'standard');
      const held = !!(pad?.buttons[0]?.pressed || pad?.buttons[7]?.pressed);
      if (!held) waitForPadRelease = false;
      const left = keys.has('left') || pad?.buttons[14]?.pressed;
      const right = keys.has('right') || pad?.buttons[15]?.pressed;
      const steer = thumb ? axis(thumb.dx / 69, 6 / 69) : (Number(!!right) - Number(!!left)) || axis(pad?.axes[0] ?? 0, .17);
      const crouch = !!thumb || keys.has('down') || keys.has('primary') || held && !waitForPadRelease;
      const pop = pressed && !crouch;
      pressed = crouch;
      return { steer, crouch, pop };
    },
    release() {
      thumb = undefined;
      keys.clear();
      pressed = false;
      waitForPadRelease = true;
    },
  };
}
