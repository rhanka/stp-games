// Who uses which file, read from the imports: what selection.ts decides with. Node only, without any dependency. graph.unit.ts compares it with the
// imports that the bundler follows.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';

const root = join(import.meta.dirname, '..');
const TOPS = ['src', 'e2e', 'scripts', 'public', 'docs'];
const CODE = /\.(tsx?|m?js|css|html)$/;
export const isTest = (file: string) => /\.(test|unit)\.tsx?$/.test(file);
export const gameOf = (file: string) => /^src\/games\/([^/]+)\/./.exec(file)?.[1];

/** Every file that another one can name, from the root of the project. */
export const listFiles = (): string[] => [
  ...TOPS.flatMap((top) => readdirSync(join(root, top), { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile())
    .map((entry) => posix.join(top, posix.relative(join(root, top), entry.parentPath), entry.name))),
  ...readdirSync(root).filter((file) => /^(index\.html|(vite|playwright.*)\.config\.ts)$/.test(file)),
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
        for (const other of [path, `${path}.ts`, `${path}.tsx`, `${path}.js`, `${path}/index.ts`]) if (known.has(other)) own.set(other, 'name');
      }
    }
    own.delete(file);
  }
  const reach: Graph['reach'] = (from, stop = () => false) => {
    const seen = new Set([...from].filter((file) => known.has(file)));
    // A set goes on over what is added to it.
    for (const file of seen) for (const [next, how] of uses.get(file)!) if (!stop(next, file, how)) seen.add(next);
    return seen;
  };
  return { uses, reach };
}

/** Who uses each file, once the site is built and played. Unit tests are left out: they never reach the browser. */
export interface Users {
  readonly files: ReadonlySet<string>;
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
export const PLAYERS = ['games.spec.ts', 'short.spec.ts', 'ergonomics.spec.ts', 'visual/visual.qa.ts'].map((file) => `e2e/${file}`);
const CHOOSERS = ['plan.ts', 'units.ts', 'proof.ts', 'published.ts'].map((file) => `e2e/${file}`);

export function usersOf(graph: Graph, ids: readonly string[]): Users {
  const files = [...graph.uses.keys()];
  // The shell, the build and the tests go through all the games by a pattern: that is the catalogue. A game named by its path is a true use.
  const stop = (file: string, by: string, how: 'name' | 'pattern') => isTest(file) || (how === 'pattern' && gameOf(file) !== undefined && gameOf(by) === undefined);
  const specs = files.filter((file) => /^e2e\/[^/]+\.spec\.ts$/.test(file) && !PLAYERS.includes(file));
  return {
    files: new Set(files),
    games: new Map(ids.map((id) => {
      const own = `src/games/${id}/`;
      return [id, graph.reach(files.filter((file) => file.startsWith(own) && /^(index\.ts|play\.e2e\.ts|parts\/[^/]+\.ts)$/.test(file.slice(own.length))), stop)];
    })),
    everywhere: graph.reach(['index.html', 'vite.config.ts', 'playwright.config.ts', 'playwright.visual.config.ts', ...PLAYERS], stop),
    once: graph.reach(specs, stop),
    choosing: graph.reach(CHOOSERS, stop),
  };
}
export const readUsers = (ids: readonly string[]) => usersOf(graphOf(listFiles(), readText), ids);
