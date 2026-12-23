import cards from 'virtual:cards';
import type { GameModule } from '../core/contract';
import { insist } from '../pwa/update';
import type { GameCard } from './catalogue/card';

const loaders = import.meta.glob<GameModule>('../games/*/index.ts', { import: 'default' });

/** Every game, known without its code. */
export const games: readonly GameCard[] = cards;

/** Loads the code of a game, whose files must be there: see loading/opening.ts. Its card completes its metadata, with the categories, the tag and the energy of the older games. */
export async function loadGame({ meta }: GameCard): Promise<GameModule> {
  const module = await insist(loaders[`../games/${meta.id}/index.ts`]);
  return { ...module, meta: { ...module.meta, ...meta } };
}
