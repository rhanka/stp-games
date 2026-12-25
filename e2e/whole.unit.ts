import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { graphOf, readText } from './graph';
import { readGraph } from './units';
import { asked, dealt, faultsOf, partsOf, type Report, run, RUNNERS, strayed, timesOf, wholeFiles } from './whole';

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
const world = (more: Record<string, string> = {}) => {
  const all = { ...texts, ...more };
  const read = (file: string) => all[file];
  return [graphOf(Object.keys(all), read), read] as const;
};
const files = (...games: string[]) => wholeFiles(games, ...world());

test('finds the tests that wait for WHOLE, by themselves or by a file of their game, and only those of the games asked for', () => {
  expect(files('train')).toEqual(['src/games/train/whole.test.ts']);
  expect(files('fort')).toEqual(['src/games/fort/proofs/well-1.test.ts', 'src/games/fort/proofs/well-2.test.ts']);
  expect(files('train', 'fort')).toHaveLength(3);
  expect(files('plain')).toEqual([]);
  for (const text of ["it.runIf(process.env['WHOLE'])();", 'const { WHOLE } = process.env;', 'const { CI, WHOLE: whole = 0 } = process.env;']) {
    expect(wholeFiles(['plain'], ...world({ 'src/games/plain/index.test.ts': text })), text).toEqual(['src/games/plain/index.test.ts']);
  }
});

test('deals every file once, to eight runners at most', () => {
  for (const count of [1, 2, 7, 8, 9, 16, 40]) {
    const some = Array.from({ length: count }, (_, i) => `file-${i}`);
    const parts = partsOf(some);
    expect(parts).toHaveLength(Math.min(count, RUNNERS));
    const deals = parts.map((part) => dealt(some, part, parts.length));
    expect(deals.flat().sort(), String(count)).toEqual([...some].sort());
    expect(Math.max(...deals.map(({ length }) => length))).toBe(Math.ceil(count / RUNNERS));
  }
  // Those of one room, whose names follow each other, go to different runners.
  const ten = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];
  expect(partsOf(ten).map((part) => dealt(ten, part, 8).join(''))).toEqual(['ai', 'bj', 'c', 'd', 'e', 'f', 'g', 'h']);
  for (const [part, parts] of [[0, 8], [9, 8], [1, 7], [NaN, 8]]) expect(() => dealt(ten, part, parts), `${part} of ${parts}`).toThrow('there are 8');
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

test('without a game, or when one of those asked for has no whole proof, it fails', () => {
  expect(() => asked(null, ...world())).toThrow('none is');
  expect(() => asked(['plain'], ...world())).toThrow('No test file waits for process.env.WHOLE in plain');
  expect(() => asked(['fort', 'plain', 'train'], ...world())).toThrow('WHOLE in plain');
  expect(asked(['fort', 'train'], ...world())).toHaveLength(3);
});

test('a run that is cut, or that leaves no report, is red; one that ends well is not', () => {
  const directory = mkdtempSync(join(tmpdir(), 'stp-games-whole-test-'));
  const vitest = (text: string) => {
    const path = join(directory, 'vitest.mjs');
    writeFileSync(path, text);
    return path;
  };
  const writes = (status: string) => `import { writeFileSync } from 'node:fs';
    const [, , , file, ...options] = process.argv;
    const report = { testResults: [{ name: process.cwd() + '/' + file, status: '${status}', startTime: 0, endTime: 2000, assertionResults: [{ status: process.env.WHOLE === '1' ? '${status}' : 'skipped' }] }] };
    writeFileSync(options.find((one) => one.startsWith('--outputFile.json=')).slice(18), JSON.stringify(report));\n`;
  try {
    expect(run(['a.test.ts'], vitest('setInterval(() => {}, 1000);'), 0.5)).toEqual({ faults: [expect.stringMatching(/^cut, 0\.5 s at most .*: a\.test\.ts$/)], times: [] });
    for (const code of [0, 1]) expect(run(['a.test.ts'], vitest(`process.exit(${code});`))).toEqual({ faults: [`vitest ended with ${code} and without a report: a.test.ts`], times: [] });
    expect(run(['a.test.ts'], vitest(writes('passed')))).toEqual({ faults: [], times: ['a.test.ts: 2 s'] });
    expect(run(['a.test.ts'], vitest(`${writes('failed')}process.exitCode = 1;`)).faults).toEqual(['a.test.ts is red']);
    // An error out of every test: the report is green, Vitest is not.
    expect(run(['a.test.ts'], vitest(`${writes('passed')}process.exitCode = 1;`)).faults).toEqual(['vitest ended with 1']);
  } finally {
    rmSync(directory, { recursive: true });
  }
});

test('a condition on WHOLE is in a game, and in a file that this game alone uses, or nothing would ever run its tests', () => {
  expect(strayed(readGraph(), readText)).toEqual([]);
  expect(strayed(...world())).toEqual(['src/core/long.test.ts']);
  for (const text of ['export const long = it.runIf(process.env.WHOLE);', "export const long = process.env['WHOLE'];", 'const { WHOLE } = process.env;']) {
    expect(strayed(...world({ 'src/core/long.test.ts': '', 'src/core/long.ts': text })), text).toEqual(['src/core/long.ts']);
  }
  expect(strayed(...world({ 'src/core/long.test.ts': '', 'src/games/plain/long.test.ts': "import { prove } from '../fort/frame';" }))).toEqual(['src/games/fort/frame.ts']);
});
