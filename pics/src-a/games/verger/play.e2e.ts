import { expect, test } from '@playwright/test';
import { answers, roundClock, TEST_LIMIT } from '../../../e2e/pace';
import type { PlayFullRound } from '../../../e2e/play';
import { unlessEnded } from '../../../e2e/touch';
import { fr } from './texts';

/**
 * Level 1 is a 6 x 7 rectangle with three kinds of fruit and a small harvest
 * to gather, so sweeping neighbouring pairs finds its swaps on any seed.
 * Geometry mirrors layout.ts for that board: cell 54, origin (18, 83), view 360 x 540.
 */
const COLS = 6;
const ROWS = 7;
const CELL = 54;
const ORIGIN_X = 18;
const ORIGIN_Y = 83;
const VIEW_W = 360;
const VIEW_H = 540;

const centre = (col: number, row: number): [number, number] => [
  (ORIGIN_X + (col + 0.5) * CELL) / VIEW_W,
  (ORIGIN_Y + (row + 0.5) * CELL) / VIEW_H,
];

type Cell = readonly [col: number, row: number];
type Pair = readonly [Cell, Cell];
/** Each fruit with the one on its right, then with the one below. */
const PAIRS: readonly Pair[] = Array.from({ length: COLS * ROWS }, (_, cell): Cell => [cell % COLS, Math.floor(cell / COLS)]).flatMap(([col, row]) => [
  ...(col < COLS - 1 ? [[[col, row], [col + 1, row]]] as const : []),
  ...(row < ROWS - 1 ? [[[col, row], [col, row + 1]]] as const : []),
]);

/** Pairs for the whole round: 200 simulated ones took 22 usually, and 52 at most. The game waits for the player, so its round is not limited by its time. */
const MOST_PAIRS = 80;
/** What the status says of the round when it has nothing else to say: the moves that are left, then the harvest. */
const MOVES = /^(\d+) coups?\b/;
const [SELECTED, INVALID, HINT] = [fr.msgSelected, fr.msgInvalid, fr.msgHint].map((text) => text.trim());
/** Seconds of play from the answer to a good pair to the end of its fall, when nothing else follows. The game says so when there is more. */
const FALL = 0.6;

/**
 * Tries the neighbouring pairs in turn until the orchard is gathered. The game answers each touch in its status, and the script waits for this answer: a touch
 * that is lost fails, even when the round could be won without it.
 */
const play: PlayFullRound = async ({ page, status, choose, start, tap }) => {
  test.setTimeout(TEST_LIMIT);
  await choose('2D');
  await start();
  const end = page.locator('.end');
  const until = answers(await roundClock(page), (milliseconds) => page.waitForTimeout(milliseconds));
  let said = '';
  let over = false;
  /** What the game says, or the end of the round. */
  const hear = (text: string | null) => {
    over = text === null;
    said = text ?? '';
  };
  // A long fall can end the round just before the tap: the result is judged below.
  const touch = ([col, row]: Cell) => until.touch(() => unlessEnded(tap(...centre(col, row))));
  const movesIn = (text: string) => Number(MOVES.exec(text)?.[1] ?? NaN);
  let moves = movesIn((await status.textContent()) ?? '');

  let waiting: Pair[] = [];
  /** The fruit that the game keeps chosen after a pair that lines up nothing. A touch beside it would be another pair. */
  let kept: Cell | null = null;
  const isFar = ([col, row]: Cell) => !kept || Math.abs(col - kept[0]) + Math.abs(row - kept[1]) > 1;
  for (let count = 0; count < MOST_PAIRS && !over; count++) {
    if (!waiting.some(([one]) => isFar(one))) waiting = [...waiting, ...PAIRS];
    const [[one, other]] = waiting.splice(waiting.findIndex(([first]) => isFar(first)), 1);
    await touch(one);
    hear(await until.saysOrEnds((text) => text === SELECTED));
    if (over) break;
    // The pair is refused, or it costs a move. The first of the two sentences can also leave by itself: that is no answer, nor is the hint of the game.
    await touch(other);
    hear(await until.saysOrEnds((text) => text === INVALID || movesIn(text) < moves || !(MOVES.test(text) || [SELECTED, HINT].includes(text))));
    kept = said === INVALID ? one : null;
    if (kept || over) continue;
    moves--;
    // A touch during the fall follows its fruit to another place: the next one waits.
    hear(await until.settles((text) => MOVES.test(text), FALL));
  }
  await expect(end, `No end after ${MOST_PAIRS} pairs`).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Gagné !', exact: true }), 'the round was not won').toBeVisible();
};

export default play;
