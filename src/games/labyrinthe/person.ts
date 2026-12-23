/**
 * A robot with the limits of a person, to measure how hard each level is. It decides every 0.3 to 0.4 s, its finger comes 0.2 s
 * after its eyes, it only thinks about the moths a few cells away, and it is sometimes wrong.
 *
 * Like a person, it follows a way to a light it has chosen, asks for the next turn ahead of the crossing, and makes a turn and
 * the one that follows in a single movement: two presses at most per decision. It keeps flowers for when a moth is near.
 */
import { createRandom } from '../../core/random';
import { lookAt, type Look } from './bot';
import {
  ask, bfsDistances, cellIndex, createWorld, DELTA, DIRS, isOpen, LATE_TURN, OPPOSITE, queueDirection, stepWorld, walk,
  type Dir, type LevelId, type Maze, type MothKind, type Walker, type World,
} from './rules';

export const PERSON = {
  /** Seconds between two decisions: at least, at most. */
  soonest: 0.3,
  latest: 0.4,
  /** Seconds from the look to the press, and how much the finger strays from the moment it aims at. */
  lag: 0.2,
  stray: 0.04,
  /** Least time between the two presses of one movement. */
  between: 0.15,
  /** Steps along the paths beyond which a moth is not thought about. */
  sight: 7,
  /** Share of the decisions that end in a wrong way or in no press at all. */
  mistakes: 0.05,
  /** Seconds of advance wanted over a moth, and how far ahead its ways are feared. */
  margin: 0.25,
  horizon: 1.6,
  /** Seconds without a light after which it takes more and more chances, down to a fifth of the caution above, until the next light. */
  patience: 5,
};
const STEP = 1 / 60;
/** What a half-turn, a flower kept for later, and a flower under threat are worth, in steps. */
const TURN_BACK = 2.5;
const KEEP_FLOWER = 6;
const NEED_FLOWER = 5;

export interface Round { result: World['result']; seconds: number; wave: number; caught: MothKind[] }
export interface Plan { way: Dir; wait: number }
/** Seconds from the look to the first press, and the least time between two presses. */
type Hand = Pick<typeof PERSON, 'lag' | 'between'>;
/** Someone slow, or a phone that is: one decision per second, and nearly half a second from the look to the press. */
export const SLOW_PERSON: typeof PERSON = { ...PERSON, soonest: 0.9, latest: 1, lag: 0.45 };

/** Where a walker stands between two centres: the one behind it, the one it goes to, and how far past the first it is. */
function between(maze: Maze, { x: px, y: py, heading }: Walker): { behind: number; ahead: number; past: number } {
  const { x, y } = DELTA[heading];
  const along = px * x + py * y;
  const past = along - Math.floor(along + 1e-6);
  const behind = cellIndex(maze.cols, Math.round(px - x * past), Math.round(py - y * past));
  return past < 1e-3 ? { behind, ahead: behind, past: 0 } : { behind, ahead: behind + x + y * maze.cols, past };
}

/** The press that keeps a walker on its way through `cells`, and how far it walks before it; null when there is none to make. */
function pressAlong(maze: Maze, p: Walker, cells: readonly number[]): { way: Dir; cells: number } | null {
  const open = (cell: number, dir: Dir) => isOpen(maze, cell % maze.cols, Math.floor(cell / maze.cols), dir);
  const { behind, ahead, past } = between(maze, p);
  const back = OPPOSITE[p.heading];
  const from = cells.indexOf(ahead);
  if (from === -1 || (past > 0 && cells[from + 1] === behind)) return past > 0 && cells.includes(behind) && p.desired !== back ? { way: back, cells: 0 } : null;
  const dirs = cells.slice(from + 1).map((cell, i) => DIRS.find((dir) => cells[from + i] + DELTA[dir].x + DELTA[dir].y * maze.cols === cell)!);
  const turn = dirs.findIndex((dir) => dir !== p.heading);
  const until = turn === -1 ? dirs.length : turn;
  /** The last crossing before the turn that opens `way`: a press must come after it, or it would be taken there. */
  const early = (way: Dir) => {
    for (let i = until - 1; i >= 0; i--) if (open(cells[from + i], way)) return i;
    return -1;
  };
  const strayed = p.desired !== p.heading && early(p.desired) >= 0;
  if (turn === -1) return strayed ? { way: p.heading, cells: 0 } : null;
  const way = dirs[turn];
  const last = early(way);
  let wait = 0;
  if (last >= 0) wait = (past > 0 ? 1 - past : 0) + last + (last === turn - 1 ? 0.12 : LATE_TURN + 0.08);
  else if (past > 0 && past <= LATE_TURN && way !== back && open(behind, way) && !open(ahead, way)) wait = LATE_TURN + 0.05 - past;
  if (wait > 0 && strayed) return { way: p.heading, cells: 0 };
  return way === p.desired && wait === 0 ? null : { way, cells: wait };
}

