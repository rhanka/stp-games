/** Script of a full round, played in the browser by play.e2e.ts and in the real game by index.test.ts: every tap, and what the status says. */
import { language } from '../../core/i18n';
import { createRandom } from '../../core/random';
import { BUTTONS, HINT, trayRect, VIEW } from './layout';
import { openBook, storyOf } from './book';
import { type MakeBook, whole } from './stories/kit';
import { ask, createRound, drawRound, hop, isDone, isOpen, type Level, pick, piecesOf, start, thoughtOf, wanted } from './rules';
import { asked, questionOf, texts } from './texts';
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

/** Over the landscape, where nothing is to be touched. */
const SKY = { x: 300, y: 20, width: 20, height: 20 };

/**
 * The hint in front of the first snail, then the first useful word of each tray, piece by piece. A touch passes the end of each story.
 * `book`: the part of the game, as the page gives it; the player has seen no story yet.
 */
export function fullRound(seed: number, level: Level, lang: Lang, book?: MakeBook): Tap[] {
  const taps: Tap[] = [];
  const random = createRandom(seed);
  let state = start(createRound(random, level, lang, book && drawRound(random, lang, openBook(...whole(book)), () => [])));
  const add = ({ x, y, width, height }: { x: number; y: number; width: number; height: number }, says: string, begins: string, then?: string) =>
    taps.push({ x: (x + width / 2) / VIEW.width, y: (y + height / 2) / VIEW.height, says, begins, then });
  const question = () => (isDone(state) ? texts.arrived : questionOf(state.round.trays[state.at].obstacle, state.passed > 0));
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
    const story = storyOf(state.round.trays[state.at].obstacle);
    const { state: after, answer } = hop(state);
    const ends = story && after.at > state.at ? story.told[language][2] : null;
    state = after;
    add(BUTTONS.go, texts.helps(answer.thing!, lang), ends ?? question(), ends ?? place());
    if (ends) add(SKY, place(), question());
  }
  return taps;
}
