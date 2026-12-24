/** Everybody together against the rain: four rows of things on the grass, and over each row a cloud of its own that fills up. Nothing here is drawn. */
import { randomInt, shuffled } from '../../core/random';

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
}

export const LEVELS: Readonly<Record<LevelName, Level>> = {
  facile: { full: 4, drops: [0, 0, 0, 0], calm: 0.2, gust: 0, blankets: 0 },
  moyen: { full: 5, drops: [0, 0, 0, 1], calm: 0.1, gust: 0.2, blankets: 2 },
  difficile: { full: 5, drops: [0, 0, 1, 1], calm: 0.1, gust: 0.2, blankets: 4 },
};

export interface Sky {
  /** What lies in each place, row by row from the back: a letter of `TOYS`, a blanket, or nothing. */
  readonly things: readonly string[];
  /** Drops in the cloud of each row. */
  readonly clouds: readonly number[];
  /** The clouds that shake: they get a drop after this turn. */
  readonly wind: readonly number[];
  /** Turns played by everybody. */
  readonly turns: number;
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

export function startSky(random: Random, level: Level): Sky {
  const toys = shuffled(random, [...TOYS, ...TOYS]);
  const rows = shuffled(random, [0, 1, 2, 3]).slice(0, level.blankets);
  const things = toys.map((toy, place) => (rows.includes(rowOf(place)) && place === rowOf(place) + ROWS * (rowOf(place) % DEEP) ? BLANKET : toy));
  const clouds = shuffled(random, level.drops);
  return { things, clouds, wind: blow(random, level, clouds), turns: 0 };
}

export interface Turn {
  readonly sky: Sky;
  /** Rows on which it begins to rain. */
  readonly rained: readonly number[];
  readonly end: 'won' | 'lost' | null;
}

/** One thing comes in, then the wind fills the clouds that shake. The rain on an empty row is good for the flowers. */
export function play(sky: Sky, place: number, level: Level, random: Random): Turn {
  const thing = sky.things[place];
  if (!thing || thing === NONE) throw new Error(`Nothing at ${place}`);
  const things = sky.things.map((each, at) => (at !== place ? each : thing === BLANKET ? FOLDED : NONE));
  const turns = sky.turns + 1;
  if (things.every((left) => left === NONE)) return { sky: { things, clouds: sky.clouds, wind: [], turns }, rained: [], end: 'won' };
  const clouds = sky.clouds.map((drops, row) => drops + (sky.wind.includes(row) ? 1 : 0));
  const rained = sky.wind.filter((row) => clouds[row] >= level.full);
  if (rained.some((row) => workOf({ things }, row) > 0)) return { sky: { things, clouds, wind: [], turns }, rained, end: 'lost' };
  return { sky: { things, clouds, wind: blow(random, level, clouds), turns }, rained, end: null };
}

/** Turns that can be lost before it rains on this row: under zero, nobody can save it any more unless the wind is kind. */
export const slackOf = (sky: Sky, level: Level, row: number): number => level.full - sky.clouds[row] - workOf(sky, row) - (sky.wind.includes(row) ? 0.5 : 0);

/** The row where help is needed first. */
export function urgent(sky: Sky, level: Level): number {
  const rows = [0, 1, 2, 3].filter((row) => workOf(sky, row) > 0);
  return rows.reduce((best, row) => (slackOf(sky, level, row) < slackOf(sky, level, best) ? row : best), rows[0]);
}

/** The round in one line, for a round that goes on later. */
export const written = ({ things, clouds, wind, turns }: Sky): string => [things.join(''), clouds.join(''), wind.join(''), turns].join('|');

/** The round of such a line; null when it cannot be one of this level. */
export function read(line: string, { full }: Level): Sky | null {
  const [, things, drops, wind, turns] = /^([a-h.]{12})\|(\d{4})\|([0-3]{0,2})\|(\d{1,2})$/.exec(line) ?? [];
  if (!things || !/[^.]/.test(things)) return null;
  const sky: Sky = { things: [...things], clouds: [...drops].map(Number), wind: [...new Set(wind)].map(Number), turns: Number(turns) };
  const isFair = sky.clouds.every((count, row) => count < full || (count === full && workOf(sky, row) === 0 && !sky.wind.includes(row)));
  return isFair ? sky : null;
}
