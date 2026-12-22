// Chooses the games that a browser run plays, and splits them between parallel jobs. Run by plan.ts without any dependency.

/**
 * Played on every pull request, whatever it changes: a board game against the computer that has a full-round script, a game
 * that moves by itself and is played with swipes, and a game with timed pictures.
 */
export const FIXED = ['aligne-4', 'serpent', 'paires'];
/** Added to the fixed set when a renderer or the checks themselves change: a game with a 3D view. */
export const FIXED_3D = 'petit-saut';

/** Jobs that a GitHub Free account runs at the same time. */
export const MAX_SHARDS = 20;
/** Below this, another job costs more in installation than it saves. */
export const GAMES_PER_SHARD = 3;

export interface Shard {
  shard: number;
  /** Comma-separated ids: the value of E2E_GAMES in the job. */
  games: string;
  count: number;
}

export interface Selection {
  games: string[];
  /** Why these games, for the summary of the run. */
  reason: string;
}

/** Games asked for by name, for example `serpent, paires`. Null when nothing is asked: every game. */
export function requested(value: string | undefined, ids: readonly string[]): string[] | null {
  const names = (value ?? '').split(',').map((name) => name.trim()).filter(Boolean);
  if (names.length === 0) return null;
  const unknown = names.filter((name) => !ids.includes(name));
  if (unknown.length > 0) throw new Error(`Unknown game: ${unknown.join(', ')}`);
  return ids.filter((id) => names.includes(id));
}

/** Games of a run. `files` lists the changed files, or is null when they are not known: then every game is played. */
export function select(ids: readonly string[], files: readonly string[] | null): Selection {
  if (files === null) return { games: [...ids], reason: 'every game' };
  const touched = new Set(files.map((file) => /^src\/games\/([^/]+)\//.exec(file)?.[1]));
  const changed = ids.filter((id) => touched.has(id));
  const fixed = files.some((file) => /^(src\/gl(3d)?|e2e)\//.test(file)) ? [...FIXED, FIXED_3D] : FIXED;
  const games = ids.filter((id) => touched.has(id) || fixed.includes(id));
  const shared = files.some((file) => /^(src\/(?!games\/)|e2e\/|index\.html|package|playwright|vite)/.test(file));
  return {
    games: games.length > 0 ? games : [...ids],
    reason: `changed games: ${changed.join(', ') || 'none'}; the others are the fixed set`
      + (shared ? '. Shared files changed: the other games are only played by the daily run, or on demand' : ''),
  };
}

/**
 * Deals the games out in turn, so that neighbours in the alphabet do not end up in the same job. Those with a 3D view take
 * twice the time: they are dealt out first, which spreads them evenly.
 */
export function split(games: readonly string[], idsIn3D: readonly string[] = []): Shard[] {
  const ordered = [...games.filter((id) => idsIn3D.includes(id)), ...games.filter((id) => !idsIn3D.includes(id))];
  const count = Math.min(MAX_SHARDS, Math.ceil(games.length / GAMES_PER_SHARD));
  return Array.from({ length: count }, (_, shard) => {
    const own = ordered.filter((_, i) => i % count === shard);
    return { shard: shard + 1, games: own.join(','), count: own.length };
  });
}
