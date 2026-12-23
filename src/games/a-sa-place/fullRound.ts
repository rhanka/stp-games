/** Script of a full round, played in the browser by play.e2e.ts and in the real game by index.test.ts: every tap, and what the status says. */
import type { Rect } from '../../core/contract';
import { createRandom } from '../../core/random';
import { CHECK, SPOT_RECTS, trayRect, VIEW } from './room';
import { check, createRound, isDone, type Level, missing, pageOf, place, sentencesOf, start, type State } from './rules';
import { taskOf, texts } from './texts';
import { say, textOf } from './words';

/** Seconds of play that the script takes at most, with its touches: measured by e2e/plays.unit.ts. */
export const SECONDS = 30;

export interface Tap {
  /** Shares of the canvas. */
  x: number;
  y: number;
  /** Status once the tap has done its work, and the one to wait for before the next tap. */
  says: string;
  then?: string;
}

/** What is said when a page opens: what to do, its number, and its whole text. */
export const opening = (state: State): string =>
  `${taskOf(texts, state) && `${taskOf(texts, state)} `}${texts.pageOf(state.at + 1, state.pages.length)} ${sentencesOf(state).map((sentence) => textOf(say(sentence, texts.lang))).join(' ')}`;

/** Every thing at its place, page after page, then the check. */
export function fullRound(seed: number, level: Level): Tap[] {
  const taps: Tap[] = [];
  let state = start(createRound(createRandom(seed), level));
  const add = ({ x, y, width, height }: Rect, says: string, then?: string) => taps.push({ x: (x + width / 2) / VIEW.width, y: (y + height / 2) / VIEW.height, says, then });
  while (!isDone(state)) {
    const { goal, things } = pageOf(state);
    goal.forEach((spot, i) => {
      if (!spot) return;
      add(trayRect(i, things.length), texts.chosen(things[i]));
      state = place(state, i, spot);
      add(SPOT_RECTS[spot], missing(state) === 0 ? texts.ready : texts.placed);
    });
    state = check(state).state;
    add(CHECK, texts.right, isDone(state) ? undefined : opening(state));
  }
  return taps;
}
