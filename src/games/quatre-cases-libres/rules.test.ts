import { describe, expect, it } from 'vitest';
import { advance, createTestContext, press, tap } from '../../core/testing';
import { createPatience, packOf, seedsOf } from '../../patience/game';
import { parseState, play, targetsOf } from '../../patience/rules';
import { solve } from '../../patience/search';
import { BOTTOM, CARD, stepsIn } from '../../patience/table';
import { patience } from './index';
import { CELLS, COLUMNS, FAMILIES, FIRST_COLUMN, FIRST_FAMILY, harder, longest, rules } from './rules';

/** The cells, the families, then the first columns: the others are empty unless `rest` says so. */
const table = (cells: string, families: string, columns: string, rest = '-') => {
  const list = columns.split('/');
  return parseState([cells, families, ...list, ...Array(COLUMNS - list.length).fill(rest)].join('/'));
};
const NONE = '-/-/-/-';
const [A, B, D] = [FIRST_COLUMN, FIRST_COLUMN + 1, FIRST_COLUMN + 2];

describe('four cells, four families, seven columns', () => {
  it('deals the whole pack face up in seven columns', () => {
    const { piles, down } = rules.deal(packOf(7), 0);
    expect(piles.map((pile) => pile.length)).toEqual([...Array(CELLS + FAMILIES).fill(0), 8, 8, 8, 7, 7, 7, 7]);
    expect(down.every((count) => count === 0)).toBe(true);
  });

  it('puts a card on the next one of the other colour, and on nothing else', () => {
    const state = table(NONE, NONE, 'QS/JH/JC/TH', '2C');
    expect(targetsOf(rules, state, B, 1)).toContain(A);
    expect(targetsOf(rules, state, D, 1)).not.toContain(A);
    expect(targetsOf(rules, state, A, 1)).not.toContain(B);
    expect(targetsOf(rules, state, A + 3, 1)).not.toContain(A);
  });

  it('keeps one card in a cell, and no fifth one', () => {
    const state = table('KS/-/3C/4D', NONE, 'QS/JH JC', '2C');
    expect(targetsOf(rules, state, A, 1)).toEqual([1]);
    expect(targetsOf(rules, state, B, 2)).toEqual([]);
    expect(targetsOf(rules, table('KS/5H/3C/4D', NONE, 'QS/JH JC', '2C'), A, 1)).toEqual([]);
  });

  it('builds each family from its ace, on its own pile, and never takes a card back', () => {
    const state = table(NONE, '-/^2H/-/-', 'AS/3H/2S/3D', '9C');
    expect(targetsOf(rules, state, A, 1)).toContain(FIRST_FAMILY);
    expect(targetsOf(rules, state, B, 1)).toContain(FIRST_FAMILY + 1);
    for (const pile of [D, A + 3]) expect(targetsOf(rules, state, pile, 1).filter((to) => to >= FIRST_FAMILY && to < FIRST_COLUMN)).toEqual([]);
    expect(rules.takes(state, FIRST_FAMILY + 1, 1)).toBe(false);
  });

  it('moves as many cards together as the free places allow, and counts the empty column that receives them once less', () => {
    const run = '9S 8H 7C 6D 5S/TH';
    const free = (cells: string, rest = '2C') => table(cells, NONE, run, rest);
    expect(longest(free(NONE), B)).toBe(5);
    expect(play(rules, free(NONE), { from: A, count: 5, to: B })!.piles[B]).toHaveLength(6);
    expect(longest(free('KS/-/-/-'), B)).toBe(4);
    expect(play(rules, free('KS/-/-/-'), { from: A, count: 5, to: B })).toBeNull();
    // An empty column doubles it, unless the cards go there.
    const open = table('KS/KD/KC/-', NONE, '9S 8H 7C 6D/TH/2C/2S/2D/2H/-');
    expect(longest(open, B)).toBe(4);
    expect(longest(open, A + 6)).toBe(2);
    expect(play(rules, open, { from: A, count: 3, to: A + 6 })).toBeNull();
    // Cards out of order never move together.
    expect(rules.takes(table(NONE, NONE, '9S 8C'), A, 2)).toBe(false);
  });
});

it('has three levels that differ by the cells that are enough: two, then three, then all four', () => {
  /** Share of the deals of a level that the search ends with fewer cells. */
  const share = (level: number, cells: number) => {
    const seeds = seedsOf(patience.deals[level]);
    return seeds.filter((seed) => solve(harder(cells), rules.deal(packOf(seed), level)).answer).length / seeds.length;
  };
  expect(share(0, 2)).toBeGreaterThan(0.8);
  expect(share(1, 2)).toBeLessThan(0.1);
  expect(share(1, 3)).toBeGreaterThan(0.8);
  expect(share(2, 3)).toBeLessThan(0.2);
});

it('keeps 12 px of every covered card, on a small phone held flat too: only the cards inside a run give way', () => {
  const place = patience.places[FIRST_COLUMN];
  // The longest column there can be: eight cards dealt, the last one a king, then a whole run.
  const pile = parseState('3S 5S 7S 9S 4D 6D 8D KS QH JS TH 9C 8H 7C 6H 5C 4H 3C 2H AC').piles[0];
  const flat = stepsIn(place, pile);
  expect(place.y + flat.slice(0, -1).reduce((sum, step) => sum + step, 0) + CARD.height).toBeCloseTo(BOTTOM);
  // At 568 x 320 a unit is (320 - 24) / 436 px.
  for (const step of flat.slice(0, 8)) expect((step * 296) / 436).toBeGreaterThan(12);
  expect(Math.min(...flat.slice(8, -1))).toBeGreaterThan(8);
  // The ways that are proved never need it: their columns stay even.
  let most = 0;
  patience.deals.forEach((deals, level) => seedsOf(deals).forEach((seed) => {
    let state = rules.deal(packOf(seed), level);
    for (const move of solve(rules, state).answer!) {
      state = play(rules, state, move)!;
      most = Math.max(most, ...state.piles.slice(FIRST_COLUMN).map((cards) => cards.length));
    }
  }));
  expect(most).toBe(17);
  expect(new Set(stepsIn(place, pile.slice(0, 17))).size).toBe(1);
});

it('says what a place is for, and that a card in its family is home', () => {
  const game = createPatience(patience, { ...createTestContext({ seed: 1, options: { vue: '2d', niveau: 'facile' } }), prepared: '-/-/-/-/^3S/-/-/-/4S KH/QS/9D/8C/7H/6C/5D', did: () => {} });
  advance(game, 1);
  const seen = new Set<string>();
  for (const key of ['up', 'left', 'left', 'left', 'left', 'left', 'left', 'left', 'right', 'right', 'right', 'right', 'right', 'right', 'right'] as const) {
    press(game, key);
    seen.add(game.status.value);
  }
  expect([...seen]).toEqual(expect.arrayContaining(['Case libre, lanterne éteinte', '3 de pique, à sa place', 'Famille vide : elle attend un as']));
  const [family] = patience.places.slice(FIRST_FAMILY);
  tap(game, family.x + 10, family.y + 30);
  expect(game.status.value).toBe('3 de pique, à sa place');
});
