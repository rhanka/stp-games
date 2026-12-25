/**
 * From two thumbs, from one, or from the keys, to a command. The thumb that steers is put down anywhere: that place is the anchor. It only steers, however far
 * it pulls: a slide is asked for with the button of the other thumb, or by one thumb alone with two taps, the second one held.
 */
import type { InputEvent } from '../../core/contract';
import { clamp } from './maths';
import type { Command } from './state';

export const VIEW = { width: 336, height: 494 };
/** Shares of a full pull where nothing happens yet, and of the way that the thumb makes in a step: a trembling hand is not a gesture. */
export const SOFT = { dead: 0.08, follow: 0.45 };
/** Upwards, the quick push that uses what one holds, without lifting the thumb: a share of a full pull. */
const PUSH = 0.6;
/** Steps: how long a tap is at most, how soon the second one comes, and how long that one rests before it slides. And how far it goes, in full pulls: a thumb that steered was not a tap, and a nervous one lifts often. */
export const TAP = { most: 10, again: 12, still: 0.2, sure: 4 };
/** Steps of what a gesture gives when it is over at once: a swipe turns a little, a tap on the button slides for a moment. */
const BRIEF = { swipe: 26, slide: 36 };
export interface Button { x: number; y: number; r: number }
const KEYS_RAMP = 9;

export interface Wheel {
  /** Where the thumb was put down, and its pull from -1 to 1. Null when no thumb steers. */
  readonly ring: { readonly x: number; readonly y: number; readonly pull: number } | null;
  /** Logical units of a full pull. */
  readonly travel: number;
  /** Seen on the screen, placed by the drawing for the screen that it finds. The two that steer are there when they are what one drives with. */
  readonly buttons: { slide: Button; use: Button; left?: Button; right?: Button };
  readonly touched: boolean;
  /** Which buttons are on the screen now. The place of a hidden one steers, as all the rest does. */
  readonly shown: { slide: boolean; use: boolean };
  /** CSS pixels of a logical unit, and of the short side of the screen: a thumb is as long on every glass. */
  fit(pixels: number, short: number): void;
  input(event: InputEvent): void;
  step(slideOf: number): Command;
}

export const onButton = ({ x, y }: { readonly x: number; readonly y: number }, button: Button): boolean => (x - button.x) ** 2 + (y - button.y) ** 2 < (button.r + 10) ** 2;

