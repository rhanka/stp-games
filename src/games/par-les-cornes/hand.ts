/**
 * One thumb, or the keys, turned into the six wishes of the race. Lengths are CSS pixels, whatever the size of the box.
 *
 * On the snow: hold to get low, slide to turn, let go to push, flick up to blast. In the air: slide to turn or to flip, hold still to hold the board.
 * So a flick up is a blast on the snow, also when the lip comes in the middle of it, and a front flip once the board flies. A blast won on the snow goes
 * on in the air.
 * The same thumb says both, so the change is guarded: when the board leaves the snow the thumb starts again from where it is, and the end of a move
 * that began on the snow is swallowed until the thumb slows down. A figure is always a gesture, or a key, that began in the air; and a flick that
 * begins in the air, were it at once after the lip, is always a figure and never a blast.
 * A gesture that begins and ends between two steps, on a slow screen, is not lost: it is played for a short time, as `quick`.
 */
import type { Action, InputEvent } from '../../core/contract';
import { followThumb } from '../../core/input';
import type { Cmd } from './race';
import { clamp } from './ribbon';

export const THUMB = {
  /** Steering: nothing below, all at. */
  dead: 5, full: 62,
  /** The same for a figure, and from where a slanted slide turns both ways: the small side at half of the large one. */
  airDead: 15, airFull: 46, slant: 0.5,
  /** A flick: this far up in this many steps, straight enough. */
  flick: 44, steps: 10, astray: 40,
  /** Still enough, for this many steps, to hold the board. */
  still: 13, hold: 7,
  /** Steps after the lip during which a move from the snow is swallowed, at least and at most, and the pixels in a step that end it. */
  guard: 6, guardMost: 15, slow: 2.2,
  /** Steps that a gesture too quick to be seen lasts, on the snow and in the air. */
  quick: 14, quickAir: 24,
} as const;

const pull = (v: number, dead: number, full: number) => Math.sign(v) * clamp((Math.abs(v) - dead) / (full - dead), 0, 1);

export function createHand() {
  const held = new Set<Action>(), fresh = new Set<Action>();
  /** Where the thumb was in the last steps, x then y. */
  let past: [number, number][] = [];
  let down = false, x = 0, y = 0, ax = 0, ay = 0, pixels = 1, still = 0, flown = 0, air = false, spent = false, blast = false, keys = false, guarded = false, reads = 0;
  /** How the thumb was climbing, or going down, when the board left the snow: pixels in the last three steps. */
  let fromSnow = 0;
  let quick: { x: number; y: number; left: number } | null = null;
  return {
    /** Who plays with the keys reads other words. */
    get byKeys() { return keys; },
    fit(pixelsOfUnit: number) { pixels = pixelsOfUnit; },
    /** The thumb on the glass, in CSS pixels: its place and where its slide began. */
    get thumb() { return down ? { x, y, ax, ay } : null; },
    input(event: InputEvent) {
      if (event.type === 'action') {
        keys = true;
        if (event.phase === 'down') {
          held.add(event.action); fresh.add(event.action);
          if (event.action === 'up' && !air) blast = true;
        } else { held.delete(event.action); fresh.delete(event.action); }
      } else if (event.type === 'pointer') {
        const [px, py] = [event.x * pixels, event.y * pixels];
        if (event.phase === 'down') { keys = false; down = true; x = ax = px; y = ay = py; past = []; still = 0; spent = guarded = false; reads = 0; quick = null; } else if (down) {
          x = px; y = py;
          if (event.phase !== 'move') {
            down = false;
            if (event.phase === 'up' && reads < 2) quick = { x: x - ax, y: y - ay, left: air ? THUMB.quickAir : THUMB.quick };
          }
        }
      }
    },
    release() { down = false; blast = false; quick = null; held.clear(); fresh.clear(); },
    /** Once a step. */
    read(inAir: boolean, out: Cmd): Cmd {
      out.steer = out.spin = out.flip = 0;
      out.low = out.grab = out.turbo = false;
      if (inAir !== air) {
        air = inAir; still = 0; flown = 0;
        ax = x; ay = y;
        guarded = air && past.length > 0;
        fromSnow = (past.at(-1)?.[1] ?? 0) - (past.at(-4) ?? past[0] ?? [0, 0])[1];
        if (air) fresh.clear();
        quick = null;
      }
      if (air) flown++;
      if (!down) {
        const on = (action: Action) => Number((air ? fresh : held).has(action));
        const side = on('right') - on('left');
        if (air) { out.spin = side; out.flip = on('down') - on('up'); out.grab = !!on('primary'); } else { out.steer = side; out.low = !!(on('primary') || on('down')); }
        out.turbo = blast;
        blast = false;
        if (quick) {
          const across = Math.abs(quick.x) > Math.abs(quick.y), side = Math.sign(quick.x) * Number(across && Math.abs(quick.x) > THUMB.airDead), high = Math.sign(quick.y) * Number(!across && Math.abs(quick.y) > THUMB.airDead);
          if (air) { out.spin = side; out.flip = high; out.grab = !side && !high; } else if (quick.y < -THUMB.flick && !across) { out.turbo = true; quick.left = 1; } else { out.low = true; out.steer = side; }
          if (--quick.left <= 0) quick = null;
        }
        return out;
      }
      blast = false;
      reads++;
      const [lx, ly] = past.at(-1) ?? [x, y];
      past.push([x, y]);
      if (past.length > THUMB.steps) past.shift();
      const [fx, fy] = past[0], rise = fy - y;
      if (flown > THUMB.guardMost || (flown > THUMB.guard && Math.hypot(x - lx, y - ly) < THUMB.slow)) guarded = false;
      // A move up, or down, that was not there on the snow is a new one: a figure, heard from where it began. After a climb nothing is, the thumb comes back.
      const climb = y - ly, rising = fromSnow < -THUMB.slow, sinking = fromSnow > THUMB.slow;
      if (guarded && !rising && Math.abs(climb) >= THUMB.slow && Math.abs(climb) > Math.abs(x - lx) && !(sinking && climb > 0)) { guarded = false; ax = lx; ay = ly; }
      if (rise < THUMB.flick / 3) spent = false;
      if ((!air || (guarded && rising)) && !spent && rise > THUMB.flick && Math.abs(x - fx) < THUMB.astray) {
        out.turbo = spent = true;
        ay = y;
      }
      if (!air) {
        out.low = true;
        ax = followThumb(ax, x, THUMB.full + 10);
        out.steer = pull(x - ax, THUMB.dead, THUMB.full);
        return out;
      }
      if (guarded) { ax = x; ay = y; return out; }
      ax = followThumb(ax, x, THUMB.airFull + 10);
      ay = followThumb(ay, y, THUMB.airFull + 10);
      const [dx, dy] = [x - ax, y - ay], most = Math.max(Math.abs(dx), Math.abs(dy)) * THUMB.slant;
      if (Math.abs(dx) >= most) out.spin = pull(dx, THUMB.airDead, THUMB.airFull);
      if (Math.abs(dy) >= most) out.flip = pull(dy, THUMB.airDead, THUMB.airFull);
      still = Math.hypot(dx, dy) < THUMB.still ? still + 1 : 0;
      out.grab = still > THUMB.hold;
      return out;
    },
  };
}
export type Hand = ReturnType<typeof createHand>;
