import type { Action, InputEvent, ViewEvent, ViewKey } from './contract';
import { inputKind } from './words';

/** Physical keys, so that Z, Q, S, D works on an AZERTY keyboard. */
const KEYS: Readonly<Record<string, Action>> = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Enter: 'primary', NumpadEnter: 'primary', Space: 'primary',
  Backspace: 'secondary', KeyX: 'secondary',
};

/** Only for a game whose view changes. With Shift, the four directions turn it, except when two fingers play: Shift is then nothing. */
export const VIEW_KEYS: Readonly<Record<string, ViewKey>> = { Home: 'base', KeyV: 'switch' };

/** Follows what the player uses, on every page. A key counts when it can play or go through the page: the keyboard that a phone shows has none of them. */
export function followInput(target: Pick<Window, 'addEventListener'> = window) {
  target.addEventListener('pointerdown', ({ pointerType }) => {
    inputKind.value = pointerType === 'mouse' ? 'mouse' : 'touch';
  }, { capture: true });
  target.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target instanceof Element && event.target.matches('input:not([type="radio"], [type="checkbox"]), textarea')) return;
    if (event.code === 'Tab' || KEYS[event.code]) inputKind.value = 'keys';
  }, { capture: true });
}

type Direction = Extract<InputEvent, { type: 'swipe' }>['direction'];

const SWIPE_DISTANCE = 30; // CSS px
const SWIPE_SECONDS = 0.6;

/** Direction of a quick, mostly straight gesture given in CSS px, or null. */
export function detectSwipe(dx: number, dy: number, seconds: number): Direction | null {
  const long = Math.max(Math.abs(dx), Math.abs(dy));
  const short = Math.min(Math.abs(dx), Math.abs(dy));
  if (long < SWIPE_DISTANCE || seconds > SWIPE_SECONDS || long < short * 1.5) return null;
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'right' : 'left';
  return dy > 0 ? 'down' : 'up';
}

/** A floating steering anchor follows only once the thumb passes full lock. */
export function followThumb(anchor: number, x: number, travel: number): number {
  return Math.max(x - travel, Math.min(x + travel, anchor));
}

export function thumbTravel(pixels: number, shortSide: number): number {
  return Math.min(84, Math.max(48, shortSide * 0.15)) / pixels;
}

/** Smooth a small tremor, then leave a soft centre for fine steering. */
export const THUMB_SOFT = { dead: 0.08, follow: 0.45 };

export function thumbPull(aim: number): number {
  const deep = Math.max(0, Math.abs(aim) - THUMB_SOFT.dead) / (1 - THUMB_SOFT.dead);
  return Math.sign(aim) * deep * (0.6 + 0.4 * deep);
}

/** A finger or a mouse that plays. */
interface Pointer {
  readonly id: number;
  readonly finger: 0 | 1;
  readonly touch: boolean;
  /** Where and when it was put down, in CSS px and milliseconds. */
  readonly x: number;
  readonly y: number;
  readonly time: number;
  /** Its latest position in CSS px. */
  nowX: number;
  nowY: number;
  /** The same in logical units. */
  at: { x: number; y: number };
}

/** One of the two fingers that turn a view. In CSS px. */
interface Finger { readonly id: number; x: number; y: number }

export interface InputInit {
  canvas: HTMLCanvasElement;
  /** Element that covers the view of the game, when the canvas is larger. */
  box?: Element;
  view: { width: number; height: number };
  /** How many fingers play at the same time. With 2, the events of a pointer say which one it is. Default: 1. */
  fingers?: 1 | 2;
  /** Input is ignored while this returns false. */
  isActive(): boolean;
  send(event: InputEvent): void;
  /** For a game whose view can be turned now: two fingers, Shift with a direction, Home and V. */
  view3d?: { isActive(): boolean; send(event: ViewEvent): void };
}

export interface InputSource {
  /** Ends held keys and the current pointers, so that nothing stays pressed over a pause. */
  release(): void;
  dispose(): void;
}

