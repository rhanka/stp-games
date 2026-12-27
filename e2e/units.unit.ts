import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { ids } from './catalogue';
import { compare } from './changes';
import { gameOf, graphOf, isTest, listFiles, readText, together } from './graph';
import { WITNESS } from './selection';
import { filesFor, readGraph, testedBy } from './units';
import { balanceUnits, UNIT_TIMINGS, unitSeconds } from './unit-sequencer';

test('unit timings name existing test files', () => {
  const tests = new Set(listFiles().filter(isTest));
  expect(Object.keys(UNIT_TIMINGS).filter((file) => !tests.has(file))).toEqual([]);
});

test('unit shards spread the expensive files and assign new files exactly once', () => {
  const files = [
    'e2e/hands-1.unit.ts', 'e2e/hands-2.unit.ts', 'src/games/petit-saut/course.test.ts', 'src/games/petit-saut/full.test.ts',
    'src/games/degringolade/balance.test.ts', 'src/games/flipper/view3d.test.ts', 'scripts/look/marks.test.ts',
    ...Array.from({ length: 500 }, (_, i) => `src/new/test-${i}.test.ts`),
  ];
  const split = (names: string[]) => balanceUnits(names, 5, (file) => file);
  const parts = split(files);
  expect(parts).toEqual(split(files.toReversed()));
  expect(parts.flat().sort()).toEqual(files.toSorted());
  expect(parts.find((part) => part.includes('e2e/hands-1.unit.ts'))).not.toContain('e2e/hands-2.unit.ts');
  const seconds = parts.map((part) => {
    const costs = part.map(unitSeconds);
    return (costs.reduce((total, seconds) => total + seconds, 0) + Math.max(...costs)) / 2;
  });
  expect(Math.max(...seconds) - Math.min(...seconds)).toBeLessThanOrEqual(unitSeconds('src/new/test-0.test.ts'));
});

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
  'src/core/session.ts', 'src/core/random.ts', 'e2e/hands-1.unit.ts', 'e2e/hands-2.unit.ts', 'e2e/hands.ts', 'e2e/plays.unit.ts', 'e2e/units.ts', 'e2e/selection.ts', 'vite.config.ts', 'package.json', 'package-lock.json', 'tsconfig.json',
  '.nvmrc', '.github/workflows/ci.yml', 'scripts/site.mjs', 'src/core/removed.ts', 'src/games/removed/index.ts', 'unknown',
])('a change of %s runs the unit tests of every game', (file) => {
  expect(tested('src/games/briques/rules.ts', file)).toEqual(ids);
});

test('a file that was removed runs the tests of the games that used it', () => {
  // The reference of a table of the pinball, read by tables.test.ts through a pattern.
  const file = 'docs/design/pinball/tables/alice.mjs';
  const now = graphOf(listFiles().filter((name) => name !== file), readText);
  const before = graphOf([...new Set([...listFiles(), file])], readText);
  expect(testedBy(ids, [{ file }], together(now, before)).games).toEqual(['flipper', WITNESS]);
  expect(testedBy(ids, [{ file: 'docs/CORE_API.md' }], together(now, before)).games).toEqual([WITNESS]);
});

test('a shared file that nothing reaches runs the tests of every game, unless it is known to have no effect', () => {
  const alone = graphOf([...listFiles(), 'src/core/alone.ts'], readText);
  expect(testedBy(ids, [{ file: 'src/core/alone.ts' }], alone).games).toEqual(ids);
  expect(testedBy(ids, [{ file: 'src/shell/fonts/gabarito-LICENSE.txt' }], alone).games).toEqual([WITNESS]);
});

test('the files of a commit are read from git', () => {
  const { changes, graph: both } = compare('HEAD');
  expect(changes).toEqual([]);
  expect(both.uses.has('src/core/input.ts')).toBe(true);
  expect(compare('no such commit').changes).toBeNull();
  expect(compare(undefined).changes).toBeNull();
});

test('without a comparison, the unit tests of every game', () => {
  for (const changes of [null, []]) expect(testedBy(ids, changes, graph).games).toEqual(ids);
});

test('for the builder of a game: the tests of its family, which can be the only ones that it has', () => {
  const family = graphOf([...listFiles(), 'src/family/family.test.ts', 'src/family/rules.ts', 'src/family/other.test.ts'], (file) =>
    (file === 'src/games/briques/rules.ts' ? `${readText(file)}\nimport '../../family/rules';` : file.startsWith('src/family/') ? '' : readText(file)));
  const added = (id: string) => filesFor(id, family).filter((file) => file.startsWith('src/family/'));
  expect(added('briques')).toEqual(['src/family/family.test.ts']);
  expect(added('serpent')).toEqual([]);
});

test.each(ids)('for the builder of %s: its tests, those beside what it uses, and no test of another game', (id) => {
  const files = filesFor(id, graph);
  expect(files.filter((file) => gameOf(file) === id)).toEqual([...graph.uses.keys()].filter((file) => gameOf(file) === id && isTest(file)));
  expect(files.filter((file) => (gameOf(file) ?? id) !== id)).toEqual([]);
  expect(files).toEqual(expect.arrayContaining(['e2e/hands-1.unit.ts', 'e2e/hands-2.unit.ts', 'e2e/plays.unit.ts']));
  expect(files.some((file) => /^src\/(core|gl3d)\//.test(file))).toBe(true);
  expect(new Set(files).size).toBe(files.length);
});
