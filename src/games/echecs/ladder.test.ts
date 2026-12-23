import { expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { MAX_THINKING_STEPS, POSITIONS_PER_STEP } from './game';
import { BLACK, Match, WHITE } from './rules';
import { Search, STRENGTHS } from './search';

/** Moves drawn at the start of a game, so that two rungs do not play the same one again. Both colours play each start. */
const OPENING = 4;
/** Half-moves after which a game is a draw, for the measure only. */
const LONG = 240;

/** One game; the points of the stronger rung: 1, 0.5 or 0. */
function points(strong: number, weak: number, number: number): number {
  const opening = createRandom(1000 + (number >> 1));
  const random = createRandom(5000 + number);
  const match = new Match();
  for (let i = 0; i < OPENING; i++) match.play(match.legal[Math.floor(opening() * match.legal.length)]);
  const side = number % 2 ? BLACK : WHITE;
  while (!match.ending && match.history.length < LONG) {
    const search = new Search(match, match.turn === side ? strong : weak, random);
    search.run(MAX_THINKING_STEPS * POSITIONS_PER_STEP);
    match.play(search.best);
  }
  if (match.ending !== 'checkmate') return 0.5;
  return match.turn === side ? 0 : 1;
}

// The lower half of the ladder, a few seconds: the seeds are fixed, so the figures are always the same. The whole of it is measured below.
it.each([[2, 1], [3, 2], [4, 3], [5, 4]])('rung %s wins most of its games against rung %s, and not all', (strong, weak) => {
  const games = 60;
  let sum = 0;
  for (let number = 0; number < games; number++) sum += points(strong, weak, number);
  expect(sum / games).toBeGreaterThan(0.55);
  expect(sum / games).toBeLessThan(0.85);
}, 30_000);

/**
 * The measure of docs/CHESS_LADDER.md, by hand after a change of the search: LADDER="10 9" SECONDS=50 FROM=0 npx vitest run --reporter=verbose ladder.
 * FROM is the number of the first game: a next run goes on from there.
 */
it.runIf(process.env.LADDER)('measures one rung against another', () => {
  const [strong, weak] = process.env.LADDER!.split(' ').map(Number);
  expect(STRENGTHS[strong - 1] && STRENGTHS[weak - 1]).toBeTruthy();
  const from = Number(process.env.FROM ?? 0);
  const end = performance.now() + Number(process.env.SECONDS ?? 50) * 1000;
  const count = [0, 0, 0];
  let number = from;
  // By two: each start is played with both colours.
  while (performance.now() < end) for (let i = 0; i < 2; i++) count[points(strong, weak, number++) * 2]++;
  const games = number - from;
  console.log(`${strong} against ${weak}, games ${from} to ${number - 1}: won ${count[2]}, drawn ${count[1]}, lost ${count[0]}, ${((100 * (count[2] + count[1] / 2)) / games).toFixed(1)} %`);
}, 600_000);
