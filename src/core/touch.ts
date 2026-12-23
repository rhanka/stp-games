/** The finger on a game made of targets: what is outlined is what the release plays, and a small slide still counts. */

/** Farther than this from the first contact, in logical units, the finger has chosen another place. */
const SLIDE = 12;

export interface Touch<T extends string> {
  /** What the release would play now, or null. */
  readonly target: T | null;
  down(x: number, y: number): void;
  move(x: number, y: number): void;
  /** Ends the touch. Returns what to play, or null. */
  up(x: number, y: number): T | null;
  cancel(): void;
}

/** `hit` tells what lies at a place. */
export function createTouch<T extends string>(hit: (x: number, y: number) => T | null): Touch<T> {
  let target: T | null = null;
  let held = false;
  let slid = false;
  let fromX = 0;
  let fromY = 0;
  const follow = (x: number, y: number) => {
    slid ||= Math.hypot(x - fromX, y - fromY) >= SLIDE;
    if (slid) target = hit(x, y);
  };
  return {
    get target() {
      return target;
    },
    down(x, y) {
      held = true;
      slid = false;
      fromX = x;
      fromY = y;
      target = hit(x, y);
    },
    move(x, y) {
      if (held) follow(x, y); // a mouse also moves without a button
    },
    up(x, y) {
      if (!held) return null;
      follow(x, y);
      const played = target;
      held = false;
      target = null;
      return played;
    },
    cancel() {
      held = false;
      target = null;
    },
  };
}
