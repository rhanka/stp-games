/**
 * The book: stories that come in a part of the game, parts/histoires.ts, beside the six obstacles of the start. The part is among the files of
 * the game, so it is there without a connection too. A story has its words, its sentences and its scene; the game knows none of them by name.
 */
import type { Toy } from '../../gl3d/toys/toy';
import { TOYS } from './art';
import { type Lang, OBSTACLES, type Pieces, type Thing, THINGS, TRAYS } from './words';

export interface Story {
  readonly id: string;
  /** Without it, the day. */
  readonly sky?: 'ink' | 'grey';
  readonly trays: Readonly<Record<Lang, Pieces>>;
  /** What happens, what is asked, and how it ends. */
  readonly told: Readonly<Record<Lang, readonly [happens: string, asks: string, ends: string]>>;
  /** Puts the characters and their things on the stage of now: see `scene` in stage.ts. */
  readonly play: () => void;
}
export interface Book {
  readonly stories: readonly Story[];
  readonly things: Readonly<Record<Lang, readonly Thing[]>>;
  readonly toys: Readonly<Record<string, Toy>>;
}

const stories = new Map<string, Story>();
/** Null: one of the six obstacles of the start. */
export const storyOf = (id: string | null): Story | null => stories.get(id ?? '') ?? null;

/** Every story that a round can have: the obstacles, then those of the books. A book is opened once, however often it is given. */
export function openBook(...books: readonly Book[]): readonly string[] {
  for (const { stories: more, things, toys } of books) {
    if (stories.has(more[0].id)) continue;
    Object.assign(TOYS, toys);
    for (const lang of ['fr', 'en'] as const) {
      THINGS[lang].push(...things[lang]);
      TRAYS[lang].push(...more.map(({ id, trays }) => ({ obstacle: id, ...trays[lang] })));
    }
    for (const story of more) stories.set(story.id, story);
  }
  return [...OBSTACLES, ...books.flatMap((book) => book.stories.map(({ id }) => id))];
}
