/** Plays a round by the hints without a browser: the script of a full round knows beforehand what the page has to say. No player downloads it. */
import { advance, createTestContext, press, tap } from '../../core/testing';
import type { GameMeta } from '../../core/contract';
import { createPatience, type Patience, type PatienceInstance } from '../game';
import { type ButtonId, planOf, VIEW } from '../table';
import { texts } from '../texts';

const { buttons } = planOf([], { ...VIEW, wide: false });
/** The middle of a button under the cards, in the box of the game. */
export const middleOf = (id: ButtonId) => ({ x: buttons[id].x + buttons[id].width / 2, y: buttons[id].y + buttons[id].height / 2 });

/** What the status says after a hint, then once its cards have moved. */
export interface Hinted { readonly idea: string; readonly done: string }

/** More hints than that are a way that goes round in circles. */
const MOST = 200;

/** For a patience where a card is always taken, then let go. From the deal to the hint after which the game can finish by itself. */
export function rehearse(game: PatienceInstance): Hinted[] {
  const hints: Hinted[] = [];
  while (game.status.value !== texts.ready) {
    tap(game, middleOf('hint').x, middleOf('hint').y);
    // The first one can ask for some thought. It finds the whole way.
    for (let wait = 0; hints.length === 0 && game.status.value === texts.searching && wait < 100; wait++) advance(game, 0.1);
    const idea = game.status.value;
    if (!idea.endsWith('?') || hints.length === MOST) throw new Error(`Hint ${hints.length + 1} gives no way to the end: “${idea}”`);
    press(game, 'primary');
    press(game, 'primary');
    hints.push({ idea, done: game.status.value });
  }
  return hints;
}

/** The round that the page gives for a seed. */
export const rehearsed = (patience: Patience, meta: GameMeta, seed: number): Hinted[] => rehearse(createPatience(patience, createTestContext({ seed, meta })));
