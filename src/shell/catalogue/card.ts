import type { GameMeta } from '../../core/contract';

/** What the shell knows about a game before its code is loaded. */
export type CardMeta = Pick<GameMeta, 'id' | 'title' | 'summary' | 'learning' | 'players' | 'categories' | 'educational' | 'energy' | 'endless' | 'weight' | 'parts' | 'draft'>;

/** One game of the catalogue. A `GameModule` is one too. */
export interface GameCard {
  meta: CardMeta;
}
