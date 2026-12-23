// Runs when the site is built: the look of each game, from src/games/<id>/look.ts. A game without that file has the look of the house.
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
  return { band: HOUSE[sum % HOUSE.length], ...looks[`../../games/${id}/look.ts`] };
}
