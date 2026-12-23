/** Script of a full round, played in the browser by play.e2e.ts and in the real game by index.test.ts: every tap, and what the status says. */
import { createRandom } from '../../core/random';
import { BUTTONS, trayRect, VIEW } from './layout';
import { createRound, hop, isDone, type Level, pick, piecesOf, start, thoughtOf, wanted } from './rules';
import { texts } from './texts';
import { type Lang, partsOf } from './words';

/** Seconds of play that the script takes at most, with its touches: measured by e2e/plays.unit.ts. */
export const SECONDS = 55;

export interface Tap {
  /** Shares of the canvas. */
  x: number;
  y: number;
  /** Status once the tap has done its work, and the one to wait for before the next tap. */
  says: string;
  then?: string;
}

/** The first useful word of each tray, piece by piece. */
export function fullRound(seed: number, level: Level, lang: Lang): Tap[] {
  const taps: Tap[] = [];
  let state = start(createRound(createRandom(seed), level, lang));
  const add = ({ x, y, width, height }: { x: number; y: number; width: number; height: number }, says: string, then?: string) =>
    taps.push({ x: (x + width / 2) / VIEW.width, y: (y + height / 2) / VIEW.height, says, then });
  const place = () =>
    (isDone(state) ? texts.arrived : texts.thinks(state.passed > 0 ? texts.second : texts.obstacles[state.round.trays[state.at].obstacle], thoughtOf(state).thing, lang));
  while (!isDone(state)) {
    const pieces = piecesOf(state);
    for (const part of partsOf(wanted(state))) {
      const index = pieces.indexOf(part);
      add(trayRect(index, pieces.length), place());
      state = pick(state, index)!;
    }
    const { state: after, answer } = hop(state);
    state = after;
    add(BUTTONS.go, texts.helps(answer.thing!, lang), place());
  }
  return taps;
}
