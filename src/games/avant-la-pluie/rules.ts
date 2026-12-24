/** Everybody together against the rain: four rows of things on the grass, and over each row a cloud of its own that fills up. Nothing here is drawn. */
import { createRandom, randomInt, shuffled } from '../../core/random';

export const [ROWS, DEEP] = [4, 3];
/** The things on the grass, by letter. The blanket is folded first, then brought in: two turns. */
export const TOYS = ['a', 'b', 'c', 'd', 'e', 'f'] as const;
export const [NONE, BLANKET, FOLDED] = ['.', 'g', 'h'];
export type LevelName = 'facile' | 'moyen' | 'difficile';

export interface Level {
  /** Drops that a cloud holds: with the last one, it rains on its row. */
  readonly full: number;
  /** Drops at the start, given to the rows by chance. */
  readonly drops: readonly number[];
  /** How often the wind rests for a turn, and how often it blows on two clouds. */
  readonly calm: number;
  readonly gust: number;
  readonly blankets: number;
  /** How often two clouds that are side by side say that they will change places. */
  readonly moves: number;
}

export const LEVELS: Readonly<Record<LevelName, Level>> = {
  facile: { full: 4, drops: [0, 0, 0, 0], calm: 0.2, gust: 0, blankets: 0, moves: 0 },
  moyen: { full: 5, drops: [0, 0, 0, 1], calm: 0.1, gust: 0.2, blankets: 2, moves: 0 },
  difficile: { full: 5, drops: [0, 0, 1, 1], calm: 0.1, gust: 0.2, blankets: 4, moves: 0 },
};

/** The three showers of a day: the first one as it is, then one more blanket, then clouds that change places. */
export const PARTS = 3;
/** A shower that is played again is a little kinder each time, so that every day comes to its end. */
export function levelOf(name: LevelName, part: number, again: number): Level {
  const level = LEVELS[name];
  return {
    ...level, full: Math.min(7, level.full + again),
    ...(part === 1 && { blankets: Math.min(ROWS, level.blankets + 1) }),
    ...(part === 2 && { moves: 0.3 }),
  };
}

export interface Sky {
  /** What lies in each place, row by row from the back: a letter of `TOYS`, a blanket, or nothing. */
  readonly things: readonly string[];
  /** Drops in the cloud of each row. */
  readonly clouds: readonly number[];
  /** The clouds that shake: they get a drop after this turn. */
  readonly wind: readonly number[];
  /** This cloud and the next one change places after this turn; -1 when none does. */
  readonly swap: number;
  /** Turns played by everybody. */
  readonly turns: number;
  /** All the weather of the shower comes from it, whatever is brought in. 0 for a prepared round. */
  readonly seed: number;
}

export const rowOf = (place: number) => place % ROWS;
/** Turns that this row still asks for. */
export const workOf = ({ things }: Pick<Sky, 'things'>, row: number): number =>
  things.reduce((sum, thing, place) => sum + (rowOf(place) !== row || thing === NONE ? 0 : thing === BLANKET ? 2 : 1), 0);

type Random = () => number;
const pick = <T>(random: Random, from: readonly T[]): T => from[randomInt(random, from.length)];

function blow(random: Random, { full, calm, gust }: Level, clouds: readonly number[]): number[] {
  const open = clouds.flatMap((drops, row) => (drops < full ? [row] : []));
  if (random() < calm || open.length === 0) return [];
  const first = pick(random, open);
  const others = open.filter((row) => row !== first);
  return random() < gust && others.length > 0 ? [first, pick(random, others)].sort() : [first];
}

const filledBy = (clouds: readonly number[], wind: readonly number[]): number[] => clouds.map((drops, row) => drops + (wind.includes(row) ? 1 : 0));

/** Two clouds side by side that will not be full, told one turn before: `clouds` with the drops that come. */
function move(random: Random, { full, moves }: Level, clouds: readonly number[]): number {
  if (moves === 0 || random() >= moves) return -1;
  const pairs = [0, 1, 2].filter((row) => clouds[row] < full && clouds[row + 1] < full && clouds[row] !== clouds[row + 1]);
  return pairs.length > 0 ? pick(random, pairs) : -1;
}

const swapped = (clouds: readonly number[], swap: number): number[] => clouds.map((drops, row) => (swap < 0 ? drops : row === swap ? clouds[row + 1] : row === swap + 1 ? clouds[row - 1] : drops));

/** What the wind will do after a turn, and which clouds will change places. */
function next(random: Random, level: Level, clouds: readonly number[]) {
  const wind = blow(random, level, clouds);
  return { wind, swap: move(random, level, filledBy(clouds, wind)) };
}

const weatherOf = (seed: number, turns: number): Random => createRandom(seed * 100 + turns);

/** The shower of this number, which nobody may be able to win. */
export function skyOf(seed: number, level: Level): Sky {
  const random = weatherOf(seed, 99);
  const toys = shuffled(random, [...TOYS, ...TOYS]);
  const rows = shuffled(random, [0, 1, 2, 3]).slice(0, level.blankets);
  const things = toys.map((toy, place) => (rows.includes(rowOf(place)) && place === rowOf(place) + ROWS * (rowOf(place) % DEEP) ? BLANKET : toy));
  const clouds = shuffled(random, level.drops);
  return { things, clouds, ...next(random, level, clouds), turns: 0, seed };
}

