import type { ResolvedConfig } from 'vite';
import { expect, it, vi } from 'vitest';
import { gamesAsked } from '../../e2e/asked';
import type { Language } from '../core/i18n';
import { readShare, readShares } from './pack';
import { shareOf } from '../core/shares';
import { toCard } from '../shell/build/card';
import { type Bundle, checkBudgets, coreSize, DRAWINGS, findCards, findCities, findCode, findCore, findKept, findLater, findLaters, findMusic, findPacks, findPainter, findParts, findRest, findScene, findSound, findStories, type GameWeight, LIMITS, OWN_LIMITS, packsMeta, PAINTED, shareText, transferSize } from './packs';
import { serviceWorker, writePacks, writeServiceWorker } from './plugin';
import { memory, readSite, template } from './testSite';

const chunk = (part: Partial<Bundle[string]> = {}) => ({ type: 'chunk' as const, ...part });
const code = (...ids: string[]) => ids.map((id) => `/home/me/stp-games/src/games/${id}/index.ts`);
const game = (id: string, part: Partial<Bundle[string]> = {}) => chunk({ facadeModuleId: code(id)[0], moduleIds: code(id), ...part });
const files = (css: string[] = [], assets: string[] = []) => ({ importedCss: new Set(css), importedAssets: new Set(assets) });

/** As the bundler makes it: the game b takes what it shares with the page from the main script, which leads to every game. */
const bundle: Bundle = {
  'index.html': { type: 'asset' },
  'assets/index-aaaaaaaa.js': chunk({
    isEntry: true, imports: ['assets/core-aaaaaaaa.js'], dynamicImports: ['assets/a-aaaaaaaa.js', 'assets/b-aaaaaaaa.js', 'assets/pictures-aaaaaaaa.js'],
    viteMetadata: files(['assets/index-aaaaaaaa.css']),
  }),
  'assets/core-aaaaaaaa.js': chunk(),
  'assets/pictures-aaaaaaaa.js': chunk(),
  'assets/a-aaaaaaaa.js': game('a', { imports: ['assets/core-aaaaaaaa.js', 'assets/shared-aaaaaaaa.js'] }),
  'assets/b-aaaaaaaa.js': game('b', {
    imports: ['assets/index-aaaaaaaa.js', 'assets/shared-aaaaaaaa.js'], dynamicImports: ['assets/later-aaaaaaaa.js'], viteMetadata: files(['assets/b-aaaaaaaa.css'], ['assets/model-aaaaaaaa.bin']),
  }),
  'assets/shared-aaaaaaaa.js': chunk({ imports: ['assets/deep-aaaaaaaa.js'] }),
  'assets/deep-aaaaaaaa.js': chunk({ imports: ['assets/shared-aaaaaaaa.js'] }), // a cycle
  'assets/later-aaaaaaaa.js': chunk({ viteMetadata: files([], ['assets/late-aaaaaaaa.png']) }),
  ...Object.fromEntries(['index-aaaaaaaa.css', 'b-aaaaaaaa.css', 'model-aaaaaaaa.bin', 'late-aaaaaaaa.png'].map((name) => [`assets/${name}`, { type: 'asset' as const }])),
};

it('gives each game all the files it reaches, those it needs first, except those of the page and what they reach', () => {
  expect([...findCore(bundle)].sort()).toEqual(['assets/core-aaaaaaaa.js', 'assets/index-aaaaaaaa.css', 'assets/index-aaaaaaaa.js']);
  const packs = findPacks(bundle, [{ id: 'a' }, { id: 'b' }]);
  expect(packs.get('a')).toEqual(['assets/deep-aaaaaaaa.js', 'assets/shared-aaaaaaaa.js', 'assets/a-aaaaaaaa.js']);
  expect(packs.get('b')).toEqual([
    'assets/deep-aaaaaaaa.js', 'assets/shared-aaaaaaaa.js', 'assets/late-aaaaaaaa.png', 'assets/later-aaaaaaaa.js',
    'assets/b-aaaaaaaa.css', 'assets/model-aaaaaaaa.bin', 'assets/b-aaaaaaaa.js',
  ]);
  expect(findLater(bundle, packs)).toEqual(['assets/pictures-aaaaaaaa.js']);
  // The ergonomics debugger is asked for by the address, never by the page itself: it counts nowhere.
  const page = bundle['assets/index-aaaaaaaa.js'];
  const debugged = { ...bundle, 'assets/index-aaaaaaaa.js': { ...page, dynamicImports: [...page.dynamicImports!, 'assets/ergo-aaaaaaaa.js'] }, 'assets/ergo-aaaaaaaa.js': chunk() };
  expect(findCore(debugged)).toEqual(findCore(bundle));
  expect(findLater(debugged, packs)).toEqual(['assets/pictures-aaaaaaaa.js']);
});

it('stops the build when a file holds two games, when a game needs the code of another, or when the page holds one', () => {
  const games = [{ id: 'a' }, { id: 'b' }];
  const change = (name: string, part: Partial<Bundle[string]>): Bundle => ({ ...bundle, [name]: { ...bundle[name], ...part } });
  expect(() => findPacks(change('assets/shared-aaaaaaaa.js', { moduleIds: code('b', 'a') }), games)).toThrow('several games: a, b');
  expect(() => findPacks(change('assets/shared-aaaaaaaa.js', { moduleIds: code('b') }), games)).toThrow('The game a loads the code of the game b');
  expect(() => findPacks(change('assets/core-aaaaaaaa.js', { moduleIds: code('b') }), games)).toThrow('The page loads the code of the game b');
});

it('stops the build for a game without its own file, loaded by the page, or with a name without hash', () => {
  expect(() => findPacks(bundle, [{ id: 'missing' }])).toThrow('missing');
  const eager = { ...bundle, 'assets/core-aaaaaaaa.js': chunk({ imports: ['assets/a-aaaaaaaa.js'] }) };
  expect(() => findPacks(eager, [{ id: 'a' }])).toThrow('the game a');
  expect(() => findPacks({ ...bundle, 'assets/plain.js': game('c') }, [{ id: 'c' }])).toThrow('No hash');
});

