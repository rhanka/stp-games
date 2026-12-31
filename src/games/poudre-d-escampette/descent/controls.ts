import { clamp } from '../maths';

const LEFT = ['ArrowLeft', 'KeyA'];
const RIGHT = ['ArrowRight', 'KeyD'];
const CROUCH = ['ArrowDown', 'Space', 'KeyS'];
const KEYS = [...LEFT, ...RIGHT, ...CROUCH];

function axis(v: number, dead: number) {
  const magnitude = clamp((Math.abs(v) - dead) / (1 - dead), 0, 1);
  return Math.sign(v) * (0.56 * magnitude + 0.44 * magnitude ** 3);
}

export function createControls(canvas: HTMLCanvasElement, active: () => boolean) {
  const keys = new Set<string>();
  let pointer: { id: number; x: number; y: number; dx: number; dy: number } | undefined;
  let device: 'touch' | 'keys' | 'pad' = matchMedia('(pointer: coarse)').matches ? 'touch' : 'keys';
  let cancelled = false;
  let pressed = false;
  const any = (codes: string[]) => codes.some((code) => keys.has(code));

  canvas.addEventListener('pointerdown', (e) => {
    if (!active() || pointer || e.button !== 0) return;
    device = 'touch';
    keys.clear();
    pointer = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!pointer || e.pointerId !== pointer.id) return;
    pointer.dx = e.clientX - pointer.x;
    pointer.dy = e.clientY - pointer.y;
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    canvas.addEventListener(type, (e) => {
      if (e.pointerId !== pointer?.id) return;
      pointer = undefined;
      cancelled = type !== 'pointerup';
    });
  }
  return {
    key(e: KeyboardEvent, down: boolean) {
      if (!KEYS.includes(e.code) || !active()) return;
      e.preventDefault();
      device = 'keys';
      if (pointer) {
        pointer = undefined;
        cancelled = true;
      }
      if (down) keys.add(e.code);
      else keys.delete(e.code);
    },
    read(pad: Gamepad | null, primaryReady: boolean) {
      const keyboard = Number(any(RIGHT)) - Number(any(LEFT));
      const gamepad = axis(pad?.axes[0] ?? 0, 0.17);
      const padCrouch = !!(primaryReady && pad?.buttons[0]?.pressed || pad?.buttons[7]?.pressed);
      if (!pointer && !keys.size && (gamepad || padCrouch)) device = 'pad';
      const steer = pointer ? axis(pointer.dx / 69, 6 / 69) : keys.size ? keyboard : gamepad;
      const crouch = pointer ? pointer.dy > 20 || Math.abs(pointer.dx) < 12 : keys.size ? any(CROUCH) : padCrouch;
      const pop = pressed && !crouch && !cancelled && !pointer;
      pressed = crouch;
      cancelled = false;
      return { steer, crouch, pop };
    },
    reset() {
      if (pointer && canvas.hasPointerCapture(pointer.id)) canvas.releasePointerCapture(pointer.id);
      pointer = undefined;
      keys.clear();
      pressed = cancelled = false;
    },
    get device() { return device; },
  };
}
