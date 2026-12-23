import { describe, expect, it } from 'vitest';
import { createRandom } from '../../core/random';
import { createAnalysis, placedBefore, reachableCards } from './analysis';
import { createDeal, deckOf, WINNABLE_SEEDS } from './deals';
import {
  bestTarget, type Card, cardOf, cardsAt, type Column, deal, DECK, finishMoves, hiddenCount, isRed, isWon, type Move, play, rankOf, type Source, type State,
  stockMove, type Suit, suitOf, targetsOf, usefulTargets,
} from './rules';
import { solve } from './solver';

const SPADES = 0, HEARTS = 1, CLUBS = 2, DIAMONDS = 3;
const S = (rank: number) => cardOf(SPADES, rank);
const H = (rank: number) => cardOf(HEARTS, rank);
const C = (rank: number) => cardOf(CLUBS, rank);
const D = (rank: number) => cardOf(DIAMONDS, rank);

/** A position with only the given cards. */
function position(init: Partial<Omit<State, 'columns'>> & { columns?: Partial<Column>[] }): State {
  const columns = Array.from({ length: 7 }, (_, i): Column => ({ down: [], up: [], ...init.columns?.[i] }));
  return { drawCount: 1, stock: [], waste: [], foundations: [0, 0, 0, 0], ...init, columns };
}

const column = (index: number, count = 1): Source => ({ pile: 'column', index, count });
const waste: Source = { pile: 'waste' };
const move = (from: Source, to: number | 'foundation'): Move =>
  ({ type: 'move', from, to: to === 'foundation' ? { pile: 'foundation' } : { pile: 'column', index: to } });

function allCards(state: State): Card[] {
  return [
    ...state.stock, ...state.waste, ...state.columns.flatMap(({ down, up }) => [...down, ...up]),
    ...state.foundations.flatMap((count, suit) => Array.from({ length: count }, (_, i) => cardOf(suit as Suit, i + 1))),
  ].sort((a, b) => a - b);
}

function expectValid(state: State): void {
  expect(allCards(state)).toEqual(DECK);
  for (const { down, up } of state.columns) {
    if (down.length > 0) expect(up.length).toBeGreaterThan(0);
    for (let i = 1; i < up.length; i++) {
      expect(rankOf(up[i])).toBe(rankOf(up[i - 1]) - 1);
      expect(isRed(up[i])).not.toBe(isRed(up[i - 1]));
    }
  }
}