export function createWheel(): Wheel {
  const ring = { x: 0, y: 0, pull: 0 };
  const buttons = { slide: { x: VIEW.width - 52, y: VIEW.height - 60, r: 42 }, use: { x: VIEW.width - 44, y: VIEW.height - 152, r: 32 } };
  const shown = { slide: true, use: true };
  const command: Command = { pull: 0, slide: false, use: false, held: false };
  const held = { left: 0, right: 0, primary: 0 };
  let travel = 54;
  let latest = 0;
  let thumb = -1;
  let [anchor, x, y] = [0, 0, 0];
  /** Where the last step has seen the thumb. */
  let seen = 0;
  let slider = -1;
  /** Steps left of a swipe, by its side, and of the slide of a tap. */
  let [swipe, short] = [0, 0];
  /** The height where the thumb rests: it follows slowly, so that only a quick push counts. */
  let rest = 0;
  let pushed = 0;
  /** Where the thumb was a moment ago, as a share of a full pull. */
  let aim = 0;
  /** Steps since the thumb came or left, where it came, how far it went, and whether it came back at once after a tap. */
  let since = 99;
  let far = 0;
  let tapped = false;
  let [tapX, tapY] = [0, 0];
  /** The second touch: not yet sure, then a slide as long as it is held. */
  let again = false;
  let twice = false;
  let used = false;
  let keys = 0;
  let touched = false;

  return {
    get ring() {
      if (thumb < 0) return null;
      ring.x = anchor;
      ring.y = y;
      ring.pull = clamp((x - anchor) / travel, -1, 1);
      return ring;
    },
    get travel() { return travel; },
    get touched() { return touched; },
    buttons,
    shown,
    fit(pixels, short) {
      travel = clamp(short * 0.15, 48, 84) / pixels;
    },
    input(event) {
      if (event.type === 'action') {
        const { action, phase } = event;
        const change = phase === 'down' ? 1 : -1;
        if (action === 'left' || action === 'right' || action === 'primary') held[action] = Math.max(0, held[action] + change);
        if (phase !== 'down') return;
        if (action === 'left') latest = -1;
        if (action === 'right') latest = 1;
        if (action === 'secondary' || action === 'up') used = true;
        return;
      }
      if (event.type !== 'pointer') return;
      const { phase, finger = 0 } = event;
      if (phase === 'down') {
        touched = true;
        if (shown.use && onButton(event, buttons.use)) used = true;
        else if (shown.slide && onButton(event, buttons.slide)) [slider, short] = [finger, BRIEF.slide];
        else if (thumb < 0) {
          thumb = finger;
          again = tapped && since < TAP.again && Math.hypot(event.x - tapX, event.y - tapY) < travel * 0.6;
          [anchor, x, y] = [event.x, event.x, event.y];
          [tapX, tapY, seen] = [x, y, x];
          rest = y;
          aim = pushed = since = far = swipe = 0;
        }
        return;
      }
      if (finger === slider && phase !== 'move') {
        slider = -1;
        if (short < BRIEF.slide - TAP.most) short = 0; // who held it lets go at once
      }
      if (phase === 'cancel') short = swipe = 0;
      if (finger !== thumb) return;
      // The last stretch may come with the `up` alone, without a `move`. The place of a `cancel` means nothing.
      if (phase !== 'cancel') {
        [x, y] = [event.x, event.y];
        anchor = clamp(anchor, x - travel, x + travel);
        far = Math.max(far, Math.abs(x - anchor) / travel);
      }
      if (phase === 'move') return;
      // A quick touch is a swipe from where it came. On a slow device a thumb that had rested or steered can also pull and leave between two steps: that way is
      // measured from the place that a step has seen, since the anchor follows a thumb that goes out and back. It counts only on the side of the anchor where
      // the thumb ends, and not for one that comes home to rest.
      const way = x - (since < TAP.most ? tapX : seen);
      if (phase === 'up' && Math.abs(way) > travel * 0.6 && (x - anchor) * Math.sign(way) > travel * SOFT.dead && Math.abs(x - tapX) > travel * TAP.still) swipe = Math.sign(way) * BRIEF.swipe;
      tapped = phase === 'up' && since < TAP.most && far < TAP.still;
      since = 0;
      thumb = -1;
      again = twice = false;
    },
    step() {
      const arrow = held.left && held.right ? latest : held.left ? -1 : held.right ? 1 : 0;
      if (arrow !== 0 && keys * arrow < 0) keys = 0; // the other side starts from the middle
      keys += clamp(arrow - keys, -KEYS_RAMP / 60, KEYS_RAMP / 60);
      let pull = keys;
      since++;
      if (thumb >= 0) {
        seen = x;
        if (again && since >= TAP.sure) [again, twice] = [false, far < TAP.still];
        rest += (y - rest) * 0.08;
        if (pushed > 0) pushed--;
        else if (rest - y > travel * PUSH) {
          used = true;
          pushed = 30; // one push, one use
        }
        aim += (clamp((x - anchor) / travel, -1, 1) - aim) * SOFT.follow;
        const deep = Math.max(0, Math.abs(aim) - SOFT.dead) / (1 - SOFT.dead);
        pull = Math.sign(aim) * deep * (0.6 + 0.4 * deep);
      }
      if (swipe !== 0) {
        if (arrow === 0) pull = Math.sign(swipe) * 0.6;
        swipe -= Math.sign(swipe);
      }
      if (short > 0) short--;
      command.pull = Math.round(pull * 100);
      command.slide = twice || slider >= 0 || short > 0 || held.primary > 0;
      command.use = used;
      command.held = thumb >= 0 || slider >= 0 || held.primary > 0 || arrow !== 0;
      used = false;
      return command;
    },
  };
}
