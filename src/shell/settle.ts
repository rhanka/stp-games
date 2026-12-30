import { useLayoutEffect, useRef } from 'preact/hooks';

/** Milliseconds during which a new screen guards against taps meant for the last one. */
export const SETTLE_MS = 400;

interface Press {
  began: number;
  ended: number | null;
  startControl?: Element | null;
  /** Where the finger left, in CSS px. */
  x: number;
  y: number;
}

let shownAt = -Infinity;
/** The same, of the latest page: what a page keeps at its place from one screen to the next one has been there since then. */
let pageAt = -Infinity;
/** The next frame shows another page, not only another screen of the same one. */
let isPage = false;
/** The frame that will show the latest screen, until it comes. */
let frame: number | null = null;
/** The first ready start screen accepts a fresh press on its own Play button or choices. */
let earlyStart: { at: number } | null = null;
/** The presses in progress and the latest ones, by `pointerId`: several fingers can be on the page. */
const presses = new Map<number, Press>();

function mark() {
  shownAt = performance.now();
  if (isPage) pageAt = shownAt;
}

/**
 * Call it when a screen takes the place of another one: a player who taps fast still aims at what was there before. A click whose
 * press began before now, or in the next `SETTLE_MS`, does nothing. The keyboard and the screen readers are never held back.
 * Returns what to call when the screen leaves: a frame that comes later must not guard the next one.
 * `samePage`: the page was there already, such as the one of a game that has just loaded. What has the class `stays` answers through that change: it was
 * under the finger before, and does the same thing.
 * `firstStart`: a fresh press on a Play button or choice can act from the frame that shows that start form.
 */
export function settle(samePage = false, firstStart = false): () => void {
  if (frame !== null) cancelAnimationFrame(frame);
  isPage ||= !samePage;
  mark();
  const start = earlyStart = firstStart ? { at: Infinity } : null;
  // The player sees the screen with the next frame, which can be late on a slow device.
  const own = requestAnimationFrame(() => {
    frame = null;
    mark();
    if (start) start.at = shownAt; // a press begun before this frame was meant for the former screen
    isPage = false;
  });
  frame = own;
  return () => {
    if (earlyStart === start) earlyStart = null;
    if (frame !== own) return; // already shown, or another screen has its own
    cancelAnimationFrame(own);
    frame = null; // `isPage` stays: the next screen can be the first one that this page shows
  };
}

/** `settle` each time another screen is shown. Null for a screen that needs no guard. */
export function useSettle(screen: string | null, samePage = false, firstStart = false) {
  useLayoutEffect(() => (screen === null ? undefined : settle(samePage, firstStart)), [screen]);
}

/** `settle` for a component that opens and closes something over the screen. */
export function useSettler(): () => void {
  const leave = useRef(() => {});
  useLayoutEffect(() => () => leave.current(), []);
  return () => {
    leave.current = settle();
  };
}

/** The press that made this click. */
function pressOf(click: PointerEvent): Press | undefined {
  const own = presses.get(click.pointerId);
  if (own) return own;
  // Some browsers do not say which pointer clicked: it is the one that has just left the same place.
  const distance = ({ x, y }: Press) => Math.hypot(x - click.clientX, y - click.clientY);
  return [...presses.values()]
    .filter(({ ended }) => ended !== null && click.timeStamp - ended <= SETTLE_MS)
    .sort((a, b) => distance(a) - distance(b) || b.ended! - a.ended!)[0];
}

function closest(target: EventTarget | null, selector: string): Element | null | undefined {
  return (target as Partial<Element> | null)?.closest?.(selector);
}

const startControl = (target: EventTarget | null) => closest(target, '.g-play, .g-choice, .g-pick');

/** The times are those of the events, not of their handling: a busy page can handle a press long after the finger. */
function watch(target: Window) {
  target.addEventListener('pointerdown', (event) => {
    // The clicks of these presses have come, or never will.
    for (const [id, { ended }] of presses) if (ended !== null && event.timeStamp - ended > SETTLE_MS) presses.delete(id);
    presses.set(event.pointerId, {
      began: event.timeStamp, ended: null, x: event.clientX, y: event.clientY,
      startControl: earlyStart && event.timeStamp >= earlyStart.at ? startControl(event.target) : undefined,
    });
  }, { capture: true });
  target.addEventListener('pointerup', (event) => {
    const press = presses.get(event.pointerId);
    if (press) Object.assign(press, { ended: event.timeStamp, x: event.clientX, y: event.clientY });
  }, { capture: true });
  target.addEventListener('pointercancel', (event) => {
    presses.delete(event.pointerId); // no click will come
  }, { capture: true });
  target.addEventListener('click', (event) => {
    // A key and most screen readers click without a press: `detail` counts the presses.
    if (event.detail === 0) return;
    const press = pressOf(event as PointerEvent);
    const since = closest(event.target, '.stays') ? pageAt : shownAt;
    if (!press || press.began >= since + SETTLE_MS) return;
    // An old press is not the one of this click, which then comes from a tool that makes clicks alone.
    if (press.ended !== null && event.timeStamp - press.ended > SETTLE_MS) return;
    if (earlyStart && press.began >= earlyStart.at && press.startControl && press.startControl === startControl(event.target)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, { capture: true });
  target.addEventListener('pageshow', (event) => {
    if (!event.persisted) return;
    // Back from the cache of the browser: the player already knows this screen, and the fingers of that time are gone.
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    earlyStart = null;
    shownAt = pageAt = -Infinity;
    isPage = false;
    presses.clear();
  });
}

// From the start, so that a press on the canvas is known when the end screen comes. The browser checks read SETTLE_MS in Node.
if (typeof window !== 'undefined') watch(window);
