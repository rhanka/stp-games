// The story of an escape game, src/games/<id>/scenario.json. In a build, the page loads it in one language (src/shell/games.ts), and the game
// reads what the page has told. Elsewhere, the game imports the whole file.
import { readFile } from 'node:fs/promises';
import type { Plugin } from 'vite';
import { LANGUAGES } from '../../core/i18n.ts';

const STORY = /\/scenario\.json\?language=(fr|en)$/;
const GAME = /\/src\/games\/([^/]+)\/index\.ts$/;
const IMPORT = "import scenario from './scenario.json' with { type: 'json' };\n";
/** For the people who draw and build, never for the player: src/narrative/format.ts. */
const NOTES = ['gesture', 'parts', 'sees', 'hears'];

export function storyInOneLanguage(code: string, language: string): string {
  const others: readonly string[] = LANGUAGES.filter((one) => one !== language);
  const isText = (value: object) => [language, ...others].every((one) => one in value);
  const story = JSON.parse(code, (_, value) => (value && typeof value === 'object' && isText(value)
    ? Object.fromEntries(Object.entries(value).filter(([key]) => !others.includes(key))) : value));
  for (const move of Object.values<Record<string, unknown>>(story.play?.moves ?? {})) for (const note of NOTES) delete move[note];
  return JSON.stringify(story);
}

/** The source of a game without its story. */
export const withoutStory = (code: string, id: string): string =>
  code.replace(IMPORT, `import { toldOf } from '/src/core/i18n.ts';\nconst scenario = toldOf(${JSON.stringify(`${id}/scenario`)});\n`);

export function stories(): Plugin {
  let isBuild = false;
  return {
    name: 'stp-games:stories',
    enforce: 'pre',
    configResolved(config) {
      isBuild = config.command === 'build';
    },
    transform(code, id) {
      const game = GAME.exec(id.replaceAll('\\', '/'))?.[1];
      return isBuild && game && code.includes(IMPORT) ? { code: withoutStory(code, game), map: null } : null;
    },
    async load(id) {
      const language = STORY.exec(id)?.[1];
      if (!language) return null;
      const file = id.split('?')[0];
      this.addWatchFile(file);
      return { code: `export default JSON.parse(${JSON.stringify(storyInOneLanguage(await readFile(file, 'utf8'), language))});`, moduleType: 'js' };
    },
  };
}
