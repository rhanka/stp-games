import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { type GameShape, MINUTES, PARALLEL, SLOW } from './cost';
import { graphOf, readUsers, together, type Users, usersOf } from './graph';
import { seedOf } from './seed';
import { type Change, playedBy, QUICK_SECONDS, REPRESENTATIVES, requested, select, split, toPlay, WITNESS } from './selection';

const ids = ['a-sa-place', 'aligne-4', 'asteroides', 'briques', 'cascade', 'paires', 'petit-saut', 'serpent', 'sudoku'];

/** A small project: what each file names. */
const project: Record<string, string> = {
  'index.html': '<script src="./src/main.tsx"></script>',
  'src/main.tsx': "import './core/input'; import { games } from './shell/games';",
  'src/shell/games.ts': "import shares from 'virtual:game-code';",
  'src/shell/build/code.ts': "const FILES = ['/src/games/*/index.ts', '/src/games/*/parts/*.ts', '/src/games/*/later.ts', '/src/games/*/laterGestures.ts', '/src/games/*/scenario.json'];",
  'src/core/input.ts': '', 'src/gl/wood.ts': '', 'src/gl3d/cards.ts': "import type { Mark } from './types';", 'src/gl3d/types.ts': '', 'src/gl/color.ts': '', 'src/core/spare.ts': '',
  'vite.config.ts': "import './src/pwa/plugin.ts'; import './src/shell/build/code.ts'; const include = ['src/**/*.test.ts'];", 'src/pwa/plugin.ts': "readFile(`${root}/src/pwa/sw.js`)", 'src/pwa/sw.js': '',
  'playwright.config.ts': '', 'playwright.visual.config.ts': '',
  'e2e/games.spec.ts': "import './driver';", 'e2e/driver.ts': '', 'e2e/voice.spec.ts': "import './ear';", 'e2e/ear.ts': '',
  'e2e/plan.ts': "import './selection.ts';", 'e2e/selection.ts': '', 'e2e/proof.ts': '', 'e2e/published.ts': '',
  'src/core/input.test.ts': "import '../gl3d/cards';",
  ...Object.fromEntries(ids.map((id) => [`src/games/${id}/index.ts`, "import './rules'; import '../../gl/color';"])),
  ...Object.fromEntries(ids.map((id) => [`src/games/${id}/rules.ts`, ''])),
  'src/games/serpent/index.ts': "import '../../gl/color'; import '../cascade/rules'; import '../../gl/wood';",
  'src/games/paires/parts/one.ts': "import '../../../gl3d/cards';",
  'src/games/paires/play.e2e.ts': "import '../../gl/wood';",
  'src/games/cascade/later.ts': "import '../../gl/late';", 'src/gl/late.ts': '',
};
const users: Users = usersOf(graphOf(Object.keys(project), (file) => project[file]), ids);
const others = ids.filter((id) => !REPRESENTATIVES.includes(id));
const change = (...files: string[]): Change[] => files.map((file) => ({ file }));
const read = (file: string) => readFileSync(join(import.meta.dirname, '..', file), 'utf8');

/** The others, which get the short check. */
const rest = (...whole: string[]) => ids.filter((id) => !whole.includes(id));

test('a change that stays inside its games plays them and the witness whole, and all the others by the short check', () => {
  const { games, short, reason } = select(ids, change('src/games/briques/rules.ts', 'src/games/briques/art/ball.css', 'src/games/briques/checks.json', 'README.md', 'docs/CORE_API.md', 'docs/releases/1.2.3.md', 'src/core/input.test.ts', 'src/shell/games.test.tsx', 'e2e/cost.unit.ts'), users);
  expect(games).toEqual(['briques', WITNESS]);
  expect(short).toEqual(rest('briques', WITNESS));
  expect(reason).toBe('changed: briques; and the witness; the others by the short check');
  expect(select(ids, change('src/games/briques/rules.ts', 'src/games/serpent/view.ts'), users).games).toEqual(['briques', 'serpent', WITNESS]);
  expect(select(ids, change('docs/CORE_API.md'), users)).toEqual({ games: [WITNESS], short: [], reports: [], reason: 'changed: no game; and the witness' });
});

test('a file that some games share plays them whole, and the others by the short check', () => {
  const play = (...files: string[]) => select(ids, change(...files), users);
  expect(play('src/gl/wood.ts')).toEqual({ games: ['paires', 'serpent', WITNESS], short: rest('paires', 'serpent', WITNESS), reports: [], reason: 'changed: src/gl/wood.ts for paires, serpent; and the witness; the others by the short check' }); // one by its script
  expect(play('src/gl3d/cards.ts').games).toEqual(['paires', WITNESS]); // through a part
  expect(play('src/gl/late.ts').games).toEqual(['cascade', WITNESS]); // through what comes later
  expect(play('src/games/cascade/rules.ts').games).toEqual(['cascade', 'serpent', WITNESS]); // a game that another one uses
  expect(play('src/gl/wood.ts', 'src/games/briques/rules.ts').games).toEqual(['briques', 'paires', 'serpent', WITNESS]);
});

