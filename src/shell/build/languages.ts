// Runs when the site is built: the texts of the shell go in a file for each language, with the cards of the first screen, and the page loads one. So do
// those of a game made of parts: one file for the game and one for each part, by language.
import { readdir, readFile } from 'node:fs/promises';
import { posix } from 'node:path';
import type { Plugin } from 'vite';
import { LANGUAGES } from '../../core/i18n.ts';

const VIRTUAL = 'virtual:language-';
/** The texts of a game, or of one of its parts: `virtual:words-fr/<game>`, `virtual:words-fr/<game>/<part>`. Their list goes with the addresses of the code: code.ts. */
export const WORDS = 'virtual:words-';
/** The line that src/core/i18n.ts asks for at the end of a file of texts. */
const SPOKEN = /^export const (\w+) = (.*)spoken\(\{ fr, en \}\);$/m;
/** Those of a game made of parts, and of the patiences. The other games keep both languages in their own script: a round then needs no other file. */
const OURS = /\/src\/(?:shell|games|patience)\/[^?]*\.tsx?$/;
/** What such a file has beside its texts would be lost: a file with more, or that imports code, stays whole in the script of its game. */
const MORE = /^export (?!type\b|interface\b|const (?:fr|en)\b|const \w+ = .*spoken\(\{ fr, en \}\);$)/m;
/** Code that comes with the texts: a file of texts runs before the page, and would drag it along. */
const OTHERS = /^import (?!type\b).*from '([^']+)';$/gm;
const othersOf = (code: string) => [...code.matchAll(OTHERS)].map(([, from]) => from).filter((from) => !from.endsWith('/core/i18n'));
const ASKED = /\?(?:of=[\w-]+&)?language=(fr|en)$/;
const CARDS = 'virtual:first-cards';

/** The source without its texts: it reads them from what the file of the language has told. */
export const withoutTexts = (code: string, name: string): string => {
  const [, exported, before] = SPOKEN.exec(code)!;
  return `import { toldOf } from '/src/core/i18n.ts';\nexport const ${exported} = ${before}toldOf(${JSON.stringify(name)});\n`;
};
/** The source with one language, as its default export. */
export const inOneLanguage = (code: string, language: string): string => code.replace(SPOKEN, () => `export default ${language};`);

async function filesOfTexts(directory: string, alone = false): Promise<string[]> {
  const files = (await readdir(directory, { recursive: true })).map((file) => file.replaceAll('\\', '/')).filter((file) => /\.tsx?$/.test(file) && !/\.test\.ts$/.test(file)).sort();
  const spoken = await Promise.all(files.map(async (file) => {
    const code = await readFile(`${directory}/${file}`, 'utf8');
    return SPOKEN.test(code) && !(alone && (MORE.test(code) || othersOf(code).length > 0));
  }));
  return files.filter((_, index) => spoken[index]);
}

/** The texts of the engine of the patiences: they go with those of each game that plays with it. */
const ENGINE = 'patience/texts.ts';
/** A file of the game or of that engine, from `src/`, and all that it brings from the two of them. Types bring nothing. */
async function broughtBy(src: string, file: string, game: string, seen = new Set<string>()): Promise<Set<string>> {
  const code = seen.has(file) ? '' : await readFile(`${src}/${file}`, 'utf8').catch(() => '');
  seen.add(file);
  for (const [, from] of code.matchAll(/^(?:import|export) (?!type\b)[^;]*? from '(\.[^']*)';$/gm)) {
    const next = `${posix.join(posix.dirname(file), from)}.ts`;
    if (next.startsWith('patience/') || next.startsWith(`games/${game}/`)) await broughtBy(src, next, game, seen);
  }
  return seen;
}

/**
 * Of each game made of parts, or that plays with the engine of the patiences, by `<game>` or `<game>/<value>`: its files of texts, from `src/`. Those at the top of its directory are of the game, and
 * those that a part imports by itself are of the part.
 */
