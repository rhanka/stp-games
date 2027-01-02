import { readFile } from 'node:fs/promises';
import { runnerImport, type Plugin } from 'vite';
import type { Language } from '../../core/i18n.ts';
import type { CatalogueData } from './catalogue.ts';

const CARDS = 'virtual:cards';
/** The outline of the shelves, and the cards of the first screen: src/shell/catalogue/firstPart.ts. */
const FIRST = 'virtual:first-cards';
const PICTURES = 'virtual:pictures';
const SPARE = 'virtual:spare-pictures';
/** `virtual:cards-en`, for instance. Without a language, a build reads the first cards that the file of the language has told. */
const ASKED = new RegExp(`^(${CARDS}|${FIRST}|${PICTURES}|${SPARE})(?:-(fr|en))?$`);
/** `virtual:shelf-cartes`, or `virtual:shelf-cartes-en` for the boxes with words: what the games of one shelf have drawn. */
const SHELF = /^virtual:shelf-(.+)$/;
const THEME = '@sentropic/design-system-themes/css/sent-tech.css';
/** Its values come after, and win. */
const GAMES = 'src/shell/theme/games.css';

/** Binary textures and meshes also need to resolve when the catalogue reads the games. */
export const modelAssets = /\/descent\/assets\/[^/]+\.car$/;

/** The box of a game is drawn while the site is built, by games that are read on their own: no player downloads how. */
const BOX = /\/src\/games\/[^/]+\/box\.ts$/;

export interface CataloguePlugin extends Plugin {
  /** The cards of all the games, for the list of their files. */
  cards(): Promise<CatalogueData['cards']>;
}

/** The games run here without a page: a sheet that one of them brings says nothing. Those that are read as text keep their `?raw`. */
const noStyle: Plugin = {
  name: 'stp-games:no-style',
  enforce: 'pre',
  resolveId: (id) => (id.endsWith('.css') ? '\0no-style' : null),
  load: (id) => (id === '\0no-style' ? '' : null),
};

/** JSON.parse reads a large value faster than the engine reads the same value written as code. */
const asJson = (value: unknown) => `export default JSON.parse(${JSON.stringify(JSON.stringify(value))});`;

type Made = { data: CatalogueData & { spare: CatalogueData['pictures'] }; files: string[]; unsaid: string[]; byShelf: typeof import('./catalogue.ts').byShelf };
/** A fresh start for each language: a game reads its texts as it is loaded. Whole paths: e2e/graph.ts reads them here. */
const SOURCES = { fr: 'src/shell/build/catalogue.ts', en: 'src/shell/build/catalogue.en.ts' } as const satisfies Record<Language, string>;

/**
 * Provides the cards and the pictures of the games without their code. The games run here, once for each language, each time the site is built:
 * a picture cannot be older than its game.
 */
export function gameCatalogue(): CataloguePlugin {
  let root = '';
  let isBuild = false;
  let made: Partial<Record<Language, Promise<Made>>> = {};

  async function make(themeFile: string, language: Language): Promise<Made> {
    const sheets = [themeFile, `${root}/${GAMES}`];
    const { module, dependencies } = await runnerImport<Pick<typeof import('./catalogue.ts'), 'describeGames' | 'behindBox' | 'byShelf' | 'unsaidLooks'>>(`${root}/${SOURCES[language]}`, { root, logLevel: 'warn', assetsInclude: modelAssets, plugins: [noStyle] });
    const data = module.describeGames((await Promise.all(sheets.map((file) => readFile(file, 'utf8')))).join('\n'));
    return { data: { ...data, spare: module.behindBox(data.pictures) }, files: [...dependencies, ...sheets], unsaid: module.unsaidLooks(), byShelf: module.byShelf };
  }

  return {
    name: 'stp-games:catalogue',
    configResolved(config) {
      root = config.root;
      isBuild = config.command === 'build';
    },
    resolveId(id) {
      return ASKED.test(id) || SHELF.test(id) ? `\0${id}` : null;
    },
    async load(id) {
      if (isBuild && BOX.test(id)) return [...(await readFile(id, 'utf8')).matchAll(/^export function (\w+)/gm)].map(([, name]) => `export const ${name} = undefined;`).join('\n');
      const theme = async () => {
        const found = await this.resolve(THEME);
        if (!found) throw new Error(`Not found: ${THEME}`);
        return found.id;
      };
      const read = async (language: Language) => {
        const isFirst = !made[language];
        const one = await (made[language] ??= theme().then((file) => make(file, language)));
        // Once: the games are the same in both languages.
        if (isFirst && language === 'fr') for (const words of one.unsaid) this.warn(words);
        // The runner's virtual CSS placeholder has no file for the dev server to resolve.
        for (const file of one.files) if (!file.startsWith('\0')) this.addWatchFile(file);
        return one;
      };
      const shelves = async () => {
        const [fr, en] = [await read('fr'), await read('en')];
        return fr.byShelf({ fr: fr.data, en: en.data });
      };
      const shelf = id.startsWith('\0') && SHELF.exec(id.slice(1))?.[1];
      // The page names the file to the worker, which keeps it.
      if (shelf) return `${asJson((await shelves())[shelf])}\nexport const address = import.meta.url;`;
      const [, name, language] = (id.startsWith('\0') && ASKED.exec(id.slice(1))) || [];
      if (!name) return null;
      if (!language) {
        if (isBuild && name === FIRST) return `import { toldOf } from '/src/core/i18n.ts';\nexport default toldOf('${FIRST}');`;
        return `import { spoken } from '/src/core/i18n.ts';\nimport fr from '${name}-fr';\nimport en from '${name}-en';\nexport default spoken({ fr, en });`;
      }
      if (name === PICTURES) {
        // By game, the way to the file of its shelf.
        const files = Object.entries(await shelves()).filter(([file]) => !/-(fr|en)$/.test(file) || file.endsWith(`-${language}`));
        const ways = files.map(([file], i) => `const f${i} = () => import('virtual:shelf-${file}');`);
        return `${ways.join('\n')}\nexport default { ${files.flatMap(([, games], i) => Object.keys(games).map((game) => `'${game}': f${i}`)).join(', ')} };`;
      }
      const { data } = await read(language as Language);
      // Outside a build, the first part is the whole.
      if (name === FIRST) return asJson(isBuild ? data.first : { cards: data.cards, rows: null });
      return asJson(name === CARDS ? data.cards : data.spare);
    },
    watchChange() {
      made = {}; // `npm run dev`
    },
    async cards() {
      if (!made.fr) throw new Error('The page does not use the catalogue');
      return (await made.fr).data.cards;
    },
  };
}
