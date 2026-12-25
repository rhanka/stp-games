/**
 * For who knows the machine: one thumb does it all, as in the first versions. From one thumb, from two, or from the keys, to a command. The thumb is put down anywhere: that place is the anchor. A long pull slides, and coming back to
 * the middle, or lifting the thumb, lets go. Distances are in logical units, about one CSS pixel on a phone.
 */
import { type Button, VIEW, type Wheel } from './controls';
import { clamp } from './maths';
import type { Command } from './state';

/** Of the thumb: full pull, where a slide starts, where it ends, and the quick push up that uses what one holds, without lifting it. */
export const THUMB = { px: 58, notch: 50, leave: 14, up: 30 };
const KEYS_RAMP = 9;
/** Steps of a flick at most, and of the short slide that it gives. */
const FLICK = { most: 12, slide: 36 };


export function createWheel(): Wheel {
  const ring = { x: 0, y: 0, pull: 0 };
  const buttons = { slide: { x: VIEW.width - 52, y: VIEW.height - 60, r: 36 }, use: { x: VIEW.width - 44, y: VIEW.height - 142, r: 32 } };
  const shown = { slide: true, use: true };
  const command: Command = { pull: 0, slide: false, use: false, held: false };
  const held = { left: 0, right: 0, primary: 0 };
  let latest = 0;
  let thumb = -1;
  let [anchor, x, y] = [0, 0, 0];
  /** Where the thumb came down, and where the last step has seen it. */
  let [from, seen] = [0, 0];
  let slider = -1;
  /** The height where the thumb rests: it follows slowly, so that only a quick push counts. */
  let rest = 0;
  let pushed = 0;
  let long = 0;
  let down = 0;
  let flick = 0;
  let sliding = false;
  let used = false;
  let keys = 0;
  let touched = false;

  return {
    get ring() {
      if (thumb < 0) return null;
      ring.x = anchor;
      ring.y = y;
      ring.pull = clamp((x - anchor) / THUMB.px, -1, 1);
      return ring;
    },
    get travel() { return THUMB.px; },
    fit() {},
    get touched() { return touched; },
    buttons,
    shown,
    input(event) {
      if (event.type === 'action') {
        const { action, phase } = event;
        const change = phase === 'down' ? 1 : -1;
        if (action === 'left' || action === 'right' || action === 'primary') held[action] = Math.max(0, held[action] + change);
        if (action === 'left' && phase === 'down') latest = -1;
        if (action === 'right' && phase === 'down') latest = 1;
        if ((action === 'secondary' || action === 'up') && phase === 'down') used = true;
        return;
      }
      if (event.type !== 'pointer') return;
      const { phase, finger = 0 } = event;
      if (phase === 'down') {
        touched = true;
        const on = ({ x: bx, y: by, r }: Button) => (event.x - bx) ** 2 + (event.y - by) ** 2 < (r + 10) ** 2;
        if (shown.use && on(buttons.use)) used = true;
        else if (shown.slide && on(buttons.slide)) slider = finger;
        else if (thumb < 0) {
          thumb = finger;
          [anchor, x, y] = [event.x, event.x, event.y];
          from = seen = x;
          rest = event.y;
          long = down = flick = pushed = 0;
          sliding = false;
        }
        return;
      }
      if (finger === slider && phase !== 'move') slider = -1;
      if (finger !== thumb) return;
      // The last stretch may come with the `up` alone, without a `move`. The place of a `cancel` means nothing.
      if (phase !== 'cancel') {
        [x, y] = [event.x, event.y];
        anchor = clamp(anchor, x - THUMB.px, x + THUMB.px);
      }
      if (phase === 'move') return;
      // As with the thumb of controls.ts: from where it came down when it is quick, else from the place that a step has seen, on the side of the anchor where it
      // ends. It must end as far from home too: a flick is a full slide, and who straightens a long bend before lifting wants none.
      const way = x - (down < FLICK.most ? from : seen);
      if (phase === 'up' && Math.abs(way) > THUMB.notch && (x - anchor) * Math.sign(way) > THUMB.leave && Math.abs(x - from) > THUMB.notch) flick = Math.sign(way) * FLICK.slide;
      thumb = -1;
      sliding = false;
    },
    step(slideOf) {
      const arrow = held.left && held.right ? latest : held.left ? -1 : held.right ? 1 : 0;
      if (arrow !== 0 && keys * arrow < 0) keys = 0; // the other side starts from the middle
      keys += clamp(arrow - keys, -KEYS_RAMP / 60, KEYS_RAMP / 60);
      let pull = keys;
      if (flick !== 0) {
        // A quick flick to one side: a short slide, that lets go by itself.
        pull = Math.sign(flick);
        flick -= pull;
      }
      if (thumb >= 0) {
        down++;
        seen = x;
        rest += (y - rest) * 0.08;
        if (pushed > 0) pushed--;
        else if (rest - y > THUMB.up) {
          used = true;
          pushed = 30; // one push, one use
        }
        const way = x - anchor;
        pull = clamp(way / THUMB.px, -1, 1);
        long = Math.abs(way) > THUMB.notch ? long + 1 : 0;
        if (long > 3) sliding = true;
        if (sliding && slideOf !== 0) {
          // In a slide the whole pull is its depth: near the anchor it is wide, far from it, tight.
          const depth = (way * slideOf - THUMB.leave) / (THUMB.px - THUMB.leave);
          if (depth < 0) sliding = false;
          else pull = slideOf * (depth * 2 - 1);
        } else if (sliding && Math.abs(way) < THUMB.leave) sliding = false;
      }
      command.pull = Math.round(pull * 100);
      command.slide = flick !== 0 || sliding || slider >= 0 || held.primary > 0;
      command.use = used;
      command.held = thumb >= 0 || slider >= 0 || held.primary > 0 || arrow !== 0;
      used = false;
      return command;
    },
  };
}
