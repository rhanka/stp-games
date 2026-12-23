import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { fits, type GameShape, PARALLEL, playSeconds } from './cost';
import { seedOf } from './seed';
import { type Change, commonGames, QUICK_SECONDS, requested, select, split, WITNESS } from './selection';

const ids = ['aligne-4', 'briques', 'cascade', 'paires', 'petit-saut', 'serpent', 'sudoku'];

const none = new Set<string>();
const change = (...files: string[]): Change[] => files.map((file) => ({ file }));
const read = (file: string) => readFileSync(join(import.meta.dirname, '..', file), 'utf8');

test('a pull request that stays inside its games plays them and the witness', () => {
  const { games, reason } = select(ids, change('src/games/cascade/rules.ts', 'src/games/cascade/art/ball.css', 'src/games/cascade/checks.json', 'README.md', 'docs/CORE_API.md', 'docs/releases/1.2.3.md', 'src/core/input.test.ts', 'src/shell/games.test.tsx', 'e2e/cost.unit.ts'), none);
  expect(games).toEqual(['cascade', WITNESS]);
  expect(reason).toBe('changed games: cascade; the witness');
  expect(select(ids, change('src/games/cascade/rules.ts', 'src/games/serpent/view.ts'), none).games).toEqual(['cascade', 'serpent', WITNESS]);
  expect(select(ids, change('docs/CORE_API.md'), none).games).toEqual([WITNESS]);
});

test.each([
  'src/core/input.ts', 'src/gl/renderer.ts', 'src/gl3d/camera.ts', 'src/ergo/check.ts', 'src/shell/App.tsx', 'src/shell/catalogue/existingGames.ts', 'src/pwa/sw.js',
  'src/main.tsx', 'src/new/file.ts', 'src/core/input.test.helper.ts', 'src/core/test.ts', 'vite.test.ts', 'e2e/driver.ts', 'e2e/selection.ts', 'e2e/cost.ts', 'e2e/checks.ts', 'index.html', 'public/icons/icon.svg',
  'scripts/release.mjs', 'package.json', 'package-lock.json', 'vite.config.ts', 'tsconfig.json', 'playwright.config.ts', '.nvmrc', '.github/workflows/ci.yml', '.gitignore',
  'unknown', 'other/README.md', 'src/games/README.md', 'src/games/shared.ts', 'src/games/removed/index.ts',
])('a change of %s plays every game', (file) => {
  expect(select(ids, change('src/games/cascade/view.ts', file), none)).toEqual({ games: ids, reason: `every game: ${file} changed` });
});

test('without a comparison or a change, every game is played', () => {
  expect(select(ids, null, none).games).toEqual(ids);
  expect(select(ids, [], none).games).toEqual(ids);
});

test('a game used by other code counts as common', () => {
  expect(select(ids, change('src/games/cascade/rules.ts'), new Set(['cascade']))).toEqual({ games: ids, reason: 'every game: other code uses cascade' });
});

