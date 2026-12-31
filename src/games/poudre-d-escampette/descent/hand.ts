import type { Action, InputEvent } from '../../../core/contract';
import { clamp } from '../maths';

function axis(v: number, dead: number) {
  const amount = clamp((Math.abs(v) - dead) / (1 - dead), 0, 1);
  return Math.sign(v) * (.56 * amount + .44 * amount ** 3);
}

export function createHand() {
  const keys = new Set<Action>();
  let thumb: { x: number; y: number; dx: number; dy: number } | undefined;
  let pressed = false;
  let cancelled = false;
  let waitForPadRelease = true;
  return {
    input(event: InputEvent, pixels: number) {
      if (event.type === 'action') {
        if (event.phase === 'down') keys.add(event.action);
        else keys.delete(event.action);
      } else if (event.type === 'pointer') {
        if (event.phase === 'down') {
          keys.clear();
          thumb = { x: event.x, y: event.y, dx: 0, dy: 0 };
        } else if (event.phase === 'move' && thumb) {
          thumb.dx = (event.x - thumb.x) * pixels;
          thumb.dy = (event.y - thumb.y) * pixels;
        } else {
          thumb = undefined;
          cancelled = event.phase === 'cancel';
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
      const crouch = thumb ? thumb.dy > 20 || Math.abs(thumb.dx) < 12 : keys.has('down') || keys.has('primary') || held && !waitForPadRelease;
      const pop = pressed && !crouch && !cancelled && !thumb;
      pressed = crouch;
      cancelled = false;
      return { steer, crouch, pop };
    },
    release() {
      thumb = undefined;
      keys.clear();
      pressed = cancelled = false;
      waitForPadRelease = true;
    },
  };
}
