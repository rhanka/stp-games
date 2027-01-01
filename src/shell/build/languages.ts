// Runs when the site is built: the texts of the shell go in a file for each language, with the cards of the first screen, and the page loads one. So do
// those of a game: one file for the game and one for each part with its own texts, by language.
import { readdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path/posix';
import type { Plugin } from 'vite';
import { LANGUAGES } from '../../core/i18n.ts';

const VIRTUAL = 'virtual:language-';
/** The texts of a game, or of one of its parts: `virtual:words-fr/<game>`, `virtual:words-fr/<game>/<part>`. Their list goes with the addresses of the code: code.ts. */
export const WORDS = 'virtual:words-';
/** The line that src/core/i18n.ts asks for at the end of a file of texts. */
const SPOKEN = /^export const (\w+) = (.*)spoken\(\{ fr, en \}\);$/m;
const OURS = /\/src\/(?:shell|games)\/[^?]*\.tsx?$/;
/** What such a file has beside its texts would be lost: a file with more, or that imports code, stays whole in the script of its game. */
const MORE = /^export (?!type\b|interface\b|const (?:fr|en)\b|const \w+ = .*spoken\(\{ fr, en \}\);$)/m;
/** Code that comes with the texts: a file of texts runs before the page, and would drag it along. */
const IMPORTS = /^import[ \t]+(?![ \t]|type\b)(?:[\w$*{},\s]+?\s+from\s+)?['"]([^'"]+)['"]/gm;
const othersOf = (code: string) => [...code.matchAll(IMPORTS)].map(([, from]) => from).filter((from) => !/\/core\/i18n(?:\.ts)?$/.test(from));
const ASKED = /\?language=(fr|en)$/;
const CARDS = 'virtual:first-cards';
const isSource = (file: string) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file);
const canSplit = (code: string) => SPOKEN.test(code) && !MORE.test(code) && othersOf(code).length === 0;
const IMPORT = /(?:^(?:import|export)[ \t]+(?![ \t]|type\b)(?:[\w$*{},\s]+?\s+from\s+)?|\bimport\(\s*)['"](\.[^'"]+)['"]/gm;

/** The source without its texts: it reads them from what the file of the language has told. */
export const withoutTexts = (code: string, name: string): string => {
  const [, exported, before] = SPOKEN.exec(code)!;
  return `import { toldOf } from '/src/core/i18n.ts';\nexport const ${exported} = ${before}toldOf(${JSON.stringify(name)});\n`;
};
/** The source with one language, as its default export. */
export const inOneLanguage = (code: string, language: string): string => code.replace(SPOKEN, () => `export default ${language};`);

async function sourcesOf(directory: string): Promise<Map<string, string>> {
  const files = (await readdir(directory, { recursive: true })).map((file) => file.replaceAll('\\', '/')).filter(isSource).sort();
  return new Map(await Promise.all(files.map(async (file) => [file, await readFile(`${directory}/${file}`, 'utf8')] as const)));
}

/** Follows imports inside the game so a part can have texts of its own even when a helper imports them. */
function importsOf(sources: ReadonlyMap<string, string>, entries: readonly string[]): Set<string> {
  const seen = new Set<string>();
  const visit = (file: string) => {
    const code = sources.get(file);
    if (code === undefined || seen.has(file)) return;
    seen.add(file);
    for (const [, fileName] of code.matchAll(IMPORT)) {
      const path = join(dirname(file), fileName);
      const imported = [path, `${path}.ts`, `${path}.tsx`, `${path}/index.ts`].find((name) => sources.has(name));
      if (imported) visit(imported);
    }
  };
  entries.forEach(visit);
  return seen;
}

/** Pure text files of each game and part, by `<game>` or `<game>/<value>`. Paths start at `src/`. */
export async function wordsOf(src: string): Promise<Map<string, string[]>> {
  const found = new Map<string, string[]>();
  const games = (await readdir(`${src}/games`, { withFileTypes: true })).filter((entry) => entry.isDirectory()).map(({ name }) => name).sort();
  for (const game of games) {
    const sources = await sourcesOf(`${src}/games/${game}`);
    if (!sources.has('index.ts')) continue;
    const texts = [...sources].filter(([, code]) => canSplit(code)).map(([file]) => file);
    if (!texts.length) continue;
    const add = (name: string, files: readonly string[]) => {
      if (files.length) found.set(name, files.map((file) => `games/${game}/${file}`));
    };
    const parts = [...sources.keys()].filter((file) => /^parts\/[^/]+\.ts$/.test(file));
    const deferred = [...parts, 'selection.ts', 'later.ts', 'laterGestures.ts'].map((entry) => {
      const imports = importsOf(sources, [entry]);
      const name = entry.startsWith('parts/') ? entry.slice('parts/'.length, -'.ts'.length) : entry;
      return { name, imports };
    });
    const main = importsOf(sources, ['index.ts']);
    const shared = texts.filter((file) => main.has(file) || !file.includes('/') || deferred.filter(({ imports }) => imports.has(file)).length > 1);
    add(game, shared);
    for (const { name, imports } of deferred) {
      add(`${game}/${name}`, texts.filter((file) => !shared.includes(file) && imports.has(file)));
    }
  }
  return found;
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
  let gameTexts = new Set<string>();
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
      gameTexts = new Set([...words.values()].flat());
      this.emitFile({ type: 'chunk', id: `${root}/src/shell/firstLoad.ts`, name: 'first-load' });
    },
    resolveId: (id) => (id.startsWith(WORDS) || LANGUAGES.some((language) => id === VIRTUAL + language) ? `\0${id}` : null),
    async load(id) {
      if (id.startsWith(`\0${WORDS}`)) {
        const [, language, name] = /-(\w+)\/(.*)$/.exec(id)!;
        const files = words.get(name)!;
        return [
          "import { tell } from '/src/core/i18n.ts';",
          ...files.map((file, index) => `import texts${index} from '/src/${file}?language=${language}';`),
          ...files.map((file, index) => `tell('${file}', texts${index});`),
        ].join('\n');
      }
      if (!id.startsWith(`\0${VIRTUAL}`)) return null;
      if (!isBuild) return 'export {};';
      const language = id.slice(VIRTUAL.length + 1);
      const files = [...await sourcesOf(`${root}/src/shell`)].filter(([, code]) => SPOKEN.test(code)).map(([file]) => file);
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
      if (name.startsWith('games/') && !gameTexts.has(name)) return null;
      if (!asked) return { code: withoutTexts(code, name), map: null };
      const [other] = othersOf(code);
      if (other) throw new Error(`${path} holds texts, and imports ${other}: only a type can be imported there`);
      return { code: inOneLanguage(code, asked), map: null };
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