/**
 * The next presses, none when the way asked for is still the right one. `aim` is the light chosen last time, and `coming` the
 * press that the finger is already making. `caution` goes from 1, careful, to 0, heedless of the moths. `wait` of a press counts
 * from the moment the finger can arrive. The browser script uses it too, with the pace of its machine and without the flowers.
 */
export function plan(
  look: Look, bonuses: readonly boolean[], aim: number, coming: Plan | null, caution: number, { lag, between: rest }: Hand = PERSON,
): { presses: Plan[]; aim: number } {
  const { maze, speed, moths, lights } = look;
  const p = { ...look.firefly };
  const { cols } = maze;
  // Where it will be when the finger arrives.
  walk(maze, p, speed * (coming?.wait ?? lag));
  if (coming) {
    ask(maze, p, coming.way);
    walk(maze, p, speed * (lag - coming.wait));
  }
  const step = (cell: number, dir: Dir) => cell + DELTA[dir].x + DELTA[dir].y * cols;
  const open = (cell: number, dir: Dir) => isOpen(maze, cell % cols, Math.floor(cell / cols), dir);

  const here = bfsDistances(maze, cellIndex(cols, Math.round(p.x), Math.round(p.y)));
  const taken = new Float64Array(maze.open.length).fill(Number.POSITIVE_INFINITY);
  let threat = false;
  for (const moth of moths) {
    const cell = cellIndex(cols, Math.round(moth.x), Math.round(moth.y));
    if (here[cell] > PERSON.sight) continue;
    const wait = Math.max(0, moth.wait - lag);
    if (wait === 0) threat ||= here[cell] <= 5;
    const dist = bfsDistances(maze, cell);
    for (let at = 0; at < taken.length; at++) taken[at] = Math.min(taken[at], wait + Math.max(0, dist[at] - 0.7) / moth.speed);
  }

  // Where the way can start: the next centre, or the one behind after a half-turn.
  const { behind, ahead, past } = between(maze, p);
  const centred = past === 0;
  const ways = new Map<number, { cost: number; from: number }>();
  const queue: { cell: number; walked: number }[] = [];
  const visit = (cell: number, walked: number, cost: number, from: number) => {
    const known = ways.get(cell);
    if (known && known.cost <= cost) return;
    const time = walked / speed;
    if (time < PERSON.horizon * caution && taken[cell] - time < PERSON.margin * caution) return;
    ways.set(cell, { cost, from });
    queue.push({ cell, walked });
  };
  visit(ahead, centred ? 0 : 1 - past, centred ? 0 : 1 - past, -1);
  if (!centred) visit(behind, past, past + TURN_BACK, -1);
  let best = -1;
  let value = Number.POSITIVE_INFINITY;
  let safest = -1;
  let widest = Number.NEGATIVE_INFINITY;
  while (queue.length > 0) {
    let first = 0;
    for (let i = 1; i < queue.length; i++) if (ways.get(queue[i].cell)!.cost < ways.get(queue[first].cell)!.cost) first = i;
    const { cell, walked } = queue.splice(first, 1)[0];
    const { cost } = ways.get(cell)!;
    if (cost > value + 4) break;
    const advance = Math.min(9, taken[cell] - walked / speed) - 0.01 * cost;
    if (advance > widest) [widest, safest] = [advance, cell];
    if (lights[cell]) {
      const left = DIRS.filter((dir) => open(cell, dir) && lights[step(cell, dir)]).length;
      // A light left alone costs a long way back: take it on the way.
      const worth = cost - (left === 0 ? 2 : 0) - (cell === aim ? 1.5 : 0)
        + (bonuses[cell] ? (threat ? -NEED_FLOWER : KEEP_FLOWER) : 0);
      if (worth < value) [value, best] = [worth, cell];
    }
    for (const dir of DIRS) {
      if (open(cell, dir)) visit(step(cell, dir), walked + 1, cost + 1 + (centred && cell === ahead && dir === OPPOSITE[p.heading] ? TURN_BACK : 0), cell);
    }
  }
  const goal = best === -1 ? safest : best;
  if (goal === -1) {
    // Shut in from both sides: away from the nearest moth, whatever comes.
    const ways2 = centred ? DIRS.filter((dir) => open(ahead, dir)) : [p.heading, OPPOSITE[p.heading]];
    const room = (dir: Dir) => taken[centred ? step(ahead, dir) : dir === p.heading ? ahead : behind];
    const way = ways2.reduce((a, b) => (room(b) > room(a) ? b : a));
    return { presses: [{ way, wait: 0 }], aim: -1 };
  }

  const cells: number[] = [];
  for (let at = goal; at !== -1; at = ways.get(at)!.from) cells.unshift(at);
  const presses: Plan[] = [];
  for (let wait = 0; presses.length < 2; ) {
    const press = pressAlong(maze, p, cells);
    if (!press) break;
    wait += press.cells / speed;
    presses.push({ way: press.way, wait });
    walk(maze, p, press.cells);
    ask(maze, p, press.way);
    walk(maze, p, rest * speed);
    wait += rest;
  }
  return { presses, aim: goal };
}

