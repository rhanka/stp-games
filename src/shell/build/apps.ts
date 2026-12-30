// The ids of the apps of one game, read from android/games.json when the site is built: the only
// marks `?app=<id>` the site accepts (src/shell/solo.ts). Small on purpose: the ids alone, not the
// whole data file.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';

const VIRTUAL = 'virtual:app-ids';
const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** The marks the site accepts, from the one data file of the apps. Throws on a file that cannot be read. */
export function appIds(root: string): string[] {
  const file = join(root, 'android/games.json');
  if (!existsSync(file)) throw new Error(`${file}: the one data file of the apps is missing`);
  let data: { games?: { id?: unknown }[] };
  try {
    data = JSON.parse(readFileSync(file, 'utf8')) as { games?: { id?: unknown }[] };
  } catch {
    throw new Error(`${file}: not valid JSON`);
  }
  if (!Array.isArray(data.games)) throw new Error(`${file}: no games array`);
  const ids = data.games.map((game) => game?.id);
  for (const id of ids) {
    if (typeof id !== 'string' || !ID.test(id)) throw new Error(`${file}: bad id ${String(id)}`);
  }
  return ids as string[];
}

/** Provides `virtual:app-ids`, read again when android/games.json changes (`npm run dev`). */
export function apps(): Plugin {
  let root = '';
  return {
    name: 'stp-games:app-ids',
    configResolved(config) {
      root = config.root;
    },
    resolveId(id) {
      return id === VIRTUAL ? `\0${VIRTUAL}` : null;
    },
    load(id) {
      if (id !== `\0${VIRTUAL}`) return null;
      this.addWatchFile(join(root, 'android/games.json'));
      return `export default ${JSON.stringify(appIds(root))};`;
    },
  };
}
