// A catalogue in two parts. The page comes with the first one: the outline of every shelf, and the cards that the first screen shows, whatever the
// number of games. All the cards come right after the first display. Nothing here reads the page: the build makes the first part.
import type { GameCard } from './card';
import { shelves, type ShelfRow } from './organise';
import { DEFAULTS, type Preferences } from './preferences';

/** One shelf of the outline: `games` are the first ones on it, whose cards are in this part, out of `length` that the shelf shows. */
export interface FirstRow extends Pick<ShelfRow, 'id' | 'title' | 'more' | 'total'> {
  length: number;
  games: readonly string[];
}

export interface FirstPart {
  cards: readonly GameCard[];
  /** Null when the cards are all here: there is nothing to outline. */
  rows: readonly FirstRow[] | null;
}

/** The shelves with cards in the first part, and how many on each: more than a phone shows, about what a large screen does. */
export const FIRST = { rows: 3, boxes: 8 } as const;

/** What a visitor sees first, who has chosen nothing yet. The games with a large picture are there too: one of them is the game of the week. */
export function firstPart(cards: readonly GameCard[]): FirstPart & { rows: FirstRow[] } {
  const listed = cards.filter(({ meta }) => !meta.draft);
  const rows = shelves(listed, DEFAULTS);
  const known = new Set([
    ...listed.filter(({ meta }) => meta.featured).map(({ meta }) => meta.id),
    ...rows.slice(0, FIRST.rows).flatMap(({ games }) => games.slice(0, FIRST.boxes).map(({ meta }) => meta.id)),
  ]);
  return {
    cards: listed.filter(({ meta }) => known.has(meta.id)),
    rows: rows.map(({ id, title, more, total, games }) => {
      const ids = games.map(({ meta }) => meta.id);
      const end = ids.findIndex((one) => !known.has(one));
      return { id, title, more, total, length: ids.length, games: end < 0 ? ids : ids.slice(0, end) };
    }),
  };
}

/**
 * The same shelves as with all the cards, at their place and at their size: `waiting` is the number of boxes still to come at the end of each one.
 * A game pinned meanwhile is on its shelf at once.
 */
export function firstShelves(rows: readonly FirstRow[], cards: readonly GameCard[], { pinned }: Pick<Preferences, 'pinned'>, title: string): ShelfRow[] {
  const cardsOf = (ids: readonly string[]) => ids.flatMap((id) => cards.find(({ meta }) => meta.id === id) ?? []);
  const own = cardsOf(pinned);
  const all: ShelfRow[] = rows.map(({ games, length, ...row }) => {
    const here = cardsOf(games);
    return { ...row, games: here, waiting: length - here.length };
  });
  if (own.length > 0) all.splice(all[0]?.id === 'new' ? 1 : 0, 0, { id: 'pinned', title, games: own, total: own.length, more: null });
  return all;
}
