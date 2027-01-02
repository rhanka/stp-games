import { signal, type ReadonlySignal, type Signal } from '@preact/signals';
import type { GameModule } from '../../core/contract';
import { preparePart } from '../../core/parts';
import { type Library, SILENCE } from '../../pwa/library';
import type { GameCard } from '../catalogue/card';
import { keepBoxes } from '../../pwa/update';
import { hasPart, loadGame, loadPart, openedPart } from '../games';
import { library } from '../library';
import { hasRecordedVoice, loadExhibit, loadImageControls, loadRecordedVoice, loadRest, loadWinBar } from '../loadRest';

export type Opening =
  /** The player has to ask for it. When a download has failed, the state in the library says why. */
  | { phase: 'waiting' }
  | { phase: 'loading' }
  /** All the code of the game is in memory: a round and a tutorial need no file any more. */
  | { phase: 'open'; module: GameModule }
  /** The files are there but the game does not start. */
  | { phase: 'broken' };
/** The same for a part of a game, which goes to the round by itself: src/core/parts.ts. */
export type PartOpening = 'waiting' | 'loading' | 'open' | 'broken';

/**
 * Opens the games one by one. The code of a game runs only once all its files are on the device or have just come from the server,
 * each one checked: a file cannot be missing halfway. What a page has opened stays open until it is closed.
 * A game comes with its first part. The others are opened in the same way, when the player chooses them.
 */
export function createOpenings(
  games: Pick<Library, 'ensure' | 'isLarge' | 'isReady'>, load: (card: GameCard) => Promise<GameModule>,
  parts: { has(id: string, value: string): boolean; load(id: string, value: string): Promise<void | boolean> },
) {
  const states = new Map<string, Signal<Opening>>();
  const stateOf = (id: string) => {
    if (!states.has(id)) states.set(id, signal<Opening>({ phase: 'loading' }));
    return states.get(id)!;
  };
  const partStates = new Map<string, Signal<PartOpening>>();
  const partOf = (id: string, value: string) => {
    const name = `${id}/${value}`;
    if (!partStates.has(name)) partStates.set(name, signal<PartOpening>(parts.has(id, value) ? 'open' : 'loading'));
    return partStates.get(name)!;
  };
  /** By id of a game, or by `<game>/<value>`. */
  const running = new Map<string, Promise<void>>();
  /** When the latest attempt began. */
  const began = new Map<string, number>();

  async function run(card: GameCard, asked: boolean) {
    const { id } = card.meta;
    const state = stateOf(id);
    if (state.peek().phase === 'open') return;
    // A large game waits for the player, unless this device already has it.
    if (!asked && !(await games.isReady(id)) && games.isLarge(id)) {
      state.value = { phase: 'waiting' };
      return;
    }
    state.value = { phase: 'loading' };
    if (!(await games.ensure(id))) {
      state.value = { phase: 'waiting' };
      return;
    }
    try {
      state.value = { phase: 'open', module: await load(card) };
    } catch (error) {
      console.error(error);
      state.value = { phase: 'broken' };
    }
  }

  async function runPart(id: string, value: string) {
    const state = partOf(id, value);
    if (state.peek() === 'open') return;
    state.value = 'loading';
    if (!(await games.ensure(`${id}/${value}`))) {
      state.value = 'waiting';
      return;
    }
    try {
      const ready = await parts.load(id, value);
      state.value = ready === false ? 'waiting' : 'open';
    } catch (error) {
      console.error(error);
      state.value = 'broken';
    }
  }

  /** Two callers share one attempt. */
  const once = (name: string, begin: () => Promise<void>) => {
    if (!running.has(name)) began.set(name, performance.now());
    const work = running.get(name) ?? begin().finally(() => running.delete(name));
    running.set(name, work);
    return work;
  };
  /**
   * The connection is back. The attempt under way can have begun without it: it then fails after this, and nobody would ask again. So another one
   * follows it, which does nothing for what is open. Not after a silence: that attempt has already asked twice, and the player has waited for its words long enough.
   */
  const anew = (name: string, begin: () => Promise<void>, begun?: () => void) => {
    const work = running.get(name);
    if (!work) return once(name, begin);
    const since = began.get(name)!;
    return work.then(() => {
      if (performance.now() - since >= SILENCE) return;
      begun?.();
      return once(name, begin);
    });
  };

  return {
    state: (id: string): ReadonlySignal<Opening> => stateOf(id),
    /** The page of the game is shown: opens it, unless it is a large game to download first. */
    enter: (card: GameCard) => once(card.meta.id, () => run(card, false)),
    /** The same, when the connection comes back. `begun`: see AskAgain in connection.ts. */
    enterAgain: (card: GameCard, begun?: () => void) => anew(card.meta.id, () => run(card, false), begun),
    /** The player asks for the game. */
    ask: (card: GameCard) => once(card.meta.id, () => run(card, true)),
    part: (id: string, value: string): ReadonlySignal<PartOpening> => partOf(id, value),
    /** The player has chosen this part. */
    askPart: (id: string, value: string) => once(`${id}/${value}`, () => runPart(id, value)),
    /** The same, when the connection comes back. */
    askPartAgain: (id: string, value: string, begun?: () => void) => anew(`${id}/${value}`, () => runPart(id, value), begun),
  };
}

// The standard form, visual chooser and next race must all wait for the same sections.
async function loadReadyPart(id: string, value: string): Promise<boolean> {
  const part = await loadPart(id, value);
  return preparePart(part, async name => {
    await openings.askPart(id, name);
    return openedPart(id, name);
  });
}

export const openings = createOpenings(library, async (card) => {
  // The page of a game, its round and its tutorial are among the files that it has just been given.
  const [module] = await Promise.all([loadGame(card), loadRest()]);
  await Promise.all([
    module.meta.showcase && module.createShowcase && loadExhibit(),
    module.wonRungs && loadWinBar(),
    module.scene && loadImageControls().catch(() => undefined), // without them the game still opens
    hasRecordedVoice(module.meta.id) && loadRecordedVoice().catch(() => undefined),
  ]);
  keepBoxes();
  return module;
}, { has: hasPart, load: loadReadyPart });
