/** From two thumbs or from the keys to what the diver does. The left thumb is put down anywhere on its half: the pad is born there. The right half jumps; a second button is there only beside something to use. */
import type { InputEvent } from '../../core/contract';
import type { Input } from '../../platform';

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
/** Shares of a full pull: nothing yet, then a careful step, then a run. Up and down: climb, crouch, let go. */
export const PULL = { dead: 0.18, run: 0.62, up: 0.6, down: 0.6 } as const;
/** Steps that a touch shorter than a step still counts for. */
const SHORT = 5;

export interface Thumbs {
  readonly pad: { readonly x: number; readonly y: number; readonly pullX: number; readonly pullY: number } | null;
  /** Logical units of a full pull. */
  readonly travel: number;
  /** Where the second button is: its middle and its radius. */
  readonly button: { readonly x: number; readonly y: number; readonly radius: number };
  /** A finger is on the gauge: she asks to see the whole room. */
  readonly looks: boolean;
  /** `pixels`: CSS pixels of a logical unit. `uses`: whether the second button is there. `gauge`: where a finger shows the whole room, from the left edge. */
  fit(pixels: number, width: number, height: number, uses: boolean, gauge?: { readonly right: number; readonly top: number; readonly bottom: number } | null): void;
  input(event: InputEvent): void;
  /** Once in each step. `use` is true only in the step where it was asked. */
  step(): Input & { readonly use: boolean };
}

export function createThumbs(): Thumbs {
  const held = { left: 0, right: 0, up: 0, down: 0, primary: 0, secondary: 0 };
  const pad = { x: 0, y: 0, pullX: 0, pullY: 0 };
  const button = { x: 0, y: 0, radius: 32 };
  let [travel, half, latest, thumb, jumper, tapped] = [44, 180, 0, -1, -1, 0];
  let [uses, use] = [false, false];
  let gauge: { readonly right: number; readonly top: number; readonly bottom: number } | null = null;
  let looker = -1;
  return {
    get pad() { return thumb < 0 ? null : pad; },
    get travel() { return travel; },
    button,
    get looks() { return looker >= 0; },
    fit(pixels, width, height, there, at = null) {
      gauge = at;
      [travel, half, uses] = [clamp(Math.min(width, height) * pixels * 0.13, 42, 60) / pixels, width / 2, there];
      button.radius = 30 / pixels;
      Object.assign(button, { x: width - 58 / pixels, y: height - 150 / pixels });
    },
    input(event) {
      if (event.type === 'action') {
        const down = event.phase === 'down';
        held[event.action] = Math.max(0, held[event.action] + (down ? 1 : -1));
        if (down && event.action === 'left') latest = -1;
        if (down && event.action === 'right') latest = 1;
        if (down && event.action === 'primary') tapped = SHORT;
        if (down && event.action === 'secondary') use = true;
        return;
      }
      if (event.type !== 'pointer') return;
      const { phase, x, y, finger = 0 } = event;
      if (finger === looker && phase !== 'move') looker = -1;
      if (phase === 'down') {
        if (gauge && x < gauge.right && y > gauge.top && y < gauge.bottom) { looker = finger; return; }
        if (uses && Math.hypot(x - button.x, y - button.y) < button.radius * 1.3) { use = true; return; }
        if (x >= half || thumb >= 0) { if (jumper < 0) { jumper = finger; tapped = SHORT; } return; }
        thumb = finger;
        Object.assign(pad, { x, y, pullX: 0, pullY: 0 });
        return;
      }
      if (finger === jumper && phase !== 'move') jumper = -1;
      if (finger !== thumb) return;
      if (phase !== 'move') { thumb = -1; return; }
      // The pad follows a thumb that goes further: to turn back is always as short.
      pad.x = clamp(pad.x, x - travel, x + travel);
      pad.y = clamp(pad.y, y - travel, y + travel);
      [pad.pullX, pad.pullY] = [clamp((x - pad.x) / travel, -1, 1), clamp((y - pad.y) / travel, -1, 1)];
    },
    step() {
      if (tapped > 0) tapped--;
      let x = held.left && held.right ? latest : held.left ? -1 : held.right ? 1 : 0;
      let [up, down] = [held.up > 0, held.down > 0];
      if (thumb >= 0) {
        const far = Math.abs(pad.pullX);
        if (far > PULL.dead) x = pad.pullX;
        // The larger of the two pulls says what is meant.
        if (-pad.pullY > PULL.up && -pad.pullY > far) [up, x] = [true, 0];
        if (pad.pullY > PULL.down && pad.pullY > far) down = true;
      }
      const jump = jumper >= 0 || tapped > 0 || held.primary > 0 || (held.up > 0 && x !== 0);
      const asked = use;
      use = false;
      return { x, up, down, jump, use: asked };
    },
  };
}
