import type { Action, InputEvent } from './contract';

/** Physical keys, so that Z, Q, S, D works on an AZERTY keyboard. */
const KEYS: Readonly<Record<string, Action>> = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Enter: 'primary', NumpadEnter: 'primary', Space: 'primary',
  Backspace: 'secondary', KeyX: 'secondary',
};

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

/** A finger or a mouse that plays. */
interface Pointer {
  readonly id: number;
  readonly finger: 0 | 1;
  /** Where and when it was put down, in CSS px and milliseconds. */
  readonly x: number;
  readonly y: number;
  readonly time: number;
  /** Its latest position in logical units. */
  at: { x: number; y: number };
}

export interface InputInit {
  canvas: HTMLCanvasElement;
  view: { width: number; height: number };
  /** How many fingers play at the same time. With 2, the events of a pointer say which one it is. Default: 1. */
  fingers?: 1 | 2;
  /** Input is ignored while this returns false. */
  isActive(): boolean;
  send(event: InputEvent): void;
}

export interface InputSource {
  /** Ends held keys and the current pointers, so that nothing stays pressed over a pause. */
  release(): void;
  dispose(): void;
}

export function attachInput({ canvas, view, fingers = 1, isActive, send }: InputInit): InputSource {
  const held = new Map<string, Action>();
  /** Those that are down, `fingers` at most. */
  const pointers: Pointer[] = [];
  const listeners = new AbortController();
  const { signal } = listeners;

  const logical = (clientX: number, clientY: number) => {
    const box = canvas.getBoundingClientRect();
    return { x: ((clientX - box.left) / box.width) * view.width, y: ((clientY - box.top) / box.height) * view.height };
  };
  const pointerOf = (event: PointerEvent) => pointers.find(({ id }) => id === event.pointerId);
  const sendPointer = (phase: 'down' | 'move' | 'up' | 'cancel', at: { x: number; y: number }, finger: 0 | 1) =>
    send(fingers === 2 ? { type: 'pointer', phase, ...at, finger } : { type: 'pointer', phase, ...at });
  const follow = (pointer: Pointer, event: PointerEvent, phase: 'down' | 'move' | 'up' | 'cancel') => {
    pointer.at = logical(event.clientX, event.clientY);
    sendPointer(phase, pointer.at, pointer.finger);
  };
  const forget = (pointer: Pointer) => void pointers.splice(pointers.indexOf(pointer), 1);

  const endPointer = (pointer: Pointer) => {
    forget(pointer);
    sendPointer('cancel', pointer.at, pointer.finger);
  };

  const release = () => {
    for (const action of held.values()) send({ type: 'action', action, phase: 'up' });
    held.clear();
    for (const pointer of [...pointers]) endPointer(pointer);
  };

  window.addEventListener('keydown', (event) => {
    const action = KEYS[event.code];
    if (!action || !isActive() || event.ctrlKey || event.metaKey || event.altKey) return;
    // A focused control of the page keeps its own keys.
    const control = event.target instanceof Element && event.target.closest('button, a, input, select, textarea');
    if (control && (action === 'primary' || !control.matches('button, a'))) return;
    event.preventDefault();
    if (event.repeat || held.has(event.code)) return;
    held.set(event.code, action);
    send({ type: 'action', action, phase: 'down' });
  }, { signal });

  window.addEventListener('keyup', (event) => {
    const action = held.get(event.code);
    if (!action) return;
    held.delete(event.code);
    send({ type: 'action', action, phase: 'up' });
  }, { signal });

  window.addEventListener('blur', release, { signal });

  canvas.addEventListener('pointerdown', (event) => {
    // The same pointer pressed again: its release was lost.
    const known = pointerOf(event);
    if (known) endPointer(known);
    if (!isActive() || pointers.length === fingers) return;
    if (event.button === 2) {
      send({ type: 'action', action: 'secondary', phase: 'down' });
      send({ type: 'action', action: 'secondary', phase: 'up' });
      return;
    }
    if (event.button !== 0) return;
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // The pointer is no longer active. The gesture still counts, without the capture.
    }
    const finger = pointers.some((other) => other.finger === 0) ? 1 : 0;
    const start = { x: event.clientX, y: event.clientY, time: event.timeStamp };
    const pointer: Pointer = { id: event.pointerId, finger, ...start, at: { x: 0, y: 0 } };
    pointers.push(pointer);
    follow(pointer, event, 'down');
  }, { signal });

  canvas.addEventListener('pointermove', (event) => {
    if (!isActive()) return;
    const pointer = pointerOf(event);
    if (pointer) follow(pointer, event, 'move');
    else if (pointers.length === 0 && event.pointerType === 'mouse') sendPointer('move', logical(event.clientX, event.clientY), 0);
  }, { signal });

  canvas.addEventListener('pointerup', (event) => {
    const pointer = pointerOf(event);
    if (!pointer) return;
    forget(pointer);
    follow(pointer, event, 'up');
    const direction = detectSwipe(event.clientX - pointer.x, event.clientY - pointer.y, (event.timeStamp - pointer.time) / 1000);
    if (direction) send({ type: 'swipe', direction });
  }, { signal });

  canvas.addEventListener('pointercancel', (event) => {
    const pointer = pointerOf(event);
    if (!pointer) return;
    forget(pointer);
    follow(pointer, event, 'cancel');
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