describe('deal', () => {
  it('lays one to seven cards, the last one face up, and keeps 24 in the stock', () => {
    const state = deal(deckOf(5), 1);
    expect(state.columns.map(({ down }) => down.length)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(state.columns.every(({ up }) => up.length === 1)).toBe(true);
    expect(state.stock).toHaveLength(24);
    expect(state.waste).toHaveLength(0);
    expectValid(state);
  });

  it('comes from the given generator', () => {
    for (const kind of ['hasard', 'gagnable'] as const) {
      expect(createDeal(createRandom(8), kind, 1)).toEqual(createDeal(createRandom(8), kind, 1));
      expect(createDeal(createRandom(8), kind, 1)).not.toEqual(createDeal(createRandom(9), kind, 1));
      expectValid(createDeal(createRandom(8), kind, 3));
    }
  });
});

describe('columns', () => {
  it('take the next lower rank of the other colour, and nothing else', () => {
    const state = position({ columns: [{ up: [S(8)] }, { up: [H(7)] }, { up: [C(7)] }, { up: [D(6)] }, { up: [D(9)] }] });
    expect(play(state, move(column(1), 0))!.columns[0].up).toEqual([S(8), H(7)]);
    expect(play(state, move(column(2), 0))).toBeNull(); // same colour
    expect(play(state, move(column(3), 0))).toBeNull(); // two ranks lower
    expect(play(state, move(column(4), 0))).toBeNull(); // higher
    expect(play(state, move(column(0), 0))).toBeNull(); // on itself
  });

  it('move a run, whole or in part, and turn over the card left on top', () => {
    const state = position({ columns: [{ down: [C(2), C(3)], up: [H(9), S(8), D(7)] }, { up: [S(10)] }, { up: [D(9)] }] });
    const whole = play(state, move(column(0, 3), 1))!;
    expect(whole.columns[1].up).toEqual([S(10), H(9), S(8), D(7)]);
    expect(whole.columns[0]).toEqual({ down: [C(2)], up: [C(3)] });
    const part = play(state, move(column(0, 2), 2))!;
    expect(part.columns[2].up).toEqual([D(9), S(8), D(7)]);
    expect(part.columns[0]).toEqual({ down: [C(2), C(3)], up: [H(9)] });
    expect(play(state, move(column(0, 4), 1))).toBeNull(); // hidden cards stay
    expect(play(state, move(column(0, 0), 1))).toBeNull();
  });

  it('are refilled by a king or its run only', () => {
    const state = position({ columns: [{}, { down: [C(2)], up: [H(13), S(12)] }, { up: [S(11)] }] });
    expect(play(state, move(column(1, 2), 0))!.columns[0].up).toEqual([H(13), S(12)]);
    expect(play(state, move(column(1, 1), 0))).toBeNull();
    expect(play(state, move(column(2), 0))).toBeNull();
  });
});

describe('foundations', () => {
  it('go up from the ace in one suit, one card at a time', () => {
    const state = position({ foundations: [0, 3, 0, 0], waste: [S(1)], columns: [{ up: [H(4)] }, { up: [H(5)] }, { up: [D(4)] }, { up: [D(5), S(4)] }] });
    expect(play(state, move(waste, 'foundation'))!.foundations).toEqual([1, 3, 0, 0]);
    expect(play(state, move(column(0), 'foundation'))!.foundations).toEqual([0, 4, 0, 0]);
    expect(play(state, move(column(1), 'foundation'))).toBeNull();
    expect(play(state, move(column(2), 'foundation'))).toBeNull();
    expect(play(state, move(column(3, 2), 'foundation'))).toBeNull();
  });

  it('give a card back to a column', () => {
    const state = position({ foundations: [0, 3, 0, 0], columns: [{ up: [S(4)] }] });
    const next = play(state, move({ pile: 'foundation', suit: HEARTS }, 0))!;
    expect(next.columns[0].up).toEqual([S(4), H(3)]);
    expect(next.foundations).toEqual([0, 2, 0, 0]);
    expect(play(state, move({ pile: 'foundation', suit: SPADES }, 0))).toBeNull();
    expect(play(state, move({ pile: 'foundation', suit: HEARTS }, 'foundation'))).toBeNull();
  });
});

describe('stock', () => {
  it('turns one card, then starts again in the same order without limit', () => {
    let state = position({ stock: [S(3), S(2), S(1)] });
    for (let pass = 0; pass < 4; pass++) {
      const drawn: Card[] = [];
      for (let i = 0; i < 3; i++) {
        state = play(state, { type: 'draw' })!;
        drawn.push(state.waste.at(-1)!);
      }
      expect(drawn).toEqual([S(1), S(2), S(3)]);
      expect(play(state, { type: 'draw' })).toBeNull();
      expect(stockMove(state)).toEqual({ type: 'recycle' });
      state = play(state, { type: 'recycle' })!;
      expect(state.stock).toEqual([S(3), S(2), S(1)]);
      expect(state.waste).toEqual([]);
    }
  });

  it('turns three cards, or what is left, and frees the last one', () => {
    const start = position({ drawCount: 3, stock: [S(5), S(4), S(3), S(2), S(1)] });
    const first = play(start, { type: 'draw' })!;
    expect(first.waste).toEqual([S(1), S(2), S(3)]);
    expect(cardsAt(first, waste)).toEqual([S(3)]);
    const second = play(first, { type: 'draw' })!;
    expect(second.waste).toEqual([S(1), S(2), S(3), S(4), S(5)]);
    expect(play(second, { type: 'recycle' })!.stock).toEqual(start.stock);
    expect(play(first, { type: 'recycle' })).toBeNull(); // the stock is not empty
    expect(reachableCards(start).map(({ card }) => card)).toEqual([S(3), S(5)]);
  });

  it('does nothing without cards', () => {
    expect(stockMove(position({}))).toBeNull();
    expect(play(position({}), { type: 'draw' })).toBeNull();
    expect(play(position({}), { type: 'recycle' })).toBeNull();
  });
});

describe('best place', () => {
  it('prefers the foundation, then the column that hides the most', () => {
    const state = position({
      foundations: [0, 6, 0, 0],
      columns: [{ up: [H(7)] }, { up: [S(8)] }, { down: [C(2)], up: [C(8)] }, { up: [D(7)] }],
    });
    expect(targetsOf(state, column(0))).toHaveLength(3);
    expect(bestTarget(state, column(0))).toEqual({ pile: 'foundation' });
    expect(bestTarget(state, column(3))).toEqual({ pile: 'column', index: 2 });
    expect(bestTarget(state, column(1))).toBeNull();
  });

  it('leaves a king alone when it already leads its column', () => {
    const state = position({ columns: [{ up: [S(13)] }, {}, { down: [C(2)], up: [H(13)] }] });
    expect(targetsOf(state, column(0))).toHaveLength(5); // legal, but useless
    expect(usefulTargets(state, column(0))).toHaveLength(0);
    expect(bestTarget(state, column(2))).toEqual({ pile: 'column', index: 1 });
  });
});

describe('automatic finish', () => {
  it('waits until every card of the columns is face up', () => {
    const cards = { stock: [], foundations: [11, 13, 13, 13] };
    expect(finishMoves(position({ ...cards, columns: [{ down: [S(13)], up: [S(12)] }] }))).toBeNull();
    expect(finishMoves(position({ ...cards, columns: [{ up: [S(13)] }, { up: [S(12)] }] }))).toHaveLength(2);
  });

  it('draws and starts the stock again when it has to', () => {
    const state = position({ stock: [S(12)], waste: [S(13)], foundations: [11, 13, 13, 13] });
    const moves = finishMoves(state)!;
    expect(isWon(moves.reduce((current, next) => play(current, next)!, state))).toBe(true);
  });

  it('is not offered when draws of three keep a card out of reach', () => {
    const state = position({ drawCount: 3, stock: [S(13), S(12), S(11)], foundations: [10, 13, 13, 13] });
    expect(finishMoves(state)).toBeNull();
    expect(finishMoves({ ...state, drawCount: 1 })).not.toBeNull();
  });
});

describe('advice', () => {
  const search = (state: State, placed?: number) => {
    const analysis = createAnalysis(state, placed);
    for (let i = 0; i < 400 && !analysis.advice; i++) analysis.step(20);
    return analysis.advice!;
  };

  it('finds a direct move, a draw, or the first of two moves', () => {
    expect(search(position({ columns: [{ down: [C(2)], up: [H(7)] }, { up: [S(8)] }] }))).toEqual({ kind: 'move', move: move(column(0), 1) });
    expect(search(position({ stock: [S(1), D(9)] }))).toEqual({ kind: 'move', move: { type: 'draw' } });
    // The six goes first; then the seven can leave the hidden card.
    const chain = position({ columns: [{ down: [C(2)], up: [H(8), S(7)] }, { up: [D(8)] }, { up: [H(13)] }], foundations: [0, 7, 0, 0] });
    expect(search(chain)).toEqual({ kind: 'move', move: move(column(0), 1) });
  });

  it('proves that nothing is left, and does not count a card put back as progress', () => {
    const stuck = position({ columns: [{ down: [S(1)], up: [H(7)] }, { up: [D(7)] }], stock: [C(9)] });
    expect(search(stuck)).toEqual({ kind: 'stuck' });
    const before = position({ foundations: [0, 2, 0, 0], columns: [{ up: [S(3)] }] });
    const taken = play(before, move({ pile: 'foundation', suit: HEARTS }, 0))!;
    expect(search(taken).kind).toBe('move');
    expect(placedBefore([before], taken)).toBe(2);
    expect(search(taken, placedBefore([before], taken))).toEqual({ kind: 'stuck' });
  });

  it('never goes round in circles: following it always ends, by a win or a proof', () => {
    let wins = 0;
    for (let seed = 1; seed <= 24; seed++) {
      let state = deal(deckOf(seed), seed % 2 ? 1 : 3);
      const history: State[] = [];
      for (;;) {
        const advice = isWon(state) ? null : search(state, placedBefore(history, state));
        if (advice?.kind !== 'move') break;
        history.push(state);
        state = play(state, advice.move)!;
        expect(state).not.toBeNull();
        expect(history.length).toBeLessThan(1500);
      }
      expectValid(state);
      if (isWon(state)) wins++;
    }
    expect(wins).toBeGreaterThan(3);
  });
});

/** The list of version 0.24.3, before it was written as gaps. */
const PLAIN_SEEDS = [
  2, 6, 14, 22, 23, 24, 25, 28, 34, 35, 36, 38, 39, 44, 45, 49, 50, 56, 60, 61, 63, 66, 67, 71, 76, 84, 87, 90, 95, 101, 102, 104,
  111, 114, 117, 119, 121, 123, 125, 130, 131, 133, 134, 135, 136, 137, 142, 143, 146, 149, 151, 152, 160, 161, 162, 168, 170, 173, 177, 180, 181, 182, 183, 187,
  192, 194, 198, 212, 214, 215, 216, 221, 222, 223, 226, 231, 235, 241, 247, 248, 249, 251, 252, 253, 259, 261, 263, 264, 270, 273, 275, 279, 280, 281, 282, 285,
  286, 288, 289, 290, 293, 303, 304, 306, 308, 310, 315, 316, 318, 319, 321, 326, 328, 331, 332, 334, 338, 340, 341, 342, 343, 347, 349, 357, 360, 361, 362, 363,
  365, 368, 372, 384, 385, 387, 388, 397, 398, 400, 402, 403, 405, 406, 407, 413, 415, 417, 423, 425, 431, 432, 433, 439, 440, 446, 455, 458, 460, 462, 463, 465,
  468, 469, 472, 477, 479, 480, 484, 485, 489, 492, 496, 498, 499, 501, 503, 504, 508, 514, 519, 523, 524, 526, 527, 533, 536, 539, 541, 542, 543, 548, 549, 550,
  551, 554, 555, 556, 557, 559, 563, 565, 566, 572, 574, 575, 580, 581, 592, 597, 602, 603, 605, 608, 609, 611, 617, 619, 621, 624, 625, 626, 629, 634, 641, 643,
  649, 660, 663, 665, 666, 668, 670, 673, 675, 681, 683, 685, 688, 693, 696, 701, 703, 704, 707, 714, 715, 716, 720, 722, 726, 730, 731, 732, 735, 736, 737, 742,
];

describe('winnable deals', () => {
  it('are the same as when each number was written in full, so that a round keeps its deal', () => {
    expect(WINNABLE_SEEDS).toEqual(PLAIN_SEEDS);
  });

  it('are each proven by a full solution, played with draws of three and with draws of one', () => {
    expect(new Set(WINNABLE_SEEDS).size).toBe(WINNABLE_SEEDS.length);
    expect(WINNABLE_SEEDS).toHaveLength(256);
    const failures = WINNABLE_SEEDS.filter((seed) => {
      let three = deal(deckOf(seed), 3);
      let one = deal(deckOf(seed), 1);
      for (const step of solve(three, 300) ?? []) {
        // One draw of three is up to three draws of one.
        const draws = step.type === 'draw' ? Math.min(3, one.stock.length) : 1;
        for (let i = 0; i < draws; i++) one = play(one, step)!;
        three = play(three, step)!;
      }
      return !isWon(three) || !isWon(one);
    });
    expect(failures).toEqual([]);
  }, 60_000);

  it('keep their solution when the suits are exchanged', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const state = createDeal(createRandom(seed), 'gagnable', 3);
      const moves = solve(state, 2000);
      expect(moves, `seed ${seed}`).not.toBeNull();
      expect(hiddenCount(moves!.reduce((current, next) => play(current, next)!, state))).toBe(0);
    }
  }, 60_000);

  it('use a card numbering that goes both ways', () => {
    for (const card of DECK) expect(cardOf(suitOf(card), rankOf(card))).toBe(card);
  });
});
