/**
 * The landscape as a list of toys to draw, the same for both views: the obstacle, the snails, what was written, and the way past. All
 * is in metres: x to the right, z towards the player, `lift` above the ground.
 */
import type { Paint } from '../../gl3d/toys/paints';
import type { Toy } from '../../gl3d/toys/toy';
import { BEAR, BUSH, CLOUD, DROP, EYES, FLOWER, PLATE, PUFF, RAIN_CLOUD, SHELF, SIGN, SNAILS, TOYS, WALL, WALL_HEIGHT } from './art';
import { gardenSpot, growsAt, GUESTS, rowsFor, SHELF_Z, stepFor } from './garden';
import type { Target } from './layout';
import { isFollowed, type State, type Thought } from './rules';
import type { ObstacleId, Thing, ToyName } from './words';

export interface Actor { toy: Toy; x: number; z: number; lift: number; scale: number; turn: number; wide: number; tall: number }

/** A thing that stays in the landscape, for as long as the obstacle does. */
export interface Standing { readonly thing: Thing; readonly spot: number; age: number; hop: number }

/** A piece of wood with letters, on the tray, on the rail or between them: its centre and its size. */
export interface Tile { x: number; y: number; width: number; height: number; /** On the rail: 1. */ set: number }

/** What is on screen now. The game changes it, the views only read it. */
export interface Shown {
  state: State;
  /** Null: the garden of the end. */
  obstacle: ObstacleId | null;
  /** From 0 to 1: the obstacle grows and the snail comes. */
  entering: number;
  /** What the snail thinks of: null while its bubble is closed, and once the round is over. */
  thought: Thought | null;
  /** On the rail: one for each piece of the word of the thought, or two before the hint; one more while a third piece is on two of them, none while the snail goes past. */
  boxes: number;
  /** On the tray. */
  pieces: readonly string[];
  tiles: readonly Tile[];
  /** Where the tiles go. With less movement, they are drawn there at once. */
  goals: readonly Tile[];
  focus: Target | null;
  pressed: Target | null;
  /** What the snail uses to get past, and for how many seconds. */
  used: Thing | null;
  passing: number;
  /** This way past gives the star of the obstacle. */
  star: boolean;
  standing: Standing[];
  /** Word written under a thing, or on a cloud when it has no drawing. */
  label: { readonly word: string; readonly plain: string; /** From the start of the word to the middle of the letter that lacked its accent, or -1. */ readonly mark: number; readonly accent: string; readonly where: 'thing' | 'cloud' | Standing; age: number } | null;
  /** The pieces of the last word, while they are read again. */
  echo: { readonly picked: readonly number[]; readonly kind: 'word' | 'nothing' | 'backwards'; age: number } | null;
  /** Seconds since a word that did not help, or -1. */
  doubt: number;
  /** Seconds since a puff of smoke, or -1. */
  smoke: number;
  /** Seconds since the garden is there. */
  garden: number;
  time: number;
}

export const PASS = 2.6;
/** Before that, the thing has just appeared: a touch does not end it. */
export const POP = 0.45;
/** Where the snail waits, then the one behind it. */
export const FRONT = -1.7;
const BEHIND = -3.05;
/** Near the player, so that the thought has room between the head and the message of the page; then the depth of the way past. */
const WAIT = 0.85;
const WAY = 0.1;
export const RIVER = { left: 0.2, right: 2.1 };
export const ROAD = { back: -0.6, front: 0.72 };
/** The front of the board, and its back, where the sky stands. */
export const BOARD = { back: -2.75, front: 1.15 };
/** Beside the way: where things that do not help stay, x and z. One for each thing that an obstacle can have: see garden.test.ts. None is under the thought. */
export const SPOTS = [[3.3, -2.25], [3.1, -0.65], [3.1, 0.95], [-3.1, -2.15], [2.18, -2.25]] as const;
export const SMALL = 0.66;

const part = (time: number, from: number, to: number) => Math.min(1, Math.max(0, (time - from) / (to - from)));
const soft = (t: number) => t * t * (3 - 2 * t);
const mixed = (from: number, to: number, t: number) => from + (to - from) * t;
const arc = (t: number) => 4 * t * (1 - t);
/** Grows from nothing, a little too much, then settles. */
const pop = (time: number) => {
  const t = part(time, 0, 0.4);
  return t < 1 ? Math.sin(t * Math.PI * 0.62) / Math.sin(Math.PI * 0.62) : 1;
};

