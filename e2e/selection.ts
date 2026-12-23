// Chooses the games that a browser run plays, and splits them between parallel jobs. Run by plan.ts without any dependency.
import { posix } from 'node:path';
import { fits, type GameShape, PARALLEL, playSeconds, type Step, STEPS, weightOf } from './cost.ts';

/**
 * Played with every changed game. Its job also runs the tests needed once, so the catalogue is checked in every run. A game with one view and
 * a short round, because every pull request waits for it: catalogue.unit.ts checks that. The 3D of the common code has view.spec.ts, on chess.
 */
export const WITNESS = 'sudoku';
/** Whether a job that plays these games also runs the tests needed once: the catalogue, the ratings, the educational mode... */
export const runsOnce = (played: readonly string[]) => played.includes(WITNESS);

/** Read by nobody in the browser: the documents, and the unit tests themselves, which always all run. */
const HARMLESS = /^(docs\/|[^/]+\.md$|(src|e2e|scripts)\/.*\.(test|unit)\.tsx?$)/;
/**
 * Files that may change their version alone, for a release: every other change since the last published version is seen beside it.
 * plan.ts gives both versions of them.
 */
export const VERSIONED = ['package.json', 'package-lock.json'];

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

export interface Change {
  file: string;
  /** The two versions of a file of VERSIONED. */
  before?: string;
  after?: string;
}

const gameOf = (file: string) => /^src\/games\/([^/]+)\/./.exec(file)?.[1];

/** The file with the version of the project replaced, or null when another change could hide in it: a key written twice, an unusual layout. */
function withoutVersion(text: string): string | null {
  try {
    const data = JSON.parse(text);
    const write = () => `${JSON.stringify(data, null, 2)}\n`;
    if (write() !== text) return null;
    // The lock file repeats it in its first package, the project itself.
    for (const own of [data, data.packages?.['']]) if (typeof own?.version === 'string' && /^\d+\.\d+\.\d+$/.test(own.version)) own.version = '0.0.0';
    return write();
  } catch {
    return null;
  }
}

/** Whether the file only gives another version to the project. */
export function onlyVersion({ file, before, after }: Change): boolean {
  if (!VERSIONED.includes(file) || before === undefined || after === undefined) return false;
  const rest = withoutVersion(before);
  return rest !== null && rest === withoutVersion(after);
}

/**
 * The files that can change without any doubt on what a run of CI proves: the site, the documents, the unit tests and the version of the project.
 * Any other one takes part in the choice of the games, in the way they are played or in the proof itself.
 */
export const trusted = (change: Change) => HARMLESS.test(change.file) || /^(src|public)\/|^index\.html$/.test(change.file) || onlyVersion(change);

/**
 * Games whose files are used by other code than their own, read from the relative paths and the `src/games/` paths of the sources. A change
 * of one of them can break anything. Unit tests do not count: they always run, and never reach the browser.
 */
export function commonGames(ids: readonly string[], sources: readonly { file: string; text: string }[]): Set<string> {
  const common = new Set<string>();
  for (const { file, text } of sources) {
    if (/\.(test|unit)\.tsx?$/.test(file)) continue;
    const own = gameOf(file);
    const paths = [...text.matchAll(/(['"`])([^\s'"`]+)\1/g), ...text.matchAll(/url\((['"]?)([^\s'")]+)\1\)/g)].map(([, , path]) => path);
    for (const path of paths) {
      const target = /^\.\.?(\/|$)/.test(path) ? posix.join(posix.dirname(file), path) : path;
      const inside = /(?:^|\/)src\/games(?:\/([^/]*)|$)/.exec(target);
      if (!inside || (own && inside[1] === own)) continue;
      if (inside[1] && ids.includes(inside[1])) common.add(inside[1]);
      // A game that reaches the others by a pattern. The shell and the checks do it by design: the catalogue.
      else if (own) for (const id of ids) common.add(id);
    }
  }
  return common;
}

/**
 * Games of a run. Only a change that stays inside the directories of some games is limited to them, with the witness, whatever
 * the docs and the version of the project become; anything else, known or not, plays every game. `changes` is null when there is no comparison. `common` comes from commonGames.
 */
export function select(ids: readonly string[], changes: readonly Change[] | null, common: ReadonlySet<string>): Selection {
  const every = (why: string): Selection => ({ games: [...ids], reason: `every game: ${why}` });
  if (!changes?.length) return every('no comparison');
  const touched = new Set(changes.map(({ file }) => gameOf(file)));
  const changed = ids.filter((id) => touched.has(id));
  for (const change of changes) {
    const { file } = change;
    const id = gameOf(file);
    if (id && common.has(id)) return every(`other code uses ${id}`);
    if (HARMLESS.test(file) || (id && ids.includes(id))) continue;
    if (onlyVersion(change)) continue;
    return every(`${file} changed`);
  }
  return { games: ids.filter((id) => id === WITNESS || touched.has(id)), reason: `changed games: ${changed.join(', ') || 'none'}; the witness` };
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
