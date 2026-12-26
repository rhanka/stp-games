import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Plugin } from 'vite';

export const GAMES_LIST_FILE = 'games-list.json';
export const MAX_GAMES = 2_000;
const ID_RE = /^[a-z0-9-]{1,128}$/;
const VERSION_RE = /^[A-Za-z0-9._+-]+$/;

export interface GamesList {
  readonly schemaVersion: 1;
  readonly version: string;
  readonly games: readonly string[];
}

/** Validates and sorts the list of games shipped at the root as `games-list.json`. */
export function gamesList(version: string, ids: readonly string[]): GamesList {
  if (typeof version !== 'string' || !VERSION_RE.test(version)) {
    throw new Error(`Invalid package version for ${GAMES_LIST_FILE}: ${String(version)}`);
  }
  if (ids.length > MAX_GAMES) {
    throw new Error(`Too many games for ${GAMES_LIST_FILE}: ${ids.length} (max ${MAX_GAMES})`);
  }
  const seen = new Set<string>();
  for (const id of ids) {
    if (!ID_RE.test(id)) {
      throw new Error(`Invalid game id for ${GAMES_LIST_FILE}: ${id}`);
    }
    if (seen.has(id)) {
      throw new Error(`Duplicate game id for ${GAMES_LIST_FILE}: ${id}`);
    }
    seen.add(id);
  }
  const games = [...ids].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return { schemaVersion: 1, version, games };
}

function readGamesList(root: string): GamesList {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { version?: unknown };
  if (typeof pkg.version !== 'string') {
    throw new Error(`package.json must contain a string version for ${GAMES_LIST_FILE}`);
  }
  const gamesDir = join(root, 'src', 'games');
  const ids = readdirSync(gamesDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(gamesDir, entry.name, 'look.ts')))
    .map((entry) => entry.name);
  return gamesList(pkg.version, ids);
}

/** Emits `games-list.json` at the root of the build from `package.json` and `src/games/<id>/look.ts`. */
export function gamesListFile(): Plugin {
  let root = '';
  return {
    name: 'stp-games:games-list',
    apply: 'build',
    configResolved(config) {
      root = config.root;
    },
    generateBundle() {
      const source = JSON.stringify(readGamesList(root));
      this.emitFile({ type: 'asset', fileName: GAMES_LIST_FILE, source });
    },
  };
}
