import { readFile } from 'node:fs/promises';
import { runnerImport, type Plugin } from 'vite';
import type { Language } from '../../core/i18n.ts';
import type { CatalogueData } from './catalogue.ts';

const CARDS = 'virtual:cards';
const PICTURES = 'virtual:pictures';
const SPARE = 'virtual:spare-pictures';
/** `virtual:cards-en`, for instance. Without a language, a build reads the cards that the file of the language has told. */
const ASKED = new RegExp(`^(${CARDS}|${PICTURES}|${SPARE})(?:-(fr|en))?$`);
const THEME = '@sentropic/design-system-themes/css/sent-tech.css';
/** Its values come after, and win. */
const GAMES = 'src/shell/theme/games.css';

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

type Made = { data: CatalogueData & { spare: CatalogueData['pictures'] }; files: string[] };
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
    const { module, dependencies } = await runnerImport<Pick<typeof import('./catalogue.ts'), 'describeGames' | 'withoutBox' | 'behindBox'>>(`${root}/${SOURCES[language]}`, { root, logLevel: 'warn', plugins: [noStyle] });
    const data = module.describeGames((await Promise.all(sheets.map((file) => readFile(file, 'utf8')))).join('\n'));
    return { data: { ...data, pictures: module.withoutBox(data.pictures), spare: module.behindBox(data.pictures) }, files: [...dependencies, ...sheets] };
  }

  return {
    name: 'stp-games:catalogue',
    configResolved(config) {
      root = config.root;
      isBuild = config.command === 'build';
    },
    resolveId(id) {
      return ASKED.test(id) ? `\0${id}` : null;
    },
    async load(id) {
      const [, name, language] = (id.startsWith('\0') && ASKED.exec(id.slice(1))) || [];
      if (!name) return null;
      if (!language) {
        if (isBuild && name === CARDS) return `import { toldOf } from '/src/core/i18n.ts';\nexport default toldOf('${CARDS}');`;
        return `import { spoken } from '/src/core/i18n.ts';\nimport fr from '${name}-fr';\nimport en from '${name}-en';\nexport default spoken({ fr, en });`;
      }
      const theme = await this.resolve(THEME);
      if (!theme) throw new Error(`Not found: ${THEME}`);
      const { data, files } = await (made[language as Language] ??= make(theme.id, language as Language));
      for (const file of files) this.addWatchFile(file);
      const value = { [CARDS]: data.cards, [PICTURES]: data.pictures, [SPARE]: data.spare }[name];
      // JSON.parse reads a large value faster than the engine reads the same value written as code.
      return `export default JSON.parse(${JSON.stringify(JSON.stringify(value))});`;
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
