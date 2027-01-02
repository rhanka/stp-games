// Runs when the site is built: where the code of each game is, in shares, so that the page does not name every game (src/core/shares.ts).
import { readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import type { Plugin } from 'vite';
import { LANGUAGES } from '../../core/i18n.ts';
import { shareOf, sharesFor } from '../../core/shares.ts';
import { WORDS, wordsOf } from './languages.ts';

/** `virtual:game-code` is what the page has: how to ask for each share. `virtual:game-code-0` is the first share. */
const ASKED = /^virtual:game-code(?:-(\d+))?$/;

/** Whole paths: e2e/graph.ts reads them here. */
const FILES = { script: '/src/games/*/index.ts', parts: '/src/games/*/parts/*.ts', story: '/src/games/*/scenario.json', later: '/src/games/*/later.ts', gestures: '/src/games/*/laterGestures.ts', selection: '/src/games/*/selection.ts' } as const;

/** What a share holds of these games: their script, their parts, their story in each language, what they show later with its gestures, and the files of texts with these names. */
const shareWith = (ids: readonly string[], words: readonly string[]) => {
  // The first star of a path is the game.
  const files = (name: keyof typeof FILES, options = '') => `import.meta.glob(${JSON.stringify(ids.map((id) => FILES[name].replace('*', id)))}, { import: 'default'${options} })`;
  const story = (query: string) => files('story', `, query: '?language=${query}'`);
  return [
    `export const games = ${files('script')};`,
    `export const parts = ${files('parts')};`,
    `export const stories = { fr: ${story('fr')}, en: ${story('en')} };`,
    `export const rests = { fr: ${story('fr&rest')}, en: ${story('en&rest')} };`,
    `export const laters = ${files('later')};`,
    `export const selections = ${files('selection')};`,
    `export const gestures = ${files('gestures')};`,
    `export const words = { ${words.map((name) => `'${name}': { ${LANGUAGES.map((language) => `${language}: () => import('${WORDS}${language}/${name}')`).join(', ')} }`).join(', ')} };`,
  ].join('\n');
};

export function gameCode(): Plugin {
  let root = '';
  let isBuild = false;
  let review = false;
  let words: Promise<Map<string, string[]>> | undefined;
  return {
    name: 'stp-games:code',
    config(_, { command, mode, isPreview }) {
      // A build always uses the public parts, even if given the local server's mode.
      review = command === 'serve' && !isPreview && mode === 'paris-review';
      return {
        define: { __KART_REVIEW__: JSON.stringify(review) },
        // Keep the private server on loopback and scan the game page alone, outside the workshop.
        ...(review && { server: { host: '127.0.0.1' }, optimizeDeps: { entries: ['index.html'] } }),
      };
    },
    configResolved(config) {
      root = config.root;
      isBuild = config.command === 'build';
    },
    resolveId: (id) => (ASKED.test(id) ? `\0${id}` : null),
    async load(id) {
      const asked = id.startsWith('\0') && ASKED.exec(id.slice(1));
      if (!asked) return null;
      const folders = await readdir(`${root}/src/games`);
      const ids = folders.filter((name) => existsSync(`${root}/src/games/${name}/index.ts`)).sort();
      // Outside a build, one share follows the folders by itself: a new game is there without a new start.
      const shares = isBuild ? sharesFor(ids.length) : 1;
      if (asked[1] === undefined) return `export default [${Array.from({ length: shares }, (_, share) => `() => import('virtual:game-code-${share}')`).join(', ')}];`;
      if (!isBuild) {
        const code = shareWith(['*'], []);
        if (!review) return code;
        // Only this development server gives the extra parts the normal loader's keys.
        return code + `
          const local = import.meta.glob('/src/games/degringolade/review/paris-*.ts', { import: 'default' });
          for (const [path, load] of Object.entries(local)) parts[path.replace('/review/', '/parts/')] = load;
        `;
      }
      const here = (name: string) => shareOf(name.split('/')[0], shares) === Number(asked[1]);
      words ??= wordsOf(`${root}/src`);
      return shareWith(ids.filter(here), [...(await words).keys()].filter(here));
    },
  };
}
