import type { ResolvedConfig } from 'vite';
import { expect, it, vi } from 'vitest';
import { readPacks } from './pack';
import { type Bundle, checkBudgets, findCore, findPacks, LIMITS, packsMeta, transferSize } from './packs';
import { serviceWorker } from './plugin';
import { memory, template } from './testSite';

const chunk = (part: Partial<Bundle[string]> = {}) => ({ type: 'chunk' as const, ...part });
const game = (id: string, part: Partial<Bundle[string]> = {}) => chunk({ facadeModuleId: `/home/me/stp-games/src/games/${id}/index.ts`, ...part });
const files = (css: string[] = [], assets: string[] = []) => ({ importedCss: new Set(css), importedAssets: new Set(assets) });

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
    imports: ['assets/shared-aaaaaaaa.js'], dynamicImports: ['assets/later-aaaaaaaa.js'], viteMetadata: files(['assets/b-aaaaaaaa.css'], ['assets/model-aaaaaaaa.bin']),
  }),
  'assets/shared-aaaaaaaa.js': chunk({ imports: ['assets/deep-aaaaaaaa.js'] }),
  'assets/deep-aaaaaaaa.js': chunk({ imports: ['assets/shared-aaaaaaaa.js'] }), // a cycle
  'assets/later-aaaaaaaa.js': chunk({ viteMetadata: files([], ['assets/late-aaaaaaaa.png']) }),
};

it('gives each game all the files it reaches, except those of the page', () => {
  expect([...findCore(bundle)].sort()).toEqual(['assets/core-aaaaaaaa.js', 'assets/index-aaaaaaaa.css', 'assets/index-aaaaaaaa.js']);
  const packs = findPacks(bundle, [{ id: 'a' }, { id: 'b' }]);
  expect(packs.get('a')).toEqual(['assets/a-aaaaaaaa.js', 'assets/deep-aaaaaaaa.js', 'assets/shared-aaaaaaaa.js']);
  expect(packs.get('b')).toEqual([
    'assets/b-aaaaaaaa.css', 'assets/b-aaaaaaaa.js', 'assets/deep-aaaaaaaa.js', 'assets/late-aaaaaaaa.png', 'assets/later-aaaaaaaa.js',
    'assets/model-aaaaaaaa.bin', 'assets/shared-aaaaaaaa.js',
  ]);
});

it('stops the build for a game without its own file, loaded by the page, or with a name without hash', () => {
  expect(() => findPacks(bundle, [{ id: 'missing' }])).toThrow('missing');
  const eager = { ...bundle, 'assets/core-aaaaaaaa.js': chunk({ imports: ['assets/a-aaaaaaaa.js'] }) };
  expect(() => findPacks(eager, [{ id: 'a' }])).toThrow('The game a');
  expect(() => findPacks({ ...bundle, 'assets/plain.js': game('c') }, [{ id: 'c' }])).toThrow('No hash');
});

it('accepts a size at the limit and stops the build above it', () => {
  const packs = new Map([['a', ['assets/a.js']], ['b', ['assets/b.js', 'assets/b.bin']]]);
  const games = [{ id: 'a' }, { id: 'b', weight: 'large' as const }];
  const sizes = (a: number, b: number, bin: number) => new Map([['assets/a.js', a], ['assets/b.js', b], ['assets/b.bin', bin]]);
  const check = (core: number, a: number, b: number, bin: number) => () => checkBudgets(core, games, packs, sizes(a, b, bin));
  expect(check(LIMITS.core, LIMITS.light, LIMITS.file, LIMITS.file)()).toMatch(/core .*\n.*a \(light\).*\n.*b \(large\)/);
  expect(check(LIMITS.core + 1, 1, 1, 1)).toThrow('core');
  expect(check(1, LIMITS.light + 1, 1, 1)).toThrow('a (light)');
  expect(check(1, 1, 1, LIMITS.file + 1)).toThrow('assets/b.bin');
  expect(() => checkBudgets(1, [{ id: 'b', weight: 'large' }], new Map([['b', ['1', '2', '3', '4', '5']]]), new Map(['1', '2', '3', '4', '5'].map((name) => [name, LIMITS.file])))).toThrow('b (large)');
});

it('counts text once compressed, and the rest as it is', () => {
  const data = new Uint8Array(1000);
  expect(transferSize('assets/a.js', data)).toBeLessThan(100);
  expect(transferSize('assets/a.bin', data)).toBe(1000);
});

it('writes the list in the page so that it can be read again', () => {
  const packs = [{ id: 'a', large: true as const, files: [["./assets/it's&<b>-aaaaaaaa.js", 'sha256-+/=', 12] as const] }];
  const content = /^<meta name="packs" content='([^']*)'>$/.exec(packsMeta(packs))![1];
  expect(content).not.toContain('<');
  expect(readPacks(content.replaceAll('&lt;', '<').replaceAll('&#39;', "'").replaceAll('&amp;', '&'))).toEqual(packs);
  expect(readPacks(undefined)).toBeNull();
});

it('publishes the page, the worker and the table of the sizes at the end of a build, the same for the same files', async () => {
  const publish = async () => {
    const site: Record<string, string> = { 'icons/icon.svg': '<svg/>', 'index.html': '<head>\n  </head>' };
    for (const name of Object.keys(bundle)) site[name] ??= name;
    const fs = memory(site);
    const read = fs.readFile;
    fs.readFile = async (path) => (path.endsWith('src/pwa/sw.js') ? new TextEncoder().encode(template) : read(path));
    const info = vi.fn();
    const plugin = serviceWorker(async () => [{ meta: { id: 'b', weight: 'large' } }, { meta: { id: 'a' } }]);
    (plugin.configResolved as (config: ResolvedConfig) => void)({ root: '/root', env: {}, logger: { info } } as unknown as ResolvedConfig);
    const { handler } = plugin.writeBundle as unknown as { handler(this: object, options: object, files: Bundle): Promise<void> };
    await handler.call({ fs }, { dir: 'dist' }, bundle);
    return { site, table: info.mock.calls[0][0] as string };
  };
  const { site, table } = await publish();
  expect(table).toMatch(/core .*\n.*b \(large\).*\n.*a \(light\)/);
  const [a, b] = readPacks(/content='([^']*)'/.exec(site['index.html'])![1])!;
  expect([a.id, a.large, b.id, b.large]).toEqual(['a', undefined, 'b', true]);
  const [, files, large] = /const FILES = (\[.*?\n\]);.*?const GAMES = (\{.*?\n\});/s.exec(site['sw.js'])!;
  // What the two games share comes with the small one.
  expect(JSON.parse(files).map(([path]: [string]) => path)).toEqual(expect.arrayContaining(['./', './assets/shared-aaaaaaaa.js', './assets/pictures-aaaaaaaa.js', './icons/icon.svg']));
  expect(JSON.parse(files).map(([path]: [string]) => path)).not.toContain('./assets/model-aaaaaaaa.bin');
  expect(JSON.parse(large).b.map(([path]: [string]) => path)).toEqual([
    './assets/b-aaaaaaaa.css', './assets/b-aaaaaaaa.js', './assets/late-aaaaaaaa.png', './assets/later-aaaaaaaa.js', './assets/model-aaaaaaaa.bin',
  ]);
  expect((await publish()).site).toEqual(site);
});