test.each(['src/main.tsx', 'src/core/input.ts', 'src/shell/games.ts', 'src/shell/build/code.ts', 'src/pwa/plugin.ts', 'src/pwa/sw.js', 'e2e/driver.ts', 'e2e/games.spec.ts', 'index.html', 'src/gl/color.ts', 'public/icons/icon.svg'])(
  'a change of %s, behind every game, plays four of them whole and gives the others the short check', (file) => {
    expect(select(ids, change(file), users)).toEqual({ games: REPRESENTATIVES.toSorted(), short: others, reports: REPRESENTATIVES.toSorted(), reason: `changed: ${file} for every game; and the witness; the others by the short check` });
    const both = select(ids, change('src/games/briques/rules.ts', file), users);
    expect(both.games).toEqual([...REPRESENTATIVES, 'briques'].sort());
    expect(both.reports).toEqual(both.games);
    expect(both.short).toEqual(others.filter((id) => id !== 'briques'));
  });

test('a file that was removed plays the games that used it before', () => {
  const before = { ...project, 'src/core/old.ts': '', 'src/games/briques/index.ts': "import '../../core/old';", 'docs/old.md': '', 'src/games/cascade/rules.ts': "read('docs/old.md')" };
  const both = usersOf(together(graphOf(Object.keys(project), (file) => project[file]), graphOf(Object.keys(before), (file) => before[file as keyof typeof before])), ids);
  expect(select(ids, change('src/core/old.ts'), both)).toMatchObject({ games: ['briques', WITNESS], short: rest('briques', WITNESS) });
  expect(select(ids, change('docs/old.md'), both).games).toEqual(['cascade', 'serpent', WITNESS]);
  expect(select(ids, change('src/core/old.ts'), users).games).toEqual(ids); // without what was there before
});

test('on the real project: what the build reads to make the cards in each language is behind every game', () => {
  const real = readUsers(ids);
  for (const file of ['src/shell/build/catalogue.en.ts', 'src/shell/build/catalogue.ts', 'src/core/english.ts']) {
    const { games, short } = select(ids, change(file), real);
    expect([...games, ...short].sort(), file).toEqual(ids);
  }
});

test('the reports are for the games whose own files changed, and for those of the four that a shared file plays', () => {
  const reports = (...files: string[]) => select(ids, change(...files), users).reports;
  expect(reports('src/games/briques/rules.ts')).toEqual(['briques']); // not the witness
  expect(reports('src/games/sudoku/rules.ts')).toEqual([WITNESS]);
  expect(reports('src/games/cascade/rules.ts')).toEqual(['cascade']); // serpent only uses it
  expect(reports('src/gl/wood.ts', 'src/games/paires/rules.ts')).toEqual(['paires']);
  const shared = usersOf(graphOf(Object.keys(project), (file) => (file === 'src/games/asteroides/index.ts' ? "import '../../gl/wood';" : project[file])), ids);
  expect(select(ids, change('src/gl/wood.ts'), shared)).toMatchObject({ games: ['asteroides', 'paires', 'serpent', WITNESS], reports: ['asteroides'] });
});

test.each(['e2e/voice.spec.ts', 'e2e/ear.ts', 'src/shell/testPage.ts'])('a change of %s, which no game runs, plays the witness with the shared tests', (file) => {
  expect(select(ids, change(file), users).games).toEqual([WITNESS]);
  expect(select(ids, change(file), users).short).toEqual([]);
});

test.each([
  'src/new/file.ts', 'src/core/spare.ts', 'src/core/removed.ts', 'src/core/input.test.helper.ts', 'vite.test.ts', 'e2e/plan.ts', 'e2e/selection.ts', 'e2e/proof.ts', 'e2e/published.ts', 'e2e/unknown.ts',
  'scripts/release.mjs', 'package.json', 'package-lock.json', 'tsconfig.json', '.nvmrc', '.github/workflows/ci.yml', '.gitignore',
  'unknown', 'other/README.md', 'src/games/README.md', 'src/games/shared.ts', 'src/games/removed/index.ts',
])('a change of %s plays every game', (file) => {
  expect(select(ids, change('src/games/briques/view.ts', file), users)).toEqual({ games: ids, short: [], reports: ids, reason: `every game: ${file} changed` });
});

