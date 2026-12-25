/** Plays the game as a hand does: it looks at what is seen, some time ago, and asks for what a thumb can ask. For the tests alone. */
import { type Input, placeMover } from '../../platform';
import { floorUnder, sweepAt } from './reach';
import { COLUMNS, ROWS } from './screens';
import type { World } from './world';

/** `go`: runs to x. `jump`: runs from `at` to `x` and jumps at `at`. `climb`: the ladder of a column. `behind`: round the tower, once. `ride`: waits for a mover, gets on it, and off at a height. `wait`: until the wave takes it up. */
export type Task =
  | { readonly go: number }
  | { readonly jump: number; readonly to: number }
  | { readonly climb: number }
  | { readonly behind: 1 | -1 }
  | { readonly board: number; readonly from: number; readonly low: number; readonly high: number }
  | { readonly leave: number; readonly low: number; readonly high: number };
/** Seconds before it sees something, and how much too late it jumps, in metres. */
export interface Hand { readonly late: number; readonly miss: number }
export const GOOD: Hand = { late: 0.12, miss: 0 };
/** Somebody of seven, the first time. */
export const SLOW: Hand = { late: 0.4, miss: 0.12 };

const go = (x: number): Task => ({ go: x });
const jump = (at: number, to: number): Task => ({ jump: at, to });
const climb = (column: number): Task => ({ climb: column });
/** The way of each screen, by lamp: what to do to reach it from the last one. */
export const WAYS: readonly (readonly (readonly Task[])[])[] = [
  [
    [jump(5.6, 8.4), climb(12), go(7.5), climb(4), jump(5.6, 6.4), go(8.5)],
    [climb(13), go(14.5)],
    [climb(11), go(13.5)],
  ],
  [
    [{ behind: 1 }, go(5.5)],
    [go(1.5), climb(1), go(2.5)],
    [go(5.5), climb(5), go(4.5)],
    [{ behind: 1 }, go(9.5)],
  ],
  [
    [{ board: 0, from: 3.4, low: 17.2, high: 19 }, { leave: 7.6, low: 9.4, high: 10.95 }, go(7.5)],
    [{ board: 1, from: 9.5, low: 10.2, high: 12 }, { leave: 14.4, low: 9, high: 12 }, climb(15), go(14.5)],
    [{ board: 2, from: 13.4, low: 0, high: 20 }, { leave: 2.4, low: 0, high: 20 }, climb(1), go(1.5)],
  ],
  [
    [climb(11), go(13.5)],
    [climb(3), go(0.5)],
    [climb(4), go(12.5)],
    [climb(2), go(1.5)],
  ],
];

export interface Robot { ask(world: World): Input; /** It starts from elsewhere than the start: it looks where it is. */ lose(): void; readonly task: Task | undefined }

