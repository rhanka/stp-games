import { describe, expect, it } from 'vitest';
import { createRandom, shuffled } from '../../core/random';
import { PACK } from '../../patience/cards';
import { parseState, play, type State, stepsOf, targetsOf } from '../../patience/rules';
import { solve } from '../../patience/search';
import { BOTTOM, CARD, stepsIn } from '../../patience/table';
import { COLUMNS, FAMILIES, FIRST_COLUMN, FIRST_FAMILY, rules } from './rules';
import { en, fr } from './texts';

const packOf = (seed: number) => shuffled(createRandom(seed), PACK);
const table = (families: string, columns: string, rest = '-') => {
  const list = columns.split('/');
  return parseState([families, ...list, ...Array(COLUMNS - list.length).fill(rest)].join('/'));
};
const NONE = '-/-/-/-';
const [A, B, C] = [FIRST_COLUMN, FIRST_COLUMN + 1, FIRST_COLUMN + 2];

/** Plays the first legal non-idle move until won, stuck, or looping. */
function firstLegalWins(start: State): boolean {
  const seen = new Set<string>();
  let state = start;
  for (let turn = 0; turn < 400; turn++) {
    if (rules.isWon(state)) return true;
    const key = rules.key(state);
    if (seen.has(key)) return false;
    seen.add(key);
    const step = rules.sure?.(state) ?? stepsOf(rules, state)[0];
    if (!step) return false;
    state = play(rules, state, step)!;
  }
  return false;
}

describe('Le grand déménagement rules', () => {
  it('deals all 52 cards face up in seven columns with no stock', () => {
    const state = rules.deal(packOf(7), 0);
    expect(state.piles.map((pile) => pile.length)).toEqual([...Array(FAMILIES).fill(0), 8, 8, 8, 7, 7, 7, 7]);
    expect(state.down.every((count) => count === 0)).toBe(true);
    expect(state.again).toBe(0);
    expect(new Set(state.piles.flat()).size).toBe(52);
  });

  it('moves any face-up card with all cards resting on it, even out of order', () => {
    const state = table(NONE, '8S/7H KS 2H/8H', '2C');
    expect(rules.takes(state, B, 3)).toBe(true);
    expect(targetsOf(rules, state, B, 3)).toEqual([A]);
    expect(targetsOf(rules, state, B, 3)).not.toContain(C);
    const next = play(rules, state, { from: B, count: 3, to: A })!;
    expect(next.piles[A]).toHaveLength(4);
    expect(next.piles[B]).toHaveLength(0);
  });

  it('accepts only a king in an empty column, alone or with its stack', () => {
    const state = table(NONE, 'QH/KH 3C 9H/-', '2C');
    expect(targetsOf(rules, state, A, 1)).not.toContain(C);
    expect(targetsOf(rules, state, B, 3)).toContain(C);
    // Moving a whole king column to an empty column is marked idle.
    const whole = table(NONE, 'KH 3C/-/-', '2C');
    expect(rules.idle!(whole, { from: A, count: 2, to: B })).toBe(true);
    expect(rules.idle!(whole, { from: A, count: 2, to: C })).toBe(true);
  });

  it('builds each suit family from the ace, one card at a time, and never returns cards', () => {
    const state = table('-/^2H/-/-', 'AS/3H/2S/3D', '9C');
    expect(targetsOf(rules, state, A, 1)).toContain(FIRST_FAMILY);
    expect(targetsOf(rules, state, B, 1)).toContain(FIRST_FAMILY + 1);
    expect(targetsOf(rules, state, C, 1).filter((to) => to < FIRST_COLUMN)).toEqual([]);
    expect(rules.takes(state, FIRST_FAMILY + 1, 1)).toBe(false);
    expect(play(rules, table(NONE, 'AS 2S/-', '9C'), { from: A, count: 2, to: FIRST_FAMILY })).toBeNull();
  });

  it('treats column order as symmetric in key()', () => {
    const one = table(NONE, 'AS/KH/QD', '2C');
    const two = table(NONE, 'QD/AS/KH', '2C');
    expect(rules.key(one)).toBe(rules.key(two));
  });

  it('finishes automatically when every remaining card can climb home', () => {
    const ready = parseState('^JS/^QH/^QC/^QD/KS QS/KH/KC/KD/-/-/-');
    const steps = rules.finish!(ready)!;
    expect(steps.length).toBe(5);
    const end = steps.reduce((state, step) => play(rules, state, step)!, ready);
    expect(rules.isWon(end)).toBe(true);
  });

  it('keeps long columns inside the board height', () => {
    const place = { name: 'column', x: 3, y: 76, column: (a: number, b: number) => (a % 13) + 1 === (b % 13) && Math.floor(a / 13) % 2 !== Math.floor(b / 13) % 2 };
    const pile = PACK.slice(0, 19);
    const flat = stepsIn(place, pile);
    expect(place.y + flat.slice(0, -1).reduce((sum, step) => sum + step, 0) + CARD.height).toBeLessThanOrEqual(BOTTOM + 0.01);
  });

  it('has concise French tutorial strings and English titles no longer than French', () => {
    expect(fr.tutorial).toHaveLength(4);
    expect(en.tutorial).toHaveLength(4);
    for (const pair of fr.tutorial) for (const text of pair) expect(text.length).toBeLessThanOrEqual(60);
    expect(en.title.length).toBeLessThanOrEqual(fr.title.length);
  });
});

describe('quality measures on a small sample', () => {
  it('finds winnable deals, keeps first-move wins <= 1/3, and averages >= 2 useful moves', () => {
    const sample: { state: State; answer: NonNullable<ReturnType<typeof solve>['answer']> }[] = [];
    for (let seed = 1; seed <= 60 && sample.length < 6; seed++) {
      const state = rules.deal(packOf(seed), 0);
      const { answer } = solve(rules, state, 2500);
      if (answer) sample.push({ state, answer });
    }
    expect(sample.length).toBe(6);

    let firstWins = 0;
    let choiceSum = 0;
    let decisionCount = 0;
    for (const { state, answer } of sample) {
      const end = answer.reduce<State>((now, move) => play(rules, now, move)!, state);
      expect(rules.isWon(end)).toBe(true);
      if (firstLegalWins(state)) firstWins++;

      let now = state;
      for (const move of answer) {
        if (!rules.sure?.(now)) {
          choiceSum += stepsOf(rules, now).length;
          decisionCount++;
        }
        now = play(rules, now, move)!;
      }
    }
    expect(firstWins / sample.length).toBeLessThanOrEqual(1 / 3);
    expect(choiceSum / decisionCount).toBeGreaterThanOrEqual(2);
  }, 10_000);
});