const pool: Actor[] = Array.from({ length: 64 }, () => ({ toy: PUFF, x: 0, z: 0, lift: 0, scale: 1, turn: 0, wide: 1, tall: 1 }));
export interface Stage { readonly actors: readonly Actor[]; count: number; /** Light in the night, from 0 to 1. */ glow: number }
/** One stage, written again at each frame. */
const stage: Stage = { actors: pool, count: 0, glow: 0 };
const add = (toy: Toy, x: number, z: number, lift = 0, scale = 1, turn = 0, wide = 1, tall = 1): Actor => {
  const actor = pool[stage.count];
  if (stage.count < pool.length - 1) stage.count++;
  actor.toy = toy;
  actor.x = x;
  actor.z = z;
  actor.lift = lift;
  actor.scale = scale;
  actor.turn = turn;
  actor.wide = wide;
  actor.tall = tall;
  return actor;
};

/** Height of a back, a roof or a saddle. */
const SADDLES: Partial<Record<ToyName, number>> = { truck: 1.3, van: 1.3, train: 1.24, car: 0.9, boat: 0.5, raft: 0.36, canoe: 0.42 };
const HANGS: Partial<Record<ToyName, true>> = { moon: true, star: true, light: true };

/** Place of the thing that helps, and of the snail that uses it. */
const place = { x: 0, z: 0, lift: 0, scale: 1, turn: 0 };
const rider = { x: FRONT, z: WAIT, lift: 0, turn: 0, crawl: 0 };
const bear = { x: 1.2, z: -0.25, lift: 0 };
const OUT = 4.6;

function pass(obstacle: ObstacleId, toy: ToyName, t: number): void {
  place.z = 0;
  place.lift = place.turn = 0;
  place.scale = pop(t);
  rider.lift = rider.turn = rider.crawl = 0;
  const walk = (from: number, start: number, end: number) => {
    const way = part(t, start, end);
    rider.x = mixed(from, OUT, way * way * 0.4 + way * 0.6);
    rider.crawl = way > 0 ? 1 : 0;
  };
  if (obstacle === 'riviere' && toy === 'bridge') {
    place.x = 1.15;
    place.scale *= 1.2;
    walk(FRONT, POP, PASS);
    if (rider.x > -0.1 && rider.x < 2.4) rider.lift = 0.72 * Math.sin((Math.PI * (rider.x + 0.1)) / 2.5);
  } else if (obstacle === 'riviere') {
    const ride = soft(part(t, 0.85, 1.6));
    place.x = mixed(0.75, 1.55, ride);
    place.lift = -0.1 + Math.sin(t * 7) * 0.03;
    place.turn = Math.sin(t * 5) * 0.03;
    if (t < 1.65) {
      const jump = part(t, POP, 0.85);
      rider.x = mixed(FRONT, place.x, jump);
      rider.lift = arc(jump) * 0.9 + jump * (SADDLES[toy] ?? 0.5);
    } else {
      const jump = part(t, 1.65, 2);
      rider.x = mixed(1.55, 2.8, jump);
      rider.lift = arc(jump) * 0.7 + (1 - jump) * (SADDLES[toy] ?? 0.5);
      if (t > 2) walk(2.8, 2, PASS);
    }
  } else if (obstacle === 'mur') {
    place.x = toy === 'ladder' || toy === 'rope' || toy === 'chair' ? 0.28 : -0.2;
    place.z = 0.35;
    const climb = soft(part(t, 0.75, 1.35));
    const over = part(t, 1.35, 1.9);
    if (t < 0.75) {
      rider.x = mixed(FRONT, -0.5, part(t, POP, 0.75));
      rider.crawl = 1;
    } else if (t < 1.35) {
      rider.x = mixed(-0.5, 0.75, climb * climb);
      rider.lift = climb * (WALL_HEIGHT + 0.05);
      rider.turn = arc(climb) * 0.7;
    } else {
      rider.x = mixed(0.75, 2.7, over);
      rider.lift = (WALL_HEIGHT + 0.05) * (1 - over * over) + arc(over) * 0.3;
      if (t > 1.9) walk(2.7, 1.9, PASS);
    }
  } else if (obstacle === 'nuit') {
    const high = HANGS[toy];
    place.x = high ? 0.35 : 0.3;
    place.z = high ? -1.7 : 0.72;
    place.lift = high ? 2.1 + Math.sin(t * 2) * 0.05 : 0;
    walk(FRONT, 0.9, PASS);
  } else if (obstacle === 'pluie') {
    walk(FRONT, 0.95, PASS);
    const down = part(t, POP, 0.85);
    place.x = rider.x - 0.12;
    place.lift = mixed(2.3, 1.12, down * down);
    place.scale *= 0.86;
  } else if (obstacle === 'ours') {
    const fly = soft(part(t, POP, 0.95));
    place.x = mixed(-0.35, 1.16, fly);
    place.z = mixed(0.55, 0.5, fly);
    place.lift = arc(fly) * 0.6 + fly * 1.25;
    place.scale *= t < 0.95 ? 1 - 0.7 * fly : 0;
    const back = soft(part(t, 1, 1.5));
    bear.x = mixed(1.2, 1.7, back);
    bear.z = mixed(-0.25, -1.7, back);
    bear.lift = t > 1 && t < 2 ? arc(((t - 1) * 3) % 1) * 0.4 : 0;
    walk(FRONT, 1.15, PASS);
  } else {
    const drive = part(t, 0.95, 2.4);
    place.x = mixed(-0.35, OUT + 0.4, drive * drive);
    place.lift = drive > 0 ? Math.abs(Math.sin(t * 22)) * 0.04 : 0;
    const jump = part(t, POP, 0.85);
    rider.x = jump < 1 ? mixed(FRONT, place.x - 0.16, jump) : place.x - 0.16;
    rider.lift = arc(jump) * 0.9 + jump * (SADDLES[toy] ?? 1) + place.lift;
  }
}

