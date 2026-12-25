/** Two thumbs, or the keys: the left one runs and climbs, on a pad born under it; the right one jumps. One finger is enough: up jumps where there is nothing to climb. */
import type { InputEvent } from '../../core/contract';
import type { Input } from '../../platform';
import { ladderAt } from '../../platform/hero';
import { ROWS } from './screens';
import type { World } from './world';

/** Signs of pull for the whole speed; those that count as nothing; those that climb. */
const [FULL, STILL, CLIMB] = [30, 7, 17];
/** How far a ladder is still meant, in metres. */
const REACH = 1.15;

export interface Pad { x: number; y: number; dx: number; dy: number }
export interface Hands {
  readonly pad: Pad | null;
  /** The button of the jump is held. */
  readonly jumping: boolean;
  input(event: InputEvent, width: number): void;
  ask(world: World): Input;
  /** What was pressed while nothing could move is forgotten; a thumb that rests on its pad stays there. */
  settle(): void;
  release(): void;
}

export function createHands(): Hands {
  const keys = { left: false, right: false, up: false, down: false, primary: false, secondary: false };
  let pad: (Pad & { finger: number }) | null = null;
  let jump: number | null = null;
  /** A touch shorter than a step still counts. */
  let tapped = false;
  let [wasUp, leaping, flying] = [false, false, false];
  return {
    get pad() { return pad; },
    get jumping() { return jump !== null; },
    input(event, width) {
      if (event.type === 'action') {
        keys[event.action] = event.phase === 'down';
        if (event.action === 'primary' && event.phase === 'down') tapped = true;
        return;
      }
      if (event.type !== 'pointer') return;
      const { phase, x, y, finger = 0 } = event;
      if (phase === 'down') {
        const left = x < width * 0.55;
        if (!pad && (left || jump !== null)) pad = { finger, x, y, dx: 0, dy: 0 };
        else if (jump === null) [jump, tapped] = [finger, true];
      } else if (phase === 'move') {
        if (pad?.finger !== finger) return;
        // The pad follows a long pull, so that coming back answers at once.
        pad.x = Math.min(x + FULL, Math.max(x - FULL, pad.x));
        pad.y = Math.min(y + FULL, Math.max(y - FULL, pad.y));
        [pad.dx, pad.dy] = [x - pad.x, y - pad.y];
      } else if (pad?.finger === finger) pad = null;
      else if (jump === finger) jump = null;
    },
    ask({ place, state }) {
      const { hero } = state;
      let x = Number(keys.right) - Number(keys.left);
      let [up, down] = [keys.up, keys.down];
      if (pad) {
        const { dx, dy } = pad;
        const steep = Math.abs(dy) > CLIMB && Math.abs(dy) > Math.abs(dx) * 0.8;
        if (steep) [up, down] = [dy < 0, dy > 0];
        if (Math.abs(dx) > STILL && !(steep && Math.abs(dx) < CLIMB)) x = Math.sign(dx) * Math.min(1, (Math.abs(dx) - STILL) / (FULL * 0.55));
      }
      let press = keys.primary || jump !== null || tapped;
      tapped = false;
      if ((up || down) && hero.mode === 'free') {
        const feet = ROWS - hero.y;
        const at = up ? hero.y + 0.3 : hero.y - 0.1;
        if (!ladderAt(place.level, state, hero.x, at)) {
          // A ladder one step aside is meant too.
          const beside = place.ladders.find((one, i) => !state.shut[i] && Math.abs(one.x - hero.x) < REACH && Math.abs((up ? one.bottom : one.top) - feet) < 0.6);
          if (beside && hero.ground) x = Math.abs(beside.x - hero.x) < 0.2 ? 0 : Math.sign(beside.x - hero.x);
          else if (up && !wasUp) leaping = true;
        }
      }
      // Down again, the same pull climbs: the thumb need not leave the glass.
      if (!up || (flying && hero.ground)) leaping = false;
      flying = leaping && !hero.ground;
      wasUp = up;
      if (leaping) press = true;
      return { x, up: up && !leaping, down, jump: press };
    },
    settle() {
      tapped = false;
      jump = null;
      keys.primary = false;
      wasUp = true;
    },
    release() {
      pad = null;
      jump = null;
      for (const key of Object.keys(keys) as (keyof typeof keys)[]) keys[key] = false;
    },
  };
}
