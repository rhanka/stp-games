import { useLayoutEffect } from 'preact/hooks';

/** Milliseconds during which a screen that has just appeared answers no press. */
export const SETTLE_MS = 400;

let shownAt = -Infinity;
/** The latest press on the page. Its click, if there is one, comes right after its end. */
let press: { id: number; began: number; ended: number | null } | null = null;

/**
 * Call it when a screen takes the place of another one: a player who taps fast still aims at what was there before. A click whose
 * press began before now, or in the next `SETTLE_MS`, does nothing. The keyboard and the screen readers are never held back.
 */
export function settle() {
  shownAt = performance.now();
  // The player sees the screen with the next frame, which can be late on a slow device.
  requestAnimationFrame(() => {
    shownAt = performance.now();
  });
}

/** `settle` each time another screen is shown. Null for a screen that needs no guard. */
export function useSettle(screen: string | null) {
  useLayoutEffect(() => {
    if (screen !== null) settle();
  }, [screen]);
}

/** The times are those of the events, not of their handling: a busy page can handle a press long after the finger. */
function watch(target: Window) {
  target.addEventListener('pointerdown', (event) => {
    press = { id: event.pointerId, began: event.timeStamp, ended: null };
  }, { capture: true });
  target.addEventListener('pointerup', (event) => {
    if (press?.id === event.pointerId) press.ended = event.timeStamp;
  }, { capture: true });
  target.addEventListener('pointercancel', (event) => {
    if (press?.id === event.pointerId) press = null; // no click will come
  }, { capture: true });
  target.addEventListener('click', (event) => {
    // A key and most screen readers click without a press: `detail` counts the presses.
    if (event.detail === 0 || !press || press.began >= shownAt + SETTLE_MS) return;
    // An old press is not the one of this click, which then comes from a tool that makes clicks alone.
    if (press.ended !== null && event.timeStamp - press.ended > SETTLE_MS) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, { capture: true });
}

// From the start, so that a press on the canvas is known when the end screen comes. The browser checks read SETTLE_MS in Node.
if (typeof window !== 'undefined') watch(window);