/** Toy, x, z and scale, then the spot where it grows, if it is one: it leaves its place to what is written there. */
const SCENERY: readonly (readonly [Toy, number, number, number, number?])[] = [
  [FLOWER, 3.3, 0.7, 0.9, 2], [FLOWER, -3.6, -1.1, 0.8], [FLOWER, 2.9, -2.15, 0.8, 0], [BUSH, -3.3, -2.2, 0.9, 3],
];

/** By number of rows: every shelf stands on the one under it. */
const SHELVES: readonly Toy[] = [SHELF(1), SHELF(1.5), SHELF(1.15)];

/** Everything that was written, on the shelves behind the snails. */
function composeGarden({ state, garden, time }: Shown, still: boolean): void {
  const { written, round } = state;
  const count = written.length;
  const rows = rowsFor(count);
  for (let i = 1; i < rows; i++) add(SHELVES[rows - 1], 0, SHELF_Z, i * stepFor(count));
  for (let i = 0; i < count; i++) {
    const toy = TOYS[written[i].toy];
    const { x, lift, scale } = gardenSpot(i, count, toy);
    add(toy, x, SHELF_Z, lift, scale * (still ? 1 : pop(garden - growsAt(i, count))));
  }
  const guests = Math.max(...round.snails);
  for (let i = 0; i < guests; i++) add(SNAILS[i], GUESTS.x[i], GUESTS.z, still ? 0 : arc((time * 1.4 + i * 0.5) % 1) * 0.2, GUESTS.scale);
}

