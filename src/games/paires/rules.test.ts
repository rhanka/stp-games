import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import {
  FACES,
  MISMATCH_VISIBLE_SECONDS,
  createDeck,
  createState,
  flipCard,
  gridForCards,
  layoutBoard,
  outcomeFor,
  parseCardCount,
  parsePlayerCount,
  resolveMismatch,
  type MemoryState,
} from './rules';

function freshState(seed: number, playerCount: 1 | 2 = 1, cardCount = 12): MemoryState {
  return createState(createRandom(seed), { cardCount, playerCount });
}

/** Indices of two hidden cards sharing a face. */
function findPair(state: MemoryState): [number, number] {
  const seen = new Map<string, number>();
  for (const [index, card] of state.cards.entries()) {
    if (card.phase !== 'hidden') continue;
    const other = seen.get(card.faceId);
    if (other !== undefined) return [other, index];
    seen.set(card.faceId, index);
  }
  throw new Error('no hidden pair left');
}

/** Indices of two hidden cards with different faces. */
function findMismatch(state: MemoryState): [number, number] {
  const first = state.cards.findIndex((card) => card.phase === 'hidden');
  const second = state.cards.findIndex(
    (card, index) => index !== first && card.phase === 'hidden' && card.faceId !== state.cards[first].faceId,
  );
  if (first < 0 || second < 0) throw new Error('no hidden mismatch left');
  return [first, second];
}

/** Plays a perfect round: always flips the two cards of a pair. */
function playPerfectly(state: MemoryState): MemoryState {
  let current = state;
  while (current.phase !== 'finished') {
    const [a, b] = findPair(current);
    current = flipCard(flipCard(current, a), b);
  }
  return current;
}

describe('face catalogue', () => {
  it('offers plants, animals and objects with unique French names', () => {
    expect(FACES).toHaveLength(18);
    expect(new Set(FACES.map((face) => face.name)).size).toBe(18);
    for (const category of ['plante', 'animal', 'objet'] as const) {
      expect(FACES.filter((face) => face.category === category)).toHaveLength(6);
    }
    expect(FACES.map((face) => face.name)).toContain('clé');
    expect(FACES.map((face) => face.name)).toContain('étoile');
  });
});

describe('seeded fair shuffle', () => {
  it('is deterministic for a given seed', () => {
    expect(createDeck(createRandom(7), 6)).toEqual(createDeck(createRandom(7), 6));
  });

  it('gives a different deck for a different seed', () => {
    expect(createDeck(createRandom(1), 6)).not.toEqual(createDeck(createRandom(2), 6));
  });

  it('contains each chosen face exactly twice and no other face', () => {
    const deck = createDeck(createRandom(7), 6);
    expect(deck).toHaveLength(12);
    const counts = new Map<string, number>();
    for (const faceId of deck) counts.set(faceId, (counts.get(faceId) ?? 0) + 1);
    expect(counts.size).toBe(6);
    for (const count of counts.values()) expect(count).toBe(2);
    const catalog = new Set(FACES.map((face) => face.id));
    for (const faceId of counts.keys()) expect(catalog.has(faceId)).toBe(true);
  });

  it('varies both the chosen faces and their positions across seeds', () => {
    const chosenSets = new Set<string>();
    const firstCards = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const deck = createDeck(createRandom(seed), 6);
      chosenSets.add([...new Set(deck)].sort().join(','));
      firstCards.add(deck[0]);
    }
    expect(chosenSets.size).toBeGreaterThan(1);
    expect(firstCards.size).toBeGreaterThan(1);
  });

  it('does not leave the two copies of a pair side by side', () => {
    // Without the second shuffle every deck would be [x, x, y, y, ...].
    for (let seed = 1; seed <= 12; seed++) {
      const deck = createDeck(createRandom(seed), 6);
      expect(deck.some((faceId, index) => index % 2 === 0 && faceId !== deck[index + 1])).toBe(true);
    }
  });

  it('scales to 8 and 12 pairs', () => {
    expect(createDeck(createRandom(3), 8)).toHaveLength(16);
    expect(createDeck(createRandom(3), 12)).toHaveLength(24);
  });
});

