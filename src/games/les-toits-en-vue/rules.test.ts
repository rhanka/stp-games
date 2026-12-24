import { describe, expect, it } from 'vitest';
import { contrast } from '../../gl/color';
import { createRecordingRenderer, press } from '../../core/testing';
import { testFamily } from '../../grids/family';
import { LEVELS, masksOf } from '../../grids/logic';
import { VIEW } from '../../grids/layout';
import { openGrid } from '../../grids/testing';
import { INK, TERRACE, WALLS } from './houses';
import module, { game } from './index';
import { birdPart, faultIn, isRight, readTown, RULES, seenFrom } from './rules';
import { en, fr } from './texts';
import { DAYS, PATH } from './towns';
import { drawSign } from './view';

const lesson = readTown('2143341212344321:ffff');
const heights = (text: string) => [...text].map((sign) => (sign === '.' ? -1 : Number(sign) - 1));

describe('a town', () => {
  it('has birds that count the roofs that nothing taller hides', () => {
    expect(seenFrom([1, 0, 3, 2])).toBe(2);
    expect(seenFrom([0, 1, 2, 3])).toBe(4);
    expect(seenFrom([3, 0, 1, 2])).toBe(1);
    expect(lesson.birds.slice(0, 8)).toEqual([2, 2, 2, 2, 4, 1, 1, 4]);
  });

  it('has each height once in each street, and says the truth whichever way it is turned', () => {
    for (const level of LEVELS) {
      for (const text of [...PATH[level], ...DAYS[level]]) {
        for (const way of [0, 5]) {
          const town = readTown(text, way);
          expect(town.birds.filter(Boolean)).toHaveLength(readTown(text).birds.filter(Boolean).length);
          for (let part = 0; part < town.lines.length; part++) expect(isRight(town, town.solution, part), text).toBe(true);
        }
      }
    }
  });

  it('says what cannot stay so: twice the same height, and a bird that does not see its count', () => {
    expect(faultIn(lesson, heights('2143............'))).toBeNull();
    expect(faultIn(lesson, heights('2..2............'))).toMatchObject({ cells: [0, 3], text: fr.bad.twice(2) });
    expect(faultIn(lesson, heights('1234............'))).toMatchObject({ cells: [0, 1, 2, 3], parts: [birdPart(4, 0)], text: fr.bad.view(2, 4) });
  });
});

describe('the deductions', () => {
  const find = (name: string, town = lesson, written = heights('................')) => RULES.find((rule) => rule.name === name)!.find(town, masksOf(town, town.columns, written));
  it('put the tallest house before a bird that sees one roof', () => {
    expect(find('first')).toMatchObject({ cells: [{ at: 11, mask: 0b1000 }], parts: [birdPart(4, 5)], text: fr.why.first });
  });
  it('build stairs before a bird that sees them all', () => {
    expect(find('stairs')).toMatchObject({ cells: [{ at: 8, mask: 1 }, { at: 9, mask: 2 }, { at: 10, mask: 4 }, { at: 11, mask: 8 }], text: fr.why.stairs(4) });
  });
  it('keep tall houses away from a bird that sees several roofs', () => {
    expect(find('slope')).toMatchObject({ cells: [{ at: 0, mask: 0b111 }], parts: [birdPart(4, 0)], text: fr.why.slope(2) });
  });
  it('give a height its last place', () => {
    expect(find('place', lesson, heights('.1..3...........'))).toBeNull();
    expect(find('place', lesson, heights('214.............'))).toMatchObject({ cells: [{ at: 3, mask: 0b100 }], why: [0, 1, 2], text: fr.why.place(3) });
    expect(find('only', lesson, heights('214.............'))).toMatchObject({ cells: [{ at: 3, mask: 0b100 }], why: [0, 1, 2] });
  });
});

it('tells the keys what is on a plot and what the birds of its two streets see', () => {
  const { cell } = fr;
  expect(cell(0, 1, [2, 0], 2, [1, 3])).toBe('Terrain libre. Toits en vue, rangée 1 : 2 à gauche. Colonne 2 : 1 en haut, 3 en bas.');
  expect(cell(3, 4, [0, 0], 1, [0, 2])).toBe('Maison de 3 étages. Toits en vue, rangée 4 : aucun oiseau. Colonne 1 : 2 en bas.');
  const round = openGrid(module, {}, { prepared: '2143341212344321:ffff' });
  press(round, 'right');
  expect(round.status.value).toBe(cell(0, 1, [2, 2], 2, [2, 2]));
});

it('tells the keys which height is chosen, the cross, and what was ruled out', () => {
  const round = openGrid(module, {}, { prepared: '2143341212344321:ffff' });
  const said = (...actions: Parameters<typeof press>[1][]) => {
    for (const action of actions) press(round, action);
    return round.status.value;
  };
  expect(said('down', 'down', 'down', 'down')).toBe('Choisi : 1 étage.');
  expect(said('right')).toBe('2 étages.');
  expect(said('primary')).toBe('Choisi : 2 étages.');
  expect(said('right', 'right', 'right')).toBe('Croix pour écarter : inactive.');
  expect(said('primary')).toBe('Croix pour écarter : active.');
  expect(said('left', 'left', 'left')).toBe('Choisi : 2 étages. Croix pour écarter : active.');
  expect(round.written!.value).toBe(true);
  expect(said('up')).toBe(fr.cell(0, 4, [1, 4], 1, [3, 1]));
  expect(said('primary')).toBe(fr.cell(0, 4, [1, 4], 1, [3, 1], [2]));
  expect(round.status.value).toContain('Terrain libre. Hauteurs écartées : 2. Toits en vue');
  expect(said('down', 'down')).toBe('Indice');
});

it('tells a street that is right or wrong by a mark too, not by its colour alone', () => {
  const strokes = (says: 'right' | 'wrong' | null) => {
    const r = createRecordingRenderer(VIEW);
    drawSign(r, says, 2, 50, 50, 9);
    return r.calls.filter(({ method }) => method === 'line').map(({ args }) => args.slice(0, 4).join());
  };
  expect([strokes(null), strokes('right'), strokes('wrong')].map(({ length }) => length)).toEqual([0, 2, 2]);
  expect(strokes('wrong')).not.toEqual(strokes('right'));
});

it('writes its numbers on roofs that are light enough, and gives each height its colour', () => {
  expect(contrast(INK, TERRACE)).toBeGreaterThan(7);
  expect(new Set(WALLS.map(String)).size).toBe(6);
});

testFamily(game, module, {
  hints: [fr, en].flatMap(({ why }) => [why.first, why.stairs(6), why.place(6), why.slope(3), why.end(3), why.endBoth, why.orders(3), why.ordersBoth(3, 3)]),
});
