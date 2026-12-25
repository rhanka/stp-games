/** Either thumb can steer alone. A held direction takes priority over movement on the action buttons. */
import type { InputEvent } from '../../core/contract';
import { type Layout, type Pad, padAt, PADS, upright } from './layout';
import type { Controls } from './rules';
import { clamp } from './track';

/** CSS pixels after which a held finger becomes a slide. */
const SLIDE_START = 7;
/** CSS pixels of slide that turn the wheels fully. */
const SLIDE_FULL = 40;
const ACTION_SLIDE = SLIDE_FULL / 2;
/** Seconds that the shortest press still steers or drifts. */
const SHORT_STEER = 0.16;
const SHORT_DRIFT = 0.3;

interface Finger {
  id: number;
  pad: Pad;
  anchor: number;
  x: number;
  slides: boolean;
  inside: boolean;
  fromArrow: boolean;
}

const isDirection = (pad: Pad): boolean => pad === 'left' || pad === 'right';

function inPad(x: number, y: number, pad: Pad, stage: Layout): boolean {
  // On a wide screen, padAt's 8 CSS px margin around the buttons also holds for releasing Bonus.
  if (pad === 'bonus') return x >= 0 && padAt(x, y, stage) === 'bonus';
  if (!isDirection(pad)) return false;
  const box = stage.boxes[PADS.indexOf(pad)];
  return x >= box.x && x <= box.x + box.width && y >= box.y && y <= box.y + box.height;
}

export interface Wheel extends Controls {
  /** Buttons to show as pressed: what they do is happening, or will happen on the release. */
  readonly pressed: Readonly<Record<Pad, boolean>>;
  release(): void;
  input(event: InputEvent): void;
  /** Prepares the controls of the next step. */
  step(dt: number): void;
}

export function createWheel(layout?: () => Layout): Wheel {
  /** Held fingers, the latest last. */
  const fingers: Finger[] = [];
  /** Held arrows, the latest last. */
  const arrows: ('left' | 'right')[] = [];
  let driftKeys = 0;
  let brakeKeys = 0;
  let asked = false;
  /** Whether the pointer just lifted began on a direction or on the road, so a following swipe up may use the bonus. */
  let swipeBonus = false;
  const short = { hand: 0, steer: 0, drift: 0 };
  const pressed: Record<Pad, boolean> = { left: false, drift: false, bonus: false, right: false };

  const lastFinger = (match: (f: Finger) => boolean): Finger | undefined => {
    for (let i = fingers.length - 1; i >= 0; i--) if (match(fingers[i])) return fingers[i];
    return undefined;
  };
  const steerNow = (): number => {
    const full = SLIDE_FULL * (layout?.().pixel ?? 1);
    const finger = lastFinger(f => isDirection(f.pad)) ?? lastFinger(f => f.slides);
    if (finger?.slides) return clamp((finger.x - finger.anchor) / full, -1, 1);
    if (finger?.pad === 'left') return -1;
    if (finger?.pad === 'right') return 1;
    if (arrows.length > 0) return arrows[arrows.length - 1] === 'left' ? -1 : 1;
    return short.steer > 0 ? short.hand : 0;
  };
  const refresh = () => {
    wheel.steer = steerNow();
    wheel.drift = fingers.some(f => f.pad === 'drift') || driftKeys > 0 || short.drift > 0;
    wheel.brake = brakeKeys > 0;
    pressed.left = wheel.steer < 0;
    pressed.right = wheel.steer > 0;
    pressed.drift = wheel.drift;
    pressed.bonus = fingers.some(f => f.pad === 'bonus' && f.inside);
  };
  const press = (hand: -1 | 1) => {
    short.hand = hand;
    short.steer = SHORT_STEER;
  };
  const calmActions = () => {
    for (const f of fingers) {
      if (!isDirection(f.pad)) {
        f.slides = false;
        f.anchor = f.x;
      }
    }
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

  function pointer(event: Extract<InputEvent, { type: 'pointer' }>): void {
    const { phase, x, y } = event;
    swipeBonus = false;
    if (phase === 'cancel' && event.finger === undefined) {
      fingers.length = 0;
      short.steer = short.drift = 0;
      asked = false;
      return;
    }
    const stage = layout?.() ?? upright;
    const id = event.finger ?? 0;
    const at = fingers.findIndex(f => f.id === id);
    if (phase === 'down') {
      const pad = padAt(x, y, stage);
      if (at >= 0) fingers.splice(at, 1);
      const inside = inPad(x, y, pad, stage);
      fingers.push({ id, pad, anchor: x, x, slides: false, inside, fromArrow: isDirection(pad) && inside });
      if (pad === 'left') press(-1);
      else if (pad === 'right') press(1);
      else if (pad === 'drift') short.drift = SHORT_DRIFT;
      if (isDirection(pad)) calmActions();
      return;
    }
    if (at < 0) {
      if (phase === 'cancel') {
        short.steer = short.drift = 0;
        asked = false;
      }
      return; // a mouse that only hovers
    }
    const finger = fingers[at];
    finger.x = x;
    const wasInside = finger.inside;
    finger.inside = (finger.pad === 'bonus' ? !finger.slides : finger.fromArrow) && inPad(x, y, finger.pad, stage);
    if (finger.inside) {
      finger.slides = false;
      finger.anchor = x;
      if (finger.pad === 'bonus' && phase === 'up') asked = true;
    } else {
      if (wasInside) {
        const box = stage.boxes[PADS.indexOf(finger.pad)];
        if (x < box.x) finger.anchor = Math.min(finger.anchor, box.x);
        else if (x > box.x + box.width) finger.anchor = Math.max(finger.anchor, box.x + box.width);
      }
      // From Dérape or outside Bonus, a finger steers only alone and past half a full slide.
      if (!isDirection(finger.pad) && fingers.some(f => isDirection(f.pad))) {
        finger.slides = false;
        finger.anchor = x;
      } else {
        const start = (isDirection(finger.pad) ? SLIDE_START : ACTION_SLIDE) * stage.pixel;
        const full = SLIDE_FULL * stage.pixel;
        if (!finger.slides && Math.abs(x - finger.anchor) > start) {
          finger.slides = true;
          short.steer = 0;
        }
        // The anchor follows a long slide, so that coming back answers at once.
        if (finger.slides) finger.anchor = clamp(finger.anchor, x - full, x + full);
        // A quick slide keeps its last direction for a moment, except from Dérape or Bonus.
        if (finger.slides && phase === 'up') {
          if (isDirection(finger.pad) && x !== finger.anchor) press(x < finger.anchor ? -1 : 1);
          else if (!isDirection(finger.pad)) short.steer = 0;
        }
      }
    }
    if (phase === 'move') return;
    fingers.splice(at, 1);
    if (phase === 'up') swipeBonus = isDirection(finger.pad);
    if (fingers.some(f => isDirection(f.pad) || f.slides)) short.steer = 0;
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
      swipeBonus = false;
      refresh();
    },
    input(event) {
      if (event.type === 'action') action(event);
      else if (event.type === 'pointer') pointer(event);
      else {
        if (event.direction === 'up' && swipeBonus) asked = true; // the other directions already steered
        swipeBonus = false;
      }
      refresh();
    },
    step(dt) {
      wheel.bonus = asked;
      asked = false;
      swipeBonus = false;
      refresh();
      short.steer = Math.max(0, short.steer - dt);
      short.drift = Math.max(0, short.drift - dt);
    },
  };
  return wheel;
}
