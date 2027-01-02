import shares from 'virtual:game-code';
import type { GameModule } from '../core/contract';
import { language, tell, toldOf } from '../core/i18n';
import { withParts } from '../core/parts';
import { shareOf } from '../core/shares';
import { insist } from '../pwa/update';
import type { GameCard } from './catalogue/card';
import { canPlayFlipperRound, purchaseEnabled } from './flipperPurchase';
import { selectionReady } from './gameSelection';

/** Where the code of this game is: its share of the list, which the browser keeps in memory. */
const codeOf = (id: string) => insist(shares[shareOf(id, shares.length)]);
const pathOf = (id: string, file: string) => `/src/games/${id}/${file}`;

/** What games show only once a round has begun, on its way or in memory, by game. */
const laters = new Map<string, Promise<unknown>>();
function loadLater(id: string): Promise<unknown> {
  // With the end of the story, for a game that leaves it out (src/shell/build/stories.ts), and the gestures of that end: src/narrative/game.ts.
  const load = async () => {
    const code = await codeOf(id);
    const readRest = code.rests[language][pathOf(id, 'scenario.json')] as (() => Promise<unknown>) | undefined;
    const isCut = readRest && toldOf<{ play?: { cut?: string[] } }>(`${id}/scenario`).play?.cut;
    const gestures = code.gestures[pathOf(id, 'laterGestures.ts')] as (() => Promise<unknown>) | undefined;
    const [later, more, rest] = await Promise.allSettled([
      loadWithWords(code, id, 'later.ts', code.laters),
      gestures && loadWithWords(code, id, 'laterGestures.ts', code.gestures),
      isCut && insist(readRest),
    ]);
    // One that cannot come does not hold back the others.
    if (more.status === 'rejected') laters.delete(id); // the next round asks again
    else if (more.value) tell(`${id}/gestures`, more.value);
    if (rest.status === 'rejected') throw rest.reason;
    if (rest.value) tell(`${id}/rest`, rest.value);
    if (later.status === 'rejected') throw later.reason;
    return later.value;
  };
  const coming = laters.get(id) ?? load();
  laters.set(id, coming);
  coming.catch(() => laters.delete(id)); // the next call asks again
  return coming;
}
/** The parts in memory, by `<game>/<value>`. */
const parts = new Map<string, unknown>();

/** The split texts of a game or one of its entries, before the code reads them. */
const loadWords = async ({ words }: Awaited<ReturnType<typeof codeOf>>, name: string) => words[name] && insist(words[name][language]);

async function loadWithWords<T>(code: Awaited<ReturnType<typeof codeOf>>, id: string, file: string, modules: Record<string, () => Promise<T>>): Promise<T> {
  await loadWords(code, `${id}/${file}`);
  return insist(modules[pathOf(id, file)]);
}

export const openedPart = (id: string, value: string): unknown => parts.get(`${id}/${value}`);
export const hasPart = (id: string, value: string): boolean => parts.has(`${id}/${value}`);
/** Loads one part of a game, whose files must be there. It needs the code of the game, so the texts of both. */
export async function loadPart(id: string, value: string): Promise<unknown> {
  if (hasPart(id, value)) return openedPart(id, value);
  const code = await codeOf(id);
  await Promise.all([loadWords(code, id), loadWords(code, `${id}/${value}`)]);
  const part = await insist(code.parts[pathOf(id, `parts/${value}.ts`)]);
  parts.set(`${id}/${value}`, part);
  return part;
}

/**
 * Loads the code of a game with its first part, and its story in one language, whose files must be there: see loading/opening.ts. Its card completes its metadata, with the
 * categories, the tag and the energy of the older games.
 */
export async function loadGame({ meta }: GameCard): Promise<GameModule> {
  const code = await codeOf(meta.id);
  await loadWords(code, meta.id);
  const story = code.stories[language][pathOf(meta.id, 'scenario.json')];
  // Before the game, whose metadata come from it: src/shell/build/stories.ts.
  if (story) tell(`${meta.id}/scenario`, await insist(story));
  const [module] = await Promise.all([insist(code.games[pathOf(meta.id, 'index.ts')]), meta.parts?.first !== undefined && loadPart(meta.id, meta.parts.first)]);
  // Asked for ahead, and never waited for here: the game says it when the player comes to it first.
  const later = code.laters[pathOf(meta.id, 'later.ts')] && (() => loadLater(meta.id));
  void later?.();
  const selection = module.selection && { ...module.selection, ready: await selectionReady(loadWithWords(code, meta.id, 'selection.ts', code.selections)) };
  const canStart = import.meta.env.VITE_FLIPPER_PLAY_BILLING === '1' && purchaseEnabled && meta.id === 'flipper'
    ? canPlayFlipperRound : module.canStart;
  // The catalogue is built without a browser. Local review choices exist only in the running game.
  const details = { ...module.meta, ...meta };
  if (__KART_REVIEW__) details.parts = module.meta.parts;
  if (selection?.panelOnly && !selection.ready.peek()) {
    const { panelOnly } = selection;
    details.options = details.options?.filter(option => !panelOnly.includes(option.id));
  }
  return withParts({ ...module, later, selection, canStart, meta: details }, (value) => parts.get(`${meta.id}/${value}`));
}
