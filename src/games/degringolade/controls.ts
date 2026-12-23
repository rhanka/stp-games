/**
 * From one thumb, or from the keys, to what a driver asks for. The thumb is put down anywhere: that place is the anchor, and the pull is
 * the way from it to the thumb. Distances are in logical units, about one CSS pixel on a phone.
 */
import type { InputEvent } from '../../core/contract';
import { clamp, DT, sign } from './maths';
import { type Command, THUMB } from './rules';

/** Logical size of the game: about that of the screen of a phone, under the header. */
export const VIEW = { width: 336, height: 494 };
/** Where the keys show their pull. */
const KEY_RING = { x: VIEW.width / 2, y: VIEW.height - 84 };
/** The keys pull as a thumb would: units per second on the way to full steering. */
const KEY_SPEED = 420;
/** Pull of a slide on the keys: with the arrow of its side, without an arrow, and with the other one, which holds it back. */
const KEY_SLIDE = { with: 64, alone: 44, against: 25 };

export interface Wheel {
  /** Around the anchor of the thumb, or in a fixed place for the keys. Null when nothing pulls. */
  readonly ring: { readonly x: number; readonly y: number; readonly pull: number } | null;
  input(event: InputEvent): void;
  /** What is asked for in the next step. */
  step(): NonNullable<Command>;
}

export function createWheel(): Wheel {
  let thumb: { finger: 0 | 1; anchor: number; x: number; y: number } | null = null;
  /** Held arrows, the latest last. */
  const arrows: (-1 | 1)[] = [];
  let slideKeys = 0;
  /** Side of the slide of the keys, kept until they are let go. */
  let slideSide = 0;
  let keys = 0;

  function pointer({ phase, x, y, finger = 0 }: Extract<InputEvent, { type: 'pointer' }>): void {
    if (phase === 'down') {
      thumb ??= { finger, anchor: x, x, y }; // another finger does not disturb the one that drives
      return;
    }
    if (thumb?.finger !== finger) return;
    if (phase !== 'move') {
      thumb = null;
      return;
    }
    thumb.x = x;
    thumb.y = y;
    // The anchor follows a long pull, so that coming back answers at once.
    thumb.anchor = clamp(thumb.anchor, x - THUMB.px, x + THUMB.px);
  }

  function action({ action: name, phase }: Extract<InputEvent, { type: 'action' }>): void {
    const down = phase === 'down';
    if (name === 'left' || name === 'right') {
      const side = name === 'left' ? -1 : 1;
      if (down) arrows.push(side);
      else if (arrows.includes(side)) arrows.splice(arrows.lastIndexOf(side), 1);
    } else if (name === 'primary') slideKeys = Math.max(0, slideKeys + (down ? 1 : -1));
  }

  function stepKeys(): void {
    const arrow = arrows.at(-1) ?? 0;
    if (slideKeys === 0) slideSide = 0;
    else if (slideSide === 0) slideSide = arrow;
    if (slideSide !== 0) {
      keys = slideSide * (arrow === slideSide ? KEY_SLIDE.with : arrow === 0 ? KEY_SLIDE.alone : KEY_SLIDE.against);
      return;
    }
    const goal = arrow * THUMB.full * THUMB.px;
    // Up at once, like a thumb. The other side starts from the middle.
    if (goal === 0 || Math.abs(keys) > Math.abs(goal)) keys = goal;
    else if (sign(keys) !== arrow) keys = 0;
    keys += clamp(goal - keys, -KEY_SPEED * DT, KEY_SPEED * DT);
  }

  return {
    get ring() {
      if (thumb) return { x: thumb.anchor, y: thumb.y, pull: thumb.x - thumb.anchor };
      return keys === 0 ? null : { ...KEY_RING, pull: keys };
    },
    input(event) {
      if (event.type === 'pointer') pointer(event);
      else if (event.type === 'action') action(event);
    },
    step() {
      stepKeys();
      const pull = thumb ? thumb.x - thumb.anchor : keys;
      return { pull: Math.round(clamp((pull / THUMB.px) * 100, -100, 100)), use: false };
    },
  };
}