/** The game a has three parts: the first two share a file, and all of them need what the game has already. */
const withParts: Bundle = (() => {
  const file = (value: string, imports: string[] = []) => {
    const module = `/home/me/stp-games/src/games/a/parts/${value}.ts`;
    return chunk({ facadeModuleId: module, moduleIds: [module], imports: ['assets/a-aaaaaaaa.js', 'assets/shared-aaaaaaaa.js', ...imports] });
  };
  const page = bundle['assets/index-aaaaaaaa.js'];
  const names = ['one', 'two', 'three'].map((name) => `assets/${name}-aaaaaaaa.js`);
  return {
    ...bundle, 'assets/index-aaaaaaaa.js': { ...page, dynamicImports: [...page.dynamicImports!, ...names] }, 'assets/common-aaaaaaaa.js': chunk(),
    [names[0]]: file('one', ['assets/common-aaaaaaaa.js']), [names[1]]: file('two', ['assets/common-aaaaaaaa.js']), [names[2]]: file('three'),
  };
})();
const told = [{ id: 'a', parts: { option: 'tale', first: 'one' } }, { id: 'b' }];

it('gives each part what its game does not have, and puts the first one among the files of the game', () => {
  const parts = findParts(withParts, told);
  expect(Object.fromEntries(parts)).toEqual({
    'a/one': ['assets/common-aaaaaaaa.js', 'assets/one-aaaaaaaa.js'], 'a/three': ['assets/three-aaaaaaaa.js'], 'a/two': ['assets/common-aaaaaaaa.js', 'assets/two-aaaaaaaa.js'],
  });
  const packs = findPacks(withParts, told);
  expect([...packs.keys()].sort()).toEqual(['a', 'a/three', 'a/two', 'b']);
  expect(packs.get('a')).toEqual([...findPacks(bundle, [{ id: 'a' }]).get('a')!, ...parts.get('a/one')!]);
  expect(packs.get('b')).toEqual(findPacks(bundle, [{ id: 'b' }]).get('b'));
  expect(findLater(withParts, packs)).toEqual(['assets/pictures-aaaaaaaa.js']); // the page asks for no part by itself
});

it('stops the build for a part that its game carries, that no option names, or that does not exist', () => {
  const carried = { ...withParts, 'assets/a-aaaaaaaa.js': game('a', { imports: ['assets/two-aaaaaaaa.js'] }) };
  expect(() => findPacks(carried, told)).toThrow('The part two of a has no file of its own');
  expect(() => findPacks(withParts, [{ id: 'a' }])).toThrow('The game a has parts, but does not say which option names them');
  expect(() => findPacks(withParts, [{ id: 'a', parts: { option: 'tale', first: 'four' } }])).toThrow('The game a has no part four');
  // A choice that has a part, among others that have none: nothing comes with the game.
  const some = [{ id: 'a', parts: { option: 'tale', only: ['two'] } }, { id: 'b' }];
  expect(findPacks(withParts, some).get('a')).not.toContain('assets/two-aaaaaaaa.js');
  expect(findPacks(withParts, some).get('a/two')).toContain('assets/two-aaaaaaaa.js');
  expect(() => findPacks(withParts, [{ id: 'a', parts: { option: 'tale', only: ['four'] } }])).toThrow('The game a has no part four');
  const foreign = { ...withParts, 'assets/two-aaaaaaaa.js': { ...withParts['assets/two-aaaaaaaa.js'], imports: ['assets/b-aaaaaaaa.js'] } };
  expect(() => findPacks(foreign, told)).toThrow('The game a loads the code of the game b');
});

it('publishes a game that has looks and nothing else to load, as the catalogue tells of it, and stops when a look has no file', async () => {
  const card = (only: string[], more: object = {}) => toCard({ meta: { id: 'a', title: 'A', summary: '', learning: '', rules: [], players: 1, view: { width: 1, height: 1 }, skins: { option: 'decor', only }, ...more }, create: () => { throw new Error('Not played here'); } }).meta;
  const { site } = await publish('', withParts, [{ id: 'b', weight: 'large' }, card(['one', 'two', 'three'])]);
  const { packs } = readSite(site);
  const two = packs.find(({ id }) => id === 'a/two')!;
  expect(two.files.map(([path]) => path)).toContain('./assets/two-aaaaaaaa.js');
  expect(packs.find(({ id }) => id === 'a')!.files.map(([path]) => path)).not.toContain('./assets/two-aaaaaaaa.js');
  await expect(publish('', withParts, [{ id: 'b', weight: 'large' }, card(['four'])])).rejects.toThrow('The game a has no part four');
  // Beside parts too.
  await expect(publish('', withParts, [{ id: 'b', weight: 'large' }, card(['four'], { parts: { option: 'tale', first: 'one' } })])).rejects.toThrow('The game a has no part four');
});

it('counts each part within a limit of its own, and not in its game', () => {
  const packs = new Map([['a', ['a', 'common', 'one']], ['a/two', ['common', 'two']]]);
  const parts = new Map([['a/one', ['common', 'one']], ['a/two', ['common', 'two']]]);
  const check = (two: number) => checkBudgets(1, [told[0]], packs, new Map([['a', LIMITS.light], ['common', 1000], ['one', 2000], ['two', two]]), [], [], parts).replace(/ +/g, ' ').split('\n');
  expect(check(LIMITS.part - 1000)).toEqual(expect.arrayContaining(['a (light) 40.0 / 40 kB, 40.0 of its own', ' a/one 3.0 / 15 kB', ' a/two 15.0 / 15 kB', 'all the games, once 57.0 kB']));
  expect(() => check(LIMITS.part - 999)).toThrow('a/two: 15001 bytes, over the limit of 15000');
});

