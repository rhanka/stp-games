import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { gameOf, graphOf, isTest, readText } from './graph';
import { readGraph } from './units';
import { dealt, faultsOf, LIMIT, partsOf, type Report, RUNNERS, timesOf, wholeFiles } from './whole';

const texts: Record<string, string> = {
  'src/games/train/whole.test.ts': 'describe.runIf(process.env.WHOLE)(() => {});',
  'src/games/train/rules.test.ts': "import { rules } from './rules';",
  'src/games/train/rules.ts': 'export const rules = 1;',
  // In a directory of the game, and with the condition in the common frame of the proofs.
  'src/games/fort/proofs/well-1.test.ts': "import { prove } from '../frame';",
  'src/games/fort/proofs/well-2.test.ts': "import { prove } from '../frame';",
  'src/games/fort/frame.ts': 'export const prove = it.runIf(process.env.WHOLE);',
  'src/games/fort/index.test.ts': "import { other } from '../train/whole.test';",
  'src/games/plain/index.test.ts': 'const WHOLE = 259_200; it.runIf(process.env.WHOLESALE)();',
  'src/core/long.test.ts': 'it.runIf(process.env.WHOLE)();',
};
const files = (...games: string[]) => wholeFiles(games, graphOf(Object.keys(texts), (file) => texts[file]), (file) => texts[file]);

test('finds the tests that wait for WHOLE, by themselves or by a file of their game, and only those of the games asked for', () => {
  expect(files('train')).toEqual(['src/games/train/whole.test.ts']);
  expect(files('fort')).toEqual(['src/games/fort/proofs/well-1.test.ts', 'src/games/fort/proofs/well-2.test.ts']);
  expect(files('train', 'fort')).toHaveLength(3);
  expect(files('plain')).toEqual([]);
});

test('deals every file once, to eight runners at most', () => {
  for (const count of [1, 2, 7, 8, 9, 16, 40]) {
    const some = Array.from({ length: count }, (_, i) => `file-${i}`);
    const parts = partsOf(some);
    expect(parts).toHaveLength(Math.min(count, RUNNERS));
    const deals = parts.map((part) => dealt(some, part));
    expect(deals.flat().sort(), String(count)).toEqual([...some].sort());
    expect(Math.max(...deals.map(({ length }) => length))).toBe(Math.ceil(count / RUNNERS));
  }
});

test('a file that did not run, ran nothing or is red is a fault; the time of each one is said', () => {
  const report = (status: string, ...tests: string[]): Report => ({ testResults: [{ name: '/site/a.test.ts', status, startTime: 1000, endTime: 114_100, assertionResults: tests.map((one) => ({ status: one })) }] });
  const faults = (one: Report, ...more: string[]) => faultsOf(['a.test.ts', ...more], one, '/site');
  expect(faults(report('passed', 'passed', 'skipped'))).toEqual([]);
  expect(faults(report('passed', 'passed'), 'b.test.ts')).toEqual(['b.test.ts did not run']);
  expect(faults(report('passed', 'skipped', 'skipped'))).toEqual(['a.test.ts ran no test']);
  expect(faults(report('passed'))).toEqual(['a.test.ts ran no test']);
  expect(faults(report('failed', 'passed', 'failed'))).toEqual(['a.test.ts is red']);
  expect(faults(report('failed'))).toEqual(['a.test.ts is red']); // it could not even be read
  expect(faults({ testResults: [] })).toEqual(['a.test.ts did not run']);
  expect(timesOf(['a.test.ts', 'b.test.ts'], report('passed', 'passed'), '/site')).toEqual(['a.test.ts: 113 s']);
});

test('without a game, with an unknown one, or without any whole proof in those asked for, it fails', () => {
  const plan = (GAMES: string) => () => execFileSync(process.execPath, [join(import.meta.dirname, 'whole.ts')], { env: { PATH: process.env.PATH, GAMES }, stdio: 'pipe' });
  expect(plan('')).toThrow('none is');
  expect(plan('no-such-game')).toThrow('Unknown game');
  expect(plan('serpent')).toThrow('No test file waits');
});

test('every test that waits for WHOLE belongs to a game, or nothing would ever run it', () => {
  const waiting = [...readGraph().uses.keys()].filter((file) => isTest(file) && file !== 'e2e/whole.unit.ts' && /process\.env\.WHOLE\b/.test(readText(file)));
  expect(waiting.filter((file) => !gameOf(file))).toEqual([]);
});
