/** Finds a short round for the browser test of a game: SHORT=moulin npx vitest run --reporter=verbose src/boards/short.test.ts */
import { it } from 'vitest';
import { boardGames, playRound } from './testing';

const game = boardGames.find(({ id }) => id === process.env.SHORT);

it.runIf(game)('finds a short round', () => {
  const rounds = Array.from({ length: 60 }, (_, seed) => playRound(game!, ['difficile', 'facile'], seed + 1)).filter(({ end }) => end?.winner === 0).sort((a, b) => a.moves - b.moves);
  console.log(rounds[0].moves, rounds[0].end, rounds[0].text);
}, 600_000);