it('counts apart what a game shows later, which the page asks for by itself', () => {
  const page = bundle['assets/index-aaaaaaaa.js'];
  const path = '/home/me/stp-games/src/games/b/later.ts';
  const file = chunk({ facadeModuleId: path, moduleIds: [path], imports: ['assets/b-aaaaaaaa.js', 'assets/extra-aaaaaaaa.js'] });
  const withLater: Bundle = {
    ...bundle, 'assets/index-aaaaaaaa.js': { ...page, dynamicImports: [...page.dynamicImports!, 'assets/after-aaaaaaaa.js'] }, 'assets/after-aaaaaaaa.js': file, 'assets/extra-aaaaaaaa.js': chunk(),
  };
  const games = [{ id: 'a' }, { id: 'b' }];
  const packs = findPacks(withLater, games);
  expect(packs).toEqual(findPacks(bundle, games));
  const laters = findLaters(withLater, packs.keys());
  expect([...laters]).toEqual([['b, later', ['assets/extra-aaaaaaaa.js', 'assets/after-aaaaaaaa.js']]]);
  expect(findLater(withLater, packs)).toEqual(['assets/pictures-aaaaaaaa.js']);
  const check = (size: number) => checkBudgets(1, [{ id: 'b' }], new Map([['b', ['b']]]), new Map([['b', 1000], ['later', size]]), [], [], undefined, [], undefined, [], new Map([['b, later', ['later']]])).replace(/ +/g, ' ').split('\n');
  expect(check(LIMITS.part)).toEqual(expect.arrayContaining(['b (light) 1.0 / 40 kB, 1.0 of its own', ' b, later 15.0 / 15 kB', 'all the games, once 16.0 kB']));
  expect(() => check(LIMITS.part + 1)).toThrow('b, later: 15001 bytes');
  const withGestures = { ...withLater, 'assets/hands-aaaaaaaa.js': chunk({ facadeModuleId: path.replace('later', 'laterGestures'), moduleIds: [path.replace('later', 'laterGestures')], imports: ['assets/index-aaaaaaaa.js'] }) };
  expect(findLaters(withGestures, ['b']).get('b, gestures later')).toEqual(['assets/hands-aaaaaaaa.js']);
  const alone = { ...bundle, 'assets/hands-aaaaaaaa.js': withGestures['assets/hands-aaaaaaaa.js'] };
  expect(() => findLaters(alone, ['b'])).toThrow('laterGestures.ts without later.ts');
  const carried = { ...withLater, 'assets/b-aaaaaaaa.js': { ...bundle['assets/b-aaaaaaaa.js'], imports: ['assets/after-aaaaaaaa.js'] } };
  expect(() => findLaters(carried, ['b'])).toThrow('What b shows later is loaded from the start');
  const merged = { ...withLater, 'assets/after-aaaaaaaa.js': { ...file, facadeModuleId: null } };
  expect(() => findLaters(merged, ['b'])).toThrow('no file of its own');
  const foreign = { ...withLater, 'assets/after-aaaaaaaa.js': { ...file, imports: ['assets/a-aaaaaaaa.js'] } };
  expect(() => findLaters(foreign, ['b'])).toThrow('the code of the game a later');
});

it('counts a story in one language, and tells a page the files of its own', () => {
  const story = (language: string, rest = '') => chunk({ facadeModuleId: `/home/me/stp-games/src/games/a/scenario.json?language=${language}${rest}` });
  const told: Bundle = { ...bundle, 'assets/fr-aaaaaaaa.js': story('fr'), 'assets/en-aaaaaaaa.js': story('en'), 'assets/frrest-aaaaaaaa.js': story('fr', '&rest'), 'assets/enrest-aaaaaaaa.js': story('en', '&rest') };
  const stories = findStories(told);
  expect([...stories.values()].sort()).toEqual(['en', 'en', 'fr', 'fr']);
  expect(findLaters(told, ['a']).get('a, texts later')).toEqual(['assets/frrest-aaaaaaaa.js', 'assets/enrest-aaaaaaaa.js']);
  const files = ['a', 'fr', 'en'];
  const sizes = new Map([['a', 1000], ['fr', 3000], ['en', 2000]]);
  const languages = new Map([['fr', 'fr'], ['en', 'en']] as const);
  expect(checkBudgets(1, [{ id: 'a' }], new Map([['a', files]]), sizes, [], [], undefined, [], undefined, [], undefined, languages)).toContain('4.0 / 40 kB');
  const packs = [{ id: 'a', files: files.map((path) => [path, path, 1] as const), only: { fr: ['fr'], en: ['en'] } }];
  const content = shareText(packs);
  const namesIn = (language: 'fr' | 'en') => readShare(content, language).packs[0].files.map(([path]) => path);
  expect([namesIn('fr'), namesIn('en')]).toEqual([['a', 'fr'], ['a', 'en']]);
});

it('accepts a size at the limit and stops the build above it', () => {
  const packs = new Map([['a', ['assets/a.js']], ['b', ['assets/b.js', 'assets/b.bin']]]);
  const games = [{ id: 'a' }, { id: 'b', weight: 'large' as const }];
  const sizes = (a: number, b: number, bin: number) => new Map([['assets/a.js', a], ['assets/b.js', b], ['assets/b.bin', bin]]);
  const check = (core: number, a: number, b: number, bin: number) => () => checkBudgets(core, games, packs, sizes(a, b, bin));
  expect(check(LIMITS.core, LIMITS.light, LIMITS.file, LIMITS.file)()).toMatch(/^core .*\n[^]*\na \(light\).*\nb \(large\)/);
  expect(check(LIMITS.core + 1, 1, 1, 1)).toThrow('core');
  expect(check(1, LIMITS.light + 1, 1, 1)).toThrow('a (light)');
  expect(check(1, 1, 1, LIMITS.file + 1)).toThrow('assets/b.bin');
  // What two games share counts in the limit of each one, and once in the total.
  const both = new Map([['a', ['s', 'a']], ['b', ['s', 'b']]]);
  const table = checkBudgets(1, games, both, new Map([['s', 3000], ['a', 1000], ['b', 2000], ['p', 7000]]), ['p']).replace(/ +/g, ' ');
  for (const line of ['pictures 7.0 kB', 'shared by several games 3.0 kB', 'a (light) 4.0 / 40 kB, 1.0 of its own', 'b (large) 5.0 / 8000 kB, 2.0 of its own', 'all the games, once 6.0 kB']) {
    expect(table.split('\n')).toContain(line);
  }
  // The page of the settings has its own line: its files, which come as the pictures do, are not counted with them.
  const page = checkBudgets(1, games, both, new Map([['s', 1], ['a', 1], ['b', 1], ['p', 7000], ['q', 2000]]), ['p', 'q'], [], new Map(), [], new Map(), [], new Map(), new Map(), [], [], { parents: ['q'] }).replace(/ +/g, ' ');
  expect(page).toContain('\npage of the parents 2.0 / 5 kB\n');
  expect(page).toContain('\npictures 7.0 kB\n');
  expect(() => checkBudgets(1, games, both, new Map([['s', 1], ['a', 1]]))).toThrow('The size of b');
  expect(() => checkBudgets(1, games, both, new Map([['s', LIMITS.light], ['a', 1], ['b', 1]]))).toThrow('a (light)');
  expect(() => checkBudgets(1, [{ id: 'b', weight: 'large' }], new Map([['b', ['1', '2', '3', '4', '5']]]), new Map(['1', '2', '3', '4', '5'].map((name) => [name, LIMITS.file])))).toThrow('b (large)');
});

