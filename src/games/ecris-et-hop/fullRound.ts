/** Script of a full round, played in the browser by play.e2e.ts and in the real game by index.test.ts: every tap, and what the status says. */
import { createRandom } from '../../core/random';
import { BUTTONS, HINT, trayRect, VIEW } from './layout';
import { ask, createRound, hop, isDone, isOpen, type Level, pick, piecesOf, start, thoughtOf, wanted } from './rules';
import { asked, texts } from './texts';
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
  /** What `says`, or `then`, begins with, even if the bubble has opened by itself meanwhile: a slow browser can take ten seconds of play. */
  begins: string;
}

/** The hint in front of the first snail, then the first useful word of each tray, piece by piece. */
export function fullRound(seed: number, level: Level, lang: Lang): Tap[] {
  const taps: Tap[] = [];
  let state = start(createRound(createRandom(seed), level, lang));
  const add = ({ x, y, width, height }: { x: number; y: number; width: number; height: number }, says: string, begins: string, then?: string) =>
    taps.push({ x: (x + width / 2) / VIEW.width, y: (y + height / 2) / VIEW.height, says, begins, then });
  const question = () => (isDone(state) ? texts.arrived : state.passed > 0 ? texts.second : texts.obstacles[state.round.trays[state.at].obstacle]);
  const place = () => (!isDone(state) && isOpen(state) ? asked(question(), thoughtOf(state), lang) : question());
  state = ask(state)!;
  // A space, then what the snail thinks of: the question alone is not enough.
  add(HINT, place(), `${question()} `);
  while (!isDone(state)) {
    const pieces = piecesOf(state);
    for (const part of partsOf(wanted(state))) {
      const index = pieces.indexOf(part);
      add(trayRect(index, pieces.length), place(), question());
      state = pick(state, index)!;
    }
    const { state: after, answer } = hop(state);
    state = after;
    add(BUTTONS.go, texts.helps(answer.thing!, lang), question(), place());
  }
  return taps;
}
