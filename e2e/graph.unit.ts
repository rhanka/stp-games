// The graph decides which games are played, so an import that it misses would hide a broken game: it is compared with what the bundler really follows.
import { join, relative } from 'node:path';
import { build } from 'vite';
import { expect, test } from 'vitest';
import { ids } from './catalogue';
import { gameOf, graphOf, isTest, listFiles, pathsIn, readText, readUsers } from './graph';

const root = join(import.meta.dirname, '..');

test('every import that the bundler follows is in the graph', async () => {
  const edges: [by: string, file: string][] = [];
  const inside = (id: string) => {
    const file = relative(root, id.replace(/^\0/, '').replace(/\?.*$/, ''));
    return /^(src\/|index\.html$)/.test(file) ? file : null; // not a dependency, nor a module that the bundler makes up
  };
  await build({
    root, logLevel: 'silent', build: { write: false, minify: false },
    plugins: [{
      name: 'edges',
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
}, 60_000);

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
  for (const file of ['src/core/session.ts', 'src/core/input.ts', 'src/shell/App.tsx', 'src/audio/engine.ts', 'src/shell/theme/round.css', 'src/pwa/sw.js', 'src/shell/build/cover.ts', 'src/shell/catalogue/cover.ts', 'e2e/driver.ts', 'e2e/short.spec.ts'].filter((name) => users.files.has(name))) {
    expect(users.everywhere.has(file), file).toBe(true);
  }
  for (const file of ['e2e/selection.ts', 'e2e/graph.ts', 'e2e/cost.ts', 'e2e/plan.ts', 'e2e/proof.ts']) expect(users.choosing.has(file), file).toBe(true);
  for (const file of ['e2e/driver.ts', 'e2e/games.spec.ts', 'src/core/session.ts']) expect(users.choosing.has(file), file).toBe(false);
  for (const id of ids) expect(of(`src/games/${id}/index.ts`)).toContain(id);
  expect([...users.everywhere].filter((file) => gameOf(file) || isTest(file))).toEqual([]);
});