/** The game b is in 3D: it reaches the renderer, which takes a program from the page and brings a file of its own. */
const with3D: Bundle = {
  ...bundle,
  'assets/b-aaaaaaaa.js': { ...bundle['assets/b-aaaaaaaa.js'], imports: ['assets/index-aaaaaaaa.js', 'assets/solid-aaaaaaaa.js'] },
  'assets/solid-aaaaaaaa.js': chunk({ moduleIds: ['/home/me/stp-games/src/gl3d/shaders.ts', '/home/me/stp-games/src/gl3d/renderer.ts'], imports: ['assets/core-aaaaaaaa.js', 'assets/lights-aaaaaaaa.js'] }),
  'assets/lights-aaaaaaaa.js': chunk(),
};

it('finds the 3D part with what it needs beside the page, in the list of the games that import it only', () => {
  expect(findScene(bundle)).toEqual([]);
  const part = ['assets/lights-aaaaaaaa.js', 'assets/solid-aaaaaaaa.js'];
  expect(findScene(with3D)).toEqual(part);
  const packs = findPacks(with3D, [{ id: 'a' }, { id: 'b' }]);
  expect(packs.get('b')).toEqual(expect.arrayContaining(part));
  expect(packs.get('a')!.filter((path) => part.includes(path))).toEqual([]);
  const eager = { ...with3D, 'assets/core-aaaaaaaa.js': chunk({ imports: ['assets/solid-aaaaaaaa.js'] }) };
  expect(() => findScene(eager)).toThrow('The page loads the 3D renderer');
});

it('gives every game the rest of the shell first, and counts it once within a limit of its own', () => {
  const page = bundle['assets/index-aaaaaaaa.js'];
  const rest = ['assets/round-aaaaaaaa.js', 'assets/rest-aaaaaaaa.js'];
  const apart: Bundle = {
    ...bundle,
    'assets/index-aaaaaaaa.js': { ...page, dynamicImports: [...page.dynamicImports!, rest[1]] },
    [rest[1]]: chunk({ facadeModuleId: '/home/me/stp-games/src/shell/rest.ts', imports: ['assets/core-aaaaaaaa.js', rest[0]], dynamicImports: ['assets/tune-aaaaaaaa.js'] }),
    [rest[0]]: chunk(),
    // What a game and the rest share is not counted in the game.
    'assets/a-aaaaaaaa.js': game('a', { imports: ['assets/core-aaaaaaaa.js', 'assets/shared-aaaaaaaa.js', rest[0]] }),
  };
  expect(findRest(bundle)).toEqual([]);
  expect(findRest(apart)).toEqual(rest);
  const packs = findPacks(apart, [{ id: 'a' }, { id: 'b' }]);
  for (const id of ['a', 'b']) expect(packs.get(id)).toEqual([...rest, ...findPacks(bundle, [{ id }]).get(id)!]);
  expect(findLater(apart, packs)).toEqual(['assets/pictures-aaaaaaaa.js']);
  // What the page draws later can use a file of the rest: it counts there only.
  const drawn = { ...apart, 'assets/pictures-aaaaaaaa.js': { ...apart['assets/pictures-aaaaaaaa.js'], imports: [rest[0]] } };
  expect(findLater(drawn, findPacks(drawn, [{ id: 'a' }, { id: 'b' }]))).toEqual(['assets/pictures-aaaaaaaa.js']);
  const eager = { ...apart, [rest[0]]: chunk({ imports: ['assets/a-aaaaaaaa.js'] }) };
  expect(() => findPacks(eager, [{ id: 'a' }, { id: 'b' }])).toThrow('The page loads the code of the game a');

  const check = (size: number) => checkBudgets(1, [{ id: 'a' }], new Map([['a', ['rest', 'a']]]), new Map([['rest', size], ['a', LIMITS.light]]), [], [], new Map(), [], new Map(), [], new Map(), new Map(), [], ['rest']).replace(/ +/g, ' ').split('\n');
  expect(check(LIMITS.rest)).toEqual(expect.arrayContaining([`rest of the shell ${(LIMITS.rest / 1000).toFixed(1)} / ${LIMITS.rest / 1000} kB`, 'a (light) 40.0 / 40 kB, 40.0 of its own', 'all the games, once 40.0 kB']));
  expect(() => check(LIMITS.rest + 1)).toThrow('rest of the shell');
  // The page asks for it early, with the 3D part, and knows it from its list.
  const files = [['./rest.js', 'sha256-r', 2], ['./solid.js', 'sha256-s', 3], ['./a.js', 'sha256-a', 4]] as const;
  const { early, scene, rest: own } = readShare(shareText([{ id: 'a', files: [...files] }], ['./solid.js'], [], ['./rest.js']));
  expect([early, scene, own]).toEqual([files.slice(0, 2), [files[1]], [files[0]]]);
});