/** Whether who always helps the row that shines brings everything in. */
function isFair(first: Sky, level: Level): boolean {
  for (let sky = first; ;) {
    const row = urgent(sky, level);
    const turn = play(sky, sky.things.findIndex((thing, place) => thing !== NONE && rowOf(place) === row), level);
    if (turn.end) return turn.end === 'won';
    ({ sky } = turn);
  }
}

/** At most this many showers are looked at. More than half of them can be won, whatever the level. */
export const TRIES = 100;
/** The number of a shower that can be won at every level, in each part of the day, however often it is played again. */
const SURE = 2;

/** A shower that can be won, with what is seen on the screen and no luck: the others are left out. */
export function startSky(random: Random, level: Level, tries = TRIES): Sky {
  const first = randomInt(random, 999_999);
  for (let i = 0; i < tries; i++) {
    const sky = skyOf((first + i) % 999_999 + 1, level);
    if (isFair(sky, level)) return sky;
  }
  return skyOf(SURE, level);
}

export interface Turn {
  readonly sky: Sky;
  /** Rows on which it begins to rain. */
  readonly rained: readonly number[];
  /** The clouds that have changed places, or -1. */
  readonly swap: number;
  readonly end: 'won' | 'lost' | null;
}

/** One thing comes in, then the wind fills the clouds that shake. The rain on an empty row is good for the flowers. */
export function play(sky: Sky, place: number, level: Level, random = weatherOf(sky.seed, sky.turns)): Turn {
  const thing = sky.things[place];
  if (!thing || thing === NONE) throw new Error(`Nothing at ${place}`);
  const things = sky.things.map((each, at) => (at !== place ? each : thing === BLANKET ? FOLDED : NONE));
  const turns = sky.turns + 1;
  const { seed } = sky;
  if (things.every((left) => left === NONE)) return { sky: { things, clouds: sky.clouds, wind: [], swap: -1, turns, seed }, rained: [], swap: -1, end: 'won' };
  const filled = filledBy(sky.clouds, sky.wind);
  const rained = sky.wind.filter((row) => filled[row] >= level.full);
  if (rained.some((row) => workOf({ things }, row) > 0)) return { sky: { things, clouds: filled, wind: [], swap: -1, turns, seed }, rained, swap: -1, end: 'lost' };
  // A cloud that rains stays where it is.
  const swap = sky.swap >= 0 && filled[sky.swap] < level.full && filled[sky.swap + 1] < level.full ? sky.swap : -1;
  const clouds = swapped(filled, swap);
  return { sky: { things, clouds, ...next(random, level, clouds), turns, seed }, rained, swap, end: null };
}

/** Turns that can be lost before it rains on this row: under zero, nobody can save it any more unless the wind is kind. */
export function slackOf(sky: Sky, level: Level, row: number): number {
  // The cloud that comes counts, and so does the one that is there, for this turn.
  const heavy = sky.clouds.map((drops, at) => drops + (sky.wind.includes(at) ? 0.5 : 0));
  return level.full - Math.max(heavy[row] >= level.full - 0.5 ? heavy[row] : 0, swapped(heavy, sky.swap)[row]) - workOf(sky, row);
}

/** The row where help is needed first. */
export function urgent(sky: Sky, level: Level): number {
  const rows = [0, 1, 2, 3].filter((row) => workOf(sky, row) > 0);
  return rows.reduce((best, row) => (slackOf(sky, level, row) < slackOf(sky, level, best) ? row : best), rows[0]);
}

/** The round in one line, for a round that goes on later. */
export const written = ({ things, clouds, wind, swap, turns, seed }: Sky): string => [things.join(''), clouds.join(''), wind.join(''), turns, swap < 0 ? '' : swap, seed].join('|');

/** What has come in, for a round that goes on: none is known in a prepared one. */
export const broughtIn = ({ things, seed }: Sky, level: Level): string[] =>
  (seed === 0 ? [] : skyOf(seed, level).things.filter((_, place) => things[place] === NONE).map((thing) => (thing === BLANKET ? FOLDED : thing)));

/** The round of such a line; null when it cannot be one of this level. */
export function read(line: string, { full }: Level): Sky | null {
  const [, things, drops, wind, turns, swap, seed = '0'] = /^([a-h.]{12})\|(\d{4})\|([0-3]{0,2})\|(\d{1,2})(?:\|([0-2]?)(?:\|(\d{1,6}))?)?$/.exec(line) ?? [];
  if (!things || !/[^.]/.test(things)) return null;
  const sky: Sky = { things: [...things], clouds: [...drops].map(Number), wind: [...new Set(wind)].map(Number), swap: swap ? Number(swap) : -1, turns: Number(turns), seed: Number(seed) };
  const isWhole = sky.clouds.every((count, row) => count < full || (count === full && workOf(sky, row) === 0 && !sky.wind.includes(row)));
  return isWhole ? sky : null;
}