export function createRobot(hand: Hand): Robot {
  /** What it saw, so many steps ago. */
  const seen: { dodge: boolean; shut: boolean }[] = [];
  let [goal, at, lives, held, stuck, was, lost] = [-1, 0, -1, 0, 0, 0, false];
  let task: Task | undefined;
  return {
    get task() { return task; },
    lose() { lives = 99; },
    ask(world) {
      const { keeper, place, lit, arms, state, index } = world;
      const { hero } = state;
      const next = lit.indexOf(false);
      if (next < 0) return { x: 0 };
      const start = WAYS[index].slice(0, next).flat().length;
      const way = WAYS[index].slice(0, next + 1).flat();
      const lamp = place.lamps[next];
      if (next !== goal) [goal, at, stuck, lost] = [next, start, 0, false];
      // Thrown to another storey, put back, or at the end without a flame: it looks where it is, and goes on from there.
      if (lives !== world.lives || (at >= way.length && ++stuck > 60 * 1.5 && keeper.flame) || stuck > 60 * 14) {
        if (lives >= 0) [at, lost] = [locate(world, way, start, lamp.row + 1), true];
        [lives, stuck] = [world.lives, 0];
      }
      const round = Math.abs(hero.x - was) > COLUMNS / 2;
      was = hero.x;
      const above = keeper.y - lamp.row - 1;
      // The round stair needs no other way than up, or down.
      if (lost && place.screen.round) task = go(Math.abs(above) < 0.3 ? lamp.column + 0.5 : above > 0 ? 99 : -99);
      else task = way[at];
      const feet = keeper.y;

      let dodge = false;
      for (const one of arms.states) if (one.phase === 'act' && one.arm.kind === 'sweep' && Math.abs(floorUnder(place, one.arm.row, hero.x) - feet) < 0.7) {
        const [now, dt] = [sweepAt(one), 0.24];
        const speed = ((one.arm.columns[1] - one.arm.columns[0] + 1.8) / one.lasts) * (one.arm.from === 'right' ? -1 : 1);
        if (Math.abs(now + speed * dt - hero.x - hero.vx * dt) < 0.7 + hand.miss) dodge = true;
      }
      for (const { x, y, vx } of state.things) if (Math.abs(y - hero.y) < 1.4 && Math.abs(x + vx * 0.24 - hero.x - hero.vx * 0.24) < 0.75 + hand.miss) dodge = true;
      const column = task && 'climb' in task ? task.climb : -1;
      const ladder = place.ladders.find((one) => one.column === column && feet > one.top - 0.3 && feet < one.bottom + 0.3);
      const shut = arms.states.some(({ arm, phase }) => arm.kind === 'wind' && arm.columns[0] === column && arm.row === ladder?.row && (phase === 'act' || phase === 'sign'));
      seen.push({ dodge, shut });
      const known = seen.length > hand.late * 60 ? seen.shift()! : { dodge: false, shut: false };
      if (held > 0) held--;
      if (known.dodge && hero.ground) held = 12;
      if (!task) return { x: 0, jump: held > 0 };

      let [x, up, press] = [0, false, held > 0];
      const towards = (to: number, near = 0.12) => (Math.abs(to - hero.x) < near ? 0 : Math.sign(to - hero.x) * Math.min(1, Math.abs(to - hero.x) * 2.5));
      const done = () => { at++; stuck = 0; };
      stuck++;
      if ('go' in task) {
        x = towards(task.go);
        if (x === 0) done();
      } else if ('behind' in task) {
        x = task.behind;
        if (round) done();
      } else if ('jump' in task) {
        const side = Math.sign(task.to - task.jump);
        x = side;
        if ((hero.x - task.jump - hand.miss * side) * side > 0 && (hero.x - task.to) * side < 0 && (hero.ground || !hero.held || hero.vy > 0)) press = true;
        if ((hero.x - task.to) * side >= 0 && hero.ground) done();
      } else if ('climb' in task) {
        if (!ladder) x = towards(task.climb + 0.5);
        else if (hero.mode === 'ladder') up = true;
        else if (feet < ladder.top + 0.1) done();
        else if (known.shut) x = towards(ladder.x + (ladder.x < 8 ? 1.1 : -1.1), 0.3);
        else {
          x = towards(ladder.x, 0.3);
          up = x === 0;
        }
      } else if ('board' in task) {
        const one = place.level.movers![task.board];
        x = towards(task.from);
        const lift = boxOf(world, task.board);
        const side = Math.sign(lift.x + one.w / 2 - task.from);
        const ready = lift.y > task.low && lift.y < task.high && Math.abs(lift.x + one.w / 2 - task.from) < 2.6;
        if (hero.rider === task.board) done();
        else if (ready || !hero.ground) [x, press] = [hero.ground ? side : towards(lift.x + one.w / 2), hero.ground ? ready : hero.vy > 0];
      } else {
        const { leave, low, high } = task;
        const side = Math.sign(leave - hero.x);
        const lift = hero.rider >= 0 ? boxOf(world, hero.rider) : null;
        const reach = lift ? Math.abs(leave - lift.x - 1) : 0;
        if (lift && feet > low && feet < high && reach < 2.8) [x, press] = [side, Math.abs(hero.x - lift.x - 1) > 0.5];
        else if (!hero.ground) [x, press] = [towards(leave), hero.vy > 0];
        else if (!lift) done();
      }
      return { x, up, jump: press };
    },
  };
}

/** Where its way goes on from the storey where it stands: at the last ladder that begins there, or after the last one of all. */
function locate({ place: { ladders, ledges }, keeper, state: { hero } }: World, way: readonly Task[], start: number, storey: number): number {
  const under = ledges.find((one) => hero.x > one.left && hero.x < one.right && Math.abs((one.from + one.to) / 2 - keeper.y) < 0.6);
  for (let k = way.length - 1; k >= 0; k--) {
    const one = way[k];
    if (!('climb' in one)) continue;
    // On the storey of the lamp already, the ladders are behind.
    if (k >= start && Math.abs(storey - keeper.y) < 0.4) return k + 1;
    if (!ladders.some(({ column, bottom }) => column === one.climb && Math.abs(bottom - keeper.y) < 0.4)) continue;
    const before = way[k - 1];
    const beyond = under && (one.climb < under.left || one.climb >= under.right);
    // The same height, over a gap: only a jump leads there.
    if (beyond && !(before && 'jump' in before)) continue;
    return before && 'jump' in before && (hero.x - before.to) * (before.to - before.jump) < 0 ? k - 1 : k;
  }
  return start;
}

function boxOf({ place, state }: World, i: number): { x: number; y: number } {
  const mover = place.level.movers![i];
  const out = [0, 0, 0, 0, 0];
  placeMover(mover, state.steps, out);
  return { x: out[0], y: ROWS - out[1] - out[3] };
}

/**
 * The round of the browser, in turns of a direction and its seconds. Without a flame: to the wall on the left, where every try begins the same, over the
 * gap by a jump, to the ladder, up, and back to the flame on the left. With one, one turn leads to the sea from wherever a wave, a float or a ladder has
 * left it on the three lower storeys: to the right, off the ledge or to the wall; to the left and down, by the ladders and the gaps, to the wall at the
 * bottom; then to the right, into the first gap. The right of the top storey, with a lamp lit, is not led to the sea in one turn.
 */
export const roundByHand = (flame: boolean): readonly (readonly [x: number, y: number, seconds: number])[] =>
  (flame ? [[1, 0, 3], [-1, 1, 4.5], [1, 0, 1.5]] : [[-1, 0, 1.4], [1, 0, 0.95], [1, -1, 1.35], [0, -1, 2.4], [-1, 0, 1.3]]);
