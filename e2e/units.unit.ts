import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { ids } from './catalogue';
import { gameOf, isTest } from './graph';
import { WITNESS } from './selection';
import { filesFor, readGraph, testedBy } from './units';

const graph = readGraph();
const tested = (...files: string[]) => testedBy(ids, files.map((file) => ({ file })), graph).games;
const read = (file: string) => readFileSync(join(import.meta.dirname, '..', file), 'utf8');

test('a change of one game runs its unit tests, those of the games that use it and of the witness', () => {
  expect(tested('src/games/briques/rules.ts', 'docs/releases/1.2.3.md', 'README.md')).toEqual(['briques', WITNESS]);
  expect(tested('src/games/briques/removed.ts')).toEqual(['briques', WITNESS]);
  expect(tested('src/games/briques/rules.test.ts')).toEqual(['briques', WITNESS]);
  expect(tested('docs/CORE_API.md', 'src/core/input.test.ts')).toEqual([WITNESS]);
  expect(testedBy(ids, [{ file: 'package.json', before: read('package.json'), after: read('package.json').replace(/"version": "[^"]+"/, '"version": "99.0.0"') }], graph).games).toEqual([WITNESS]);
});

test('a file that some games share runs their unit tests', () => {
  const board = tested('src/gl3d/board/board.ts');
  expect(board).toEqual(expect.arrayContaining(['aligne-4', 'dames', 'echecs', 'reversi', WITNESS]));
  expect(board.length).toBeLessThan(ids.length / 2);
});

test.each([
  'src/core/session.ts', 'src/core/random.ts', 'e2e/hands.unit.ts', 'e2e/plays.unit.ts', 'e2e/units.ts', 'e2e/selection.ts', 'vite.config.ts', 'package.json', 'package-lock.json', 'tsconfig.json',
  '.nvmrc', '.github/workflows/ci.yml', 'scripts/site.mjs', 'src/core/removed.ts', 'src/games/removed/index.ts', 'unknown',
])('a change of %s runs the unit tests of every game', (file) => {
  expect(tested('src/games/briques/rules.ts', file)).toEqual(ids);
});

test('without a comparison, the unit tests of every game', () => {
  for (const changes of [null, []]) expect(testedBy(ids, changes, graph).games).toEqual(ids);
});

test.each(ids)('for the builder of %s: its tests, those beside what it uses, and no test of another game', (id) => {
  const files = filesFor(id, graph);
  expect(files.filter((file) => gameOf(file) === id)).toEqual([...graph.uses.keys()].filter((file) => gameOf(file) === id && isTest(file)));
  expect(files.filter((file) => (gameOf(file) ?? id) !== id)).toEqual([]);
  expect(files).toEqual(expect.arrayContaining(['src/core/loop.test.ts', 'e2e/hands.unit.ts', 'e2e/plays.unit.ts']));
  expect(new Set(files).size).toBe(files.length);
});
