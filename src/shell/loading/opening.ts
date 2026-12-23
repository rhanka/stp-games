import { signal, type ReadonlySignal, type Signal } from '@preact/signals';
import type { GameModule } from '../../core/contract';
import type { Library } from '../../pwa/library';
import type { GameCard } from '../catalogue/card';
import { loadGame } from '../games';
import { library } from '../library';

export type Opening =
  /** The player has to ask for it. When a download has failed, the state in the library says why. */
  | { phase: 'waiting' }
  | { phase: 'loading' }
  /** All the code of the game is in memory: a round and a tutorial need no file any more. */
  | { phase: 'open'; module: GameModule }
  /** The files are there but the game does not start. */
  | { phase: 'broken' };

/**
 * Opens the games one by one. The code of a game runs only once all its files are on the device or have just come from the server,
 * each one checked: a file cannot be missing halfway. What a page has opened stays open until it is closed.
 */
export function createOpenings(games: Pick<Library, 'ensure' | 'isLarge' | 'isReady'>, load: (card: GameCard) => Promise<GameModule>) {
  const states = new Map<string, Signal<Opening>>();
  const stateOf = (id: string) => {
    if (!states.has(id)) states.set(id, signal<Opening>({ phase: 'loading' }));
    return states.get(id)!;
  };
  const running = new Map<string, Promise<void>>();

  async function run(card: GameCard, asked: boolean) {
    const { id } = card.meta;
    const state = stateOf(id);
    if (state.peek().phase === 'open') return;
    // A large game waits for the player, unless this device already has it.
    if (!asked && games.isLarge(id) && !(await games.isReady(id))) {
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

  const start = (card: GameCard, asked: boolean) => {
    const { id } = card.meta;
    const work = running.get(id) ?? run(card, asked).finally(() => running.delete(id));
    running.set(id, work);
    return work;
  };

  return {
    state: (id: string): ReadonlySignal<Opening> => stateOf(id),
    /** The page of the game is shown: opens it, unless it is a large game to download first. */
    enter: (card: GameCard) => start(card, false),
    /** The player asks for the game. */
    ask: (card: GameCard) => start(card, true),
  };
}

export const openings = createOpenings(library, loadGame);
