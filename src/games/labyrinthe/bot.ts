/**
 * A robot that plays like a patient child: it looks at the garden, asks for one way, then looks away for a while.
 *
 * `decide` searches the shortest row of wishes, one per look, that leads to a light, with the real walk of the rules and
 * around the moths. It holds nothing between two looks, so a late look or a lost touch costs a detour, never the round.
 * It serves the unit tests; the win rates use the robot of `person.ts`, and the browser script the way of `route.ts`.
 */
import {
  ask, bfsDistances, cellIndex, DELTA, DIRS, isOpen, mothSpeed, OPPOSITE, playerSpeed, walk, type Dir, type Maze, type Walker, type World,
} from './rules';

/** What can be seen of a round. */
export interface Look {
  maze: Maze;
  firefly: Walker;
  /** Cells per second. */
  speed: number;
  lights: readonly boolean[];
  /** `wait` is how long the moth stays harmless: in its nest, or asleep by a flower. */
  moths: readonly { x: number; y: number; speed: number; wait: number }[];
}

export function lookAt(world: World): Look {
  return {
    maze: world.maze,
    firefly: { ...world.player },
    speed: playerSpeed(world),
    lights: [...world.lights],
    moths: world.moths.map((moth) => ({
      x: moth.x,
      y: moth.y,
      speed: mothSpeed(world, moth),
      wait: moth.state === 'nest' ? Math.max(0, moth.releaseAt - world.playTime) : world.bonusTimeLeft,
    })),
  };
}

/** Seconds of advance kept over a moth. */
const MARGIN = 0.12;
/**
 * Seconds ahead for which every way of a moth is feared. Later, it will probably be elsewhere, and there will be another look:
 * fearing it for longer keeps the robot waiting in a corner while a moth strolls in front of it.
 */
const HORIZON = 0.8;
/** Seconds without a new light before another rhythm is planned for: it breaks any coming and going. */
const BORED = 4;
const RHYTHMS = [1, 0.6, 1.3] as const;
/**
 * Seconds that a half-turn has to save: between two lights as far as each other, the robot keeps the way it goes. It counts
 * whenever the half-turn is made, or putting it off until the next look would always seem better.
 */
const TURN_BACK = 0.8;
/** Seconds that standing until the next look has to save, for the same reason: a better moment would always seem to come. */
const STANDING = 1;
/** Seconds by which another light can be further than the nearest one and still be the first to fetch. */
const DETOUR = 1;
/** Longest step of a trial walk, in cells. */
const TRIAL = 0.25;
/** Places tried before giving up. */
const PATIENCE = 12000;

/** A wish, and the seconds to wait before asking for it. */
export interface Press { way: Dir; wait: number }

/**
 * Somewhere the firefly can be when the robot looks again, the first press that leads there, and whether that takes a
 * half-turn or starts with standing still. */
interface Place { at: Walker; first: Press; time: number; turnedBack: boolean; stood: boolean }

/** Seconds between two moments a player could choose for a press. */
const MOMENT = 0.1;

/**
 * The child who decides at a fixed rhythm: gives the way to ask for at each look, `pause` being the seconds until the next one,
 * and presses at once, even when a little later would be better. It only remembers its usual rhythm and
 * for how long it has gathered nothing: the plan itself is made again from what is seen.
 */
export function createRobot(): (look: Look, pause: number) => Dir {
  let usual = 0;
  let left = -1;
  let idle = 0;
  return (look, pause) => {
    const count = look.lights.filter(Boolean).length;
    idle = count === left ? idle + pause : 0;
    left = count;
    usual = usual === 0 ? pause : usual + (pause - usual) * 0.1;
    return decide(look, pause, usual * RHYTHMS[Math.floor(idle / BORED) % RHYTHMS.length]).way;
  };
}

/**
 * The best press, knowing that nothing else can be asked for during `pause` seconds after it, then only every `later` seconds.
 * It is made at once, or after `patience` seconds at most.
 */
