// Runs when the site is built: the texts of the shell go in a file for each language, with the cards of the games, and the page loads one.
import { readdir, readFile } from 'node:fs/promises';
import type { Plugin } from 'vite';
import { LANGUAGES } from '../../core/i18n.ts';

const VIRTUAL = 'virtual:language-';
/** The line that src/core/i18n.ts asks for at the end of a file of texts. */
const SPOKEN = /^export const (\w+) = (.*)spoken\(\{ fr, en \}\);$/m;
/** The games keep both languages in their own script: a round then needs no other file. */
const OURS = /\/src\/shell\/[^?]*\.tsx?$/;
const ASKED = /\?language=(fr|en)$/;
const CARDS = 'virtual:cards';

/** The source without its texts: it reads them from what the file of the language has told. */
export const withoutTexts = (code: string, name: string): string => {
  const [, exported, before] = SPOKEN.exec(code)!;
  return `import { toldOf } from '/src/core/i18n.ts';\nexport const ${exported} = ${before}toldOf(${JSON.stringify(name)});\n`;
};
/** The source with one language, as its default export. */
export const inOneLanguage = (code: string, language: string): string => code.replace(SPOKEN, () => `export default ${language};`);

async function filesOfTexts(directory: string): Promise<string[]> {
  const files = (await readdir(directory, { recursive: true })).map((file) => file.replaceAll('\\', '/')).filter((file) => /\.tsx?$/.test(file) && !/\.test\.ts$/.test(file)).sort();
  const spoken = await Promise.all(files.map(async (file) => SPOKEN.test(await readFile(`${directory}/${file}`, 'utf8'))));
  return files.filter((_, index) => spoken[index]);
}

/** Outside a build, each source holds both languages and picks one: the virtual files are then empty. */
export function shellLanguages(): Plugin {
  let root = '';
  let isBuild = false;
  return {
    name: 'stp-games:languages',
    enforce: 'pre',
    configResolved(config) {
      root = config.root;
      isBuild = config.command === 'build';
    },
    resolveId: (id) => (LANGUAGES.some((language) => id === VIRTUAL + language) ? `\0${id}` : null),
    async load(id) {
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
      if (!asked) return { code: withoutTexts(code, path.split('/src/shell/')[1]), map: null };
      // It runs before the page: it would drag the page along.
      const other = [...code.matchAll(/^import (?!type\b).*from '([^']+)';$/gm)].map(([, from]) => from).find((from) => !from.endsWith('/core/i18n'));
      if (other) throw new Error(`${path} holds texts, and imports ${other}: only a type can be imported there`);
      return { code: inOneLanguage(code, asked), map: null };
    },
    /** The page and its language come at the same time: the first script then waits for the longer one, not for one after the other. */
    transformIndexHtml: {
      order: 'post',
      handler(html, { bundle }) {
        if (!bundle) return [];
        const page = Object.values(bundle).find((file) => file.type === 'chunk' && file.facadeModuleId?.replaceAll('\\', '/').endsWith('/src/main.tsx'));
        if (page?.type !== 'chunk') throw new Error('The script of the page is not in the build');
        const link = (rel: string) => (name: string) => ({ tag: 'link', attrs: { rel, crossorigin: true, href: `./${name}` }, injectTo: 'head' as const });
        return [
          ...[page.fileName, ...page.imports].filter((name) => !html.includes(name)).map(link('modulepreload')),
          ...[...(page.viteMetadata?.importedCss ?? [])].map(link('stylesheet')),
        ];
      },
    },
  };
}
