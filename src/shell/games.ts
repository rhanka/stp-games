import cards from 'virtual:cards';
import words from 'virtual:words';
import type { GameModule } from '../core/contract';
import { language } from '../core/i18n';
import { withParts } from '../core/parts';
import { insist } from '../pwa/update';
import type { GameCard } from './catalogue/card';

const loaders = import.meta.glob<GameModule>('../games/*/index.ts', { import: 'default' });
const partLoaders = import.meta.glob('../games/*/parts/*.ts', { import: 'default' });
/** The parts in memory, by `<game>/<value>`. */
const parts = new Map<string, unknown>();

/** Every game, known without its code. */
export const games: readonly GameCard[] = cards;

/** The texts of a game or of one of its parts, before the code that reads them. The other games hold their own. */
const loadWords = async (name: string) => words[name] && insist(words[name][language]);

export const hasPart = (id: string, value: string): boolean => parts.has(`${id}/${value}`);
/** Loads one part of a game, whose files must be there. It needs the code of the game, so the texts of both. */
export async function loadPart(id: string, value: string): Promise<void> {
  if (hasPart(id, value)) return;
  await Promise.all([loadWords(id), loadWords(`${id}/${value}`)]);
  parts.set(`${id}/${value}`, await insist(partLoaders[`../games/${id}/parts/${value}.ts`]));
}

/**
 * Loads the code of a game with its first part, whose files must be there: see loading/opening.ts. Its card completes its metadata, with the
 * categories, the tag and the energy of the older games.
 */
export async function loadGame({ meta }: GameCard): Promise<GameModule> {
  await loadWords(meta.id);
  const [module] = await Promise.all([insist(loaders[`../games/${meta.id}/index.ts`]), meta.parts && loadPart(meta.id, meta.parts.first)]);
  return withParts({ ...module, meta: { ...module.meta, ...meta } }, (value) => parts.get(`${meta.id}/${value}`));
}
