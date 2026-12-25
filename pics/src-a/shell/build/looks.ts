// Runs when the site is built: the look of each game, from src/games/<id>/look.ts. A game without that file has the look of the house.
import { AGE_ORDER } from '../../core/ageOrder';
import type { GameLook } from '../../core/look';

const looks = import.meta.glob<GameLook>('../../games/*/look.ts', { import: 'look', eager: true });

/** The games that have a large picture for the top of the catalogue. */
const heroes = Object.keys(import.meta.glob('../theme/pictures/hero-*-light.webp', { query: '?url' })).map((path) => /hero-(.*)-light\.webp$/.exec(path)![1]);
export const isFeatured = (id: string) => heroes.includes(id);

/** White reads on each of them at 7.7:1 or more. */
const HOUSE = ['#1c4a40', '#6b2029', '#74450b', '#363a6b', '#5a2f63', '#1c4a6b', '#255a30', '#7d3018'];

/** A game that names no colour always gets the same one of the house. */
export function lookOf(id: string): GameLook & { band: string } {
  let sum = 0;
  for (const letter of id) sum = (sum * 31 + letter.charCodeAt(0)) % 9973;
  const places = Object.entries(AGE_ORDER).filter(([, order]) => order.includes(id)).map(([age, order]) => [age, order.indexOf(id)]);
  return { band: HOUSE[sum % HOUSE.length], ...looks[`../../games/${id}/look.ts`], ...(places.length > 0 && { places: Object.fromEntries(places) }) };
}

/**
 * What a game did not say, in words for the log of the build: nothing else would tell that it has a colour of the house, no music, or the table of the living room
 * only because its look.ts was forgotten.
 */
export const unsaid = (ids: readonly string[], known: Readonly<Record<string, GameLook>> = looks): string[] => ids.flatMap((id) => {
  const look = known[`../../games/${id}/look.ts`];
  if (!look) return `src/games/${id}/look.ts is missing: this game has a colour of the house and no music, at the table of the living room`;
  return [
    ...(look.band ? [] : [`src/games/${id}/look.ts gives no band: this game has a colour of the house`]),
    ...(look.since ? [] : [`src/games/${id}/look.ts does not say since which version it is there: it is not among the new games`]),
    ...(look.ages?.length ? [] : [`src/games/${id}/look.ts does not say for which ages it is: it comes last for each of them`]),
  ];
});