it('counts the builder of the cities once, within a limit of its own', () => {
  const city = { ...bundle, 'assets/cities-aaaaaaaa.js': chunk({ moduleIds: ['/home/me/stp-games/src/cities/city.ts'] }) };
  expect(findCities(bundle)).toEqual([]);
  expect(findCities(city)).toEqual(['assets/cities-aaaaaaaa.js']);
  const check = (size: number) => checkBudgets(1, [{ id: 'a' }], new Map([['a', ['city', 'a']]]), new Map([['city', size], ['a', LIMITS.light]]), [], [], new Map(), [], new Map(), ['city']).replace(/ +/g, ' ').split('\n');
  expect(check(LIMITS.cities)).toEqual(expect.arrayContaining(['cities 12.0 / 12 kB', 'a (light) 40.0 / 40 kB, 40.0 of its own', 'all the games, once 52.0 kB']));
  expect(() => check(LIMITS.cities + 1)).toThrow('cities: 12001 bytes');
});

it('counts the 3D part once, within a limit of its own, and not in the games', () => {
  const packs = new Map([['a', ['solid', 'a']], ['b', ['solid', 'b']]]);
  const check = (solid: number) => checkBudgets(1, [{ id: 'a' }, { id: 'b' }], packs, new Map([['solid', solid], ['a', LIMITS.light], ['b', 2000]]), [], ['solid']).replace(/ +/g, ' ').split('\n');
  expect(check(LIMITS.scene)).toEqual(expect.arrayContaining([
    '3D part 21.0 / 21 kB', 'shared by several games 0.0 kB', 'a (light) 40.0 / 40 kB, 40.0 of its own', 'all the games, once 63.0 kB',
  ]));
  expect(() => check(LIMITS.scene + 1)).toThrow('3D part: 21001 bytes, over the limit of 21000');
});

it('gives a higher limit only to the small game that declares it', () => {
  const check = (id: string, size: number) => () => checkBudgets(1, [{ id }], new Map([[id, ['f']]]), new Map([['f', size]]));
  expect(OWN_LIMITS).toEqual({ 'petit-saut': 80_000, 'le-code-des-coquillages': 41_000, 'les-bassins': 41_000, degringolade: 49_000 });
  expect(check('petit-saut', 80_000)()).toContain('/ 80 kB');
  expect(check('petit-saut', 80_001)).toThrow('petit-saut (light): 80001 bytes, over the limit of 80000');
  for (const id of ['serpent', 'constructor']) {
    expect(check(id, 40_000)()).toContain('/ 40 kB');
    expect(check(id, 40_001)).toThrow(`${id} (light): 40001 bytes, over the limit of 40000`);
  }
});

it('tells which games were asked for by the files of their own, not by those that games share', () => {
  const page = 'https://games.example/stp/';
  const file = (name: string) => [`./assets/${name}.js`, '', 1] as const;
  const packs = [{ id: 'a', files: [file('colours'), file('a')] }, { id: 'b', files: [file('colours'), file('b')] }];
  const asked = (...names: string[]) => gamesAsked(packs, names.map((name) => `${page}assets/${name}.js`), `${page}#/jeu/a`);
  expect(asked('index')).toEqual([]);
  expect(asked('index', 'colours', 'a')).toEqual(['a']); // the colours are in both lists
  expect(asked('colours', 'a', 'b')).toEqual(['a', 'b']);
});

it('counts index.html with what the page loads, and refuses a size that is not known', () => {
  const sizes = new Map([['assets/index-aaaaaaaa.js', 100], ['assets/core-aaaaaaaa.js', 20], ['assets/index-aaaaaaaa.css', 3], ['assets/a-aaaaaaaa.js', 5000]]);
  expect(() => coreSize(bundle, sizes)).toThrow('The size of index.html');
  expect(coreSize(bundle, sizes.set('index.html', 4000))).toBe(4123);
});

it('counts the painted pictures light by light, each one within the limit of its kind', () => {
  const files = { 'box-a': 4000, 'box-b-light': 5000, 'hero-a-light': 20_000, 'hero-a-dark': 21_000, 'shelf-dark': 2000 };
  const sizes = (more: Record<string, number> = {}) => new Map(Object.entries({ ...files, ...more }).map(([name, size]) => [`assets/${name}-aB_-1234.webp`, size]).concat([['assets/pictures-aaaaaaaa.js', 100]]) as [string, number][]);
  const check = (more?: Record<string, number>) => checkBudgets(1, [], new Map(), sizes(more), [...sizes(more).keys()]).replace(/ +/g, ' ');
  expect(check()).toContain('\npictures 52.1 kB\n painted, by day 29.0 / 280 kB\n painted, in the evening 27.0 / 280 kB\n');
  expect(() => check({ 'box-a': PAINTED.box + 1 })).toThrow(`box-a-aB_-1234.webp: ${PAINTED.box + 1} bytes, over the limit of ${PAINTED.box}`);
  expect(() => check({ 'nap-a': 1 })).toThrow('over the limit of 0'); // a new kind needs a limit of its own
  expect(() => check({ 'all-a': 1 })).toThrow('over the limit of 0');
  const many = Object.fromEntries(Array.from({ length: 11 }, (_, index) => [`hero-${index}-dark`, 24_000]));
  expect(() => check(many)).toThrow(/^Too large to download:\npainted, in the evening: 291000 bytes, over the limit of 280000$/);
});

it('charges every light and crop of a game place to its game and checks each print', () => {
  const files = ['descent-light', 'descent-dark', 'turn-light', 'turn-dark'].map(name => 'assets/place-' + name + '-aB_-1234.webp');
  const box = 'assets/box-a-aB_-1234.webp';
  const sizes = new Map<string, number>(files.map(path => [path, PAINTED.place])).set(box, 4000);
  const check = () => checkBudgets(1, [{ id: 'a', weight: 'large' }], new Map([['a', files]]), sizes, [box]).replace(/ +/g, ' ');
  expect(check()).toContain('painted, by day 4.0 / 280 kB\n painted, in the evening 4.0 / 280 kB');
  expect(check()).toContain('a (large) 72.0 / 8000 kB');
  sizes.set(files[3], PAINTED.place + 1);
  expect(check).toThrow('place-turn-dark-aB_-1234.webp: 18001 bytes, over the limit of 18000');
});