describe('option parsing and layout', () => {
  it('falls back to 12 cards and 1 player on unknown values', () => {
    expect(parseCardCount(undefined)).toBe(12);
    expect(parseCardCount('16')).toBe(16);
    expect(parseCardCount('24')).toBe(24);
    expect(parseCardCount('99')).toBe(12);
    expect(parsePlayerCount('2')).toBe(2);
    expect(parsePlayerCount(undefined)).toBe(1);
    expect(parsePlayerCount('3')).toBe(1);
  });

  it('maps card counts to portrait grids', () => {
    expect(gridForCards(12)).toEqual({ cols: 3, rows: 4 });
    expect(gridForCards(16)).toEqual({ cols: 4, rows: 4 });
    expect(gridForCards(24)).toEqual({ cols: 4, rows: 6 });
  });

  it('lays out non-overlapping cards inside the view, each easy to tap', () => {
    for (const count of [12, 16, 24]) {
      const layout = layoutBoard(count, 360, 640);
      expect(layout.cards).toHaveLength(count);
      for (const rect of layout.cards) {
        expect(rect.width).toBeGreaterThanOrEqual(60);
        expect(rect.height).toBeGreaterThanOrEqual(60);
        expect(rect.x).toBeGreaterThanOrEqual(0);
        expect(rect.y).toBeGreaterThanOrEqual(0);
        expect(rect.x + rect.width).toBeLessThanOrEqual(360);
        expect(rect.y + rect.height).toBeLessThanOrEqual(640);
      }
      for (let i = 0; i < layout.cards.length; i++) {
        for (let j = i + 1; j < layout.cards.length; j++) {
          const a = layout.cards[i];
          const b = layout.cards[j];
          const overlap =
            a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
          expect(overlap).toBe(false);
        }
      }
    }
  });
});

describe('matching and turns', () => {
  it('starts with every card hidden and player 1 to move', () => {
    const state = freshState(3, 2);
    expect(state.cards.every((card) => card.phase === 'hidden')).toBe(true);
    expect(state.phase).toBe('await-first');
    expect(state.currentPlayer).toBe(0);
    expect(outcomeFor(state)).toBeNull();
  });

  it('marks a matching pair, scores it and lets the same player continue', () => {
    const [a, b] = findPair(freshState(3, 2));
    const afterFirst = flipCard(freshState(3, 2), a);
    const state = flipCard(afterFirst, b);
    expect(state.cards[a].phase).toBe('matched');
    expect(state.cards[b].phase).toBe('matched');
    expect(state.pairs).toEqual([1, 0]);
    expect(state.attempts).toEqual([1, 0]);
    expect(state.currentPlayer).toBe(0);
    expect(state.phase).toBe('await-first');
    expect(state.firstIndex).toBeNull();
  });

  it('keeps a mismatch visible in resolving, then hands the turn over', () => {
    const [a, b] = findMismatch(freshState(3, 2));
    let state = freshState(3, 2);
    state = flipCard(state, a);
    state = flipCard(state, b);
    expect(state.phase).toBe('resolving');
    expect(state.cards[a].phase).toBe('revealed');
    expect(state.cards[b].phase).toBe('revealed');
    expect(state.attempts).toEqual([1, 0]);
    expect(state.currentPlayer).toBe(0);

    const resolved = resolveMismatch(state);
    expect(resolved.cards[a].phase).toBe('hidden');
    expect(resolved.cards[b].phase).toBe('hidden');
    expect(resolved.currentPlayer).toBe(1);
    expect(resolved.phase).toBe('await-first');
  });

  it('keeps the turn with the only player after a mismatch in solo mode', () => {
    const [a, b] = findMismatch(freshState(4, 1));
    let state = freshState(4, 1);
    state = resolveMismatch(flipCard(flipCard(state, a), b));
    expect(state.currentPlayer).toBe(0);
    expect(state.phase).toBe('await-first');
  });

  it('forbids opening a third card while a mismatch is resolving', () => {
    const [a, b] = findMismatch(freshState(5, 2));
    let state = freshState(5, 2);
    state = flipCard(flipCard(state, a), b);
    const third = state.cards.findIndex(
      (card, index) => card.phase === 'hidden' && index !== a && index !== b,
    );
    expect(third).toBeGreaterThanOrEqual(0);
    const afterThird = flipCard(state, third);
    expect(afterThird).toBe(state);
    expect(afterThird.cards[third].phase).toBe('hidden');
    expect(afterThird.phase).toBe('resolving');
  });

  it('ignores flipping the same revealed card twice or a matched card', () => {
    const [a, b] = findPair(freshState(6, 1));
    const afterFirst = flipCard(freshState(6, 1), a);
    expect(flipCard(afterFirst, a)).toBe(afterFirst);
    const afterMatch = flipCard(afterFirst, b);
    expect(flipCard(afterMatch, a)).toBe(afterMatch);
    expect(flipCard(afterMatch, 999)).toBe(afterMatch);
  });

  it('treats resolving outside a mismatch as a no-op', () => {
    const state = freshState(7, 2);
    expect(resolveMismatch(state)).toBe(state);
  });
});

