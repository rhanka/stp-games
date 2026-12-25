/** From two thumbs, from one, or from the keys, to what the toy does. The left one is put down anywhere on its half: the pad is born there. The right one jumps, anywhere on its half. */
import type { InputEvent } from '../../core/contract';
import type { Input } from '../../platform';
import { clamp } from './chunks';

/** Shares of a full pull: nothing yet, then a walk, then the whole speed. Upwards, the quick push that jumps with one thumb alone. */
export const PULL = { dead: 0.16, full: 0.62, down: 0.7, push: 0.55 } as const;

/** Steps: a touch that is over before it can be read, and how long a flick runs. */
const [SHORT, FLICK] = [5, 26];

export interface Thumbs {
  /** Where the pad is, and where the thumb is on it, from -1 to 1. Null without a thumb. */
  readonly pad: { readonly x: number; readonly y: number; readonly pull: number } | null;
  readonly jumps: boolean;
  /** Logical units of a full pull. */
  readonly travel: number;
  readonly touched: boolean;
  /** CSS pixels of a logical unit, the short side of the screen in CSS pixels, and where the two halves meet. */
  fit(pixels: number, short: number, middle: number): void;
  input(event: InputEvent): void;
  step(): Input;
  /** A new level: no tap, flick or push of before jumps in it, and what is still held jumps only once it is let go. The thumb that runs may stay. */
  renew(): void;
}

export function createThumbs(): Thumbs {
  const held = { left: 0, right: 0, up: 0, down: 0, primary: 0, secondary: 0 };
  const pad = { x: 0, y: 0, pull: 0 };
  let [travel, half, latest, touched] = [44, 180, 0, false];
  let [thumb, jumper] = [-1, -1];
  let [x, y, rest] = [0, 0, 0];
  /** Where the thumb was put down, and where the last step has read it. */
  let [from, seen] = [0, 0];
  let pushed = false;
  let muted = false;
  // Steps that a touch shorter than a step still counts for: a tap jumps, a flick runs two paces.
  let [tapped, flicked, since, flick] = [0, 0, 0, 0];
  return {
    get pad() { return thumb < 0 ? null : pad; },
    get jumps() { return jumper >= 0; },
    get travel() { return travel; },
    get touched() { return touched; },
    fit(pixels, short, middle) { [travel, half] = [clamp(short * 0.12, 40, 64) / pixels, middle]; },
    input(event) {
      if (event.type === 'action') {
        const down = event.phase === 'down';
        held[event.action] = Math.max(0, held[event.action] + (down ? 1 : -1));
        if (down && event.action === 'left') latest = -1;
        if (down && event.action === 'right') latest = 1;
        return;
      }
      if (event.type !== 'pointer') return;
      const { phase, finger = 0 } = event;
      if (phase === 'down') {
        touched = true;
        if (event.x >= half || thumb >= 0) { if (jumper < 0) { jumper = finger; tapped = SHORT; } return; }
        thumb = finger;
        since = 0;
        from = seen = event.x;
        [x, y, rest, pad.x, pad.y, pad.pull, pushed] = [event.x, event.y, event.y, event.x, event.y, 0, false];
        return;
      }
      if (finger === jumper && phase !== 'move') jumper = -1;
      if (finger !== thumb) return;
      if (phase !== 'move') {
        const far = (event.x - pad.x) / travel;
        // A quick touch is a flick from where it was put down. On a slow device a thumb that had rested can also pull and leave between two steps: that way is
        // measured from the place that a step has read, since the pad follows a thumb that goes out and back. It counts only on the side where the thumb ends.
        const quick = since < SHORT;
        const way = (event.x - (quick ? from : seen)) / travel;
        if (phase === 'up' && way * far > 0 && Math.abs(far) > PULL.dead && Math.abs(way) > (quick ? PULL.dead : PULL.full)) [flicked, flick] = [FLICK, Math.sign(way)];
        thumb = -1;
        pushed = false;
        return;
      }
      [x, y] = [event.x, event.y];
      // The pad follows a thumb that goes further: to turn back is always as short.
      pad.x = clamp(pad.x, x - travel, x + travel);
      pad.y = clamp(pad.y, y - travel, y + travel);
    },
    step() {
      since++;
      if (tapped > 0) tapped--;
      if (flicked > 0) flicked--;
      let way = held.left && held.right ? latest : held.left ? -1 : held.right ? 1 : flicked > 0 && thumb < 0 ? flick : 0;
      let down = held.down > 0;
      if (thumb >= 0) {
        seen = x;
        pad.pull = clamp((x - pad.x) / travel, -1, 1);
        const far = Math.abs(pad.pull);
        if (far > PULL.dead) way = Math.sign(pad.pull) * clamp(0.35 + (0.65 * (far - PULL.dead)) / (PULL.full - PULL.dead), 0, 1);
        // Slow moves of the thumb are not a push; it lasts until the thumb comes back.
        if (rest - y > travel * PULL.push) pushed = true;
        else if (rest - y < travel * 0.2) pushed = false;
        if (!pushed) rest += (y - rest) * 0.1;
        if ((y - pad.y) / travel > PULL.down && far < 0.5) down = true;
      }
      const jump = jumper >= 0 || tapped > 0 || pushed || held.up > 0 || held.primary > 0;
      if (!jump) muted = false;
      return { x: way, down, jump: jump && !muted };
    },
    renew() {
      [tapped, flicked, muted] = [0, 0, true];
    },
  };
}
