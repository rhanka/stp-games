import cards from 'virtual:cards';
import type { GameModule } from '../core/contract';
import type { GameCard } from './catalogue/card';

const loaders = import.meta.glob<GameModule>('../games/*/index.ts', { import: 'default' });

/** Every game, known without its code. */
export const games: readonly GameCard[] = cards;

/** Loads the code of a game. Its card completes its metadata, with the categories and the tag of the older games. */
export async function loadGame({ meta }: GameCard): Promise<GameModule> {
  const module = await loaders[`../games/${meta.id}/index.ts`]();
  return { ...module, meta: { ...module.meta, ...meta } };
}

/** Loads every game. A game that fails to load is left out and logged. */
export async function loadGames(): Promise<GameModule[]> {
  const results = await Promise.allSettled(games.map(loadGame));
  return results.flatMap((result) => {
    if (result.status === 'fulfilled') return [result.value];
    console.error(result.reason);
    return [];
  });
}