export function decide({ maze, firefly, speed, lights, moths }: Look, pause: number, later: number, patience = 0): Press {
  const { cols, rows } = maze;
  // The soonest any moth could be at each cell, whatever way it takes.
  const taken = new Float64Array(cols * rows).fill(Number.POSITIVE_INFINITY);
  for (const moth of moths) {
    const dist = bfsDistances(maze, cellIndex(cols, Math.round(moth.x), Math.round(moth.y)));
    for (let cell = 0; cell < taken.length; cell++) {
      if (dist[cell] >= 0) taken[cell] = Math.min(taken[cell], moth.wait + Math.max(0, dist[cell] - 0.5) / moth.speed);
    }
  }
  const rests = new Map<number, number>();
  /** Cells to walk for all the other lights after this one, going each time to the nearest: a light left alone costs a long way back. */
  const rest = (from: number): number => {
    let total = rests.get(from);
    if (total !== undefined) return total;
    total = 0;
    const left = [...lights];
    left[from] = false;
    let cell: number | null = from;
    while (cell !== null) {
      const steps: Map<number, number> = new Map([[cell, 0]]);
      cell = null;
      for (const [at, distance] of steps) {
        if (left[at]) {
          left[at] = false;
          total += distance;
          cell = at;
          break;
        }
        for (const dir of DIRS) {
          const next = at + DELTA[dir].x + DELTA[dir].y * cols;
          if (isOpen(maze, at % cols, Math.floor(at / cols), dir) && !steps.has(next)) steps.set(next, distance + 1);
        }
      }
    }
    rests.set(from, total);
    return total;
  };

  const seen = new Set<string>();
  const stay: Press = { way: firefly.desired, wait: 0 };
  let best: Press | null = null;
  let soonest = Number.POSITIVE_INFINITY;
  /** When the nearest light can be reached. */
  let reached = Number.POSITIVE_INFINITY;
  /** What keeps the most advance over the moths, for want of a light within safe reach. */
  let shelter = stay;
  let widest = Number.NEGATIVE_INFINITY;

  /** Walks for `seconds` from a place. Returns the least advance over a moth, and notes the first light on the way. */
  const go = (trial: Walker, time: number, seconds: number, first: Press, turnedBack: boolean, stood: boolean): number => {
    let advance = Number.POSITIVE_INFINITY;
    for (let walked = 0; walked < seconds * speed - 1e-9; ) {
      const step = Math.min(TRIAL, seconds * speed - walked);
      walk(maze, trial, step);
      walked += step;
      const cell = cellIndex(cols, Math.round(trial.x), Math.round(trial.y));
      const now = time + walked / speed;
      advance = Math.min(advance, taken[cell] - now);
      if (now < HORIZON && advance < MARGIN) break;
      if (!lights[cell]) continue;
      const cost = now + rest(cell) / speed + (turnedBack ? TURN_BACK : 0) + (stood ? STANDING : 0);
      reached = Math.min(reached, now);
      if (cost < soonest - 1e-6) {
        soonest = cost;
        best = first;
      }
      // What it does after a light is for the next look.
      break;
    }
    return advance;
  };
  /** The present wish first: it wins the ties, so the robot does not hesitate between two ways. */
  const wishes = ({ desired }: Walker): Dir[] => [desired, ...DIRS.filter((dir) => dir !== desired)];

  let places: Place[] = [];
  const keep = (place: Place, into: Place[]) => {
    const { at, turnedBack, stood } = place;
    const key = `${Math.round(at.x * 8)},${Math.round(at.y * 8)},${at.heading},${at.desired},${turnedBack},${stood}`;
    if (seen.has(key)) return;
    seen.add(key);
    into.push(place);
  };
  for (let wait = 0; wait <= patience + 1e-9; wait += MOMENT) {
    const before = { ...firefly };
    const waited = go(before, 0, wait, stay, false, false);
    for (const way of wishes(before)) {
      const trial = { ...before };
      const turnedBack = way === OPPOSITE[trial.heading];
      ask(maze, trial, way);
      const first = { way, wait };
      const advance = Math.min(waited, go(trial, wait, pause, first, turnedBack, false));
      const stood = trial.x === firefly.x && trial.y === firefly.y;
      if (advance > widest + 1e-6) {
        widest = advance;
        shelter = first;
      }
      if (advance >= MARGIN || wait + pause >= HORIZON) keep({ at: trial, first, time: wait + pause, turnedBack, stood }, places);
    }
  }
  while (places.length > 0 && seen.size < PATIENCE && Math.min(...places.map(({ time }) => time)) < reached + DETOUR) {
    const next: Place[] = [];
    for (const { at, first, time, turnedBack, stood } of places) {
      for (const way of wishes(at)) {
        const trial = { ...at };
        const back = turnedBack || way === OPPOSITE[at.heading];
        ask(maze, trial, way);
        const advance = go(trial, time, later, first, back, stood);
        if (advance >= MARGIN || time >= HORIZON) keep({ at: trial, first, time: time + later, turnedBack: back, stood }, next);
      }
    }
    places = next;
  }
  return best ?? shelter;
}