test('without a comparison or a change, every game is played', () => {
  expect(select(ids, null, users)).toMatchObject({ games: ids, short: [] });
  expect(select(ids, [], users)).toMatchObject({ games: ids, short: [] });
});

test('a change of the version alone plays the witness; with any other one beside it, every game', () => {
  const play = (file: string, after: string, before = read(file)) => {
    expect(after).not.toBe(before);
    return select(ids, [...change('docs/releases/99.0.0.md'), { file, before, after }], users).games;
  };
  // Of the project alone: a dependency may have the same number.
  const bump = (text: string) => text.replaceAll(/("name": "stp-games",\n\s+"version": ")[^"]+/g, '$199.0.0');
  const main = bump(read('package.json'));
  const lock = bump(read('package-lock.json'));
  expect(play('package.json', main)).toEqual([WITNESS]);
  expect(play('package-lock.json', lock)).toEqual([WITNESS]);
  expect(select(ids, [{ file: 'package.json', before: read('package.json'), after: main }, ...change('src/games/briques/rules.ts')], users).games).toEqual(['briques', WITNESS]);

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
  expect(select(ids, [{ file: 'package.json', after: main }], users).games).toEqual(ids);
  expect(select(ids, [{ file: 'tsconfig.json', before: read('package.json'), after: main }], users).games).toEqual(ids);
});

/** A catalogue where one game in five has a 3D view and one in three a script. */
const catalogue = (count: number): GameShape[] =>
  Array.from({ length: count }, (_, i) => ({ id: `game-${i}`, views: i % 5 === 0 ? 2 : 1, script: i % 3 === 0 }));

test.each([1, 2, 4, 59, 60, 61, 100, 200, 233, 800])('%d games: each one once, and no job past its limits', (count) => {
  const games = catalogue(count);
  const shards = split(games);
  expect(shards.flatMap((shard) => shard.games.split(',').filter(Boolean)).sort()).toEqual(games.map(({ id }) => id).sort());
  for (const [i, { shard, name, short }] of shards.entries()) {
    expect([shard, short]).toEqual([i + 1, '']);
    expect(name.length).toBeLessThanOrEqual(100); // GitHub cuts the longer ones
    // A job that only reports proves nothing.
    expect(playedBy(name), name).toEqual(shards[i].games ? { games: shards[i].games.split(','), short: false } : null);
  }
  // Every view has its report and its film, once.
  const looks = games.flatMap(({ id, views }) => (views > 1 ? [`${id}:2D`, `${id}:3D`] : [id])).sort();
  for (const list of ['ergonomics', 'films'] as const) expect(shards.flatMap((shard) => shard[list].split(',').filter(Boolean)).sort()).toEqual(looks);
  // Jobs that wait are only worth it once the others are full, and then they fill the places of the account.
  if (shards.length > PARALLEL) expect(shards.length % PARALLEL).toBe(0);
  if (shards.length < PARALLEL) for (const job of shards) if (job.count > 1) expect(job.seconds).toBeLessThanOrEqual(QUICK_SECONDS);
});

test('a game that is long by itself does not multiply the jobs of the others', () => {
  const others = catalogue(8);
  const long: GameShape = { id: 'long', views: 2, script: true, long: 115 };
  const alone = split(others).length;
  const shards = split([...others, long]);
  expect(shards.length).toBeLessThanOrEqual(alone + 7); // its check, each report of its two views, and one or two more for the others: it was already two with nine games
});

test('the check of a heavy game and its films are in different jobs', () => {
  const heavy: GameShape = { id: 'heavy', views: 2, script: true, long: 60 };
  const jobs = split([heavy, { id: 'witness', views: 1, script: false }], { reports: [heavy] });
  expect(jobs.find(({ games }) => games.split(',').includes('heavy'))).toMatchObject({ ergonomics: '', films: '' });
  for (const { count, seconds } of jobs) if (count > 1) expect(seconds).toBeLessThanOrEqual(QUICK_SECONDS); // one film alone can last longer
  // Without a file of its own that changed, a game has no report.
  expect(jobs.map(({ ergonomics, films }) => ergonomics + films).join()).not.toContain('witness');
  expect(split([heavy], { reports: [] })).toMatchObject([{ games: 'heavy', ergonomics: '', films: '' }]);
  expect(split([heavy], { steps: ['check'] })).toHaveLength(1);
});

