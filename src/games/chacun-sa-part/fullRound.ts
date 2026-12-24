/** Script of a full round, played in the browser by play.e2e.ts and in the real game by index.test.ts: every tap, and what the status says. */
import type { Rect } from '../../core/contract';
import { createRandom } from '../../core/random';
import { placesOf, VIEW } from './layout';
import { createRound, cut, type Fraction, fractionOf, giveAll, isDone, KNIVES, largest, LEAST, type Level, type Page, pageOf, serve, shareOf, start, type State, WHOLE, write } from './rules';
import { texts } from './texts';

const { buttons, check, knife: knifeRect, number: numberRect } = placesOf();
/** Seconds of play that the script takes at most, with its touches: measured by e2e/plays.unit.ts. */
export const SECONDS = 35;

export interface Tap {
  /** Shares of the canvas. */
  x: number;
  y: number;
  /** Status once the tap has done its work, and the one to wait for before the next tap. */
  says: string;
  then?: string;
}

/** Knives that cut a piece in `count` parts, one after the other; null when they cannot. */
function waysTo(count: number, knives: readonly number[]): number[] | null {
  if (count === 1) return [];
  for (const knife of [...knives].sort((a, b) => b - a)) {
    const rest = count % knife === 0 ? waysTo(count / knife, knives) : null;
    if (rest) return [knife, ...rest];
  }
  return null;
}
/** The largest piece that, alone, makes every share: all the food is cut in pieces of this size. */
export function sizeFor(page: Page): number {
  for (let parts = 1; WHOLE / parts >= LEAST; parts++) {
    const size = WHOLE / parts;
    if ((shareOf(page) / size) % 1 === 0 && page.goods.every((length) => (length / size) % 1 === 0 && waysTo(length / size, KNIVES[page.level]))) return size;
  }
  throw new Error('this food cannot be shared');
}
/** Another writing of the same share. */
export const otherOf = ({ top, bottom }: Fraction): Fraction => ({ top: top * 2, bottom: bottom * 2 });
export const opening = (state: State): string => `${texts.pageOf(state.at + 1, state.pages.length)} ${texts.order(pageOf(state))} ${state.at === 0 ? texts.guide : texts.first}`;

/** Every page cut, given, served and written. */
export function fullRound(seed: number, level: Level): Tap[] {
  const taps: Tap[] = [];
  let state = start(createRound(createRandom(seed), level));
  const add = ({ x, y, width, height }: Rect, says: string, then?: string) => taps.push({ x: (x + width / 2) / VIEW.width, y: (y + height / 2) / VIEW.height, says, then });
  while (!isDone(state)) {
    const page = pageOf(state);
    const { food, guests } = page;
    const knives = KNIVES[level];
    const size = sizeFor(page);
    for (let piece = largest(state)!; piece.length > size; piece = largest(state)!) {
      const [knife] = waysTo(piece.length / size, knives)!;
      state = cut(state, piece, knife)!;
      add(knifeRect(knives.length, knives.indexOf(knife)), texts.cut(knife));
    }
    const pieces = () => state.board.plates[0];
    const asks = () => `${texts.ask(food)} ${texts.atGuest(guests[0], texts.seen(page, pieces()))}`;
    while (state.board.table.length > 0) {
      const gift = giveAll(state, state.board.table[0]);
      if (!('state' in gift)) throw new Error('the script gives wrong');
      state = gift.state;
      // The first page is served by itself.
      if (state.at > 0 || state.board.table.length > 0) add(buttons.all, texts.gave);
    }
    const quick = state.at === 0;
    const after = serve(state).state;
    if (page.writings === 0) add(quick ? buttons.all : buttons.serve, texts.told(page), isDone(after) ? undefined : opening(after));
    else add(quick ? buttons.all : buttons.serve, texts.fair, asks());
    state = after;
    const share = fractionOf(shareOf(page));
    for (const fraction of [share, otherOf(share)].slice(0, page.writings)) {
      add(numberRect(fraction.top - 1), texts.atSlot(true, fraction.top));
      add(numberRect(fraction.bottom - 1), texts.atSlot(false, fraction.bottom));
      const { named } = state;
      state = write(state, fraction).state;
      if (state.step === 'other') add(check, texts.other(fraction));
      else add(check, named ? texts.twice(named, fraction) : texts.named(fraction, page), isDone(state) ? undefined : opening(state));
    }
  }
  return taps;
}
