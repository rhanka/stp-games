// Order, groups and search of the catalogue: no DOM here.
import type { Age } from '../../core/ages';
import { CATEGORIES } from '../../core/categories';
import type { Energy, GameMeta } from '../../core/contract';
import { metaFor } from '../../core/options';
import { locale } from '../../core/i18n';
import { t } from '../learning/texts';
import { ageName, suits } from './age';
import type { CardMeta, GameCard } from './card';
import type { Preferences } from './preferences';
import { texts } from './texts';

/** A game without the tag is not educational. */
export const isEducational = (meta: Pick<CardMeta, 'educational'>) => meta.educational ?? false;

/**
 * What the card of the game says. Without it, the more careful guess: a game of skill, or one that says nothing about itself, is
 * lively.
 */
export function energyOf({ energy, categories = [] }: Pick<CardMeta, 'energy' | 'categories'>): Energy {
  if (energy) return energy;
  return categories.length === 0 || categories.includes('adresse') ? 'lively' : 'calm';
}

const energyMeta = new WeakMap<GameMeta, Map<Energy, GameMeta>>();

/** The game as it is played with these options: one of them can change its level. Stable reference per resolved meta and energy. */
export function playedAs(meta: GameMeta, options: Readonly<Record<string, string>>): GameMeta {
  const active = metaFor(meta, options);
  const energy = active.options?.flatMap(({ id, choices }) => choices.find(({ value }) => value === options[id])?.energy ?? [])[0];
  if (!energy || energy === active.energy) return active;
  let byEnergy = energyMeta.get(active);
  if (!byEnergy) energyMeta.set(active, byEnergy = new Map());
  let resolved = byEnergy.get(energy);
  if (!resolved) byEnergy.set(energy, resolved = { ...active, energy });
  return resolved;
}

const labels = texts.categories;

export const FOR_TWO = labels.two;
const UNSORTED = labels.others;
/** The categories that have parts. */
const LARGER: readonly string[] = CATEGORIES.flatMap((one) => ('of' in one ? labels[one.of] : []));
/** Every label, in display order. */
const ALL_LABELS = [...CATEGORIES.map(({ id }) => labels[id]), FOR_TWO, UNSORTED];

/** Its box shows two pawns. */
export const isForTwo = ({ players }: Pick<CardMeta, 'players'>) => players === 2 || players === '1-2';

/**
 * Labels, in display order, never empty: a game without any goes under "Autres".
 * "À deux" comes from the number of players, so it is never declared. A game for one to four children is not there.
 */
export function categoryLabels(meta: CardMeta): string[] {
  const declared = meta.categories ?? [];
  const own = [
    ...CATEGORIES.filter(({ id }) => declared.includes(id)).map(({ id }) => labels[id]),
    ...(isForTwo(meta) ? [FOR_TWO] : []),
  ];
  return own.length > 0 ? own : [UNSORTED];
}

/** The larger categories of a game that says a part of one: only the search knows them. */
const largerLabels = ({ categories = [] }: CardMeta) => CATEGORIES.flatMap((one) => ('of' in one && categories.includes(one.id) ? labels[one.of] : []));

