import { readFile } from 'node:fs/promises';
import { runnerImport, type Plugin } from 'vite';
import type { CatalogueData } from './catalogue.ts';

const CARDS = 'virtual:cards';
const PICTURES = 'virtual:pictures';
const SPARE = 'virtual:spare-pictures';
const THEME = '@sentropic/design-system-themes/css/sent-tech.css';
/** Its values come after, and win. */
const GAMES = 'src/shell/theme/games.css';

export interface CataloguePlugin extends Plugin {
  /** The cards of all the games, for the list of their files. */
  cards(): Promise<CatalogueData['cards']>;
}

/**
 * Provides the cards and the pictures of the games without their code. The games run here, once, each time the site is built:
 * a picture cannot be older than its game.
 */
export function gameCatalogue(): CataloguePlugin {
  let root = '';
  let made: Promise<{ data: CatalogueData & { spare: CatalogueData['pictures'] }; files: string[] }> | undefined;

  async function make(themeFile: string) {
    const { module, dependencies } = await runnerImport<typeof import('./catalogue.ts')>(`${root}/src/shell/build/catalogue.ts`, { root, logLevel: 'warn' });
    const sheets = [themeFile, `${root}/${GAMES}`];
    const data = module.describeGames((await Promise.all(sheets.map((file) => readFile(file, 'utf8')))).join('\n'));
    return { data: { ...data, pictures: module.withoutBox(data.pictures), spare: module.behindBox(data.pictures) }, files: [...dependencies, ...sheets] };
  }

  return {
    name: 'stp-games:catalogue',
    configResolved(config) {
      root = config.root;
    },
    resolveId(id) {
      return [CARDS, PICTURES, SPARE].includes(id) ? `\0${id}` : null;
    },
    async load(id) {
      if (![CARDS, PICTURES, SPARE].some((name) => id === `\0${name}`)) return null;
      if (!made) {
        const theme = await this.resolve(THEME);
        if (!theme) throw new Error(`Not found: ${THEME}`);
        made ??= make(theme.id);
      }
      const { data, files } = await made;
      for (const file of files) this.addWatchFile(file);
      const value = { [CARDS]: data.cards, [PICTURES]: data.pictures, [SPARE]: data.spare }[id.slice(1)];
      // JSON.parse reads a large value faster than the engine reads the same value written as code.
      return `export default JSON.parse(${JSON.stringify(JSON.stringify(value))});`;
    },
    watchChange() {
      made = undefined; // `npm run dev`
    },
    async cards() {
      if (!made) throw new Error('The page does not use the catalogue');
      return (await made).data.cards;
    },
  };
}