describe('end of round', () => {
  it('finishes a perfect solo round with the attempt count as score', () => {
    const state = playPerfectly(freshState(8, 1));
    expect(state.phase).toBe('finished');
    expect(state.matchedPairs).toBe(6);
    expect(state.cards.every((card) => card.phase === 'matched')).toBe(true);
    const outcome = outcomeFor(state);
    expect(outcome).not.toBeNull();
    expect(outcome?.result).toBe('won');
    expect(outcome?.score).toBe(6);
    expect(outcome?.message).toContain('6 essais');
  });

  it('credits every pair to the solo player and refuses further flips', () => {
    const state = playPerfectly(freshState(9, 1));
    expect(flipCard(state, 0)).toBe(state);
    expect(state.pairs).toEqual([6, 0]);
  });

  it('declares player 1 the winner when player 1 finds every pair', () => {
    const state = playPerfectly(freshState(10, 2));
    const outcome = outcomeFor(state);
    expect(outcome?.result).toBe('won');
    expect(outcome?.score).toBe(6);
    expect(outcome?.message).toContain('Joueur 1 gagne');
    expect(outcome?.message).toContain('contre 0');
  });

  it('keeps a mismatched pair readable for at least two seconds', () => {
    expect(MISMATCH_VISIBLE_SECONDS).toBeGreaterThanOrEqual(2.2);
    expect(MISMATCH_VISIBLE_SECONDS).toBeLessThanOrEqual(3.5);
  });

  it('keeps every outcome message on one short line', () => {
    const solo = freshState(12, 1);
    const soloDone: MemoryState = { ...solo, matchedPairs: solo.pairCount, attempts: [12, 0], pairs: [12, 0] };
    // pairCount is 6 here; the message only depends on the attempt count.
    expect(outcomeFor(soloDone)?.message.length).toBeLessThanOrEqual(38);

    const duo = freshState(13, 2, 24);
    const duoWon: MemoryState = { ...duo, matchedPairs: duo.pairCount, pairs: [12, 0] };
    expect(outcomeFor(duoWon)?.message.length).toBeLessThanOrEqual(38);

    const duoDraw: MemoryState = { ...duo, matchedPairs: duo.pairCount, pairs: [6, 6] };
    expect(outcomeFor(duoDraw)?.message.length).toBeLessThanOrEqual(38);
  });

  it('declares a draw at equal pairs', () => {
    const base = freshState(11, 2);
    const tied: MemoryState = { ...base, matchedPairs: base.pairCount, pairs: [3, 3], phase: 'finished' };
    const outcome = outcomeFor(tied);
    expect(outcome?.result).toBe('draw');
    expect(outcome?.score).toBe(3);
    expect(outcome?.message).toContain('Égalité');
  });
});
