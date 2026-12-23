/**
 * From keys and one finger to what the cart does. The cart comes under the finger, wherever it is on the screen. A quick
 * slide up sends the big firework without lifting the finger; the button and the keys do the same.
 */
import type { InputEvent } from '../../core/contract';
import { onButton } from './layout';

/** A slide up of this length, within this time, and mostly straight. */
const FLICK = 46;
const FLICK_TIME = 0.24;

export interface Controls {
  /** Place asked by the finger since the last step, in logical units, or null. */
  finger: number | null;
  /** -1, 0 or 1. */
  steer: number;
  /** True while the button is held. */
  readonly pressed: boolean;
  input(event: InputEvent): void;
  step(dt: number): void;
}

export function createControls(send: () => void): Controls {
  /** Held arrows, the latest last. */
  const arrows: ('left' | 'right')[] = [];
  let down = false;
  let button = false;
  let clock = 0;
  let flicked = false;
  /** Where the finger was during the last instants, the oldest first. */
  const trace: { x: number; y: number; at: number }[] = [];

  function pointer({ phase, x, y }: Extract<InputEvent, { type: 'pointer' }>): void {
    if (phase === 'cancel') {
      down = button = false;
      return;
    }
    if (phase === 'down') {
      down = true;
      flicked = false;
      trace.length = 0;
      trace.push({ x, y, at: clock });
      button = onButton(x, y);
      if (button) send();
      else controls.finger = x;
      return;
    }
    if (button) {
      // A finger that leaves the button drives the cart again.
      if (phase === 'move' && !onButton(x, y)) button = false;
      if (phase === 'up') down = button = false;
      if (button || phase === 'up') return;
    }
    controls.finger = x;
    if (!down) return; // a mouse that only hovers
    while (trace.length > 0 && clock - trace[0].at > FLICK_TIME) trace.shift();
    if (trace.length === 0) flicked = false; // the finger rested
    trace.push({ x, y, at: clock });
    if (!flicked && trace.some((from) => from.y - y >= FLICK && Math.abs(x - from.x) < (from.y - y) * 0.7)) {
      flicked = true;
      send();
    }
    if (phase === 'up') down = false;
  }

  const controls: Controls = {
    finger: null,
    steer: 0,
    get pressed() {
      return button;
    },
    input(event) {
      if (event.type === 'pointer') {
        pointer(event);
        return;
      }
      // The slides were already followed, point by point.
      if (event.type === 'swipe') return;
      const { action, phase } = event;
      if (action === 'left' || action === 'right') {
        const at = arrows.lastIndexOf(action);
        if (phase === 'down') arrows.push(action);
        else if (at >= 0) arrows.splice(at, 1);
        controls.steer = arrows.length === 0 ? 0 : arrows[arrows.length - 1] === 'left' ? -1 : 1;
      } else if (phase === 'down' && action !== 'down') send();
    },
    step(dt) {
      clock += dt;
    },
  };
  return controls;
}
