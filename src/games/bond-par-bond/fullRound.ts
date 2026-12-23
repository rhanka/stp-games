/** Script of a full round, played in the browser by play.e2e.ts and in the real game by index.test.ts: every tap, and what the status says. */
import { createRandom } from '../../core/random';
import { worded } from '../../core/words';
import { cardRect, firstStone, stoneX, VIEW } from './layout';
import { canFinish, cardsLeft, createRound, hop, isCrossed, type Level } from './rules';
import { texts } from './texts';

/** Seconds of play that the script takes at most, with its touches: measured by e2e/plays.unit.ts. */
export const SECONDS = 45;

export interface Tap {
  /** Shares of the canvas. */
  x: number;
  y: number;
  /** Status once the tap has done its work. */
  says: string;
}

/** The round of a seed, by an order of the cards that takes every berry. */
export function fullRound(seed: number, level: Level): Tap[] {
  const taps: Tap[] = [];
  const add = (x: number, y: number, says: string) => taps.push({ x: x / VIEW.width, y: y / VIEW.height, says });
  const round = createRound(createRandom(seed), level);
  round.crossings.forEach((crossing, index) => {
    let state = { ...round.state, crossing, at: 0, played: [] as readonly number[], eaten: [] as readonly number[] };
    while (!isCrossed(state)) {
      const { at } = state;
      const moves = cardsLeft(state).map((card) => ({ card, ...hop(state, card, at + crossing.hand[card]) }));
      const { card, state: next } = moves.find((move) => move.kind === 'exact' && canFinish(move.state))!;
      const rect = cardRect(card, crossing.hand.length);
      const value = crossing.hand[card];
      add(rect.x + rect.width / 2, rect.y + rect.height / 2, level === 'a' ? worded(texts.stepByStep) : texts.chosen(value));
      const scroll = firstStone(at, crossing.length, value < 0);
      for (let step = level === 'a' ? 1 : value; step <= Math.max(value, step); step++) {
        const last = step === value;
        const done = isCrossed(next) && index + 1 < round.crossings.length;
        const exact = next.eaten.length > state.eaten.length ? `${texts.exact(next.at)} ${texts.berry}` : texts.exact(next.at);
        add(stoneX(at + step, scroll), 215, !last ? worded(texts.stepByStep) : done ? texts.crossing(index + 2, round.crossings.length) : exact);
        if (last) break;
      }
      state = next;
    }
  });
  return taps;
}
