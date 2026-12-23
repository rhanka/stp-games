/** Fingers and keys, turned into flippers, the pull of the launcher and pushes of the table. Section 2.2 of docs/PINBALL.md. */
import type { Action } from '../../core/contract';
import { LANE, type Sim } from './physics';

/** Middle of the view, in logical units, and how far beyond it a finger changes sides. */
const MIDDLE = 180;
const BEYOND = 12;
/** Length of a full pull, how little a finger moves in a tap, and what a tap is worth. */
const FULL_PULL = 150;
const TAP = 10;
export const TAP_PULL = 0.8;
/** Updates during which a flipper is held at least: a tap can begin and end between two updates, and must not be lost. */
const LEAST = 3;

export type Finger = 0 | 1;
/** Left, both, right. */
type Side = -1 | 0 | 1;
/** Something that keeps a flipper up: a finger or a key. */
interface Hold { side: Side; updates: number; leaving: boolean }
interface Pull { readonly by: Finger | 'key'; readonly from: number; moved: boolean; amount: number }

export interface Hands {
  down(finger: Finger, x: number, y: number): void;
  move(finger: Finger, x: number, y: number): void;
  /** `cancelled`: the gesture was taken away, so it launches nothing and leaves nothing up. */
  up(finger: Finger, x: number, y: number, cancelled?: boolean): void;
  /** Comes right after the `up` of its finger. */
  swipe(direction: 'up' | 'down' | 'left' | 'right'): void;
  key(action: Action, phase: 'down' | 'up'): void;
  /** Before each update of the round. */
  update(dt: number): void;
  /** 0 to 1 while the launcher is pulled, for the view. */
  readonly pull: number | null;
}
export interface HandsInit {
  sim: Pick<Sim, 'balls' | 'hold' | 'launch' | 'nudge'>;
  /** Any touch raises both flippers. */
  together: boolean;
  launched?(): void;
  pushed?(): void;
}

/** Whether a ball lies on the launcher. One that has just left does not count: the next touch is for a flipper. */
export function waits({ balls }: Pick<Sim, 'balls'>): boolean {
  for (let i = 0; i < balls.length; i++) {
    const b = balls[i];
    if (b.live && !b.rail && b.x > LANE && b.z > 19.5 && b.vz > -1) return true;
  }
  return false;
}

const clamp = (value: number) => Math.min(1, Math.max(0, value));

export function createHands({ sim, together, launched, pushed }: HandsInit): Hands {
  const holds: Hold[] = [];
  const fingers: [Hold | null, Hold | null] = [null, null];
  const keys = new Map<Action, { count: number; hold: Hold | null }>();
  const up = { left: false, right: false };
  let pull: Pull | null = null;
  /** The last finger lifted was pulling: the swipe that follows it is not for the table. */
  let pulled = false;

  /** A flipper falls when nothing holds it any more. */
  const apply = () => {
    const left = holds.some(({ side }) => side <= 0);
    const right = holds.some(({ side }) => side >= 0);
    if (left !== up.left) sim.hold(-1, left);
    if (right !== up.right) sim.hold(1, right);
    up.left = left;
    up.right = right;
  };
  const hold = (side: Side): Hold => {
    const made: Hold = { side: together ? 0 : side, updates: 0, leaving: false };
    holds.push(made);
    apply();
    return made;
  };
  const drop = (gone: Hold) => {
    holds.splice(holds.indexOf(gone), 1);
    apply();
  };
  const release = (gone: Hold) => {
    if (gone.updates < LEAST) gone.leaving = true;
    else drop(gone);
  };
  const launch = (amount: number) => {
    if (sim.launch(amount)) launched?.();
  };
  const push = (dx: number, dz: number) => {
    if (sim.nudge(dx, dz)) pushed?.();
  };

  function press(action: Action): Hold | null {
    if (action === 'left') return hold(-1);
    if (action === 'right') return hold(1);
    if (action === 'up') push(0, -1);
    else if (action === 'down' && !pull && waits(sim)) pull = { by: 'key', from: 0, moved: true, amount: 0 };
    else if (action === 'primary') {
      if (!waits(sim)) return hold(0);
      if (!pull) launch(TAP_PULL);
    }
    return null;
  }

  return {
    get pull() {
      return pull && pull.amount;
    },
    down(finger, x, y) {
      const before = fingers[finger];
      if (before) release(before);
      fingers[finger] = null;
      if (!pull && waits(sim)) pull = { by: finger, from: y, moved: false, amount: 0 };
      else fingers[finger] = hold(x < MIDDLE ? -1 : 1);
    },
    move(finger, x, y) {
      if (pull?.by === finger) {
        if (Math.abs(y - pull.from) >= TAP) pull.moved = true;
        pull.amount = clamp((y - pull.from) / FULL_PULL);
        return;
      }
      const held = fingers[finger];
      if (!held || held.side === 0) return;
      const side = x < MIDDLE - BEYOND ? -1 : x > MIDDLE + BEYOND ? 1 : held.side;
      if (side === held.side) return;
      held.side = side;
      apply();
    },
    up(finger, x, y, cancelled = false) {
      pulled = pull?.by === finger;
      if (pulled) {
        this.move(finger, x, y);
        const { moved, amount } = pull!;
        pull = null;
        if (!cancelled) launch(moved ? amount : TAP_PULL);
        return;
      }
      const held = fingers[finger];
      fingers[finger] = null;
      if (!held) return;
      if (cancelled) drop(held);
      else release(held);
    },
    swipe(direction) {
      if (pulled) return;
      if (direction === 'left') push(-1, 0);
      else if (direction === 'right') push(1, 0);
      else if (direction === 'up') push(0, -1);
    },
    key(action, phase) {
      const known = keys.get(action);
      if (phase === 'down') { // two keys can mean the same action
        if (known) known.count++;
        else keys.set(action, { count: 1, hold: press(action) });
        return;
      }
      if (!known || --known.count > 0) return;
      keys.delete(action);
      if (known.hold) release(known.hold);
      if (action !== 'down' || pull?.by !== 'key') return;
      const { amount } = pull;
      pull = null;
      launch(amount);
    },
    update(dt) {
      if (pull?.by === 'key') pull.amount = Math.min(1, pull.amount + dt);
      for (let i = holds.length - 1; i >= 0; i--) {
        const held = holds[i];
        if (held.leaving && held.updates >= LEAST) drop(held);
        else held.updates++;
      }
    },
  };
}
