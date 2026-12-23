/**
 * The way through a whole garden, for the browser script: every light, in few steps, with turns that a finger can ask for in time.
 *
 * A press is kept until its way opens. So a turn has a window: after the last crossing that would take it too early, and before its own.
 * A way with wide windows is worth more than a way with one step less: a turn that is missed costs several steps.
 */
import { DELTA, DIRS, isOpen, LATE_TURN, OPPOSITE, type Dir, type Maze, type Walker } from './rules';

/** What the way is for. Lengths are in cells: what the firefly walks in that time. */
export interface Garden {
  maze: Maze;
  lights: readonly boolean[];
  firefly: Walker;
  /** It waits for a first press, or for the end of a rest that lasts this long; null while it flies. */
  waits: 'press' | number | null;
  /** Whether a moth is dangerously near a place, after the time given: null when there is none to fear. */
  danger: ((x: number, y: number, time: number) => boolean) | null;
}

/** What the finger can do, in cells too. */
export interface Finger {
  /** From now to the first press that it can give. */
  soon: number;
  /** Between two presses. */
  between: number;
  /** How far from the moment it aims at a press can fall. */
  stray: number;
}

/** `at` is what the firefly has walked by then; under 0 while it still waits. `back` is a half-turn, on the spot. */
export interface Press { way: Dir; at: number; back: boolean }
export interface Route {
  /** The cells in order, the one behind the firefly first when it is between two of them. */
  cells: number[];
  /** What the firefly has already walked from the first cell. */
  walked: number;
  presses: Press[];
}

/** Ways compared at each step. More of them gain less than one step. */
const WIDTH = 500;
/** What a press without any margin costs, in steps, then a moth on the way, a half-turn, and a group of lights left apart. */
const MISSED = 7;
const MOTH = 12;
const HALF_TURN = 1;
const APART = 1.6;

interface Node {
  cell: number;
  /** Indices in DIRS. */
  heading: number;
  desired: number;
  /** When it is there, when it leaves on this way, and what it has walked by then. */
  time: number;
  leaves: number;
  walked: number;
  /** When the last turn was taken, and when the last press was given. */
  turned: number;
  pressed: number;
  cost: number;
  /** The lights left, 30 cells in each number. */
  low: number;
  high: number;
  from: Node | null;
  press: Press | null;
}

const HALF = 30;

