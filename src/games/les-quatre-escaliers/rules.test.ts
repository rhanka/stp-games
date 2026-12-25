import { describe, expect, it } from 'vitest';
import { createRandom, shuffled } from '../../core/random';
import { PACK } from '../../patience/cards';
import { parseState, play, type State, targetsOf } from '../../patience/rules';
import { solve } from '../../patience/search';
import { FIRST_STAIR, FIRST_WAIT, rules, STOCK, wantedRank, WASTE } from './rules';
import { en, fr } from './texts';

const packOf = (seed: number) => shuffled(createRandom(seed), PACK);

describe('Les quatre escaliers rules', () => {
  it('deals A, 2, 3 and 4 onto the four staircases, 48 face down in stock, and sets passes by level', () => {
    for (const [level, again] of [[0, 1], [1, 0], [2, 0]] as const) {
      const state = rules.deal(packOf(7), level);
      expect(state.piles.map((pile) => pile.length)).toEqual([1, 1, 1, 1, 0, 0, 0, 0, 48, 0]);
      expect(state.down[STOCK]).toBe(48);
      expect(state.again).toBe(again);
      expect(rules.begins!(state)).toBe(true);
      expect(new Set(state.piles.flat()).size).toBe(52);
    }
  });

  it('follows the +1, +2, +3 and +4 mod 13 sequences ending on the king', () => {
    const seq = (stair: number) => Array.from({ length: 13 }, (_, len) => wantedRank(stair, len));
    expect(seq(0)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
    expect(seq(1)).toEqual([2, 4, 6, 8, 10, 12, 1, 3, 5, 7, 9, 11, 13]);
    expect(seq(2)).toEqual([3, 6, 9, 12, 2, 5, 8, 11, 1, 4, 7, 10, 13]);
    expect(seq(3)).toEqual([4, 8, 12, 3, 7, 11, 2, 6, 10, 1, 5, 9, 13]);
    expect(wantedRank(0, 13)).toBe(0);
  });

  it('accepts any suit on a matching staircase and forbids moving between waiting piles', () => {
    const state = parseState('AS/2H/3C/4D/4S/KD/-/-/-/2C');
    expect(targetsOf(rules, state, FIRST_WAIT, 1)).toEqual([FIRST_STAIR + 1]);
    expect(targetsOf(rules, state, FIRST_WAIT + 1, 1)).toEqual([]);
    expect(targetsOf(rules, state, WASTE, 1)).toEqual([FIRST_STAIR, FIRST_WAIT, FIRST_WAIT + 1, FIRST_WAIT + 2, FIRST_WAIT + 3]);
    expect(rules.idle!(state, { from: WASTE, count: 1, to: FIRST_WAIT + 2 })).toBe(false);
    expect(rules.idle!(state, { from: WASTE, count: 1, to: FIRST_WAIT + 3 })).toBe(true);
    expect(rules.takes(state, FIRST_STAIR, 1)).toBe(false);
  });

  it('keeps stock cards face down and recycles waste reversed once in easy mode', () => {
    const easy = parseState('AS/2H/3C/4D/-/-/-/-/9S*8H/7C@1');
    const drawn = play(rules, easy, 'stock')!;
    expect(drawn.down[STOCK]).toBe(1);
    const second = play(rules, drawn, 'stock')!;
    expect(second.piles[STOCK]).toEqual([]);
    const recycled = play(rules, second, 'stock')!;
    expect(recycled.again).toBe(0);
    expect(recycled.down[STOCK]).toBe(3);
    expect(play(rules, parseState('AS/2H/3C/4D/-/-/-/-/-/7C@0'), 'stock')).toBeNull();
  });

  it('finishes automatically when stock is empty and waiting cards can climb home', () => {
    const ready = parseState('^QS/^QH/^QC/^QD/KH/KS/KC/KD/-/-@0');
    const steps = rules.finish!(ready)!;
    expect(steps).toHaveLength(4);
    expect(rules.isWon(steps.reduce<State>((now, step) => play(rules, now, step)!, ready))).toBe(true);
  });

  it('ignores suits and waiting pile order in key()', () => {
    expect(rules.key(parseState('AS/2H/3C/4D/9S/KD/-/-/-/5C'))).toBe(rules.key(parseState('AC/2D/3H/4S/KS/9D/-/-/-/5H')));
  });

  it('encodes all four staircase lengths apart in key()', () => {
    const a = parseState('AS 4S/2H/3C/4D/-/-/-/-/-/5C');
    const b = parseState('AS/2H 4S/3C/4D/-/-/-/-/-/5C');
    expect(rules.key(a)).not.toBe(rules.key(b));
    expect(rules.key(a).split('|')[0]).toBe('2,1,1,1');
    expect(rules.key(b).split('|')[0]).toBe('1,2,1,1');
  });

  it('keeps French tutorial strings short and English title no longer than French', () => {
    expect(fr.tutorial).toHaveLength(4);
    expect(en.tutorial).toHaveLength(4);
    for (const pair of fr.tutorial) for (const text of pair) expect(text.length).toBeLessThanOrEqual(60);
    expect(en.title.length).toBeLessThanOrEqual(fr.title.length);
  });

  it('finds winnable deals with the shared search', () => {
    const found = [];
    for (let seed = 1; seed <= 40 && found.length < 3; seed++) {
      const start = rules.deal(packOf(seed), 0);
      const res = solve(rules, start, 2500);
      if (res.answer) found.push(res.answer);
    }
    expect(found.length).toBeGreaterThan(0);
  }, 10_000);
});
