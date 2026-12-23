import { describe, expect, it } from 'vitest';
import type { GameInstance } from '../../core/contract';
import { createRecordingRenderer } from '../../core/testing';
import { VIEW } from '../../grids/layout';
import { LEVELS, masksOf } from '../../grids/logic';
import { testFamily } from '../../grids/family';
import { openGrid } from '../../grids/testing';
import module, { DAYS, game, PATH } from './index';
import { LARGE, SMALL } from './pictures';
import { faultIn, isRight, readPicture, RULES, runsOf, waysOf } from './rules';
import { en, fr } from './texts';
import { glazeOf, TONES } from './tones';
import { blockOf, boardFor, MORTAR, numbersOf, roomFor } from './view';

const picture = readPicture('e\n.r.r\nrrrrr\nrrrrr\n.rrr\n..r', false);
const values = (text: string) => [...text.replace(/\s/g, '')].map((sign) => (sign === '.' ? -1 : Number(sign)));

describe('the numbers of a line', () => {
  it('are the lengths of its runs, in order', () => {
    expect(picture.clues).toEqual([[1, 1], [5], [5], [3], [1], [2], [4], [4], [4], [2]]);
    expect(runsOf([0, 0, 0], [0, 1, 2])).toEqual([]);
  });

  it('can be laid in as many ways as they have', () => {
    const open = (length: number) => new Array<number>(length).fill(0b11);
    expect(waysOf(5, [1, 1], open(5))).toHaveLength(6);
    expect(waysOf(10, [3, 2, 3], open(10))).toEqual([[0, 4, 7]]);
    expect(waysOf(5, [], open(5))).toEqual([[]]);
    expect(waysOf(5, [2], [3, 3, 2, 3, 1])).toEqual([[1], [2]]);
    expect(waysOf(3, [3], [3, 1, 3])).toEqual([]);
  });

  it('are right with the runs, and wrong when they can no longer come', () => {
    expect(isRight(picture, values('..... 11111 ..... ..... .....'), 1)).toBe(true);
    expect(faultIn(picture, values('..... 11111 ..... ..... .....'))).toBeNull();
    expect(faultIn(picture, values('1.1.. 1.... 1.... ..... .....'))).toMatchObject({ parts: [5], text: fr.badColumn });
    expect(faultIn(picture, values('..... ..... ..... ..... .11..'))).toMatchObject({ parts: [4], text: fr.badRow });
    expect(faultIn(picture, values('1.... ..... ..... ..... .....'))).toBeNull();
    expect(faultIn(picture, values('1.... 1.... 1.... ..... .....'))).toMatchObject({ parts: [5], text: fr.badColumn });
    // The tiles are right, and a cross is in their way: it is the cross that is told.
    expect(faultIn(picture, values('..... 10... ..... ..... .....'))).toEqual({ cells: [6], text: fr.badCross });
    expect(faultIn(picture, values('..... 100.. ..... ..... .....'))).toEqual({ cells: [6, 7], text: fr.badCross });
    // Marks alone say nothing yet.
    expect(faultIn(picture, values('..... 00... ..... ..... .....'))).toBeNull();
  });
});

describe('the deductions', () => {
  const find = (name: string, text: string) => RULES.find((rule) => rule.name === name)!.find(picture, masksOf(picture, 2, values(text)));
  it('fill a line that is as long as its number', () => {
    expect(find('fits', '.'.repeat(25))).toMatchObject({ parts: [1], text: fr.why.whole });
  });
  it('fill the middle of a long run', () => {
    const line = readPicture('e\n....r\n....r\n....r\n....r', false);
    const step = RULES.find((rule) => rule.name === 'middle')!.find(line, masksOf(line, 2, values('.'.repeat(25))));
    expect(step).toMatchObject({ parts: [9], cells: [9, 14, 19].map((at) => ({ at, mask: 0b10 })), text: fr.why.middle(4, 5) });
  });
  it('close a line that has all its tiles', () => {
    expect(find('complete', '..... ..... ..... ..... ..1..')?.cells).toEqual([20, 21, 23, 24].map((at) => ({ at, mask: 0b01 })));
  });
});

describe('the pictures', () => {
  it('are a hundred and twenty at the least, each used once, with the tones and the lines that a phone can show', () => {
    expect(SMALL.length + LARGE.length).toBeGreaterThanOrEqual(120);
    const used = LEVELS.flatMap((level) => [...PATH[level], ...DAYS[level]]);
    expect(new Set(used).size).toBe(used.length);
    expect(used).toHaveLength(SMALL.length + LARGE.length);
    for (const text of [...SMALL, ...LARGE]) {
      const [ground, ...rows] = text.split('\n');
      const { columns, tones, clues } = readPicture(text, false);
      expect(rows.length <= columns && rows.every((row) => row.length <= columns), text).toBe(true);
      expect(Object.keys(TONES)).toEqual(expect.arrayContaining([ground, ...tones.filter((tone) => tone !== '.')]));
      expect(Math.max(...clues.map((clue) => clue.length)), text).toBeLessThanOrEqual(columns > 5 ? 4 : 3);
    }
  });

  it('have a name each, in both languages, that the last words can hold', () => {
    for (const { small, large, won } of [fr, en]) {
      expect([small.length, large.length]).toEqual([SMALL.length, LARGE.length]);
      for (const names of [small, large]) {
        expect(new Set(names).size).toBe(names.length);
        for (const name of names) expect(won(name).length).toBeLessThanOrEqual(66);
      }
    }
  });
});

it('keeps the numbers of a line on their plate, however many they are', () => {
  for (const [columns, most] of [[5, 3], [10, 4]]) {
    const { pitch } = boardFor({ columns, rows: columns });
    for (let count = 1; count <= most; count++) {
      const { size, step } = numbersOf(columns, count);
      expect(step * (count - 0.38) + size * 0.3).toBeLessThan((roomFor(columns) - 0.34) * pitch);
    }
  }
});

it('tells a line that follows its numbers by a mark too, not by its colour alone', () => {
  // The last tile of the third row of the house makes two lines right: the row, and the last column, which asks for one tile.
  const drawn = (tiles: string) => openGrid(module, {}, { prepared: `s1|${'.'.repeat(10)}${tiles}${'.'.repeat(10)}` });
  const [right, open] = [drawn('11111'), drawn('1111.')];
  const strokes = (round: GameInstance) => {
    const r = createRecordingRenderer(VIEW);
    round.render(r);
    return r.calls.filter(({ method }) => method === 'line').length;
  };
  expect(strokes(right) - strokes(open)).toBe(2 * 2);
});

it('lays tiles that stand out on the mortar, whatever their colour', () => {
  for (const index of [0, 4, 12, 50, 85]) {
    const large = readPicture(LARGE[index], false);
    large.solution.forEach((_, at) => {
      const [tile, mortar] = [glazeOf(large, at), MORTAR[blockOf(10, at)]];
      expect(Math.hypot(...[0, 1, 2].map((i) => tile[i] - mortar[i]))).toBeGreaterThan(0.2);
    });
  }
});

const lines = [[1, 1], [4], [2, 1, 1, 2], [3, 2, 1]];
testFamily(game, module, {
  hints: [fr, en].flatMap(({ why }) => [why.complete, why.whole, why.begun(5), why.middle(7, 10), ...lines.flatMap((clue) => [why.fits(clue), why.pushed(clue), why.reach(clue), why.common(clue)])]),
});
