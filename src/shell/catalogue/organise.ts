// Order, groups and search of the catalogue: no DOM here.
import { CATEGORIES, type Category } from '../../core/categories';
import type { Energy, GameMeta, GameModule } from '../../core/contract';
import { t } from '../learning/texts';
import { existingGames } from './existingGames';
import type { Preferences } from './preferences';

/** The declared categories, or those of the shared file for a game that declares none. */
export function categoriesOf(meta: GameMeta): readonly Category[] {
  return meta.categories ?? existingGames[meta.id]?.categories ?? [];
}

/** What the game declares, or the shared file; a game without any tag is not educational. */
export function isEducational(meta: GameMeta): boolean {
  return meta.educational ?? existingGames[meta.id]?.educational ?? false;
}

/**
 * What the game declares, or the shared file. Without either, the more careful guess: a game of skill, or one that says nothing
 * about itself, is lively.
 */
export function energyOf(meta: GameMeta): Energy {
  const known = meta.energy ?? existingGames[meta.id]?.energy;
  if (known) return known;
  const categories = categoriesOf(meta);
  return categories.length === 0 || categories.includes('adresse') ? 'lively' : 'calm';
}

/** The game as it is played with these options: one of them can change its level. The same object when none does. */
export function playedAs(meta: GameMeta, options: Readonly<Record<string, string>>): GameMeta {
  const energy = meta.options?.flatMap(({ id, choices }) => choices.find(({ value }) => value === options[id])?.energy ?? [])[0];
  return energy ? { ...meta, energy } : meta;
}

const labels = new Map<Category, string>(CATEGORIES.map(({ id, label }) => [id, label]));

export const FOR_TWO = 'À deux';
const UNSORTED = 'Autres';

/**
 * French labels, in display order, never empty: a game without any goes under "Autres".
 * "À deux" comes from the number of players, so it is never declared.
 */
export function categoryLabels(meta: GameMeta): string[] {
  const declared = categoriesOf(meta);
  const own = [
    ...CATEGORIES.filter(({ id }) => declared.includes(id)).map(({ id }) => labels.get(id)!),
    ...(meta.players === 1 ? [] : [FOR_TWO]),
  ];
  return own.length > 0 ? own : [UNSORTED];
}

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

/** True when every word of the query is in the title, the summary, the learning, the categories or the educational tag. */
export function matches(meta: GameMeta, query: string): boolean {
  const text = normalise([meta.title, meta.summary, meta.learning, ...categoryLabels(meta), isEducational(meta) ? t().tag : ''].join(' '));
  return normalise(query).split(' ').every((word) => text.includes(word));
}

/** Three of these games at most: those never played first, then those left aside for the longest time. */
export function suggest(games: readonly GameModule[], played: Preferences['played'], accepts: (meta: GameMeta) => boolean): GameModule[] {
  return games
    .filter(({ meta }) => accepts(meta))
    .sort((a, b) => (played[a.meta.id] ?? 0) - (played[b.meta.id] ?? 0) || a.meta.title.localeCompare(b.meta.title, 'fr'))
    .slice(0, 3);
}

export interface Group {
  id: 'pinned' | 'all' | `category-${string}`;
  title: string;
  games: GameModule[];
}

export interface Arrangement {
  /** Never empty groups. A pinned game is only in the first one; any other game is in each of its categories. */
  groups: Group[];
  /** Number of different games. */
  count: number;
}

/** `starsOf` gives the stars of the player for a game, 0 without any. */
export function arrange(
  games: readonly GameModule[],
  query: string,
  { pinned, sort, played }: Preferences,
  educationalOnly = false,
  starsOf: (gameId: string) => number = () => 0,
): Arrangement {
  const found = games
    .filter(({ meta }) => matches(meta, query) && (!educationalOnly || isEducational(meta)))
    .sort((a, b) => a.meta.title.localeCompare(b.meta.title, 'fr'));
  const first = pinned.flatMap((id) => found.find(({ meta }) => meta.id === id) ?? []);
  const others = found.filter((game) => !first.includes(game));

  const groups: Group[] = [{ id: 'pinned', title: 'Épinglés', games: first }];
  if (sort === 'category') {
    const titles = [...CATEGORIES.map(({ label }) => label), FOR_TWO, UNSORTED];
    for (const title of titles) {
      const members = others.filter(({ meta }) => categoryLabels(meta).includes(title));
      groups.push({ id: `category-${normalise(title)}`, title, games: members });
    }
  } else {
    // The sort is stable: games never played, or not rated, stay in alphabetical order, after the others.
    if (sort === 'recent') others.sort((a, b) => (played[b.meta.id] ?? 0) - (played[a.meta.id] ?? 0));
    if (sort === 'rating') others.sort((a, b) => starsOf(b.meta.id) - starsOf(a.meta.id));
    groups.push({ id: 'all', title: first.length > 0 ? 'Autres jeux' : 'Tous les jeux', games: others });
  }
  return { groups: groups.filter((group) => group.games.length > 0), count: found.length };
}