export function attachInput({ canvas, box: board = canvas, view, fingers = 1, isActive, send, view3d }: InputInit): InputSource {
  const hasView = () => view3d?.isActive() ?? false;
  /** What to do when each key is released. */
  const held = new Map<string, () => void>();
  /** Those that are down, `fingers` at most. */
  const pointers: Pointer[] = [];
  /** Two fingers that lead the view together. No finger plays until one of them is lifted. Never in a game of two fingers. */
  let pair: [Finger, Finger] | null = null;
  const listeners = new AbortController();
  const { signal } = listeners;

  const logical = (clientX: number, clientY: number) => {
    const box = board.getBoundingClientRect();
    return { x: ((clientX - box.left) / box.width) * view.width, y: ((clientY - box.top) / box.height) * view.height };
  };
  const sendPair = ([a, b]: [Finger, Finger], phase: 'down' | 'move' | 'up' | 'cancel') =>
    view3d?.send({ phase, ...logical((a.x + b.x) / 2, (a.y + b.y) / 2) });
  const endPair = (phase: 'up' | 'cancel') => {
    if (!pair) return;
    const both = pair;
    pair = null;
    sendPair(both, phase);
  };
  const pointerOf = (event: PointerEvent) => pointers.find(({ id }) => id === event.pointerId);
  const sendPointer = (phase: 'down' | 'move' | 'up' | 'cancel', at: { x: number; y: number }, finger: 0 | 1) =>
    send(fingers === 2 ? { type: 'pointer', phase, ...at, finger } : { type: 'pointer', phase, ...at });
  const follow = (pointer: Pointer, event: PointerEvent, phase: 'down' | 'move' | 'up' | 'cancel') => {
    pointer.nowX = event.clientX;
    pointer.nowY = event.clientY;
    pointer.at = logical(event.clientX, event.clientY);
    sendPointer(phase, pointer.at, pointer.finger);
  };
  const forget = (pointer: Pointer) => void pointers.splice(pointers.indexOf(pointer), 1);

  const endPointer = (pointer: Pointer) => {
    forget(pointer);
    sendPointer('cancel', pointer.at, pointer.finger);
  };

  const capture = (event: PointerEvent) => {
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // The pointer is no longer active. The gesture still counts, without the capture.
    }
  };

  const release = () => {
    for (const end of held.values()) end();
    held.clear();
    for (const pointer of [...pointers]) endPointer(pointer);
    endPair('cancel');
  };

  window.addEventListener('keydown', (event) => {
    const action = KEYS[event.code];
    const direction = action !== 'primary' && action !== 'secondary' ? action : undefined;
    const key = hasView() ? (event.shiftKey && fingers === 1 ? direction : VIEW_KEYS[event.code]) : undefined;
    if (!(key ?? action) || !isActive() || event.ctrlKey || event.metaKey || event.altKey) return;
    // A panel moves its own focus.
    if (event.target instanceof Element && event.target.closest('[data-own-keys]')) return;
    // A focused control of the page keeps its own keys.
    const control = event.target instanceof Element && event.target.closest('button, a, input, select, textarea');
    if (control && (action === 'primary' || !control.matches('button, a'))) return;
    event.preventDefault();
    if (event.repeat || held.has(event.code)) return;
    const press = (phase: 'down' | 'up') => (key ? view3d?.send({ key, phase }) : send({ type: 'action', action, phase }));
    held.set(event.code, () => press('up'));
    press('down');
  }, { signal });

  window.addEventListener('keyup', (event) => {
    const end = held.get(event.code);
    if (!end) return;
    held.delete(event.code);
    end();
  }, { signal });

  window.addEventListener('blur', release, { signal });

  canvas.addEventListener('pointerdown', (event) => {
    // The same pointer pressed again: its release was lost.
    const known = pointerOf(event);
    if (known) endPointer(known);
    if (pair?.some(({ id }) => id === event.pointerId)) endPair('cancel');
    // The first finger of a touch: no other finger is down any more, whatever was heard of them.
    if (event.isPrimary && event.pointerType === 'touch') {
      for (const pointer of pointers.filter(({ touch }) => touch)) endPointer(pointer);
      endPair('cancel');
    }
    if (!isActive() || pair) return;
    if (pointers.length === fingers) {
      if (fingers === 2 || !hasView() || event.pointerType === 'mouse') return;
      const [first] = pointers;
      endPointer(first); // a piece in hand goes home
      capture(event);
      pair = [{ id: first.id, x: first.nowX, y: first.nowY }, { id: event.pointerId, x: event.clientX, y: event.clientY }];
      sendPair(pair, 'down');
      return;
    }
    if (event.button === 2) {
      send({ type: 'action', action: 'secondary', phase: 'down' });
      send({ type: 'action', action: 'secondary', phase: 'up' });
      return;
    }
    if (event.button !== 0) return;
    capture(event);
    const finger = pointers.some((other) => other.finger === 0) ? 1 : 0;
    const { clientX: x, clientY: y } = event;
    const pointer: Pointer = { id: event.pointerId, finger, touch: event.pointerType === 'touch', x, y, time: event.timeStamp, nowX: x, nowY: y, at: { x: 0, y: 0 } };
    pointers.push(pointer);
    follow(pointer, event, 'down');
  }, { signal });

  canvas.addEventListener('pointermove', (event) => {
    if (!isActive()) return;
    if (pair) {
      const finger = pair.find(({ id }) => id === event.pointerId);
      if (!finger) return;
      finger.x = event.clientX;
      finger.y = event.clientY;
      sendPair(pair, 'move');
      return;
    }
    const pointer = pointerOf(event);
    if (pointer) follow(pointer, event, 'move');
    else if (pointers.length === 0 && event.pointerType === 'mouse') sendPointer('move', logical(event.clientX, event.clientY), 0);
  }, { signal });

  canvas.addEventListener('pointerup', (event) => {
    if (pair?.some(({ id }) => id === event.pointerId)) endPair('up');
    const pointer = pointerOf(event);
    if (!pointer) return;
    forget(pointer);
    follow(pointer, event, 'up');
    const direction = detectSwipe(event.clientX - pointer.x, event.clientY - pointer.y, (event.timeStamp - pointer.time) / 1000);
    if (direction) send({ type: 'swipe', direction });
  }, { signal });

  const lose = (event: PointerEvent) => {
    if (pair?.some(({ id }) => id === event.pointerId)) endPair('cancel');
    const pointer = pointerOf(event);
    if (!pointer) return;
    forget(pointer);
    follow(pointer, event, 'cancel');
  };
  canvas.addEventListener('pointercancel', lose, { signal });
  // A captured pointer only leaves once it is up, already forgotten. One that could not be captured may be released elsewhere,
  // where nobody hears it: it ends here, or its place would stay taken.
  canvas.addEventListener('pointerleave', lose, { signal });

  canvas.addEventListener('contextmenu', (event) => event.preventDefault(), { signal });

  // With `touch-action: none` alone, Chromium still starts a fling when a finger leaves in movement. It moves nothing, but the
  // next tap only stops it, and the button under that tap gets no click. A consumed move starts no fling. Whatever the phase:
  // a round can end under the finger. Only moves: a consumed `touchstart` would also cost the canvas its focus.
  canvas.addEventListener('touchmove', (event) => {
    if (event.cancelable) event.preventDefault();
  }, { signal, passive: false });

  return {
    release,
    dispose() {
      release();
      listeners.abort();
    },
  };
}