test('the short checks have their own jobs, few of them, and never more jobs at once than the account runs', () => {
  const [some, rest] = [catalogue(4), catalogue(40).slice(4)];
  const shards = split(some, { short: rest });
  const quick = shards.filter(({ short }) => short);
  expect(quick.flatMap(({ short }) => short.split(',')).sort()).toEqual(rest.map(({ id }) => id).sort());
  for (const { games, ergonomics, films, name, short } of quick) {
    expect([games, ergonomics, films]).toEqual(['', '', '']);
    expect(playedBy(name)).toEqual({ games: short.split(','), short: true });
    expect(name.length).toBeLessThanOrEqual(100); // GitHub cuts the longer ones
  }
  for (const count of [4, 26, 60]) expect(split(catalogue(count), { short: catalogue(26) }).length, String(count)).toBeLessThanOrEqual(PARALLEL * Math.ceil(count / 20 + 1));
  expect(split(catalogue(26)).length).toBeLessThanOrEqual(PARALLEL);
});

test('a job knows its part from its variables; without any, every game', () => {
  const views = (id: string) => (id === 'paires' ? ['2D', '3D'] as const : [null]);
  const of = (env: Record<string, string>) => toPlay(env, ids, views);
  expect(of({})).toMatchObject({ games: ids, short: [] });
  expect(of({ E2E_GAMES: '', E2E_ONCE: '1' })).toEqual({ games: [], short: [], told: [], ergonomics: [], films: [] });
  expect(of({}).films).toHaveLength(ids.length + 1);
  expect(of({ E2E_GAMES: 'paires' })).toEqual({ games: ['paires'], short: [], told: [], ergonomics: [{ id: 'paires', view: '2D' }, { id: 'paires', view: '3D' }], films: [{ id: 'paires', view: '2D' }, { id: 'paires', view: '3D' }] });
  // A job of the workflow, where every variable is there, most of them empty.
  expect(of({ E2E_GAMES: '', E2E_SHORT: 'paires,serpent', E2E_ERGONOMICS: '', E2E_FILMS: '' })).toEqual({ games: [], short: ['paires', 'serpent'], told: [], ergonomics: [], films: [] });
  expect(of({ E2E_GAMES: 'serpent', E2E_SHORT: '', E2E_ERGONOMICS: '', E2E_FILMS: 'paires:3D,sudoku' })).toMatchObject({ games: ['serpent'], ergonomics: [], films: [{ id: 'paires', view: '3D' }, { id: 'sudoku', view: null }] });
  expect(() => of({ E2E_FILMS: 'serpent:3D' })).toThrow('Unknown view: serpent:3D');
});

test('the places of a story are in units of their own, one for each language, whole or short', () => {
  const story: GameShape = { id: 'story', views: 1, script: true, places: 9 };
  const parts = ['story:en', 'story:fr'];
  for (const jobs of [split([story], { reports: [] }), split(catalogue(3), { short: [story] })]) {
    expect(jobs.flatMap(({ games }) => games.split(',')).filter((name) => name.includes(':')).sort()).toEqual(parts);
    for (const { games, name } of jobs) if (games) expect(playedBy(name)).toEqual({ games: games.split(','), short: false });
    for (const { seconds } of jobs) expect(seconds * SLOW).toBeLessThan(MINUTES.check * 60);
  }
  // Its check and its places are never in one job: together they once went past the limit.
  expect(split([story], { reports: [] }).map(({ games }) => games).sort()).toEqual(['story', ...parts]);
  const of = (env: Record<string, string>) => toPlay(env, ids, () => [null], ['paires']);
  expect(of({}).told).toEqual([{ id: 'paires', language: 'fr' }, { id: 'paires', language: 'en' }]);
  expect(of({ E2E_GAMES: 'serpent,paires:en', E2E_SHORT: '' })).toMatchObject({ games: ['serpent'], short: [], told: [{ id: 'paires', language: 'en' }] });
  expect(of({ E2E_GAMES: 'paires' }).told).toEqual([]);
  expect(() => of({ E2E_GAMES: 'serpent:fr' })).toThrow('Unknown game: serpent:fr');
});

test('the split stops where GitHub does, with a clear message', () => {
  expect(split([])).toEqual([]);
  expect(() => split(catalogue(3000))).toThrow('GitHub accepts 256');
});

test('no game is left out when a file of the site or of a game changes', () => {
  for (const file of Object.keys(project).filter((name) => /^(src|index)/.test(name) && !/\.test\.|types|spare/.test(name))) {
    const { games, short } = select(ids, change(file), users);
    expect([...games, ...short].sort(), file).toEqual(ids);
  }
});

test('a pattern over the games is a list in the catalogue alone: from another file, it is a use of each game', () => {
  const other = { ...project, 'src/gl/wood.ts': "import.meta.glob('../games/*/rules.ts')" };
  const seen = usersOf(graphOf(Object.keys(other), (file) => other[file as keyof typeof other]), ids);
  expect(select(ids, change('src/games/briques/rules.ts'), seen).games).toEqual(['briques', 'paires', 'serpent', WITNESS]);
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