test('a change of the version alone plays the witness; with any other one beside it, every game', () => {
  const play = (file: string, after: string, before = read(file)) => {
    expect(after).not.toBe(before);
    return select(ids, [...change('docs/releases/99.0.0.md'), { file, before, after }], none).games;
  };
  // Of the project alone: a dependency may have the same number.
  const bump = (text: string) => text.replaceAll(/("name": "stp-games",\n\s+"version": ")[^"]+/g, '$199.0.0');
  const main = bump(read('package.json'));
  const lock = bump(read('package-lock.json'));
  expect(play('package.json', main)).toEqual([WITNESS]);
  expect(play('package-lock.json', lock)).toEqual([WITNESS]);
  expect(select(ids, [{ file: 'package.json', before: read('package.json'), after: main }, ...change('src/games/cascade/rules.ts')], none).games).toEqual(['cascade', WITNESS]);

  // A second change, seen or hidden.
  const hidden: [string, string][] = [
    ['package.json', main.replace('"vite build"', '"vite build --debug"')],
    ['package.json', main.replace('  "scripts": {', '  "scripts": {},\n  "scripts": {')], // twice the same key: the last one wins, so the content seems the same
    ['package.json', main.replace('"preact": "', '"preact": "^')],
    ['package.json', main.replace('"version": "99.0.0"', '"version": "99.0.0 || evil"')],
    ['package.json', main.replace('"version": "99.0.0"', '"version": ["99.0.0"]')],
    ['package.json', main.replace('  "version": "99.0.0",\n', '')],
    ['package.json', main.trimEnd()],
    ['package.json', 'not JSON'],
    ['package-lock.json', lock.replace(/("node_modules\/preact": \{\n\s+"version": ")[^"]+/, '$19.9.9')],
    ['package-lock.json', lock.replace(/"integrity": "sha512-./, '"integrity": "sha512-_')],
    ['package-lock.json', lock.replace(/"resolved": "https:\/\/registry\.npmjs\.org/, '"resolved": "https://example.org')],
  ];
  for (const [file, after] of hidden) {
    expect(after).not.toBe(file === 'package.json' ? main : lock);
    expect(play(file, after), after.slice(0, 200)).toEqual(ids);
  }
  // A version that is missing, and the same change in another file.
  expect(select(ids, [{ file: 'package.json', after: main }], none).games).toEqual(ids);
  expect(select(ids, [{ file: 'tsconfig.json', before: read('package.json'), after: main }], none).games).toEqual(ids);
});

test('the common games come from the imports', () => {
  const common = (file: string, text: string) => [...commonGames(ids, [{ file, text }])];
  expect(common('src/games/serpent/view.ts', "import { a } from '../cascade/rules';")).toEqual(['cascade']);
  expect(common('src/games/petit-saut/art/hero.ts', "const a = await import('../../cascade/rules');")).toEqual(['cascade']);
  expect(common('src/games/serpent/style.css', 'a { background: url(../cascade/a.svg) }')).toEqual(['cascade']);
  expect(common('src/core/input.ts', "export * from '../games/cascade/rules';")).toEqual(['cascade']);
  expect(common('e2e/new.spec.ts', "const file = 'src/games/cascade/rules.ts';")).toEqual(['cascade']);
  // By a pattern, from a game: all of them.
  for (const path of ['../*/rules.ts', '../${other}/rules.ts', '..']) expect(common('src/games/serpent/view.ts', `x(\`${path}\`)`), path).toEqual(ids);
  // Its own files, the common code, the catalogue of the shell, a unit test.
  expect(common('src/games/petit-saut/art/hero.ts', "import '../rules'; import '..'; import '../../../core/input';")).toEqual([]);
  expect(common('src/shell/games.ts', "import.meta.glob('../games/*/index.ts')")).toEqual([]);
  expect(common('src/shell/learning/rounds.test.ts', "import game from '../../games/petit-saut';")).toEqual([]);
});

/** A catalogue where one game in five has a 3D view and one in three a script. */
const catalogue = (count: number): GameShape[] =>
  Array.from({ length: count }, (_, i) => ({ id: `game-${i}`, views: i % 5 === 0 ? 2 : 1, script: i % 3 === 0 }));

test.each([1, 2, 4, 59, 60, 61, 100, 200, 233, 800])('%d games: each one once, and no job past its limits', (count) => {
  const games = catalogue(count);
  const shards = split(games);
  const own = shards.map((shard) => shard.games.split(',').map((id) => games.find((game) => game.id === id)!));
  expect(own.flat().map(({ id }) => id).sort()).toEqual(games.map(({ id }) => id).sort());
  for (const [i, job] of own.entries()) {
    expect(fits(job), shards[i].games).toBe(true);
    expect(shards[i]).toMatchObject({ shard: i + 1, count: job.length, seconds: Math.ceil(playSeconds(job)) });
  }
  // Jobs that wait are only worth it once the others are full, and then they fill the places of the account.
  if (shards.length > PARALLEL) expect(shards.length % PARALLEL === 0 || shards.length === count).toBe(true);
  if (shards.length < PARALLEL) for (const job of shards) if (job.count > 1) expect(job.seconds).toBeLessThanOrEqual(QUICK_SECONDS);
});

test('a game that is long by itself does not multiply the jobs of the others', () => {
  const others = catalogue(8);
  const long: GameShape = { id: 'long', views: 2, script: true, long: 115 };
  expect(playSeconds([long])).toBeGreaterThan(QUICK_SECONDS);
  const shards = split([...others, long]);
  expect(shards.find(({ games }) => games === 'long')).toBeDefined();
  expect(shards.length).toBeLessThan(others.length);
});

test('the split stops where GitHub does, with a clear message', () => {
  expect(split([])).toEqual([]);
  expect(() => split(catalogue(3000))).toThrow('GitHub accepts 256');
});

test('games asked for by name', () => {
  expect(requested('', ids)).toBeNull();
  expect(requested(' serpent, briques ', ids)).toEqual(['briques', 'serpent']);
  expect(() => requested('nope', ids)).toThrow('Unknown game: nope');
});

test('a seed is stable, differs between tests and can be chosen', () => {
  expect(seedOf('phone › serpent')).toBe(seedOf('phone › serpent'));
  expect(seedOf('phone › serpent')).not.toBe(seedOf('desktop › serpent'));
  expect(seedOf('phone › serpent', '42')).toBe(42);
  expect(() => seedOf('phone › serpent', 'abc')).toThrow('32-bit');
});
