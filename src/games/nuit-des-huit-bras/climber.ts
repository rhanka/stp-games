/** Plays the bridge of arms as a hand does, with what it sees some time ago. For the tests alone. */
import { createRandom } from '../../core/random';
import type { Input } from '../../platform';
import { MOVERS, topOf } from './bridge';
import type { Hand } from './robot';
import { ROWS } from './screens';
import type { World } from './world';

/** The way, from the planks to the last balcony: arms by their number, balconies by their row and their middle. */
type Stand = { arm: number } | { row: number; left: number; right: number };
const WAY: readonly Stand[] = [{ row: 19, left: 0, right: 9 }, { arm: 0 }, { arm: 1 }, { row: 15, left: 12, right: 16 }, { arm: 2 }, { arm: 3 }, { arm: 4 }, { row: 10, left: 0, right: 4 }, { arm: 5 }, { arm: 6 }, { arm: 7 }, { row: 5, left: 12, right: 16 }];
/** Never twice at the same moment, as nobody does: it lands, looks for a while, and jumps from one to the next when that one is near and does not tremble. `falls`: how often it came down lower than it was. */
export function createClimber(hand: Hand, rests = 0, random = createRandom(7)) {
  let [miss, late, falls, high] = [0, hand.late, 0, 0];
  let [target, press, pause, last, seen] = [0, 0, 0, -1, [] as boolean[]];
  const ask = (world: World): Input => {
    const { hero, own, steps } = world.state;
    const spanOf = (one: Stand) => ('arm' in one ? [MOVERS[one.arm].x, MOVERS[one.arm].x + MOVERS[one.arm].w, topOf(one.arm, steps)] : [one.left, one.right, ROWS - one.row]);
    if (hero.ground) {
      const at = WAY.findIndex((one) => ('arm' in one ? hero.rider === one.arm : hero.rider < 0 && Math.abs(ROWS - one.row - hero.y) < 0.1 && hero.x > one.left - 0.4 && hero.x < one.right + 0.4));
      if (at < 0) return { x: 0 };
      if (at !== last) {
        // The slower the hand, the longer it looks before it goes on.
        [pause, miss, late] = [Math.round(('arm' in WAY[at] ? 2 * hand.late * random() : rests + 1.5 * random()) * 60), hand.miss * random(), hand.late * (0.6 + 0.8 * random())];
        if (at < high) falls++;
        [last, high, seen] = [at, at, []];
      }
      const next = world.lit.indexOf(false);
      const lamp = world.place.lamps[next];
      const here = WAY[at];
      if (!('arm' in here) && lamp && lamp.row + 1 === here.row) return { x: Math.sign(lamp.column + 0.5 - hero.x) };
      if (pause > 0) { pause--; return { x: 0 }; }
      target = Math.min(WAY.length - 1, at + 1);
      const [from, to] = spanOf(here);
      const [left, right, top] = spanOf(WAY[target]);
      const side = Math.sign((left + right) / 2 - hero.x) || 1;
      // Under it already: straight up. Else from the edge.
      const over = hero.x > left + 0.3 && hero.x < right - 0.3;
      const edge = side > 0 ? Math.min(to - 0.25, left + 0.5) : Math.max(from + 0.25, right - 0.5);
      const one = WAY[target];
      const free = !('arm' in one) || (own[one.arm] === 0);
      seen.push(top - hero.y < 1.45 && free);
      const known = seen.length > late * 60 ? seen.shift()! : false;
      const ready = over || (hero.x - edge + miss * side) * side > -0.15;
      if (ready && known && !hero.held) { press = 26; seen = []; last = -1; return { x: over ? 0 : side, jump: true }; }
      return { x: ready ? 0 : Math.sign(edge - hero.x) * Math.min(1, Math.abs(edge - hero.x) * 3) };
    }
    const [left, right] = spanOf(WAY[target]);
    const middle = Math.max(left + 0.5, Math.min(right - 0.5, hero.x));
    return { x: Math.abs(middle - hero.x) < 0.1 ? 0 : Math.sign(middle - hero.x), jump: press-- > 0 };
  };
  return { ask, get falls() { return falls; } };
}
