import cards from 'virtual:cards';
import type { GameModule } from '../core/contract';
import { withParts } from '../core/parts';
import { insist } from '../pwa/update';
import type { GameCard } from './catalogue/card';

const loaders = import.meta.glob<GameModule>('../games/*/index.ts', { import: 'default' });
const partLoaders = import.meta.glob('../games/*/parts/*.ts', { import: 'default' });
/** The parts in memory, by `<game>/<value>`. */
const parts = new Map<string, unknown>();

/** Every game, known without its code. */
export const games: readonly GameCard[] = cards;

export const hasPart = (id: string, value: string): boolean => parts.has(`${id}/${value}`);
/** Loads one part of a game, whose files must be there. */
export async function loadPart(id: string, value: string): Promise<void> {
  if (!hasPart(id, value)) parts.set(`${id}/${value}`, await insist(partLoaders[`../games/${id}/parts/${value}.ts`]));
}

/**
 * Loads the code of a game with its first part, whose files must be there: see loading/opening.ts. Its card completes its metadata, with the
 * categories, the tag and the energy of the older games.
 */
export async function loadGame({ meta }: GameCard): Promise<GameModule> {
  const [module] = await Promise.all([insist(loaders[`../games/${meta.id}/index.ts`]), meta.parts?.first !== undefined && loadPart(meta.id, meta.parts.first)]);
  return withParts({ ...module, meta: { ...module.meta, ...meta } }, (value) => parts.get(`${meta.id}/${value}`));
}
