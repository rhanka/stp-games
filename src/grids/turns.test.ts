import { describe, expect, it } from 'vitest';
import { advance, createTestContext, press, tap } from '../core/testing';
import { game as other } from '../games/tableau-cache';
import { boardOf, cellRect, UPRIGHT } from './layout';
import { isOne, type Puzzle } from './logic';
import { middleOf } from './testing';
import { texts } from './texts';
import { type TurnGame, turnGame } from './turns';

/** Three cells to find, four values, three tries. The first row is there from the start. The answer is how many cells are right. */
interface Safe extends Puzzle { readonly secret: readonly number[] }
const SECRET = [2, 0, 3];
const safe: Safe = { columns: 3, rows: 4, secret: SECRET, solution: [0, 1, 2, ...SECRET, ...SECRET, ...SECRET], given: [1, 1, 1, ...new Array<number>(9).fill(0)] };
const rowOf = (values: ArrayLike<number>) => [1, 2, 3].find((row) => [0, 1, 2].some((i) => values[row * 3 + i] < 0)) ?? -1;
const told = (_: Safe, values: ArrayLike<number>) => {
  const row = rowOf(values);
  const last = (row < 0 ? 4 : row) - 1;
  return `${SECRET.filter((value, i) => values[last * 3 + i] === value).length} right.`;
};
const nothing = () => {};
const base = other as unknown as TurnGame<Safe>;
const game: TurnGame<Safe> = {
  ...base, id: 'le-code-des-coquillages', marks: false, slidesMarks: false, tutorial: [], series: undefined, name: undefined, picture: undefined,
  texts: { ...base.texts, brushes: ['A', 'B', 'C', 'D'], start: 'Start.' },
  grids: { facile: ['x'], moyen: ['x'], difficile: ['x'] }, days: undefined, ways: 1,
  read: () => safe, board: () => BOARD, values: () => 4,
  rules: [{ name: 'told', level: 0, find: (_, masks) => {
    const at = masks.findIndex((mask) => !isOne(mask));
    return at < 0 ? null : { cells: SECRET.slice(at % 3).map((value, i) => ({ at: at + i, mask: 1 << value })), text: 'The safe says so.' };
  } }],
  // A part is right while its row is full.
  parts: () => 4, isRight: (_, values, row) => [0, 1, 2].every((i) => values[row * 3 + i] >= 0), fault: () => null, flat: nothing, brush: nothing,
  solid: { tallest: 0.1, look: base.solid.look, draw: nothing },
  cell: (_, values, at, without) => `Cell ${at}: ${values[at]}, out ${without}.`,
  turns: { row: (_, values) => rowOf(values), told, washed: 'Washed.' },
};
const BOARD = boardOf(3, 4, 0.24, 0.24, undefined, 1.5);
const module = turnGame(game);

const open = (prepared = 'x') => {
  const round = module.create({ ...createTestContext({ meta: module.meta, options: { vue: '2d' } }), prepared });
  const { sheet } = round as unknown as { sheet: { values: Int8Array; without: Uint16Array; right: Float32Array; cursor: number; finish: number } };
  const brush = (index: number) => tap(round, ...middleOf(UPRIGHT.brushes(5)[index]));
  return {
    round, sheet, write: (...values: number[]) => values.forEach(brush), cross: () => brush(4),
    touch: (at: number) => tap(round, ...middleOf(cellRect(BOARD, at))),
    button: (index: number) => tap(round, ...middleOf(UPRIGHT.buttons[index])),
    row: (row: number) => [...sheet.values.slice(row * 3, row * 3 + 3)],
    said: (...actions: Parameters<typeof press>[1][]) => {
      for (const action of actions) press(round, action);
      return round.status.value;
    },
  };
};

