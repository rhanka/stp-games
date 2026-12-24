import { describe, expect, it } from 'vitest';
import { advance, createRecordingRenderer, createTestContext, press, tap } from '../../core/testing';
import { testFamily } from '../../grids/family';
import { UPRIGHT } from '../../grids/layout';
import { LEVELS, masksOf } from '../../grids/logic';
import { middleOf, openGrid } from '../../grids/testing';
import { DAYS, PATH } from './codes';
import module, { game } from './index';
import { allRows, answerOf, answerTo, isRight, readCode, RULES } from './rules';
import { en, fr } from './texts';

const lesson = readCode('5:cab:ced,dab');
const start = lesson.solution.map((value, at) => (lesson.given![at] ? value : -1));
const withRow = (...shells: number[]) => start.map((value, at) => (at >= 6 && at < 6 + shells.length ? shells[at - 6] : value));

describe('the answers of the sea', () => {
  it('count the shells at their place, then those that are elsewhere', () => {
    expect(answerTo([2, 0, 1], [2, 0, 1])).toEqual({ pearls: 3, pebbles: 0 });
    expect(answerTo([2, 0, 1], [0, 1, 2])).toEqual({ pearls: 0, pebbles: 3 });
    expect(answerTo([2, 0, 1], [3, 0, 2])).toEqual({ pearls: 1, pebbles: 1 });
    expect(answerTo([2, 0, 1], [3, 4, 3])).toEqual({ pearls: 0, pebbles: 0 });
  });

  it('come for a full row only, and show the tries that agree with it', () => {
    expect(answerOf(lesson, withRow(2, 0), 2)).toBeNull();
    expect(isRight(lesson, withRow(2, 0), 0)).toBe(false);
    expect(answerOf(lesson, withRow(2, 0, 4), 2)).toEqual({ pearls: 2, pebbles: 0 });
    // One pearl for the first try is not what the sea has said when two of its shells are at their place.
    expect([0, 1].map((part) => isRight(lesson, withRow(2, 4, 1), part))).toEqual([false, false]);
    expect([0, 1].map((part) => isRight(lesson, withRow(2, 0, 1), part))).toEqual([true, true]);
  });
});

it('leaves one row only to every code, with shells that are all different', () => {
  for (const level of LEVELS) {
    for (const text of [...PATH[level], ...DAYS[level]]) {
      const { columns, kinds, code, tries, answers, solution } = readCode(text);
      expect(new Set(code).size).toBe(columns);
      const left = allRows(columns, kinds).filter((row) => answers.every(({ pearls, pebbles }, one) => {
        const answer = answerTo(row, solution, one * columns);
        return answer.pearls === pearls && answer.pebbles === pebbles;
      }));
      expect(left, text).toEqual([code]);
      // None of the tries is the code.
      expect(answers.every(({ pearls }) => pearls < columns) && tries >= 2, text).toBe(true);
    }
  }
});

describe('the deductions', () => {
  const find = (text: string, name: string) => {
    const code = readCode(text);
    return RULES.find((rule) => rule.name === name)!.find(code, masksOf(code, code.kinds, code.solution.map((value, at) => (code.given![at] ? value : -1))));
  };
  it('rule out every shell of a try without an answer', () => {
    expect(find('6:abc:def,bca', 'absent')).toMatchObject({ parts: [0], why: [0, 1, 2], text: fr.why.absent, cells: [{ mask: 0b111 }, { mask: 0b111 }, { mask: 0b111 }] });
  });
  it('keep the shells of a try that has them all, each away from its place', () => {
    expect(find('5:abc:bca,dbe', 'whole')).toMatchObject({ parts: [0], text: fr.why.whole });
    expect(find('5:abc:bca,dbe', 'nowhere')!.cells.map(({ mask }) => mask)).toEqual([0b11101, 0b11011, 0b11110]);
  });
});