it('counts the boxes that the games draw apart from the painted pictures, file by file', () => {
  const check = (shelf = 9000, painter = 5000) => {
    const sizes = new Map([['assets/_virtual_shelf-cartes-2-fr-aB_-1234.js', shelf], ['assets/_virtual_shelf-calcul-aB_-1234.js', 700], ['assets/solidPainter-aB_-1234.js', painter], ['assets/box-a-aB_-1234.webp', 4000]]);
    return checkBudgets(1, [], new Map(), sizes, [...sizes.keys()], [], new Map(), [], new Map(), [], new Map(), new Map(), ['assets/solidPainter-aB_-1234.js']).replace(/ +/g, ' ');
  };
  expect(check()).toContain('\n painted, by day 4.0 / 280 kB\n');
  expect(check()).toContain('\nboxes drawn by the games 9.7 kB\n their painter 5.0 / 6 kB\n shelf-cartes-2-fr 9.0 / 15 kB\n shelf-calcul 0.7 / 15 kB\n');
  expect(() => check(DRAWINGS.shelf + 1)).toThrow('shelf-cartes-2-fr: 15001 bytes, over the limit of 15000');
  expect(() => check(0, DRAWINGS.painter + 1)).toThrow('their painter: 6001 bytes, over the limit of 6000');
});

/** Runs the end of a build, with the large game b and the small game a. */
const publish = async (body = '', output = bundle, games: GameWeight[] = [{ id: 'b', weight: 'large' }, { id: 'a' }]) => {
  const site: Record<string, string> = { 'icons/icon.svg': '<svg/>', 'index.html': `<head>\n  </head>${body}` };
  for (const name of Object.keys(output)) site[name] ??= name;
  const fs = memory(site);
  const read = fs.readFile;
  fs.readFile = async (path) => (path.endsWith('src/pwa/sw.js') ? new TextEncoder().encode(template) : read(path));
  const info = vi.fn();
  const plugin = serviceWorker(async () => games.map((meta) => ({ meta })));
  (plugin.configResolved as (config: ResolvedConfig) => void)({ root: '/root', env: {}, logger: { info } } as unknown as ResolvedConfig);
  const { handler } = plugin.writeBundle as unknown as { handler(this: object, options: object, files: Bundle): Promise<void> };
  await handler.call({ fs }, { dir: 'dist' }, output);
  return { site, table: info.mock.calls[0][0] as string };
};

it('keeps with the site all that the painter of the boxes imports, in its limit, even a file that a large game shares', async () => {
  const page = bundle['assets/index-aaaaaaaa.js'];
  const shapes = 'assets/anything-aaaaaaaa.js';
  const shared: Bundle = {
    ...bundle,
    'assets/index-aaaaaaaa.js': { ...page, dynamicImports: [...page.dynamicImports!, 'assets/drawer-aaaaaaaa.js'] },
    'assets/drawer-aaaaaaaa.js': chunk({ moduleIds: ['/home/me/stp-games/src/shell/catalogue/solidPainter.ts'], imports: ['assets/core-aaaaaaaa.js', shapes] }),
    'assets/b-aaaaaaaa.js': { ...bundle['assets/b-aaaaaaaa.js'], imports: [...bundle['assets/b-aaaaaaaa.js'].imports!, shapes] },
    [shapes]: chunk(),
  };
  expect(findPainter(bundle)).toEqual([]);
  expect(findPainter(shared)).toEqual([shapes, 'assets/drawer-aaaaaaaa.js']);
  const { site, table } = await publish('', shared);
  const [, files, large] = /const FILES = (\[.*?\n\]);.*?const GAMES = (\{.*?\n\});/s.exec(site['sw.js'])!;
  for (const path of [shapes, 'assets/drawer-aaaaaaaa.js']) expect(files).toContain(path);
  expect(large).not.toContain(shapes);
  const size = [shapes, 'assets/drawer-aaaaaaaa.js'].reduce((sum, path) => sum + transferSize(path, new TextEncoder().encode(path)), 0);
  expect(table.replace(/ +/g, ' ')).toContain(`\n their painter ${(size / 1000).toFixed(1)} / 6 kB\n`);
  // The game still has it in its list, and the page says that it can be asked for without the game.
  const { packs, own } = readSite(site);
  expect(packs.find(({ id }) => id === 'b')!.files.map(([path]) => path)).toContain(`./${shapes}`);
  expect(own.map(([path]) => path)).toEqual([`./${shapes}`]);
});

it('counts text once compressed, and the rest as it is', () => {
  const data = new Uint8Array(1000);
  expect(transferSize('assets/a.js', data)).toBeLessThan(100);
  expect(transferSize('assets/a.bin', data)).toBe(1000);
});

it('writes the lists so that they can be read again, and names them in the page', () => {
  const shared = ["./assets/it's&<b>-aaaaaaaa.js", 'sha256-+/=', 12] as const;
  const packs = [{ id: 'a', large: true as const, files: [shared, ['./assets/a-aaaaaaaa.js', 'sha256-a', 1] as const] }, { id: 'b', files: [shared] }];
  const text = shareText(packs);
  expect(text.split('sha256-+/=')).toHaveLength(2); // described once for both games
  expect(readShare(text)).toEqual({ packs, early: [], scene: [], rest: [], own: [] });
  // The 3D part is named by the places of its files in the same list, and left out of the list of games that do not have it.
  const [first, second] = [['./b.js', 'sha256-b', 2], ['./c.js', 'sha256-c', 3]] as const;
  const named = shareText([{ id: 'a', files: [first, second] }], ['./c.js', './d.js']);
  expect(readShare(named).scene).toEqual([second]);
  expect(named.split('sha256-c')).toHaveLength(2);

  const content = /^<meta name="packs" content="([^"]*)">$/.exec(packsMeta(['./assets/packs-aB_-1234.json', './assets/packs-aaaaaaaa.json']))![1];
  expect(readShares(content)).toEqual([['./assets/packs-aB_-1234.json', 'sha256-aB/+1234', 0], ['./assets/packs-aaaaaaaa.json', 'sha256-aaaaaaaa', 0]]);
  expect(readShares(undefined)).toBeNull();
});