/** Writes the landscape of now. */
export function compose(shown: Shown, still: boolean): Stage {
  const { state, obstacle, standing, used, time, doubt, smoke, label } = shown;
  stage.count = 0;
  stage.glow = 0;
  for (let i = 0; i < SCENERY.length; i++) {
    const free = SCENERY[i][4];
    if (free === undefined || (obstacle && standing.length <= free)) add(SCENERY[i][0], SCENERY[i][1], SCENERY[i][2], 0, SCENERY[i][3]);
  }
  if (obstacle === null) {
    composeGarden(shown, still);
    return stage;
  }
  const grown = still ? 1 : pop(shown.entering * 0.5);
  // With less movement, the middle of the way tells the story.
  const passing = still ? 1.2 : shown.passing;
  bear.x = 1.2;
  bear.z = -0.25;
  bear.lift = 0;
  rider.x = still ? FRONT : mixed(FRONT - 1.7, FRONT, soft(shown.entering));
  rider.z = used ? mixed(WAIT, WAY, part(passing, 0, POP)) : WAIT;
  rider.lift = rider.turn = 0;
  rider.crawl = shown.entering < 1 && !still ? 1 : 0;
  if (used) pass(obstacle, used.toy, passing);

  if (obstacle === 'mur') add(WALL, 1.15, -0.45, 0, 1, 0, 1, grown);
  else if (obstacle === 'nuit') {
    stage.glow = used ? soft(part(passing, 0.15, 0.7)) : 0;
    for (let i = 0; i < 2; i++) {
      add(BUSH, 0.9 + i * 1.25, -0.9 - i * 0.3, 0, 1.15 * grown);
      if (still || (time + i * 1.7) % 4 > 0.18) add(EYES, 0.9 + i * 1.25, -0.9 - i * 0.3 + 0.12, 0.12, 1.15 * grown);
    }
  } else if (obstacle === 'pluie') {
    for (let i = 0; i < 3; i++) add(RAIN_CLOUD, -2.4 + i * 2.35, -2.1, 2.7 + (i % 2) * 0.25, 1.05 * grown, 0, 1 + (still ? 0 : Math.sin(time + i) * 0.02));
    for (let i = 0; i < 22; i++) {
      const fall = still ? (i * 0.37) % 1 : (time * 1.5 + i * 0.37) % 1;
      add(DROP, -3.7 + ((i * 2.93) % 7.4), -1.9 + ((i * 1.31) % 2.7), 2.7 * (1 - fall) + 0.1, 1);
    }
  } else if (obstacle === 'ours') {
    add(BEAR, bear.x, bear.z, bear.lift, 1.06 * grown, 0, 1, still ? 1 : 1 + Math.sin(time * 2.4) * 0.012);
    add(PLATE, 0.3, 0.7, 0, 1);
  } else if (obstacle === 'route') add(SIGN, 1.3, -1.5, 0, grown);

  for (let i = 0; i < standing.length; i++) {
    const one = standing[i];
    const hop = still || one.hop < 0 || one.hop > 0.5 ? 0 : arc(one.hop * 2);
    add(TOYS[one.thing.toy], SPOTS[one.spot][0], SPOTS[one.spot][1], hop * 0.5, SMALL * (still ? 1 : pop(one.age)));
  }
  if (used && place.scale > 0) add(TOYS[used.toy], place.x, place.z, place.lift, place.scale, place.turn);
  if (label?.where === 'cloud') add(CLOUD, 1.9, -1.4, 1.9, 1.3 * (still ? 1 : pop(label.age)));

  const stretch = still ? 0 : rider.crawl ? Math.sin(time * 14) * 0.06 : Math.sin(time * 2.2) * 0.012;
  const puzzled = !still && doubt >= 0 && doubt < 0.9 ? Math.sin((doubt / 0.9) * Math.PI) * 0.16 : 0;
  add(SNAILS[state.passed], rider.x, rider.z, rider.lift, 1, rider.turn + puzzled, 1 + stretch, 1 - stretch);
  if (isFollowed(state)) {
    const waits = still ? BEHIND : mixed(BEHIND - 1.7, BEHIND, soft(shown.entering));
    add(SNAILS[1], waits, WAIT, 0, 1, 0, 1 - (still ? 0 : Math.sin(time * 2) * 0.012));
  }
  if (smoke >= 0 && smoke < 0.6 && !still) {
    for (let i = 0; i < 5; i++) {
      const t = smoke / 0.6;
      add(PUFF, -0.1 + Math.sin(i * 1.26) * t * 0.7, 0.3, 0.7 + Math.cos(i * 1.26) * t * 0.5, (0.5 + t) * (1 - t) * 1.6);
    }
  }
  return stage;
}

const under = { x: 0, z: 0, lift: 0 };
/** Where the word of a thing is written: under it. */
export function labelPlace({ label, obstacle }: Shown): typeof under {
  if (label?.where === 'cloud') {
    under.x = 1.9;
    under.lift = 2.15;
    under.z = -1.4;
  } else if (label && label.where !== 'thing') {
    [under.x, under.z] = SPOTS[label.where.spot];
    // On the left, lower: under the thought too.
    under.lift = under.x > 0 ? -0.35 : -0.62;
  }
  else {
    under.x = obstacle === 'pluie' ? FRONT + 0.3 : obstacle === 'nuit' ? 0.3 : obstacle === 'ours' ? -0.35 : 0.5;
    under.z = 1.1;
    under.lift = 0;
  }
  return under;
}

export const SKIES: Readonly<Record<ObstacleId, Paint>> = { riviere: 'blue', mur: 'blue', nuit: 'ink', pluie: 'grey', ours: 'blue', route: 'blue' };
