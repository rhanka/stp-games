import { describe, expect, it } from 'vitest';
import { contrast } from '../../gl/color';
import { press } from '../../core/testing';
import { testFamily } from '../../grids/family';
import { LEVELS, masksOf } from '../../grids/logic';
import { openGrid } from '../../grids/testing';
import { COATS, GARDENS } from './gardens';
import module, { game } from './index';
import { faultIn, isRight, readVillage, RULES } from './rules';
import { en, fr } from './texts';
import { DAYS, PATH } from './villages';

const village = readVillage('abBbcAddccaddEcdDdccdddcC');
const cats = (...cells: number[]) => Array.from({ length: 25 }, (_, at) => (cells.includes(at) ? 1 : -1));

describe('a village', () => {
  it('has as many gardens as rows, in one piece each, with one cat each', () => {
    for (const level of LEVELS) {
      for (const text of [...PATH[level], ...DAYS[level]]) {
        const { columns, garden, solution, parts, seen } = readVillage(text);
        expect(new Set(garden).size).toBe(columns);
        for (let part = 0; part < parts.length; part++) expect(isRight(readVillage(text), solution, part)).toBe(true);
        for (const cells of parts.slice(2 * columns)) {
          const reached = new Set([cells[0]]);
          for (const at of reached) for (const next of cells) if (next !== at && !reached.has(next) && (next - at === columns || at - next === columns || (Math.abs(next - at) === 1 && Math.floor(next / columns) === Math.floor(at / columns)))) reached.add(next);
          expect(reached.size, text).toBe(cells.length);
        }
        const homes = solution.flatMap((value, at) => (value ? [at] : []));
        for (const home of homes) expect(homes.some((other) => seen[home].includes(other)), text).toBe(false);
      }
    }
  });

  it('is the same one once it is turned', () => {
    for (let way = 0; way < 8; way++) {
      const turned = readVillage('abBbcAddccaddEcdDdccdddcC', way);
      expect(turned.solution.reduce((sum, value) => sum + value, 0)).toBe(5);
      expect(turned.garden.filter((own) => own === 0)).toHaveLength(3);
    }
  });

  it('says what is wrong with two cats, and with a garden that has no place left', () => {
    const { bad } = fr;
    expect(faultIn(village, cats(2, 5, 13))).toBeNull();
    expect(faultIn(village, cats(0, 4))).toMatchObject({ cells: [0, 4], text: bad.row });
    expect(faultIn(village, cats(5, 20))).toMatchObject({ text: bad.column });
    expect(faultIn(village, cats(6, 12))).toMatchObject({ text: bad.garden });
    expect(faultIn(village, cats(0, 6))).toMatchObject({ text: bad.touch });
    expect(faultIn(village, cats(2).map((value, at) => (at === 13 ? 0 : value)))).toMatchObject({ parts: [14], text: bad.none.garden });
  });
});

describe('the deductions', () => {
  const find = (name: string, values = cats()) => RULES.find((rule) => rule.name === name)!.find(village, masksOf(village, 2, values));
  it('put the cat of a garden of one cell', () => {
    expect(find('last')).toMatchObject({ cells: [{ at: 13, mask: 0b10 }], parts: [14], text: fr.why.last.garden });
  });
  it('close the cells that a cat sees', () => {
    expect(find('around', cats(13))?.cells.map(({ at }) => at)).toEqual([3, 7, 8, 9, 10, 11, 12, 14, 17, 18, 19, 23]);
  });
  it('close the rest of a garden that takes a whole column', () => {
    // The last column belongs to one garden: its cat is there, and nowhere else in that garden.
    const step = find('aligned', cats(13))!;
    expect(step).toMatchObject({ why: [4, 9, 14, 19, 24], parts: [9], text: fr.why.inGarden.column });
    expect(step.cells.every(({ at }) => village.garden[at] === 2 && at % 5 !== 4)).toBe(true);
  });
});

it('tells the keys what is on a cell, its garden, and what a cat rules out', () => {
  const round = openGrid(module, {}, { prepared: 'abBbcAddccaddEcdDdccdddcC' });
  const said = (...actions: Parameters<typeof press>[1][]) => {
    for (const action of actions) press(round, action);
    return round.status.value;
  };
  expect(said('right')).toBe('Case libre. Rangée 1, colonne 2. Jardin de lavande.');
  expect(said('primary')).toBe(fr.right);
  expect(said('left', 'right')).toBe('Chat. Rangée 1, colonne 2. Jardin de lavande, qui a son chat.');
  expect(said('right')).toBe('Case libre, un chat l’interdit. Rangée 1, colonne 3. Jardin de lavande, qui a son chat.');
  expect(said('right', 'right', 'secondary')).toBe('Case notée sans chat, un chat l’interdit. Rangée 1, colonne 5. Jardin de galets.');
  for (const { gardens } of [fr, en]) expect(new Set(gardens).size).toBe(GARDENS.length);
});

it('tells each garden and each cat apart without its colour alone', () => {
  expect(new Set(GARDENS.map(({ plant }) => plant)).size).toBe(8);
  for (const { ground, tint, heart } of GARDENS) expect(Math.max(contrast(ground, tint), contrast(ground, heart))).toBeGreaterThan(1.7);
  expect(COATS).toHaveLength(8);
});

testFamily(game, module, {
  hints: [fr, en].flatMap(({ why }) => [why.last, why.inLine, why.inGarden, why.blocks].flatMap((group) => Object.values(group)).concat(why.share.rows(3), why.share.columns(3), why.share.gardens(3, true), why.share.gardens(3, false))),
});