describe('the tries of the player', () => {
  const play = (round: ReturnType<typeof openGrid>, shells: readonly number[], kinds = 5) => shells.forEach((kind) => tap(round, ...middleOf(UPRIGHT.brushes(kinds + 1)[kind])));
  const open = () => module.create({ ...createTestContext({ meta: module.meta, options: { vue: '2d', niveau: 'facile' } }), prepared: '5:cab:ced,dab' });
  const valuesOf = (round: ReturnType<typeof openGrid>) => [...(round as unknown as { sheet: { values: Int8Array } }).sheet.values];

  it('get an answer, and the next row is there', () => {
    const round = open();
    play(round, [2, 0, 4]);
    expect(round.status.value).toBe('2 perles : bien placées.');
    expect(round.outcome.value).toBeNull();
    play(round, [2]);
    expect(valuesOf(round).slice(6)).toEqual([2, 0, 4, 2, -1, -1, -1, -1, -1]);
  });

  it('leave the 2D sheet still between two answers: the same picture is not painted twice', () => {
    const round = open();
    const shot = () => {
      const r = createRecordingRenderer(module.meta.view);
      round.render(r);
      return r.calls;
    };
    advance(round, 3);
    const first = shot();
    expect(first.length).toBeLessThan(1300);
    advance(round, 0.7);
    expect(shot()).toEqual(first);
    play(round, [2, 0, 4]);
    advance(round, 0.9);
    expect(shot().length).toBeGreaterThan(0);
    expect(shot()).not.toEqual(first);
  });

  it('are washed away when the sand is full: a round has no end but the code', () => {
    const round = open();
    for (const row of [[0, 1, 2], [1, 2, 3], [2, 3, 4]]) play(round, row);
    expect(round.status.value).toContain(fr.washed);
    expect(valuesOf(round).slice(6)).toEqual([1, 2, 3, 2, 3, 4, -1, -1, -1]);
  });

  it('move a shell that was already in the row', () => {
    const round = open();
    play(round, [2, 0, 0]);
    expect(valuesOf(round).slice(6, 9)).toEqual([2, -1, 0]);
  });
});

it('says the row, the tries and their answers to the keys, without a colour', () => {
  const round = openGrid(module, {}, { prepared: '5:cab:ced,dab' });
  const said = (...actions: Parameters<typeof press>[1][]) => {
    for (const action of actions) press(round, action);
    return round.status.value;
  };
  expect(said('right')).toBe('Case 2 choisie. Ta rangée : case vide, case vide, case vide.');
  expect(said('up')).toBe('Essai 2 : Escargot, Coquille, Tourelle. 2 perles.');
  expect(said('up')).toBe('Essai 1 : Étoile, Moule, Escargot. 1 perle.');
  expect(said('down', 'down', 'down')).toBe('Coquille.');
  expect(said('primary')).toBe('Case 3 choisie. Ta rangée : case vide, Coquille, case vide.');
  expect(said('up', 'secondary', 'down', 'primary')).toBe('Case 3 choisie. Ta rangée : case vide, Coquille, case vide. Écartés ici : Coquille.');
  expect(en.tried(1, [2, 4, 3], 1, 2)).toBe('Try 1: Star, Mussel, Snail. 1 pearl, 2 pebbles.');
  expect(en.row([-1, 0], 1, [5])).toBe('Cell 1 chosen. Your row: empty cell, Scallop. Ruled out here: Urchin.');
});

it('says what a pearl and a pebble mean with the first answer of an easy round, then only counts them', () => {
  const round = openGrid(module, {}, { prepared: '5:cab:ced,dab' });
  const fill = (...shells: number[]) => shells.forEach((kind) => tap(round, ...middleOf(UPRIGHT.brushes(6)[kind])));
  fill(2, 1, 0);
  expect(round.status.value).toBe('1 perle : bien placée. 2 galets : ailleurs dans la rangée.');
  fill(2, 1, 4);
  expect(round.status.value).toBe('1 perle, 1 galet. Essaie encore.');
});

it('agrees with what it counts', () => {
  expect([[1, 0], [2, 0], [0, 1], [0, 2], [1, 1]].map(([pearls, pebbles]) => fr.explained(pearls, pebbles))).toEqual([
    '1 perle : bien placée.', '2 perles : bien placées.', '1 galet : ailleurs dans la rangée.', '2 galets : ailleurs dans la rangée.', '1 perle : bien placée. 1 galet : ailleurs dans la rangée.',
  ]);
  expect([[1, 0], [2, 1]].map(([pearls, pebbles]) => en.explained(pearls, pebbles))).toEqual(['1 pearl: at the right place.', '2 pearls: at the right place. 1 pebble: elsewhere in the row.']);
  expect([[1, 0], [0, 2], [3, 1]].map(([pearls, pebbles]) => fr.told(pearls, pebbles))).toEqual(['1 perle. Essaie encore.', '2 galets. Essaie encore.', '3 perles, 1 galet. Essaie encore.']);
});

it('names the only shell that is left, and the tries that say so', () => {
  const step = RULES.find(({ name }) => name === 'two')!;
  const code = readCode('6:bdef:cbea,bdce,defa');
  const found = step.find(code, masksOf(code, 6, code.solution.map((value, at) => (code.given![at] ? value : -1))))!;
  expect(found.text).toBe('Avec les réponses de ces deux essais, un seul va dans cette case : Escargot.');
  expect(found.parts).toHaveLength(2);
  expect(found.cells).toContainEqual({ at: 13, mask: 1 << code.code[1] });
});

testFamily(game, module, {
  hints: [fr, en].flatMap(({ why }) => [why.absent, why.whole, why.nowhere, ...[why.one(2, 2), why.two, why.three, why.all].flatMap((from) => [-1, 0, 1, 2, 3, 4, 5].map((kind) => why.left(from, kind)))]),
});
