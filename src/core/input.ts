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

export interface InputInit {
  canvas: HTMLCanvasElement;
  /** Element that covers the view of the game, when the canvas is larger. */
  box?: Element;
  view: { width: number; height: number };
  /** Input is ignored while this returns false. */
  isActive(): boolean;
  send(event: InputEvent): void;
}

export interface InputSource {
  /** Ends held keys and the current pointer, so that nothing stays pressed over a pause. */
  release(): void;
  dispose(): void;
}

export function attachInput({ canvas, box: board = canvas, view, isActive, send }: InputInit): InputSource {
  const held = new Map<string, Action>();
  let pointer: { id: number; x: number; y: number; time: number } | null = null;
  let last = { x: 0, y: 0 }; // latest position of the pointer, in logical units
  const listeners = new AbortController();
  const { signal } = listeners;

  const position = (event: PointerEvent) => {
    const box = board.getBoundingClientRect();
    last = {
      x: ((event.clientX - box.left) / box.width) * view.width,
      y: ((event.clientY - box.top) / box.height) * view.height,
    };
    return last;
  };

  const endPointer = () => {
    if (!pointer) return;
    pointer = null;
    send({ type: 'pointer', phase: 'cancel', ...last });
  };

  const release = () => {
    for (const action of held.values()) send({ type: 'action', action, phase: 'up' });
    held.clear();
    endPointer();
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
    if (pointer?.id === event.pointerId) endPointer();
    if (!isActive() || pointer) return;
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
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp };
    send({ type: 'pointer', phase: 'down', ...position(event) });
  }, { signal });

  canvas.addEventListener('pointermove', (event) => {
    if (!isActive()) return;
    if (pointer ? pointer.id === event.pointerId : event.pointerType === 'mouse') {
      send({ type: 'pointer', phase: 'move', ...position(event) });
    }
  }, { signal });

  canvas.addEventListener('pointerup', (event) => {
    if (pointer?.id !== event.pointerId) return;
    const start = pointer;
    pointer = null;
    send({ type: 'pointer', phase: 'up', ...position(event) });
    const direction = detectSwipe(event.clientX - start.x, event.clientY - start.y, (event.timeStamp - start.time) / 1000);
    if (direction) send({ type: 'swipe', direction });
  }, { signal });

  canvas.addEventListener('pointercancel', (event) => {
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
