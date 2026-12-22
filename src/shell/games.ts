import type { GameModule } from '../core/contract';

const loaders = import.meta.glob<GameModule>('../games/*/index.ts', { import: 'default' });

/** Loads every game, sorted by title. A game that fails to load is left out and logged. */
export async function loadGames(): Promise<GameModule[]> {
  const results = await Promise.allSettled(Object.values(loaders).map((load) => load()));
  const games: GameModule[] = [];
  for (const result of results) {
    if (result.status === 'fulfilled') games.push(result.value);
    else console.error(result.reason);
  }
  return games.sort((a, b) => a.meta.title.localeCompare(b.meta.title, 'fr'));
}