export function planRoute({ maze, lights, firefly, waits, danger }: Garden, { soon, between, stray }: Finger): Route | null {
  const { cols, rows } = maze;
  const count = cols * rows;
  const step = DIRS.map((dir) => DELTA[dir].x + DELTA[dir].y * cols);
  const back = DIRS.map((dir) => DIRS.indexOf(OPPOSITE[dir]));
  const open = Array.from({ length: count }, (_, cell) => DIRS.map((dir) => isOpen(maze, cell % cols, Math.floor(cell / cols), dir)));
  const near = open.map((ways, cell) => ways.flatMap((way, dir) => (way ? [cell + step[dir]] : [])));
  const lit = (low: number, high: number, cell: number) => ((cell < HALF ? low >> cell : high >> (cell - HALF)) & 1) === 1;
  const steps = near.map((_, from) => {
    const all = new Int32Array(count).fill(-1);
    all[from] = 0;
    for (const queue = [from]; queue.length > 0; ) {
      const cell = queue.shift()!;
      for (const next of near[cell]) if (all[next] === -1) [all[next]] = [all[cell] + 1, queue.push(next)];
    }
    return all;
  });

  /** At least what is left to walk, more or less: each light is a step, and each group of lights apart is a way to it. */
  const rests = new Map<string, { left: number; groups: number }>();
  const rest = ({ cell, low, high }: Pick<Node, 'cell' | 'low' | 'high'>): number => {
    const key = `${low},${high}`;
    let known = rests.get(key);
    if (!known) {
      known = { left: 0, groups: 0 };
      const seen = new Uint8Array(count);
      for (let first = 0; first < count; first++) {
        if (seen[first] || !lit(low, high, first)) continue;
        known.groups++;
        seen[first] = 1;
        for (const queue = [first]; queue.length > 0; known.left++) {
          for (const next of near[queue.pop()!]) if (!seen[next] && lit(low, high, next)) [seen[next]] = [1, queue.push(next)];
        }
      }
      rests.set(key, known);
    }
    if (known.left === 0) return 0;
    let nearest = count;
    for (let at = 0; at < count; at++) if (lit(low, high, at)) nearest = Math.min(nearest, steps[cell][at]);
    return known.left + nearest - 1 + APART * (known.groups - 1);
  };

  const arrive = (node: Node): Node => {
    const { cell } = node;
    if (cell < HALF) node.low &= ~(1 << cell);
    else node.high &= ~(1 << (cell - HALF));
    if (danger?.(cell % cols, Math.floor(cell / cols), node.time)) node.cost += MOTH;
    return node;
  };

  const { x, y } = DELTA[firefly.heading];
  const along = firefly.x * x + firefly.y * y;
  const past = along - Math.floor(along + 1e-6) < 1e-3 ? 0 : along - Math.floor(along);
  const behind = Math.round(firefly.y - y * past) * cols + Math.round(firefly.x - x * past);
  const heading = DIRS.indexOf(firefly.heading);
  let [low, high] = [0, 0];
  for (let cell = 0; cell < count; cell++) {
    if (lights[cell] && cell < HALF) low |= 1 << cell;
    else if (lights[cell]) high |= 1 << (cell - HALF);
  }
  const start = {
    heading, desired: DIRS.indexOf(firefly.desired), leaves: 0, turned: Number.NEGATIVE_INFINITY, pressed: soon - between, cost: 0, low, high, from: null, press: null,
  };
  let level: Node[] = [];
  if (past === 0) {
    const time = typeof waits === 'number' ? waits : 0;
    level.push({ ...start, cell: behind, time, leaves: time, walked: 0 });
  } else {
    level.push(arrive({ ...start, cell: behind + step[heading], time: 1 - past, leaves: 1 - past, walked: 1 - past }));
    if (soon < 1 - past) {
      const turned = back[heading];
      level.push(arrive({
        ...start, cell: behind, heading: turned, desired: turned, time: past + 2 * soon, leaves: past + 2 * soon, walked: past + 2 * soon, turned: soon, pressed: soon, cost: HALF_TURN + 2 * soon + 2 * past - 1,
        press: { way: DIRS[turned], at: soon, back: true },
      }));
    }
  }

  let best: Node | null = null;
  for (let depth = 0; depth < 4 * count && level.length > 0; depth++) {
    const next = new Map<string, { node: Node; value: number }>();
    for (const node of level) {
      if (node.low === 0 && node.high === 0) {
        if (!best || node.cost < best.cost) best = node;
        continue;
      }
      const { cell, heading: ahead, desired, time, walked } = node;
      const first = node.from === null && past === 0;
      const ways = open[cell];
      // What it does by itself: the way asked for, then straight on, or it stands there.
      const alone = first && waits === 'press' ? -1 : ways[desired] ? desired : ways[ahead] ? ahead : -1;
      for (let way = 0; way < DIRS.length; way++) {
        if (!ways[way] || (way === back[ahead] && way !== alone && !(first && (alone === -1 || waits !== null)))) continue;
        let [at, wait, lost] = [node.pressed, 0, 0];
        let press: Press | null = null;
        if (way !== alone) {
          // After the turn before it, and after the last crossing that opens that way too.
          let after = node.turned;
          for (let one = node.from, then = cell; one && one.leaves >= node.turned; then = one.cell, one = one.from) {
            if (!open[one.cell][way]) continue;
            // Right after a crossing, a press still counts for it when the next cell does not open that way: the firefly steps back.
            after = Math.max(after, one.leaves + (open[then][way] ? 0 : LATE_TURN));
            break;
          }
          // A little too late is still in time when the next cell does not open that way.
          const beyond = way !== ahead && alone === ahead && !open[cell + step[ahead]][way] ? LATE_TURN - 0.05 : 0;
          const until = alone === -1 ? Number.POSITIVE_INFINITY : time + beyond;
          at = Math.max(node.pressed + between, Math.min(after + 1.5 * stray, (after + time) / 2));
          if (at >= until) continue;
          lost = (MISSED * (Math.max(0, stray - (at - after)) + Math.max(0, stray - (until - at)))) / stray;
          wait = Math.max(0, at - time);
          press = { way: DIRS[way], at: walked + Math.min(0, at - time), back: false };
        }
        const other = arrive({
          cell: cell + step[way], heading: way, desired: press ? way : desired, time: time + wait + 1, walked: walked + 1,
          turned: way === ahead && !press ? node.turned : time + wait, pressed: at, cost: node.cost + 1 + wait + lost, low: node.low, high: node.high, from: wait > 0 ? { ...node, leaves: time + wait } : node, press, leaves: time + wait + 1,
        });
        const value = other.cost + rest(other);
        if (best && value >= best.cost) continue;
        const key = `${other.cell},${way},${other.low},${other.high}`;
        const same = next.get(key);
        if (!same || value < same.value) next.set(key, { node: other, value });
      }
    }
    level = [...next.values()].sort((a, b) => a.value - b.value).slice(0, WIDTH).map(({ node }) => node);
  }
  if (!best) return null;

  const cells: number[] = [];
  const presses: Press[] = [];
  for (let node: Node | null = best; node; node = node.from) {
    cells.unshift(node.cell);
    if (node.press) presses.unshift(node.press);
  }
  if (past > 0) cells.unshift(presses[0]?.back ? behind + step[heading] : behind);
  return { cells, walked: past, presses };
}

/**
 * How far along the route the firefly is, in what it has walked since the plan; null when it is not on it. `from` is the last answer:
 * the way can cross itself.
 */
export function placeOn({ cells, walked }: Route, { cols }: Maze, { x, y }: Walker, from: number): number | null {
  for (let i = Math.max(0, Math.floor(from + walked - 0.02)); i < cells.length; i++) {
    if (i > from + walked + 4) return null;
    const [ax, ay] = [cells[i] % cols, Math.floor(cells[i] / cols)];
    const to = cells[Math.min(cells.length - 1, i + 1)];
    const [bx, by] = [to % cols, Math.floor(to / cols)];
    const share = (x - ax) * (bx - ax) + (y - ay) * (by - ay);
    if (share >= -1e-6 && share <= 1 + 1e-6 && Math.abs(ax + (bx - ax) * share - x) + Math.abs(ay + (by - ay) * share - y) < 1e-3) return i + share - walked;
  }
  return null;
}
