import { expect, it } from 'vitest';
import { roundOf } from '../rules';
import { readCommand, readTable, writeCommand, writeTable, type Command, type Table } from './messages';

it.each<Command>([
  { type: 'here', round: 255, count: 42 },
  { type: 'play', round: 0, count: 41, column: 6 },
  { type: 'again', round: 7 },
  { type: 'leave', round: 7 },
])('reads back $type', (command) => {
  expect(readCommand(writeCommand(command))).toEqual(command);
});

const FULL = [2, 3].flatMap((c) => Array<number>(6).fill(c)).concat(6, [0, 1, 4, 5].flatMap((c) => Array<number>(6).fill(c)), Array<number>(5).fill(6));

it('reads back a table, in 50 bytes at most', () => {
  for (const refusal of [null, 'over', 'turn', 'column', 'full'] as const) {
    const table: Table = { seat: 2, number: 200, first: 2, here: 3, left: 1, again: 2, refusal, round: roundOf(2, FULL)! };
    const message = writeTable(table);
    expect(message).toHaveLength(50);
    expect(readTable(message)).toEqual(table);
  }
});

it.each([
  ['nothing', []],
  ['another version', [2, 1, 0, 1, 3, 0, 0, 0]],
  ['a third seat', [1, 3, 0, 1, 3, 0, 0, 0]],
  ['a short table', [1, 1, 0, 1, 3, 0, 0]],
  ['an unknown refusal', [1, 1, 0, 1, 3, 0, 0, 5]],
  ['a column that does not exist', [1, 1, 0, 1, 3, 0, 0, 0, 7]],
  ['a move after the end', [1, 1, 0, 1, 3, 0, 0, 0, 0, 1, 0, 1, 0, 1, 0, 1]],
])('does not take %s for a table', (_, bytes) => {
  expect(readTable(Uint8Array.from(bytes))).toBeNull();
});

it.each([[[]], [[1]], [[1, 0]], [[2, 0, 0]], [[2, 0, 0, 0, 0]], [[3]], [[4, 0, 0]], [[5, 0]]])('does not take %j for a command', (bytes) => {
  expect(readCommand(Uint8Array.from(bytes))).toBeNull();
});
