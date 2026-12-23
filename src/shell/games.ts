import cards from 'virtual:cards';
import words from 'virtual:words';
import type { GameModule } from '../core/contract';
import { language, tell, toldOf } from '../core/i18n';
import { withParts } from '../core/parts';
import { insist } from '../pwa/update';
import type { GameCard } from './catalogue/card';

const loaders = import.meta.glob<GameModule>('../games/*/index.ts', { import: 'default' });
const partLoaders = import.meta.glob('../games/*/parts/*.ts', { import: 'default' });
const storyLoaders = import.meta.glob('../games/*/scenario.json', { query: '?language=fr', import: 'default' });
const storyLoadersInEnglish = import.meta.glob('../games/*/scenario.json', { query: '?language=en', import: 'default' });
const restLoaders = import.meta.glob('../games/*/scenario.json', { query: '?language=fr&rest', import: 'default' });
const restLoadersInEnglish = import.meta.glob('../games/*/scenario.json', { query: '?language=en&rest', import: 'default' });
const laterLoaders = import.meta.glob('../games/*/later.ts', { import: 'default' });
const gestureLoaders = import.meta.glob('../games/*/laterGestures.ts', { import: 'default' });
/** What games show only once a round has begun, on its way or in memory, by game. */
const laters = new Map<string, Promise<unknown>>();
function loadLater(id: string): Promise<unknown> {
  const story = `../games/${id}/scenario.json`;
  // With the end of the story, for a game that leaves it out (src/shell/build/stories.ts), and the gestures of that end: src/narrative/game.ts.
  const load = async () => {
    const isCut = restLoaders[story] && toldOf<{ play?: { cut?: string[] } }>(`${id}/scenario`).play?.cut;
    const gestures = gestureLoaders[`../games/${id}/laterGestures.ts`];
    const [later, more, rest] = await Promise.all([insist(laterLoaders[`../games/${id}/later.ts`]), gestures && insist(gestures), isCut && insist((language === 'en' ? restLoadersInEnglish : restLoaders)[story])]);
    if (rest) tell(`${id}/rest`, rest);
    if (more) tell(`${id}/gestures`, more);
    return later;
  };
  const coming = laters.get(id) ?? load();
  laters.set(id, coming);
  coming.catch(() => laters.delete(id)); // the next call asks again
  return coming;
}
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
 * Loads the code of a game with its first part, and its story in one language, whose files must be there: see loading/opening.ts. Its card completes its metadata, with the
 * categories, the tag and the energy of the older games.
 */
export async function loadGame({ meta }: GameCard): Promise<GameModule> {
  await loadWords(meta.id);
  const story = (language === 'en' ? storyLoadersInEnglish : storyLoaders)[`../games/${meta.id}/scenario.json`];
  // Before the game, whose metadata come from it: src/shell/build/stories.ts.
  if (story) tell(`${meta.id}/scenario`, await insist(story));
  const [module] = await Promise.all([insist(loaders[`../games/${meta.id}/index.ts`]), meta.parts?.first !== undefined && loadPart(meta.id, meta.parts.first)]);
  // Asked for ahead, and never waited for here: the game says it when the player comes to it first.
  const later = laterLoaders[`../games/${meta.id}/later.ts`] && (() => loadLater(meta.id));
  void later?.();
  return withParts({ ...module, later, meta: { ...module.meta, ...meta } }, (value) => parts.get(`${meta.id}/${value}`));
}
