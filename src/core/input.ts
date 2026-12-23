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

/** Without Shift. With it, the four directions turn the view. */
/** Only for a game whose view turns. */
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

/** In CSS px. */
interface Finger { readonly id: number; x: number; y: number }

export interface InputInit {
  canvas: HTMLCanvasElement;
  /** Element that covers the view of the game, when the canvas is larger. */
  box?: Element;
  view: { width: number; height: number };
  /** Input is ignored while this returns false. */
  isActive(): boolean;
  send(event: InputEvent): void;
  /** For a game whose view can be turned now: two fingers, Shift with a direction, Home and V. */
  view3d?: { isActive(): boolean; send(event: ViewEvent): void };
}

export interface InputSource {
  /** Ends held keys and the current pointer, so that nothing stays pressed over a pause. */
  release(): void;
  dispose(): void;
}

export function attachInput({ canvas, box: board = canvas, view, isActive, send, view3d }: InputInit): InputSource {
  const hasView = () => view3d?.isActive() ?? false;
  /** What to do when each key is released. */
  const held = new Map<string, () => void>();
  let pointer: { id: number; x: number; y: number; nowX: number; nowY: number; time: number } | null = null;
  let last = { x: 0, y: 0 }; // latest position of the pointer, in logical units
  /** Two fingers that lead the view together. No finger plays until one of them is lifted. */
  let pair: [Finger, Finger] | null = null;
  const listeners = new AbortController();
  const { signal } = listeners;

  const logical = (clientX: number, clientY: number) => {
    const box = board.getBoundingClientRect();
    return { x: ((clientX - box.left) / box.width) * view.width, y: ((clientY - box.top) / box.height) * view.height };
  };
  const position = (event: PointerEvent) => {
    if (pointer) Object.assign(pointer, { nowX: event.clientX, nowY: event.clientY });
    return (last = logical(event.clientX, event.clientY));
  };
  const sendPair = ([a, b]: [Finger, Finger], phase: 'down' | 'move' | 'up' | 'cancel') =>
    view3d?.send({ phase, ...logical((a.x + b.x) / 2, (a.y + b.y) / 2) });
  const endPair = (phase: 'up' | 'cancel') => {
    if (!pair) return;
    const fingers = pair;
    pair = null;
    sendPair(fingers, phase);
  };

  const endPointer = () => {
    if (!pointer) return;
    pointer = null;
    send({ type: 'pointer', phase: 'cancel', ...last });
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
    endPointer();
    endPair('cancel');
  };

  window.addEventListener('keydown', (event) => {
    const action = KEYS[event.code];
    const direction = action !== 'primary' && action !== 'secondary' ? action : undefined;
    const key = hasView() ? (event.shiftKey ? direction : VIEW_KEYS[event.code]) : undefined;
    if (!(key ?? action) || !isActive() || event.ctrlKey || event.metaKey || event.altKey) return;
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
    if (pointer?.id === event.pointerId) endPointer();
    if (pair?.some(({ id }) => id === event.pointerId)) endPair('cancel');
    if (!isActive() || pair) return;
    if (pointer) {
      if (!hasView() || event.pointerType === 'mouse') return;
      const first = { id: pointer.id, x: pointer.nowX, y: pointer.nowY };
      endPointer(); // a piece in hand goes home
      capture(event);
      pair = [first, { id: event.pointerId, x: event.clientX, y: event.clientY }];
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
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, nowX: event.clientX, nowY: event.clientY, time: event.timeStamp };
    send({ type: 'pointer', phase: 'down', ...position(event) });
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
    if (pointer ? pointer.id === event.pointerId : event.pointerType === 'mouse') {
      send({ type: 'pointer', phase: 'move', ...position(event) });
    }
  }, { signal });

  canvas.addEventListener('pointerup', (event) => {
    if (pair?.some(({ id }) => id === event.pointerId)) endPair('up');
    if (pointer?.id !== event.pointerId) return;
    const start = pointer;
    pointer = null;
    send({ type: 'pointer', phase: 'up', ...position(event) });
    const direction = detectSwipe(event.clientX - start.x, event.clientY - start.y, (event.timeStamp - start.time) / 1000);
    if (direction) send({ type: 'swipe', direction });
  }, { signal });

  canvas.addEventListener('pointercancel', (event) => {
    if (pair?.some(({ id }) => id === event.pointerId)) endPair('cancel');
    if (pointer?.id !== event.pointerId) return;
    pointer = null;
    send({ type: 'pointer', phase: 'cancel', ...position(event) });
  }, { signal });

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