export async function wordsOf(src: string): Promise<Map<string, string[]>> {
  const found = new Map<string, string[]>();
  for (const { name: game } of (await readdir(`${src}/games`, { withFileTypes: true })).filter((entry) => entry.isDirectory())) {
    const files = await readdir(`${src}/games/${game}`);
    const engine = (await broughtBy(src, `games/${game}/index.ts`, game)).has(ENGINE) ? [ENGINE] : [];
    const parts = files.includes('parts') ? (await readdir(`${src}/games/${game}/parts`)).sort() : [];
    if (parts.length + engine.length === 0) continue;
    const texts = await filesOfTexts(`${src}/games/${game}`, true);
    const named = (list: readonly string[]) => list.map((file) => `games/${game}/${file}`);
    found.set(game, [...engine, ...named(texts.filter((file) => !file.includes('/')))]);
    for (const part of parts) {
      const code = await readFile(`${src}/games/${game}/parts/${part}`, 'utf8');
      found.set(`${game}/${part.replace(/\.ts$/, '')}`, named(texts.filter((file) => code.includes(` from '../${file.replace(/\.tsx?$/, '')}'`))));
    }
  }
  return new Map([...found].filter(([, list]) => list.length > 0));
}

/**
 * Stops the build when a game reads texts that are not in its own files of texts, or in those of its part: they would be missing in a round. The list above
 * follows the plain imports of the game and of the engine only. This one follows what the bundler has found: an import that comes later, or by another directory.
 */
export function checkTexts(words: ReadonlyMap<string, readonly string[]>, ids: Iterable<string>, importsOf: (id: string) => readonly string[]): void {
  const nameOf = (id: string) => (id.startsWith('\0') ? undefined : /.*\/src\/(.*)$/.exec(id.replaceAll('\\', '/'))?.[1]);
  const apart = new Set([...words.values()].flat());
  for (const start of ids) {
    const [, game, part] = /^games\/([^/]+)\/(?:index|later|laterGestures|parts\/([^/]+))\.ts$/.exec(nameOf(start) ?? '') ?? [];
    if (!game) continue;
    const loaded = new Set([...(words.get(game) ?? []), ...(part ? words.get(`${game}/${part}`) ?? [] : [])]);
    const seen = new Set([start]);
    // A set grows while it is read. The parts are looked at by themselves, and the other games too.
    for (const id of seen) {
      const name = nameOf(id)!;
      if (apart.has(name) && !loaded.has(name)) throw new Error(`${nameOf(start)} reads ${name}, which is not in the files of texts of ${part ? `${game}/${part}` : game}: wordsOf in src/shell/build/languages.ts has to find it`);
      for (const next of importsOf(id)) {
        const to = nameOf(next);
        if (to && !(to.startsWith('games/') && (!to.startsWith(`games/${game}/`) || to.startsWith(`games/${game}/parts/`)))) seen.add(next);
      }
    }
  }
}

/** Nothing is drawn before the first script has run: it gives the page the look that the device kept, src/shell/keptAge.ts. */
export function drawnAfterStart(html: string): string {
  const [before, after, ...others] = html.split('<script type="module" ');
  if (after === undefined || others.length > 0) throw new Error('The page needs one script, which begins with its type');
  return `${before}<script type="module" blocking="render" ${after}`;
}