it('leaves a later language out of other downloads, the base install and kept-game updates', async () => {
  const extra = 'zh' as Language; // Model a language added to the registry later.
  const languages = new Map<string, Language>([
    ['fr.js', 'fr'], ['en.js', 'en'], ['large-zh.js', extra], ['part-zh.js', extra], ['small-zh.js', extra], ['later-zh.js', extra],
  ]);
  const site: Record<string, string> = { 'index.html': '<head></head>', ...Object.fromEntries([...languages].map(([path]) => [path, path])) };
  const fs = memory(site);
  const lists = new Map([
    ['big', ['fr.js', 'en.js', 'large-zh.js']],
    ['big/part', ['fr.js', 'en.js', 'part-zh.js']],
    ['small', ['small-zh.js']],
  ]);
  const { packs } = await writePacks(fs, 'dist', [{ id: 'big', weight: 'large' }, { id: 'small' }], lists, [], languages);
  for (const language of ['fr', 'en'] as const) {
    expect(readSite(site, language).packs.map(({ files }) => files.map(([path]) => path)))
      .toEqual([['./fr.js', './en.js'], ['./fr.js', './en.js'], []]);
  }
  expect(readSite(site, extra).packs.map(({ files }) => files.map(([path]) => path)))
    .toEqual([['./fr.js', './en.js', './large-zh.js'], ['./fr.js', './en.js', './part-zh.js'], ['./small-zh.js']]);
  await writeServiceWorker(fs, template, 'dist', packs, ['later-zh.js'], [], languages);
  expect(site['sw.js']).not.toContain('-zh.js');
});

it('gives each game the share that says where its code is, and counts apart what grows with the number of games', () => {
  const page = bundle['assets/index-aaaaaaaa.js'];
  const share = (at: number) => `assets/_virtual_game-code-${at}-aaaaaaaa.js`;
  const cards = { fr: 'assets/_virtual_cards-fr-aaaaaaaa.js', en: 'assets/_virtual_cards-en-aaaaaaaa.js' };
  const parted: Bundle = {
    ...bundle,
    'assets/index-aaaaaaaa.js': { ...page, dynamicImports: ['assets/pictures-aaaaaaaa.js', share(0), share(1), cards.fr, cards.en] },
    [share(0)]: chunk({ facadeModuleId: '\0virtual:game-code-0', dynamicImports: ['assets/a-aaaaaaaa.js'] }),
    [share(1)]: chunk({ facadeModuleId: '\0virtual:game-code-1', dynamicImports: ['assets/b-aaaaaaaa.js'] }),
    [cards.fr]: chunk({ facadeModuleId: '\0virtual:cards-fr' }), [cards.en]: chunk({ facadeModuleId: '\0virtual:cards-en' }),
  };
  expect([findCode(bundle), [...findCards(bundle)]]).toEqual([[], []]);
  expect(findCode(parted)).toEqual([share(0), share(1)]);
  expect(Object.fromEntries(findCards(parted))).toEqual(cards);
  const games = [{ id: 'a' }, { id: 'b' }];
  const packs = findPacks(parted, games);
  for (const { id } of games) expect(packs.get(id)).toEqual([share(shareOf(id, 2)), ...findPacks(bundle, games).get(id)!]);
  expect(findCore(parted)).toEqual(findCore(bundle));
  expect(findLater(parted, packs)).toEqual(['assets/pictures-aaaaaaaa.js']);

  const check = (cards: number, lists: number, code: number) => () => checkBudgets(1, [{ id: 'a' }], new Map([['a', ['code', 'a']]]), new Map([['fr', cards], ['en', 1], ['l1', lists], ['l2', 1000], ['code', code], ['a', LIMITS.light]]), [], [], new Map(), [], new Map(), [], new Map(), new Map(), [], [], { cards: ['fr', 'en'], shares: ['l1', 'l2'], code: ['code'] }).replace(/ +/g, ' ').split('\n');
  expect(check(LIMITS.cards, LIMITS.lists - 1000, LIMITS.code)()).toEqual(expect.arrayContaining(['a (light) 40.0 / 40 kB, 40.0 of its own']));
  expect(check(LIMITS.cards + 1, 1, 1)).toThrow('cards of all the games');
  expect(check(1, LIMITS.lists, 1)).toThrow('lists of files, 2 in all');
  expect(check(1, 1, LIMITS.code + 1)).toThrow('share 1');
});

it('publishes the page, the worker and the table of the sizes at the end of a build, the same for the same files', async () => {
  const { site, table } = await publish();
  expect(table).toMatch(/\ncore .*\n[^]*\nb \(large\).*\na \(light\)/);
  const [a, b] = readSite(site).packs;
  expect([a.id, a.large, b.id, b.large]).toEqual(['a', undefined, 'b', true]);
  const [, files, large] = /const FILES = (\[.*?\n\]);.*?const GAMES = (\{.*?\n\});/s.exec(site['sw.js'])!;
  // What the two games share comes with the small one.
  expect(JSON.parse(files).map(([path]: [string]) => path)).toEqual(expect.arrayContaining(['./', './assets/shared-aaaaaaaa.js', './assets/pictures-aaaaaaaa.js', './icons/icon.svg']));
  expect(JSON.parse(files).map(([path]: [string]) => path)).not.toContain('./assets/model-aaaaaaaa.bin');
  expect(JSON.parse(large).b.map(([path]: [string]) => path)).toEqual([
    './assets/late-aaaaaaaa.png', './assets/later-aaaaaaaa.js', './assets/b-aaaaaaaa.css', './assets/model-aaaaaaaa.bin', './assets/b-aaaaaaaa.js',
  ]);
  expect((await publish()).site).toEqual(site);

  // The page counts as it is published, whether or not the bundler lists it.
  const { 'index.html': _, ...withoutPage } = bundle;
  const heavy = Array.from({ length: LIMITS.core / 5 }, (_, index) => Math.sin(index + 1).toString(36)).join('');
  for (const output of [bundle, withoutPage]) await expect(publish(heavy, output)).rejects.toThrow('core');
});

