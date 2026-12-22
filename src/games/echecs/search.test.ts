import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { MAX_THINKING_STEPS, POSITIONS_PER_STEP } from './game';
import { Match, moveFrom, moveTo, squareName } from './rules';
import { Search, type Level } from './search';

const text = (move: number) => squareName(moveFrom(move)) + squareName(moveTo(move));

/** Searches like the game does: same budget, cut into slices. */
function answer(match: Match, level: Level, seed = 1): Search {
  const search = new Search(match, level, createRandom(seed));
  for (let i = 0; i < MAX_THINKING_STEPS && !search.run(POSITIONS_PER_STEP); i++);
  return search;
}

describe('computer player', () => {
  it.each(['facile', 'moyen', 'difficile'] as const)('finds a mate in one: %s', (level) => {
    expect(text(answer(new Match('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1'), level, 5).best)).toBe('a1a8');
  });

  it('finds a mate in two and a queen left unprotected', () => {
    // One rook closes the seventh row, the other gives mate on the eighth.
    const ladder = new Match('7k/8/8/8/8/8/R7/1R4K1 w - - 0 1');
    ladder.play(answer(ladder, 'difficile').best);
    ladder.play(ladder.legal[0]);
    ladder.play(answer(ladder, 'difficile').best);
    expect(ladder.ending).toBe('checkmate');
    expect(text(answer(new Match('4k3/8/8/3q4/8/2N5/8/4K3 w - - 0 1'), 'moyen').best)).toBe('c3d5');
  });

  it('does not take a protected pawn with its queen', () => {
    const fen = '4k3/2p5/3p4/8/8/8/3Q4/4K3 w - - 0 1';
    for (const level of ['moyen', 'difficile'] as const) {
      for (let seed = 0; seed < 5; seed++) expect(text(answer(new Match(fen), level, seed).best)).not.toBe('d2d6');
    }
  });

  it('gives the same answer whatever the size of the slices', () => {
    const fen = 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1';
    const whole = new Search(new Match(fen), 'difficile', createRandom(9));
    whole.run(12_000);
    const sliced = new Search(new Match(fen), 'difficile', createRandom(9));
    for (let i = 0; i < 1200; i++) sliced.run(10);
    expect([sliced.best, sliced.visited, sliced.depth]).toEqual([whole.best, whole.visited, whole.depth]);
  });

  it('avoids repeating a position when it is winning', () => {
    const match = new Match('7k/8/8/8/8/8/1R6/K1Q5 w - - 0 1');
    for (let i = 0; i < 30 && !match.ending; i++) {
      match.play(match.turn === 1 ? answer(match, 'difficile').best : match.legal[i % match.legal.length]);
    }
    expect(match.ending).toBe('checkmate');
  });

  it('wins with a lone rook before the fifty-move rule', () => {
    const match = new Match('8/8/8/4k3/8/8/8/R3K3 w - - 0 1');
    while (!match.ending) match.play(answer(match, 'difficile').best);
    expect(match.ending).toBe('checkmate');
  });
});
