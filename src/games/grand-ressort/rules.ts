/**
 * Pure state machine for Lot 1 pilot flow (intro ticket -> play -> stable receipt -> won)
 * and reference camera parity window (10 2/3 tiles wide, ahead = 2.56). No DOM, GL or signals.
 */
import type { InputEvent, Rect } from '../../core/contract';
import type { Sight } from '../../platform';
import type { RevealBounds } from './worldPart';

/** Reference camera width from 360 x 16 / 540 = 10 2/3 tiles, and look-ahead 2.56 tiles for wide/upright parity. */
export const REF_CAMERA_W = (360 * 16) / 540;
export const REF_CAMERA_AHEAD = 2.56;
/** Inward world-space trim for clues and upcoming hazards at the reveal edges. */
export const HINT_INSET = 0.25;
/** Minimum ticks a touch input must wait after all inputs lift before arming receipt actions. */
export const RECEIPT_TOUCH_GUARD = 12;
/** Duration in ticks of the opening ticket banner on a fresh pilot run. */
export const INTRO_TICKS = 180;

export const SEEN_TILES = { upright: 16, wide: 14.5 } as const;
export const UNDER_TILES = { upright: 4, wide: 1 } as const;

/** Reference camera sight: identical horizontal width and look-ahead in both portrait and wide shapes. */
export const referenceSight = (wide: boolean): Sight => ({
  w: REF_CAMERA_W,
  h: wide ? SEEN_TILES.wide : SEEN_TILES.upright,
  ahead: REF_CAMERA_AHEAD,
  under: wide ? UNDER_TILES.wide : UNDER_TILES.upright,
});

/** Horizontal world-tile interval visible in both portrait and wide shapes, clamped to the level span. */
export function revealBounds(cameraX: number, levelWidth: number): RevealBounds {
  const half = REF_CAMERA_W / 2;
  const left = Math.max(0, cameraX - half);
  const right = Math.min(levelWidth, cameraX + half);
  return [left, right];
}

/** Whether a point or segment at world x lies inside the reveal bounds (with optional inward inset for clues/hazards). */
export const insideReveal = (x: number, pad: number, bounds?: RevealBounds, inset = 0): boolean =>
  !bounds || (x + pad >= bounds[0] + inset && x - pad <= bounds[1] - inset);

export interface ReceiptState {
  readonly steps: number;
  readonly gears: number;
  readonly totalGears: number;
  readonly newPunch: boolean;
  readonly gold: boolean;
  readonly newGold: boolean;
  readonly newBest: boolean;
  readonly bestSteps: number;
  readonly worldClears: number;
  /** Ticks elapsed since receipt creation (drives punch animation). */
  tick: number;
  /** Ticks elapsed with no inputs held after all inputs were lifted (drives 12-tick touch guard). */
  releasedTicks: number;
  heldKeys: number;
  readonly heldPointers: Set<number>;
  allReleased: boolean;
  focused: boolean;
  pressed: boolean;
  pressedFinger: number;
  finished: boolean;
}

export interface ReceiptInit {
  readonly steps: number;
  readonly gears: number;
  readonly totalGears: number;
  readonly newPunch: boolean;
  readonly gold: boolean;
  readonly newGold: boolean;
  readonly newBest: boolean;
  readonly bestSteps: number;
  readonly worldClears: number;
  readonly heldKeys: number;
  readonly heldPointers: Iterable<number>;
}

export function createReceipt(init: ReceiptInit): ReceiptState {
  const heldPointers = new Set(init.heldPointers);
  const heldKeys = Math.max(0, init.heldKeys);
  return {
    steps: init.steps,
    gears: init.gears,
    totalGears: init.totalGears,
    newPunch: init.newPunch,
    gold: init.gold,
    newGold: init.newGold,
    newBest: init.newBest,
    bestSteps: init.bestSteps,
    worldClears: init.worldClears,
    tick: 0,
    releasedTicks: 0,
    heldKeys,
    heldPointers,
    allReleased: heldKeys === 0 && heldPointers.size === 0,
    focused: false,
    pressed: false,
    pressedFinger: -1,
    finished: false,
  };
}

export const isReceiptTouchArmed = (receipt: ReceiptState): boolean =>
  receipt.allReleased && receipt.releasedTicks >= RECEIPT_TOUCH_GUARD;
export const isReceiptKeysArmed = (receipt: ReceiptState): boolean => receipt.allReleased;

function markAllReleasedIfClear(receipt: ReceiptState): void {
  if (!receipt.allReleased && receipt.heldKeys === 0 && receipt.heldPointers.size === 0) {
    receipt.allReleased = true;
    receipt.releasedTicks = 0;
  }
}

export function stepReceipt(receipt: ReceiptState): void {
  if (receipt.finished) return;
  receipt.tick++;
  if (receipt.allReleased) {
    if (receipt.heldKeys === 0 && receipt.heldPointers.size === 0) {
      receipt.releasedTicks++;
    }
  } else {
    markAllReleasedIfClear(receipt);
  }
}

/** Cancels active receipt button presses on pause/rotation and restarts the touch guard without fabricating allReleased. */
export function cancelReceiptTouch(receipt: ReceiptState): void {
  receipt.pressed = false;
  receipt.pressedFinger = -1;
  receipt.releasedTicks = 0;
  if (receipt.allReleased) receipt.heldPointers.clear();
}

const inside = (x: number, y: number, rect: Rect): boolean =>
  x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height;

/** Handles keyboard and pointer events on the stable receipt. Returns true when Finish is activated. */
export function inputReceipt(receipt: ReceiptState, event: InputEvent, button: Rect): boolean {
  if (receipt.finished || event.type === 'swipe') return false;
  if (event.type === 'action') {
    if (event.phase === 'down') {
      receipt.heldKeys++;
      if (!receipt.allReleased) return false;
      receipt.focused = true;
      if (event.action === 'primary') {
        receipt.finished = true;
        return true;
      }
      return false;
    }
    receipt.heldKeys = Math.max(0, receipt.heldKeys - 1);
    markAllReleasedIfClear(receipt);
    return false;
  }
  const finger = event.finger ?? 0;
  if (event.phase === 'down') {
    receipt.focused = false;
    receipt.heldPointers.add(finger);
    // Cancel active press on a second simultaneous pointer.
    if (receipt.pressed && receipt.pressedFinger !== finger) {
      receipt.pressed = false;
      receipt.pressedFinger = -1;
      return false;
    }
    if (!isReceiptTouchArmed(receipt)) {
      receipt.releasedTicks = 0;
      return false;
    }
    if (inside(event.x, event.y, button)) {
      receipt.pressed = true;
      receipt.pressedFinger = finger;
    }
    return false;
  }
  if (event.phase === 'move') {
    if (receipt.pressed && receipt.pressedFinger === finger && !inside(event.x, event.y, button)) {
      receipt.pressed = false;
      receipt.pressedFinger = -1;
    }
    return false;
  }
  receipt.heldPointers.delete(finger);
  if (event.phase === 'cancel') {
    if (receipt.pressedFinger === finger) {
      receipt.pressed = false;
      receipt.pressedFinger = -1;
    }
    markAllReleasedIfClear(receipt);
    return false;
  }
  const wasPressed = receipt.pressed && receipt.pressedFinger === finger;
  if (wasPressed) {
    receipt.pressed = false;
    receipt.pressedFinger = -1;
  }
  markAllReleasedIfClear(receipt);
  if (wasPressed && inside(event.x, event.y, button)) {
    receipt.finished = true;
    return true;
  }
  return false;
}