/** Lower case, without accents or punctuation. */
export function normalise(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replaceAll('œ', 'oe')
    .replaceAll('æ', 'ae')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** True when every word of the query is in the title, the summary, the learning, the categories, larger ones too, or the educational tag. */
export function matches(meta: CardMeta, query: string): boolean {
  const text = normalise([meta.title, meta.summary, meta.learning, ...categoryLabels(meta), ...largerLabels(meta), isEducational(meta) ? t().tag : ''].join(' '));
  return normalise(query).split(' ').every((word) => text.includes(word));
}

/** Three of these games at most: those never played first, then those left aside for the longest time. */
export function suggest(games: readonly GameCard[], played: Preferences['played'], accepts: (meta: CardMeta) => boolean): GameCard[] {
  return games
    .filter(({ meta }) => accepts(meta))
    .sort((a, b) => (played[a.meta.id] ?? 0) - (played[b.meta.id] ?? 0) || a.meta.title.localeCompare(b.meta.title, locale()))
    .slice(0, 3);
}

/** True when the game has this label, or a part of it, or when none is asked. */
export const inCategory = (meta: CardMeta, label: string | null) => label === null || categoryLabels(meta).includes(label) || largerLabels(meta).includes(label);

/** The labels that at least one game has, in display order. */
export const labelsOf = (games: readonly GameCard[]) => ALL_LABELS.filter((label) => games.some(({ meta }) => inCategory(meta, label)));

/** The labels whose shelf has this game: a larger category leaves its own to the others, and keeps those that have no other. */
export function shelfLabels(meta: CardMeta): string[] {
  const all = categoryLabels(meta);
  const own = all.filter((label) => !LARGER.includes(label) && label !== FOR_TWO);
  return own.length > 0 ? all.filter((label) => !LARGER.includes(label)) : all;
}

/** Whether we have an order for the games of this age, that a sort by name would hide. */
export const hasOrder = (games: readonly GameCard[], age: Age | undefined) => !!age && games.some(({ meta }) => meta.look?.places?.[age] !== undefined);
/**
 * The age whose order of ours holds for these games, or undefined: the one rule of the shelf and of the search. What the player has asked for during the
 * visit (`asked`, query.ts) decides; before that, only a kept sort by name gives way to it, and any other one stays.
 */
export const orderedAge = (games: readonly GameCard[], age: Age | undefined, kept: Preferences['sort'], asked: boolean | null) =>
  (asked ?? kept === 'name') && hasOrder(games, age) ? age : undefined;
/** In that order, then the games that have no place in it, by name. */
export const inOrder = (games: readonly GameCard[], age: Age): GameCard[] => {
  const place = ({ meta }: GameCard) => meta.look?.places?.[age] ?? games.length + 1000;
  return [...games].sort((a, b) => place(a) - place(b) || a.meta.title.localeCompare(b.meta.title, locale()));
};

/** The games that the search finds, in no order. */
export const matching = (games: readonly GameCard[], query: string, educationalOnly: boolean) =>
  games.filter(({ meta }) => matches(meta, query) && (!educationalOnly || isEducational(meta)));

/** The game shown at the top of the catalogue: another one each week, the same for everybody, without asking any server. */
export function pickFeatured(games: readonly GameCard[], now: number): GameCard | undefined {
  const byId = [...games].sort((a, b) => (a.meta.id < b.meta.id ? -1 : 1));
  return byId[Math.floor((now / 86_400_000 + 3) / 7) % byId.length]; // weeks start on Monday
}

export function lastPlayed(games: readonly GameCard[], played: Preferences['played']): GameCard | undefined {
  const time = ({ meta }: GameCard) => played[meta.id] ?? 0;
  return games.filter((game) => time(game) > 0).sort((a, b) => time(b) - time(a))[0];
}

/** A version as a number that grows with it, 0 for a game that names none. */
const arrival = ({ meta }: GameCard) => (meta.look?.since ?? '0').split('.').reduce((sum, part) => sum * 1000 + Number(part), 0);

/** The latest games first; those that came together, by name. */
const latestFirst = (a: GameCard, b: GameCard) => arrival(b) - arrival(a) || a.meta.title.localeCompare(b.meta.title, locale());

/** The games of the shelf of the new ones. */
export const newest = (games: readonly GameCard[]) => games.filter((game) => arrival(game) > 0).sort(latestFirst).slice(0, NEW_LIMIT);

/** How long a game is new, in milliseconds. */
const NEW_TIME = 30 * 86_400_000;

/** Those of them that came less than a month ago and that nobody has played on this device: their boxes say so, on every shelf and in the search. */
export const unseen = (games: readonly GameCard[], { played }: Pick<Preferences, 'played'>, now: number): ReadonlySet<string> =>
  new Set(newest(games).filter(({ meta: { id, look } }) => !played[id] && (look?.on === undefined || now - Date.parse(look.on) <= NEW_TIME)).map(({ meta }) => meta.id));

/** Those that came last, of these games: all of them when none says when it came. */
export const lastArrived = (games: readonly GameCard[]) => {
  const last = Math.max(...games.map(arrival));
  return games.filter((game) => arrival(game) === last);
};

/** The name of a group as the id of an element: `aria-labelledby` takes a space for the end of an id. */
const groupId = (label: string) => `category-${normalise(label).replaceAll(' ', '-')}` as const;

export interface Group {
  id: 'new' | 'pinned' | 'all' | 'age' | `category-${string}`;
  title: string;
  games: GameCard[];
}

export interface Arrangement {
  /** Never empty groups. A pinned game is only in the first one; any other game is in each of its categories. */
  groups: Group[];
  /** Number of different games. */
  count: number;
}

/** `starsOf` gives the stars of the player for a game, 0 without any. */
export function arrange(
  games: readonly GameCard[],
  query: string,
  { pinned, sort: kept, played }: Preferences,
  educationalOnly = false,
  starsOf: (gameId: string) => number = () => 0,
  /** The age whose order of ours stands in place of the sort: `orderedAge`. */
  ordered?: Age,
): Arrangement {
  const sort = ordered ? 'name' : kept;
  const byName = matching(games, query, educationalOnly).sort((a, b) => a.meta.title.localeCompare(b.meta.title, locale()));
  const found = ordered ? inOrder(byName, ordered) : byName;
  const first = pinned.flatMap((id) => found.find(({ meta }) => meta.id === id) ?? []);
  const others = found.filter((game) => !first.includes(game));

  const groups: Group[] = [{ id: 'pinned', title: texts.pinned, games: first }];
  if (sort === 'category') {
    for (const title of ALL_LABELS) {
      const members = others.filter(({ meta }) => categoryLabels(meta).includes(title));
      groups.push({ id: groupId(title), title, games: members });
    }
  } else {
    // The sort is stable: games never played, or not rated, stay in alphabetical order, after the others.
    if (sort === 'recent') others.sort((a, b) => (played[b.meta.id] ?? 0) - (played[a.meta.id] ?? 0));
    if (sort === 'rating') others.sort((a, b) => starsOf(b.meta.id) - starsOf(a.meta.id));
    groups.push({ id: 'all', title: first.length > 0 ? texts.otherGames : texts.allGames, games: others });
  }
  return { groups: groups.filter((group) => group.games.length > 0), count: found.length };
}

/** The games of the first page: without those that say they are not for this age, unless the family has pinned them. */
export const offered = (games: readonly GameCard[], { pinned }: Pick<Preferences, 'pinned'>, age: Age | undefined): readonly GameCard[] =>
  (age ? games.filter(({ meta }) => !meta.look?.notFor?.includes(age) || pinned.includes(meta.id)) : games);

/** One row of the first page. */
export interface ShelfRow extends Group {
  /** The label to look for when the row does not show every game, or null. */
  more: string | null;
  /** Number of games of the category, shown or not. */
  total: number;
  /** Boxes whose cards are still to come, after the games: firstPart.ts. */
  waiting?: number;
}

/** Beyond this, a row is too long to look through with the thumb: the rest is one touch away, in the search. */
export const ROW_LIMIT = 24;
/** The new games: a glance, and a row that ends. */
const NEW_LIMIT = 8;
/** A category with fewer games shares its row, unless it stands alone. */
const ROW_LEAST = 3;
const ALONE = CATEGORIES.filter((category) => 'alone' in category).map(({ id }) => labels[id]);

/**
 * The rows of the first page: the new games, the pinned ones, then the categories, in the order chosen by the player inside each one. A new or a pinned game
 * also keeps its place in its categories, so that nothing moves under the finger that pins it. With an age, its games have the first row and come first in
 * every other one; no game leaves its rows. `asked`: `orderedAge`.
 */
export function shelves(games: readonly GameCard[], preferences: Preferences, starsOf?: (gameId: string) => number, age?: Age, asked: boolean | null = null): ShelfRow[] {
  const sort = preferences.sort === 'category' ? 'name' : preferences.sort;
  const sorted = arrange(games, '', { ...preferences, pinned: [], sort }, false, starsOf).groups.flatMap((group) => group.games);
  // Those whose box looks its age before the others.
  const fits = ({ meta }: GameCard) => (suits(meta, age) ? 1 + Number(!!age && !!meta.look?.looksFor?.includes(age)) : 0);
  if (age) sorted.sort((a, b) => fits(b) - fits(a));
  const suited = age ? sorted.filter(fits) : [];
  const ordered = orderedAge(suited, age, preferences.sort, asked);
  const fit = ordered ? inOrder(suited, ordered) : suited;
  const pinned = preferences.pinned.flatMap((id) => sorted.find(({ meta }) => meta.id === id) ?? []);
  const rows = labelsOf(games).map((label): ShelfRow => {
    const members = sorted.filter(({ meta }) => shelfLabels(meta).includes(label));
    return { id: groupId(label), title: label, games: members, total: members.length, more: null };
  }).filter(({ total }) => total > 0); // the games of a larger category can all be on other shelves
  const small = rows.filter(({ title, total }) => total < ROW_LEAST && !ALONE.includes(title));
  if (small.length > 1) {
    const together = sorted.filter((game) => small.some((row) => row.games.includes(game)));
    const [first, ...others] = small.map(({ title }) => title);
    rows.splice(rows.indexOf(small[0]), 1, {
      id: 'category-together', title: [first, ...others.map((title) => title.toLowerCase())].join(', '), games: together, total: together.length, more: null,
    });
  }
  // A row too long keeps the games of the age, then those of the player, then the latest ones. Their order stays the one of the row.
  const own = ({ meta }: GameCard) => Number(preferences.pinned.includes(meta.id) || preferences.played[meta.id] > 0);
  const short = (members: GameCard[]) => {
    const kept = new Set([...members].sort((a, b) => fits(b) - fits(a) || own(b) - own(a) || latestFirst(a, b)).slice(0, ROW_LIMIT));
    return members.filter((game) => kept.has(game));
  };
  const latest = newest(games);
  return [
    ...(age ? [{ id: 'age' as const, title: ageName(age), games: fit, total: fit.length, more: null }] : []),
    { id: 'new' as const, title: texts.newGames, games: latest, total: latest.length, more: null },
    { id: 'pinned' as const, title: texts.pinned, games: pinned, total: pinned.length, more: null },
    ...rows.filter((row) => small.length < 2 || !small.includes(row)),
  ].filter(({ total }) => total > 0).map((row) =>
    row.id === 'pinned' || row.total <= ROW_LIMIT ? row : { ...row, games: row.id === 'age' && ordered ? row.games.slice(0, ROW_LIMIT) : short(row.games), more: row.title });
}