describe('a grid that is filled one try after the other', () => {
  it('writes where the player aims, and goes to the next empty cell', () => {
    const { sheet, write, touch, row } = open();
    expect(sheet.cursor).toBe(3);
    write(1);
    expect(row(1)).toEqual([1, -1, -1]);
    expect(sheet.cursor).toBe(4);
    touch(5);
    expect(sheet.cursor).toBe(5);
    write(0);
    expect(row(1)).toEqual([1, -1, 0]);
    expect(sheet.cursor).toBe(4);
  });

  it('reads a try that is touched, or its answer, and aims at its column', () => {
    const { round, sheet, write, touch, row } = open();
    write(1);
    touch(2);
    expect(sheet.cursor).toBe(5);
    expect(round.status.value).toBe('Cell 2: 2, out 0.');
    // Over a shell of the row: it stays.
    touch(0);
    expect(sheet.cursor).toBe(3);
    expect(row(1)).toEqual([1, -1, -1]);
    const last = cellRect(BOARD, 2);
    tap(round, last.x + last.width * 1.3, last.y + last.height / 2);
    expect(sheet.cursor).toBe(5);
    // A row for later has nothing to read.
    touch(10);
    expect(sheet.cursor).toBe(4);
    expect(round.status.value).toBe('Cell 2: 2, out 0.');
  });

  it('empties a cell that is touched again, and leaves the other rows alone', () => {
    const { sheet, write, touch, row } = open();
    write(1);
    touch(3);
    expect(row(1)).toEqual([-1, -1, -1]);
    expect(sheet.cursor).toBe(3);
    touch(0);
    touch(8);
    expect(row(0)).toEqual([0, 1, 2]);
    expect(sheet.cursor).toBe(5);
  });

  it('has no value twice in a row: it moves', () => {
    const { write, row } = open();
    write(1, 1);
    expect(row(1)).toEqual([-1, 1, -1]);
  });

  it('answers a full row, and opens the next one', () => {
    const { round, sheet, write, row } = open();
    write(2, 1, 0);
    expect(round.status.value).toBe('1 right.');
    expect(sheet.cursor).toBe(6);
    write(3);
    expect([row(1), row(2)]).toEqual([[2, 1, 0], [3, -1, -1]]);
    expect(sheet.finish).toBe(-1);
  });

  it('gives up the oldest try when there is no row left, and never one that was there from the start', () => {
    const { round, sheet, write, row } = open();
    write(1, 2, 3, 2, 3, 1, 3, 1, 0);
    expect(round.status.value).toBe('0 right. Washed.');
    expect([0, 1, 2, 3].map(row)).toEqual([[0, 1, 2], [2, 3, 1], [3, 1, 0], [-1, -1, -1]]);
    expect(sheet.cursor).toBe(9);
  });

  it('reads its parts again once the oldest try is gone', () => {
    const { sheet, write } = open();
    write(1, 2, 3, 2, 3, 1, 3, 1, 0);
    expect([...sheet.right].map((time) => time >= 0)).toEqual([true, true, true, false]);
  });

  it('ends on the row that is right, whichever it is', () => {
    for (const before of [[], [1, 2, 3], [1, 2, 3, 2, 3, 1]]) {
      const { round, sheet, write } = open();
      write(...before, ...SECRET);
      expect(sheet.finish).toBeGreaterThanOrEqual(0);
      expect(sheet.cursor).toBe(-1);
      advance(round, 5);
      expect(round.outcome.value?.result).toBe('won');
    }
  });

  it('keeps what was ruled out for the next row', () => {
    const { sheet, write, cross } = open();
    cross();
    write(0, 1);
    expect(sheet.without[3]).toBe(0b11);
    expect(sheet.cursor).toBe(3);
    cross();
    write(2, 1, 0);
    expect(sheet.without[6]).toBe(0b11);
  });

  it('takes back a shell, then the whole answer', () => {
    const { sheet, write, button, row } = open();
    write(2, 1);
    button(0);
    expect(row(1)).toEqual([2, -1, -1]);
    expect(sheet.cursor).toBe(4);
    write(1, 0);
    expect(sheet.cursor).toBe(6);
    button(0);
    expect(row(1)).toEqual([2, 1, -1]);
    expect(sheet.cursor).toBe(5);
  });

  it('takes back the try that has washed another one away', () => {
    const { write, button, row } = open();
    write(1, 2, 3, 2, 3, 1, 3, 1, 0);
    button(0);
    expect([1, 2, 3].map(row)).toEqual([[1, 2, 3], [2, 3, 1], [3, 1, -1]]);
  });

  it('shows one cell with a hint, and speaks of mistakes in the row only', () => {
    const { round, sheet, write, button } = open();
    write(1, 2, 3);
    button(1);
    expect(round.status.value).toBe('The safe says so.');
    tap(round, ...middleOf(UPRIGHT.panelButtons[0]));
    expect([...sheet.values.slice(6)]).toEqual([2, -1, -1, -1, -1, -1]);
    write(1);
    button(1);
    expect(round.status.value).toBe(texts.mistake);
    tap(round, ...middleOf(UPRIGHT.panelButtons[0]));
    expect([...sheet.values.slice(3)]).toEqual([1, 2, 3, 2, -1, -1, -1, -1, -1]);
  });

  it('is played with the keys: aim, read the tries again, write without leaving the brushes', () => {
    const { sheet, said, row } = open();
    expect(said('right')).toBe('Cell 4: -1, out 0.');
    expect(said('up')).toBe('Cell 1: 1, out 0.');
    expect(said('up')).toBe('Cell 1: 1, out 0.');
    expect(said('down')).toBe('Cell 4: -1, out 0.');
    expect(said('left', 'primary')).toBe('A.');
    expect(said('right', 'primary')).toBe('Cell 4: -1, out 0.');
    expect(said('right', 'primary')).toBe('Cell 5: -1, out 0.');
    expect(row(1)).toEqual([1, 2, -1]);
    expect(said('right', 'primary')).toBe('1 right.');
    expect(sheet.cursor).toBe(6);
    expect(said('up', 'up')).toBe('Cell 3: 1, out 0.');
    expect(said('secondary')).toBe(texts.cross(true));
    expect(said('down', 'down', 'primary')).toBe('Cell 6: -1, out 1.');
  });

  it('opens a saved round where it was', () => {
    const { sheet, row } = open('x|012130........'.slice(0, 14));
    expect(row(1)).toEqual([1, 3, 0]);
    expect(sheet.cursor).toBe(6);
  });
});
