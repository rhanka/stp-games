// Chooses the games that a browser run plays, and splits them between parallel jobs. Run by plan.ts without any dependency.
import { fits, type GameShape, PARALLEL, playSeconds, type Step, STEPS, weightOf } from './cost.ts';
import { seedOf } from './seed.ts';

/**
 * Played on every pull request, whatever it changes: a board game against the computer that has a full-round script, a game
 * that moves by itself and is played with swipes, and a game with timed pictures. catalogue.unit.ts checks that they exist.
 */
export const FIXED = ['aligne-4', 'serpent', 'paires'];
/** Whether a job that plays these games also runs the tests needed once: the catalogue, the ratings, the educational mode... */
export const runsOnce = (played: readonly string[]) => played.includes(FIXED[0]);
/** Added to the fixed set when shared files change: a game with a 3D view. */
export const FIXED_3D = 'petit-saut';
/**
 * Other games played when shared files change, drawn with the commit: each push draws others. Twelve games see a defect that
 * touches one game in five with a probability of 93 %, and one game in ten of 72 %.
 */
export const SAMPLE = 12;

/** Files that every game depends on: core, renderers, shell, checks, build. */
const SHARED = /^(src\/(?!games\/)|e2e\/|index\.html|package|playwright|vite)/;

/** A job plays at most this long, at the cost of cost.ts, as long as the account can run all the jobs at once. */
export const QUICK_SECONDS = 420;
/** Jobs that GitHub accepts in one matrix. */
const MAX_JOBS = 256;

export interface Shard {
  shard: number;
  /** Comma-separated ids: the value of E2E_GAMES in the job. */
  games: string;
  count: number;
  /** Longest time that it should play, from cost.ts. */
  seconds: number;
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

/** Draws games evenly: the same ones for the same commit, others for another commit. */
export function sample(ids: readonly string[], commit: string, count = SAMPLE): string[] {
  const drawn = ids.map((id) => ({ id, rank: seedOf(`${id} ${commit}`) })).sort((a, b) => a.rank - b.rank || (a.id < b.id ? -1 : 1));
  return drawn.slice(0, count).map(({ id }) => id);
}

/** Games of a run. `files` lists the changed files, or is null when they are not known: then every game is played. */
export function select(ids: readonly string[], files: readonly string[] | null, commit: string): Selection {
  if (files === null) return { games: [...ids], reason: 'every game' };
  const touched = new Set(files.map((file) => /^src\/games\/([^/]+)\//.exec(file)?.[1]));
  const changed = ids.filter((id) => touched.has(id));
  const shared = files.some((file) => SHARED.test(file));
  const chosen = new Set([...changed, ...FIXED, ...(shared ? [FIXED_3D] : [])]);
  const others = ids.filter((id) => !chosen.has(id));
  const drawn = shared ? sample(others, commit) : [];
  for (const id of drawn) chosen.add(id);
  const games = ids.filter((id) => chosen.has(id));
  const why = [`changed games: ${changed.join(', ') || 'none'}`, 'the fixed set'];
  if (drawn.length > 0) {
    why.push(drawn.length === others.length
      ? 'all the others, because shared files changed'
      : `${drawn.length} of the ${others.length} others, drawn with the commit ${commit.slice(0, 10)}, because shared files changed`);
  }
  return games.length > 0 ? { games, reason: why.join('; ') } : { games: [...ids], reason: 'every game' };
}

/**
 * Splits the games by cost: the heaviest first, each to the job with the least to do. There are as many jobs as needed for short
 * ones, up to what the account runs at once. Past that, they grow to their limit, and only then come more jobs, which wait.
 * A game that is long by itself has its own job, and does not multiply the others. `steps` are the parts that the jobs run.
 */
export function split(games: readonly GameShape[], steps: readonly Step[] = STEPS): Shard[] {
  if (games.length === 0) return [];
  const heaviest = [...games].sort((a, b) => weightOf(b, steps) - weightOf(a, steps));
  const deal = (count: number) => {
    const jobs = Array.from({ length: count }, () => ({ weight: 0, own: [] as GameShape[] }));
    for (const game of heaviest) {
      const lightest = jobs.reduce((least, job) => (job.weight < least.weight ? job : least));
      lightest.own.push(game);
      lightest.weight += weightOf(game, steps);
    }
    return jobs.map(({ own }) => own);
  };

  let count = 1;
  let jobs = deal(count);
  while (count < Math.min(PARALLEL, games.length) && jobs.some((own) => own.length > 1 && playSeconds(own, steps) > QUICK_SECONDS)) jobs = deal(++count);
  while (count < games.length && !jobs.every((own) => fits(own, steps))) {
    count = Math.min(games.length, count < PARALLEL ? count + 1 : count + PARALLEL);
    jobs = deal(count);
  }
  if (count > MAX_JOBS) throw new Error(`${games.length} games need ${count} jobs, and GitHub accepts ${MAX_JOBS}: see "Duration" in docs/VISUAL_QA.md`);
  return jobs.map((own, i) => ({ shard: i + 1, games: own.map(({ id }) => id).join(','), count: own.length, seconds: Math.ceil(playSeconds(own, steps)) }));
}