/** Outside a build, each source holds both languages and picks one: the virtual files are then empty. */
export function shellLanguages(): Plugin {
  let root = '';
  let isBuild = false;
  let words = new Map<string, string[]>();
  return {
    name: 'stp-games:languages',
    enforce: 'pre',
    configResolved(config) {
      root = config.root;
      isBuild = config.command === 'build';
    },
    async buildStart() {
      if (!isBuild) return;
      words = await wordsOf(`${root}/src`);
      this.emitFile({ type: 'chunk', id: `${root}/src/shell/firstLoad.ts`, name: 'first-load' });
    },
    resolveId: (id) => (id.startsWith(WORDS) || LANGUAGES.some((language) => id === VIRTUAL + language) ? `\0${id}` : null),
    async load(id) {
      if (id.startsWith(`\0${WORDS}`)) {
        const [, language, name] = /-(\w+)\/(.*)$/.exec(id)!;
        const files = words.get(name)!;
        return [
          "import { tell } from '/src/core/i18n.ts';",
          // The texts of the engine are in the file of each game: one that several games share would be missing from their lists, in src/pwa/packs.ts.
          ...files.map((file, index) => `import texts${index} from '/src/${file}?${file === ENGINE ? `of=${name}&` : ''}language=${language}';`),
          ...files.map((file, index) => `tell('${file}', texts${index});`),
        ].join('\n');
      }
      if (!id.startsWith(`\0${VIRTUAL}`)) return null;
      if (!isBuild) return 'export {};';
      const language = id.slice(VIRTUAL.length + 1);
      const files = await filesOfTexts(`${root}/src/shell`);
      return [
        "import { tell } from '/src/core/i18n.ts';",
        `import cards from '${CARDS}-${language}';`,
        ...files.map((file, index) => `import texts${index} from '/src/shell/${file}?language=${language}';`),
        `tell('${CARDS}', cards);`,
        ...files.map((file, index) => `tell('${file}', texts${index});`),
      ].join('\n');
    },
    transform(code, id) {
      if (!isBuild) return null;
      const asked = ASKED.exec(id)?.[1];
      const path = id.replaceAll('\\', '/').replace(ASKED, '');
      if (!OURS.test(path) || !SPOKEN.test(code)) return null;
      const name = path.split(/\/src\/(?:shell\/)?/).at(-1)!;
      if (!path.includes('/src/shell/') && ![...words.values()].flat().includes(name)) return null;
      if (!asked) return { code: withoutTexts(code, name), map: null };
      const [other] = othersOf(code);
      if (other) throw new Error(`${path} holds texts, and imports ${other}: only a type can be imported there`);
      return { code: inOneLanguage(code, asked), map: null };
    },
    buildEnd(error) {
      if (!isBuild || error) return;
      checkTexts(words, this.getModuleIds(), (id) => {
        const module = this.getModuleInfo(id);
        return [...(module?.importedIds ?? []), ...(module?.dynamicallyImportedIds ?? [])];
      });
    },
    /** The page and its language come at the same time: the first script then waits for the longer one, not for one after the other. */
    transformIndexHtml: {
      order: 'post',
      handler(source, { bundle }) {
        if (!bundle) return [];
        const html = drawnAfterStart(source);
        const scriptOf = (path: string) => Object.values(bundle).find((file) => file.type === 'chunk' && file.facadeModuleId?.replaceAll('\\', '/').endsWith(path));
        const page = scriptOf('/src/main.tsx');
        if (page?.type !== 'chunk') throw new Error('The script of the page is not in the build');
        const alone = scriptOf('/src/shell/firstLoad.ts');
        if (alone?.type !== 'chunk' || alone.imports.length > 0) throw new Error('src/shell/firstLoad.ts must need no other file: it is there for when one does not come');
        const files = [page.fileName, ...page.imports];
        const styles = files.flatMap((name) => { const file = bundle[name]; return file?.type === 'chunk' ? [...(file.viteMetadata?.importedCss ?? [])] : []; });
        const link = (rel: string) => (name: string) => ({ tag: 'link', attrs: { rel, crossorigin: true, href: `./${name}` }, injectTo: 'head' as const });
        const tags = [
          { tag: 'script', attrs: { type: 'module', async: true, crossorigin: true, src: `./${alone.fileName}` }, injectTo: 'head-prepend' as const },
          ...files.filter((name) => !html.includes(name)).map(link('modulepreload')),
          ...styles.filter((name) => !html.includes(name)).map(link('stylesheet')),
        ];
        return { html, tags };
      },
    },
  };
}
