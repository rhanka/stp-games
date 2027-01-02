// Who uses which file, read from the imports: what selection.ts decides with. Node only, without any dependency. graph.unit.ts compares it with the
// imports that the bundler follows.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';

const root = join(import.meta.dirname, '..');
const TOPS = ['src', 'e2e', 'scripts', 'public', 'docs'];
export const CODE = /\.(tsx?|m?js|css|html)$/;
export const isTest = (file: string) => /\.(test|unit)\.tsx?$/.test(file);
export const gameOf = (file: string) => /^src\/games\/([^/]+)\/./.exec(file)?.[1];

/** At the root of the project, what the build and the tests start from. */
const ROOTS = /^(index\.html|(vite|playwright.*)\.config\.ts)$/;
/** Whether another file can name this one, from the root of the project. */
export const isListed = (file: string) => TOPS.some((top) => file.startsWith(`${top}/`)) || ROOTS.test(file);
export const listFiles = (): string[] => [
  ...TOPS.flatMap((top) => readdirSync(join(root, top), { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile())
    .map((entry) => posix.join(top, posix.relative(join(root, top), entry.parentPath), entry.name))),
  ...readdirSync(root).filter((file) => ROOTS.test(file)),
].sort();
export const readText = (file: string) => (existsSync(join(root, file)) ? readFileSync(join(root, file), 'utf8') : '');

/** `*` stays in a directory, `**` does not. */
const asPattern = (glob: string) => new RegExp(`^${glob.replace(/[.+^$()|[\]\\]/g, '\\$&').replace(/\{([^}]*)\}/g, (_, some: string) => `(${some.replaceAll(',', '|')})`)
  .replace(/\*\*\/|\*\*|\*/g, (star) => ({ '**/': '(.*/)?', '**': '.*', '*': '[^/]*' })[star]!)}$`);

/**
 * The paths that a file names: its imports, `import()`, patterns, `url()`, and any other text between quotes that is a path. Without the imports of
 * types, which the compiler erases, without the comments, and without a name that is only compared.
 */
export function pathsIn(file: string, text: string): { path: string; pattern: boolean }[] {
  const code = text
    .replace(/^[ \t]*(import|export) type\b[^;]*?from\s*(['"])[^'"]*\2;?/gm, '')
    .replace(/^[ \t]*(\/\/|\/?\*).*$/gm, '')
    .replace(/(^|\s)\/\/ .*$/gm, '$1')
    .replace(/\.endsWith\((['"`])[^'"`]*\1\)/g, '');
  const named = [...code.matchAll(/(['"`])((?:(?!\1)[^\\\s])+)\1/g), ...code.matchAll(/url\((['"]?)([^\s'")]+)\1\)/g)].map(([, , path]) => path);
  return named.flatMap((name) => {
    const bare = name.replace(/\?.*$/, '');
    const found = /^!?\.\.?(\/|$)/.test(bare) ? posix.join(posix.dirname(file), bare.replace(/^!/, '')) : /(?:^|\/)((?:src|e2e|scripts|public|docs)\/.*)$/.exec(bare)?.[1];
    return found && !bare.startsWith('!') ? [{ path: found, pattern: /[*{]/.test(found) && !found.includes('${') }] : [];
  });
}

export interface Graph {
  /** The files that each file names, and whether it is by a pattern only. */
  readonly uses: ReadonlyMap<string, ReadonlyMap<string, 'name' | 'pattern'>>;
  /** Everything that some files use, themselves included. `stop`: not entered. */
  reach(from: Iterable<string>, stop?: (file: string, by: string, how: 'name' | 'pattern') => boolean): Set<string>;
}

export function graphOf(files: readonly string[], read: (file: string) => string): Graph {
  const known = new Set(files);
  const uses = new Map<string, Map<string, 'name' | 'pattern'>>();
  for (const file of files) {
    const own = new Map<string, 'name' | 'pattern'>();
    uses.set(file, own);
    if (!CODE.test(file)) continue;
    for (const { path, pattern } of pathsIn(file, read(file))) {
      if (pattern) {
        const matches = asPattern(path);
        for (const other of files) if (matches.test(other) && !own.has(other)) own.set(other, 'pattern');
      } else {
        for (const other of [path, path.replace(/\.js$/, '.ts'), `${path}.ts`, `${path}.tsx`, `${path}.js`, `${path}/index.ts`]) if (known.has(other)) own.set(other, 'name');
      }
    }
    own.delete(file);
  }
  return graphFrom(uses);
}

/** What was used before a change, or is after it: the removal of a file, or of its import, still counts for those that used it. */
export function together(...graphs: readonly Graph[]): Graph {
  const uses = new Map<string, Map<string, 'name' | 'pattern'>>();
  for (const graph of graphs) {
    for (const [file, own] of graph.uses) {
      const all = uses.get(file) ?? new Map<string, 'name' | 'pattern'>();
      uses.set(file, all);
      for (const [other, how] of own) if (all.get(other) !== 'name') all.set(other, how);
    }
  }
  return graphFrom(uses);
}

function graphFrom(uses: Graph['uses']): Graph {
  const reach: Graph['reach'] = (from, stop = () => false) => {
    const seen = new Set([...from].filter((file) => uses.has(file)));
    // A set goes on over what is added to it.
    for (const file of seen) for (const [next, how] of uses.get(file)!) if (!stop(next, file, how)) seen.add(next);
    return seen;
  };
  return { uses, reach };
}

/** Who uses each file, once the site is built and played. Unit tests are left out: they never reach the browser. */
export interface Users {
  /** The files that each game runs: its code, its parts, its script. */
  readonly games: ReadonlyMap<string, ReadonlySet<string>>;
  /** Behind every game: the page, its build, and what plays all the games. */
  readonly everywhere: ReadonlySet<string>;
  /** What only the tests run once use: they are played with every change. */
  readonly once: ReadonlySet<string>;
  /** What chooses the games and proves that they were played. */
  readonly choosing: ReadonlySet<string>;
}

/** The files of e2e/ that play every game of a run. The other `*.spec.ts` run once. Without their directory here, or this file would seem to use them. */
export const PLAYERS = ['games.spec.ts', 'short.spec.ts', 'words.spec.ts', 'ergonomics.spec.ts', 'visual/visual.qa.ts'].map((file) => `e2e/${file}`);
const CHOOSERS = ['plan.ts', 'units.ts', 'whole.ts', 'proof.ts', 'published.ts'].map((file) => `e2e/${file}`);

/**
 * Shared files that the graph does not reach, because no run of the CI has anything of them in its browser: types alone, what only unit tests use, licences, the
 * page of the report, the measures of a wide screen and the look at WebKit, which are taken by hand. Any other file that it does not reach plays every game: a use that the graph misses must never pass for no use at all.
 * In one text: a path alone between quotes would be a use of the file by this one.
 */
export const UNSEEN: ReadonlySet<string> = new Set(`
  e2e/play.ts e2e/simulate.ts e2e/visual/make-sheet.ts e2e/visual/sheet.ts e2e/webkit/webkit.qa.ts e2e/wide/cost.qa.ts e2e/wide/wide.qa.ts playwright.webkit.config.ts playwright.wide.config.ts
  src/audio/worlds/render.ts src/ergo/approximate.ts src/gl3d/board/events.ts src/gl3d/testContext.ts src/gl3d/testFill.ts
  src/gl3d/testing.ts src/pwa/testSite.ts src/core/look.ts src/shell/build/virtual.d.ts src/shell/catalogue/card.ts
  src/shell/learning/testStorage.ts src/shell/testPage.ts src/voice/check.ts src/core/teacher.ts src/narrative/check.ts src/narrative/format.ts src/narrative/testing.ts
`.trim().split(/\s+/));

/** The files that go through all the games by a pattern: the catalogue of the page, the one of its build, their looks, and the list of the unit tests. In one text, as above. */
const LOADERS: ReadonlySet<string> = new Set('src/shell/build/code.ts src/shell/build/modules.ts src/shell/build/looks.ts vite.config.ts'.split(' '));
/** Whether a file only lists the games when it reaches one by a pattern, as a unit test also does. From any other file, such a pattern is a true use of each game. */
export const isList = (by: string) => LOADERS.has(by) || isTest(by);

export function usersOf(graph: Graph, ids: readonly string[]): Users {
  const files = [...graph.uses.keys()];
  // The catalogue is not a use of each game. A game named by its path is a true use.
  // The shell also loads Flipper's billing only for its Play launcher.
  const stop = (file: string, by: string, how: 'name' | 'pattern') => isTest(file) ||
    (how === 'pattern' && gameOf(file) !== undefined && isList(by)) ||
    (by === 'src/shell/flipperPurchase.ts' && gameOf(file) === 'flipper');
  const specs = files.filter((file) => /^e2e\/[^/]+\.spec\.ts$/.test(file) && !PLAYERS.includes(file));
  const everywhere = graph.reach(['index.html', 'vite.config.ts', 'playwright.config.ts', 'playwright.visual.config.ts', ...PLAYERS], stop);
  // What the page loads for each game: its code, parts, story and any launcher-specific imports.
  const loaded = [...everywhere].flatMap((by) => [...graph.uses.get(by)!].filter(([file, how]) => stop(file, by, how) && !isTest(file)).map(([file]) => file));
  return {
    games: new Map(ids.map((id) => [id, graph.reach([`src/games/${id}/play.e2e.ts`, ...loaded.filter((file) => gameOf(file) === id)], stop)])),
    everywhere,
    once: graph.reach(specs, stop),
    choosing: graph.reach(CHOOSERS, stop),
  };
}
export const readUsers = (ids: readonly string[]) => usersOf(graphOf(listFiles(), readText), ids);
