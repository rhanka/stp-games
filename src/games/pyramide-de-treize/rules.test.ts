import { describe, expect, it } from 'vitest';
import { advance, createTestContext, press } from '../../core/testing';
import { createPatience, packOf, seedsOf } from '../../patience/game';
import { parseState, play, targetsOf } from '../../patience/rules';
import { patience } from './index';
import { AGAIN, AWAY, coveredBy, isFree, PYRAMID, rules, STOCK, STONE, WASTE } from './rules';

/** The first cards of the pyramid, from the top, then the stock, the card drawn, the stone and those that have left. */
const table = (cards: string, rest = '-/-/-/-') => {
  const pyramid = cards.split(' ');
  return parseState(`${[...pyramid, ...Array(PYRAMID - pyramid.length).fill('-')].join('/')}/${rest}`);
};

describe('the pyramid', () => {
  it('does not pair a card with the one that covers it', () => {
    // 10 on top, under a 3 and a 4: 10 + 3 = 13.
    const state = table('TS 3H 4C');
    expect(isFree(state, 0)).toBe(false);
    expect(targetsOf(rules, state, 0, 1)).toEqual([]);
    expect(targetsOf(rules, state, 1, 1)).not.toContain(0);
    expect(play(rules, state, { from: 1, count: 1, to: 0 })).toBeNull();
    // Nor once only one of the two is left.
    expect(play(rules, table('TS 3H -'), { from: 1, count: 1, to: 0 })).toBeNull();
    for (let pile = 0; pile < PYRAMID; pile++) expect(coveredBy(pile)).toHaveLength(pile < 21 ? 2 : 0);
  });

  it('takes two free cards that make 13, and a king alone', () => {
    const state = table('TS 8H 5C');
    expect(play(rules, state, { from: 1, count: 1, to: 2 })!.piles[AWAY]).toHaveLength(2);
    expect(targetsOf(rules, table('KS'), 0, 1)).toEqual([AWAY]);
    expect(targetsOf(rules, table('QS'), 0, 1)).toEqual([STONE]);
  });

  it('keeps one card on the stone, never a king, and gives it back', () => {
    const state = play(rules, table('TS 8H 6C', '-/5D/-/-'), { from: 1, count: 1, to: STONE })!;
    expect(state.piles[STONE]).toHaveLength(1);
    expect(targetsOf(rules, state, 2, 1)).toEqual([]);
    expect(targetsOf(rules, state, STONE, 1)).toEqual([WASTE]);
    expect(targetsOf(rules, table('TS KH 6C'), 1, 1)).toEqual([AWAY]);
  });

  it('goes through the stock twice at the first level, once at the others', () => {
    expect(AGAIN).toEqual([1, 0, 0]);
    AGAIN.forEach((again, level) => {
      let state = rules.deal(packOf(seedsOf(patience.deals[level])[0]), level);
      const { length } = state.piles[STOCK];
      expect(length).toBe(52 - PYRAMID);
      let drawn = 0;
      for (let next = rules.stock!(state); next; next = rules.stock!(state)) {
        if (next.piles[STOCK].length < state.piles[STOCK].length) drawn++;
        state = next;
      }
      expect(drawn).toBe(length * (again + 1));
    });
  });
});

it('says with the keyboard that a card is covered, and that the stock can start again', () => {
  const start = (prepared: string) => {
    const game = createPatience(patience, { ...createTestContext({ seed: 1, options: { vue: '2d', niveau: 'facile' } }), prepared, did: () => {} });
    advance(game, 1);
    return game;
  };
  const empty = Array(PYRAMID - 3).fill('-').join('/');
  const game = start(`TS/3H/4C/${empty}/9D*/-/-/-@1`);
  press(game, 'up');
  expect(game.status.value).toBe('10 de pique, sous une autre carte');
  press(game, 'primary');
  expect(game.status.value).toBe('Cette carte est encore sous une autre.');
  expect(game.state.piles[0]).toHaveLength(1);
  const said = (again: number) => {
    const round = start(`TS/3H/4C/${empty}/-/9D/-/-@${again}`);
    for (const key of ['up', 'left', 'left', 'left'] as const) press(round, key);
    return round.status.value;
  };
  expect(said(1)).toBe('Pioche vide : elle peut recommencer');
  expect(said(0)).toBe('Pioche vide');
});