export function playRound(seed: number, level: LevelId, most = 420, person = PERSON): Round {
  const world = createWorld(createRandom(seed), level);
  const hand = createRandom(seed * 77 + 5);
  const caught: MothKind[] = [];
  let presses: { at: number; way: Dir }[] = [];
  let aim = -1;
  let gathered = 0;
  let since = 0;
  let next = 0;
  let seconds = 0;
  for (; world.phase !== 'over' && seconds < most; seconds += STEP) {
    while (presses.length > 0 && presses[0].at <= seconds) queueDirection(world, presses.shift()!.way);
    if (seconds >= next && (world.phase === 'playing' || world.phase === 'ready')) {
      next = seconds + person.soonest + (person.latest - person.soonest) * hand();
      // A press on its way cannot be taken back; a later one is thought over again.
      presses = presses.filter(({ at }) => at < seconds + person.lag);
      const coming = presses.at(-1);
      const thought = plan(lookAt(world), world.bonuses, aim, coming ? { way: coming.way, wait: coming.at - seconds } : null, Math.max(0.2, Math.min(1, 1.5 - (seconds - since) / (2 * PERSON.patience))), person);
      aim = thought.aim;
      const wrong = hand() < PERSON.mistakes;
      const slip = DIRS[Math.floor(hand() * DIRS.length)];
      const stray = PERSON.stray * 2 * (hand() - 0.5);
      const at = seconds + person.lag;
      if (wrong) {
        if (hand() < 0.5) presses.push({ at, way: slip });
      } else if (thought.presses.length > 0) for (const { way, wait } of thought.presses) presses.push({ at: at + Math.max(0, wait + stray), way });
      else if (world.phase === 'ready') presses.push({ at, way: world.player.heading });
    }
    if (world.totalCollected !== gathered || world.phase !== 'playing') [gathered, since] = [world.totalCollected, seconds];
    const before = world.phase;
    stepWorld(world, STEP);
    if (world.phase === 'caught' && before !== 'caught' && world.caughtBy) caught.push(world.caughtBy);
  }
  return { result: world.result, seconds, wave: world.wave, caught };
}