it('keeps the audio engine apart: neither in the page nor among its pictures, with its own limit', () => {
  expect(findSound(bundle)).toEqual([]);
  const page = bundle['assets/index-aaaaaaaa.js'];
  const heard: Bundle = {
    ...bundle,
    'assets/index-aaaaaaaa.js': { ...page, dynamicImports: [...page.dynamicImports!, 'assets/door-aaaaaaaa.js'] },
    'assets/door-aaaaaaaa.js': chunk({ moduleIds: ['C:\\stp-games\\src\\audio\\door.ts'], imports: ['assets/core-aaaaaaaa.js', 'assets/notes-aaaaaaaa.js'], dynamicImports: ['assets/tune-aaaaaaaa.js'] }),
    'assets/notes-aaaaaaaa.js': chunk(),
    'assets/tune-aaaaaaaa.js': chunk({ facadeModuleId: '/stp-games/src/audio/worlds/tune.ts', imports: ['assets/notes-aaaaaaaa.js'] }),
  };
  expect(findSound(heard)).toEqual(['assets/notes-aaaaaaaa.js', 'assets/door-aaaaaaaa.js']);
  expect([...findMusic(heard)]).toEqual([['tune', ['assets/tune-aaaaaaaa.js']]]);
  expect(findMusic(bundle).size).toBe(0);
  for (const name of ['engine', 'tune']) expect(findLater(heard, new Map())).not.toContain(`assets/${name}-aaaaaaaa.js`);
  // A music that the engine already holds would be loaded by every game.
  expect(() => findMusic({ ...heard, 'assets/tune-aaaaaaaa.js': chunk() })).toThrow('is not a music with a file of its own');
  expect(() => findSound({ ...heard, 'assets/index-aaaaaaaa.js': { ...page, imports: ['assets/door-aaaaaaaa.js'] } })).toThrow('The page loads the audio engine');
  const check = (size: number) => checkBudgets(1, [], new Map(), new Map([['engine', size]]), [], [], new Map(), ['engine']).replace(/ +/g, ' ');
  expect(check(9000)).toContain('sound 9.0 / 14 kB');
  expect(() => check(LIMITS.sound + 1)).toThrow('sound');
  const played = (size: number) => checkBudgets(1, [], new Map(), new Map([['tune', size]]), [], [], new Map(), [], new Map([['tune', ['tune']]])).replace(/ +/g, ' ');
  expect(played(2000)).toContain('music, tune 2.0 / 2.5 kB');
  expect(() => played(LIMITS.music + 1)).toThrow('music, tune');
});

it('keeps from the start the parts of a small game that are made of what it shows later, with the file that leads to them', async () => {
  const at = (path: string) => `/home/me/stp-games/src/games/${path}.ts`;
  const lead = (value: string, imports: string[]) => chunk({ facadeModuleId: at(`c/parts/${value}`), moduleIds: [at(`c/parts/${value}`)], imports });
  const made: Bundle = {
    'index.html': { type: 'asset' },
    'assets/index-aaaaaaaa.js': chunk({ isEntry: true, dynamicImports: ['assets/c-aaaaaaaa.js', 'assets/lead-aaaaaaaa.js', 'assets/alone-aaaaaaaa.js', 'assets/later-aaaaaaaa.js'] }),
    'assets/c-aaaaaaaa.js': game('c'),
    'assets/later-aaaaaaaa.js': chunk({ facadeModuleId: at('c/later'), moduleIds: [at('c/later')], imports: ['assets/port-aaaaaaaa.js'] }),
    'assets/port-aaaaaaaa.js': chunk({ moduleIds: [at('c/worlds/port')] }),
    'assets/lead-aaaaaaaa.js': lead('port', ['assets/port-aaaaaaaa.js']),
    'assets/alone-aaaaaaaa.js': lead('seul', []),
  };
  const parts = { option: 'monde', only: ['port', 'seul'] };
  expect(findKept(made, [{ id: 'c', parts }]).sort()).toEqual(['assets/later-aaaaaaaa.js', 'assets/lead-aaaaaaaa.js', 'assets/port-aaaaaaaa.js']);
  expect(findKept(made, [{ id: 'c', parts, weight: 'large' }])).toEqual([]);

  // The worker that is published has them in the list of the version, and leaves only the other part for later.
  const { site } = await publish('', made, [{ id: 'c', parts }]);
  const [, files, large] = /const FILES = (\[.*?\n\]);.*?const GAMES = (\{.*?\n\});/s.exec(site['sw.js'])!;
  expect(JSON.parse(files).map(([path]: [string]) => path)).toEqual(expect.arrayContaining(['./assets/later-aaaaaaaa.js', './assets/lead-aaaaaaaa.js', './assets/port-aaaaaaaa.js']));
  expect(files).not.toContain('alone-');
  const left = JSON.parse(large) as Record<string, [string][]>;
  expect([left['c/port'], left['c/seul'].map(([path]) => path)]).toEqual([[], ['./assets/alone-aaaaaaaa.js']]);

  // What one game shows later keeps no part of another one.
  const other = { facadeModuleId: at('d/parts/loin'), moduleIds: [at('d/parts/loin')], imports: ['assets/port-aaaaaaaa.js'] };
  const both: Bundle = { ...made, 'assets/d-aaaaaaaa.js': game('d'), 'assets/loin-aaaaaaaa.js': chunk(other) };
  expect(findKept(both, [{ id: 'c', parts }, { id: 'd', parts: { option: 'lieu', only: ['loin'] } }])).not.toContain('assets/loin-aaaaaaaa.js');
});
