import { describe, expect, it } from 'vitest';
import { advance, createTestContext, press, tap } from '../../core/testing';
import { hex } from '../../gl/color';
import { RecordingRenderer3D } from '../../gl3d/testing';
import { PAPER, SHADED } from '../../patience/face3d';
import { createPatience, packOf, seedsOf } from '../../patience/game';
import { parseState, play, targetsOf } from '../../patience/rules';
import { VIEW } from '../../patience/table';
import { RING } from '../../patience/view';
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

it('keeps a covered refused card shaded in 3D, framed thin until the next press', () => {
  const empty = Array(PYRAMID - 3).fill('-').join('/');
  const game = createPatience(patience, { ...createTestContext({ seed: 1, options: { vue: '3d', niveau: 'facile' } }), prepared: `TS/3H/4C/${empty}/9D*/-/-/-@1`, did: () => {} });
  advance(game, 2);
  const ALARM = hex(0xa5110a);
  const MEANT = hex(0xf6e7c8);
  const sameColor = (a: readonly number[], b: readonly number[]) => a.every((value, i) => Math.abs(value - b[i]) < 1e-4);
  const counts = () => {
    const meshes = new RecordingRenderer3D(VIEW).record(game).shapes('mesh');
    const of = (color: readonly number[]) => meshes.filter(({ color: seen }) => sameColor(seen, color)).length;
    return {
      open: of(PAPER),
      shaded: of(SHADED),
      alarm: meshes.filter(({ color: seen }) => sameColor(seen, ALARM)).length,
      strong: meshes.filter(({ color, scale }) => sameColor(color, MEANT) && scale[0] > 1.1).length,
    };
  };
  const before = counts();
  expect(before.shaded).toBeGreaterThan(0);
  // The 10 of spades lies under the 3 and the 4: tap the strip that is seen of it.
  const frame = game.solid.frame(0);
  tap(game, frame.x + frame.width / 2, frame.y + RING + 6);
  expect(game.status.value).toBe('Cette carte est encore sous une autre.');
  // Refused is not picked: no lift, no open paper, the shade of a covered card stays.
  const refused = counts();
  expect(refused.open).toBe(before.open);
  expect(refused.shaded).toBe(before.shaded);
  expect(refused.alarm).toBeGreaterThan(0);
  expect(refused.strong).toBe(0);
  const stock = game.solid.frame(STOCK);
  tap(game, stock.x + stock.width / 2, stock.y + stock.height / 2);
  expect(counts().alarm).toBe(0);
  // By keyboard the cursor takes the ring: a refusal under it is never drawn like it.
  press(game, 'up');
  press(game, 'primary');
  expect(game.status.value).toBe('Cette carte est encore sous une autre.');
  const byKeys = counts();
  expect(byKeys.alarm).toBe(0);
  expect(byKeys.strong).toBeGreaterThan(0);
});
