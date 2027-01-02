// The graph decides which games are played, so an import that it misses would hide a broken game: it is compared with what the bundler really follows.
import { join, relative } from 'node:path';
import { build } from 'vite';
import { expect, test } from 'vitest';
import { ids } from './catalogue';
import { gameOf, graphOf, isTest, listFiles, pathsIn, readText, readUsers, together, UNSEEN } from './graph';

const root = join(import.meta.dirname, '..');

test('every import that the bundler follows is in the graph', async () => {
  const edges: [by: string, file: string][] = [];
  /** What the plugins read to make up their modules, such as the cards in each language: no import of a file shows it. */
  const behind = new Set<string>();
  const inside = (id: string) => {
    const file = relative(root, id.replace(/^\0/, '').replace(/\?.*$/, ''));
    return /^(src\/|index\.html$)/.test(file) ? file : null; // not a dependency, nor a module that the bundler makes up
  };
  await build({
    // Load the config without trying to write a temporary bundle into shared node_modules.
    root, configLoader: 'runner', logLevel: 'silent', build: { write: false, minify: false },
    plugins: [{
      name: 'edges',
      configResolved({ plugins }) {
        const catalogue = plugins.find(({ name }) => name === 'stp-games:catalogue') as unknown as { load: (id: string) => unknown };
        const { load } = catalogue;
        catalogue.load = function (this: object, id) {
          const addWatchFile = (file: string) => inside(file) && behind.add(inside(file)!);
          return load.call(new Proxy(this, { get: (context, key) => (key === 'addWatchFile' ? addWatchFile : Reflect.get(context, key)) }), id);
        };
      },
      buildEnd() {
        for (const id of this.getModuleIds()) {
          const by = inside(id);
          const { importedIds, dynamicallyImportedIds } = this.getModuleInfo(id)!;
          for (const other of [...importedIds, ...dynamicallyImportedIds]) {
            const file = inside(other);
            if (by && file && by !== file) edges.push([by, file]);
          }
        }
      },
    }],
  });
  expect(edges.length).toBeGreaterThan(1000);
  const { uses } = graphOf(listFiles(), readText);
  expect(edges.filter(([by, file]) => !uses.get(by)?.has(file)).map((edge) => edge.join(' > '))).toEqual([]);
  // Everything that the build reads has users, so its change plays games. The two files that it starts from are in the last test.
  const { everywhere, games } = readUsers(ids);
  for (const file of ['src/core/english.ts', 'src/shell/build/pictures.ts']) expect(behind, file).toContain(file);
  expect([...behind].filter((file) => !everywhere.has(file) && ![...games.values()].some((files) => files.has(file)))).toEqual([]);
  expect([...behind].filter((file) => UNSEEN.has(file))).toEqual([]);
}, 60_000);

test('the files without effect are few, exist, and are used by nothing that runs', () => {
  const { everywhere, once, choosing, games } = readUsers(ids);
  const files = new Set(listFiles());
  expect([...UNSEEN].filter((file) => !files.has(file))).toEqual([]);
  expect([...UNSEEN].filter((file) => [everywhere, once, choosing, ...games.values()].some((used) => used.has(file)))).toEqual([]);
});

test('the uses before a change and after it are put together', () => {
  const before: Record<string, string> = { 'src/a.ts': "import './b';", 'src/b.ts': '', 'src/c.ts': '' };
  const after: Record<string, string> = { 'src/a.ts': "import './c';", 'src/c.ts': '' };
  const [one, other] = [before, after].map((texts) => graphOf(Object.keys(texts), (file) => texts[file]));
  expect([...together(one, other).reach(['src/a.ts'])]).toEqual(['src/a.ts', 'src/b.ts', 'src/c.ts']);
  expect([...other.reach(['src/a.ts'])]).toEqual(['src/a.ts', 'src/c.ts']);
});

test('the paths of a file: every kind of import, and any other text that is one', () => {
  const paths = (text: string) => pathsIn('src/shell/view.ts', text).map(({ path, pattern }) => (pattern ? `${path} *` : path));
  expect(paths("import { a } from '../core/input';\nimport './style.css';\nexport * from \"./other\";")).toEqual(['src/core/input', 'src/shell/style.css', 'src/shell/other']);
  expect(paths("const a = await import('../gl3d/scene'); const css = await read('../theme.css?raw');")).toEqual(['src/gl3d/scene', 'src/theme.css']);
  expect(paths("import.meta.glob(['../games/*/index.ts', '!../games/*/x.ts'])")).toEqual(['src/games/*/index.ts *']);
  expect(paths('read(`${root}/src/pwa/sw.js`); b { background: url(./a.svg) }')).toEqual(['src/pwa/sw.js', 'src/shell/a.svg']);
  // Erased by the compiler, a comment, a name that is only compared.
  expect(paths("import type { A } from '../core/a';\nexport type { B } from './b';\n// see './c'\n * `src/core/d.ts`\nf(); // like './e'\nid.endsWith('/src/f.ts')")).toEqual([]);
  expect(paths("import { type A } from '../core/a';")).toEqual(['src/core/a']); // the module is still loaded
});

test('on the real project: the games are found by what they import, and every file has its place', () => {
  const users = readUsers(ids);
  const of = (file: string) => ids.filter((id) => users.games.get(id)!.has(file));
  expect(of('src/voice/voice.ts')).toContain('ecris-et-hop');
  expect(of('src/gl3d/board/board.ts')).toEqual(expect.arrayContaining(['aligne-4', 'dames', 'echecs', 'reversi']));
  expect(of('src/gl3d/renderer.ts').length).toBeLessThan(ids.length); // the flat games do without it
  for (const file of ['src/gl3d/renderer.ts', 'src/voice/voice.ts', 'src/gl3d/board/board.ts']) expect(users.everywhere.has(file), file).toBe(false);
  for (const file of ['src/core/session.ts', 'src/core/input.ts', 'src/shell/App.tsx', 'src/audio/door.ts', 'src/shell/theme/round.css', 'src/pwa/sw.js', 'src/shell/build/catalogue.ts', 'src/shell/build/catalogue.en.ts', 'src/core/english.ts', 'src/shell/catalogue/cover.ts', 'e2e/driver.ts', 'e2e/short.spec.ts']) {
    expect(users.everywhere.has(file), file).toBe(true);
  }
  for (const file of ['e2e/selection.ts', 'e2e/graph.ts', 'e2e/cost.ts', 'e2e/plan.ts', 'e2e/proof.ts']) expect(users.choosing.has(file), file).toBe(true);
  for (const file of ['e2e/driver.ts', 'e2e/games.spec.ts', 'src/core/session.ts']) expect(users.choosing.has(file), file).toBe(false);
  for (const id of ids) expect(of(`src/games/${id}/index.ts`)).toContain(id);
  for (const file of ['purchase/play.ts', 'purchase/ParentPurchase.tsx', 'memory.ts', 'purchase/panel.css', 'purchase/checkout.ts']) {
    expect(of(`src/games/flipper/${file}`), file).toEqual(['flipper']);
  }
  expect([...users.everywhere].filter((file) => gameOf(file) || isTest(file))).toEqual([]);
});
