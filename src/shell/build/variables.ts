// Runs when the site is built: the theme of the design system has over a thousand variables, and the page reads some eighty of them.
import { readdir, readFile } from 'node:fs/promises';
import type { Plugin } from 'vite';

/** One variable on its line, as the design system writes every one of them. */
const LINE = /^\s*(--st-[\w-]+): ([^;]*);$/;
const NAME = /--st-[\w-]+/g;

/** The name of each file, and its text. */
export type Sources = ReadonlyMap<string, string>;

/**
 * The variables that the sources name. A script can also build a name, `--st-semantic-${name}`: every word between quotes in that file may
 * then be its end.
 */
function namedIn(sources: Sources, known: ReadonlySet<string>): Set<string> {
  const names = new Set<string>();
  for (const [file, text] of sources) {
    for (const [name] of text.matchAll(NAME)) names.add(name);
    if (file.endsWith('.css')) continue;
    for (const [, start] of text.matchAll(/(--st-[\w-]*)\$\{/g)) {
      const built = [...text.matchAll(/'([\w-]+)'/g)].map(([, end]) => start + end).filter((name) => known.has(name));
      if (built.length === 0) throw new Error(`${file} builds the names ${start}..., and none can be found`);
      for (const name of built) names.add(name);
    }
  }
  return names;
}

/** The same sheet, block by block, with only the variables that the sources read, and those that these need. */
export function keepUsed(sheet: string, sources: Sources): string {
  const lines = sheet.split('\n');
  const values = new Map<string, string[]>();
  for (const line of lines) {
    const [, name, value] = LINE.exec(line) ?? [];
    if (name) values.set(name, [...(values.get(name) ?? []), value]);
  }
  if (values.size === 0) throw new Error('The theme is not written as expected: one variable on each line');
  const kept = new Set<string>();
  const keep = (name: string) => {
    if (kept.has(name) || !values.has(name)) return;
    kept.add(name);
    for (const value of values.get(name)!) for (const [other] of value.matchAll(NAME)) keep(other);
  };
  namedIn(sources, new Set(values.keys())).forEach(keep);
  return lines.filter((line) => {
    const name = LINE.exec(line)?.[1];
    return name === undefined || kept.has(name);
  }).join('\n');
}

/** Every script and sheet of the page. */
export async function readSources(directory: string): Promise<Map<string, string>> {
  const files = (await readdir(directory, { recursive: true })).map((file) => file.replaceAll('\\', '/'))
    .filter((file) => /\.(ts|tsx|css)$/.test(file) && !/\.test\.ts$|(^|\/)build\//.test(file)).sort();
  return new Map(await Promise.all(files.map(async (file) => [file, await readFile(`${directory}/${file}`, 'utf8')] as const)));
}

/** Takes the variables that nothing reads out of the theme, in the build only: `npm run dev` keeps them all. */
export function usedVariables(): Plugin {
  let root = '';
  return {
    name: 'stp-games:variables',
    apply: 'build',
    enforce: 'pre',
    configResolved(config) {
      root = config.root;
    },
    async transform(code, id) {
      if (!id.endsWith('/design-system-themes/css/sent-tech.css')) return null;
      return { code: keepUsed(code, await readSources(`${root}/src`)), map: null };
    },
  };
}
