/** Either thumb can steer alone. A held direction takes priority over movement on the action buttons. */
import type { InputEvent } from '../../core/contract';
import { type Layout, type Pad, padAt } from './layout';
import type { Controls } from './rules';
import { clamp } from './track';

/** CSS pixels on a wide stage after which a held finger becomes a slide. */
const SLIDE_START = 7;
/** Slide that turns the wheels fully. */
const SLIDE_FULL = 40;
/** Seconds that the shortest press still steers or drifts. */
const SHORT_STEER = 0.16;
const SHORT_DRIFT = 0.3;

export interface Wheel extends Controls {
  /** Buttons to show as pressed: what they do is happening, or will happen on the release. */
  readonly pressed: Readonly<Record<Pad, boolean>>;
  release(): void;
  input(event: InputEvent): void;
  /** Prepares the controls of the next step. */
  step(dt: number): void;
}

export function createWheel(layout?: () => Layout): Wheel {
  const fingers: ({ pad: Pad; anchor: number; x: number; slides: boolean; inside: boolean } | undefined)[] = [];
  /** Held arrows, the latest last. */
  const arrows: ('left' | 'right')[] = [];
  let driftKeys = 0;
  let brakeKeys = 0;
  let asked = false;
  const short = { hand: 0, steer: 0, drift: 0 };
  const pressed: Record<Pad, boolean> = { left: false, drift: false, bonus: false, right: false };

  const steerNow = (): number => {
    const finger = fingers.find(f => f?.pad === 'left' || f?.pad === 'right') ?? fingers.find(f => f?.slides);
    if (finger?.slides) return clamp((finger.x - finger.anchor) / SLIDE_FULL, -1, 1);
    if (finger?.pad === 'left') return -1;
    if (finger?.pad === 'right') return 1;
    if (arrows.length > 0) return arrows[arrows.length - 1] === 'left' ? -1 : 1;
    return short.steer > 0 ? short.hand : 0;
  };
  const refresh = () => {
    wheel.steer = steerNow();
    wheel.drift = fingers.some(f => f?.pad === 'drift') || driftKeys > 0 || short.drift > 0;
    wheel.brake = brakeKeys > 0;
    pressed.left = wheel.steer < 0;
    pressed.right = wheel.steer > 0;
    pressed.drift = wheel.drift;
    pressed.bonus = fingers.some(f => f?.pad === 'bonus' && f.inside);
  };
  const press = (hand: -1 | 1) => {
    short.hand = hand;
    short.steer = SHORT_STEER;
  };

  function action(event: Extract<InputEvent, { type: 'action' }>): void {
    const down = event.phase === 'down';
    if (event.action === 'left' || event.action === 'right') {
      const at = arrows.lastIndexOf(event.action);
      if (down) {
        arrows.push(event.action);
        press(event.action === 'left' ? -1 : 1);
      } else if (at >= 0) arrows.splice(at, 1);
    } else if (event.action === 'primary') {
      driftKeys = Math.max(0, driftKeys + (down ? 1 : -1));
      if (down) short.drift = SHORT_DRIFT;
    } else if (event.action === 'down') {
      brakeKeys = Math.max(0, brakeKeys + (down ? 1 : -1));
    } else if (down) {
      asked = true;
    }
  }

  function pointer({ phase, x, y, finger: id = 0 }: Extract<InputEvent, { type: 'pointer' }>): void {
    if (phase === 'down') {
      const pad = padAt(x, y, layout?.());
      fingers[id] = { pad, anchor: x, x, slides: false, inside: true };
      if (pad === 'left') press(-1);
      else if (pad === 'right') press(1);
      else if (pad === 'drift') short.drift = SHORT_DRIFT;
      return;
    }
    const finger = fingers[id];
    if (!finger) return; // a mouse that only hovers
    finger.x = x;
    if (finger.pad === 'bonus') {
      finger.inside = !finger.slides && x >= 0 && padAt(x, y, layout?.()) === 'bonus';
      if (finger.inside && phase === 'up') asked = true;
    }
    if (finger.pad !== 'bonus' || !finger.inside) {
      if (!finger.slides && Math.abs(x - finger.anchor) > SLIDE_START * (layout?.().pixel ?? 1)) {
        finger.slides = true;
        short.steer = 0;
      }
      // The anchor follows a long slide, so that coming back answers at once.
      if (finger.slides) finger.anchor = clamp(finger.anchor, x - SLIDE_FULL, x + SLIDE_FULL);
      // A quick slide keeps its last direction for a moment.
      if (finger.slides && phase === 'up' && x !== finger.anchor) press(x < finger.anchor ? -1 : 1);
    }
    if (phase === 'move') return;
    fingers[id] = undefined;
    // A pause cancels the finger: nothing of it is left for the moment when the race goes on.
    if (phase === 'cancel') {
      short.steer = short.drift = 0;
      asked = false;
    }
  }

  const wheel: Wheel = {
    steer: 0, drift: false, brake: false, bonus: false, pressed,
    release() {
      fingers.length = 0;
      short.steer = short.drift = 0;
      refresh();
    },
    input(event) {
      if (event.type === 'action') action(event);
      else if (event.type === 'pointer') pointer(event);
      else if (event.direction === 'up') asked = true; // the other directions already steered
      refresh();
    },
    step(dt) {
      wheel.bonus = asked;
      asked = false;
      refresh();
      short.steer = Math.max(0, short.steer - dt);
      short.drift = Math.max(0, short.drift - dt);
    },
  };
  return wheel;
}
