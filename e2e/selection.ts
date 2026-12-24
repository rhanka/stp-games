// Chooses the games that a browser run plays, and splits them between parallel jobs. Run by plan.ts without any dependency.
import { checkOf, fits, type GameShape, type Language, LANGUAGES, PARALLEL, placesUnits, playSeconds, reportsOf, type Step, STEP_LIMITS, STEPS, sum, type Unit, type View, wallOf } from './cost.ts';
import { gameOf, UNSEEN, type Users } from './graph.ts';

/**
 * Played with every changed game. Its job also runs the tests needed once, so the catalogue is checked in every run. A game with one view and
 * a short round, because every pull request waits for it: catalogue.unit.ts checks that. The 3D of the common code has view.spec.ts, on chess.
 */
export const WITNESS = 'sudoku';
/**
 * Played whole when a file behind every game changes: together they have a flat board, a scene, two players in turn, an educational game and one that never
 * stands still. catalogue.unit.ts checks that.
 */
export const REPRESENTATIVES: readonly string[] = [WITNESS, 'a-sa-place', 'aligne-4', 'asteroides'];
/** Whether a job that plays these games also runs the tests needed once: the catalogue, the ratings, the educational mode... */
export const runsOnce = (played: readonly string[]) => played.includes(WITNESS);

/** Read by nobody in the browser, unless the graph says so: the documents, and the unit tests themselves, which always all run. */
const HARMLESS = /^(docs\/|[^/]+\.md$|(src|e2e|scripts)\/.*\.(test|unit)\.tsx?$)/;
/**
 * Files that may change their version alone, for a release: every other change since the last published version is seen beside it.
 * plan.ts gives both versions of them.
 */
export const VERSIONED = ['package.json', 'package-lock.json'];

/** A job with several units plays at most this long, at the cost of cost.ts, as long as there are fewer jobs than PARALLEL. Under that, the job of the witness is the longest one: less gains nothing. */
export const QUICK_SECONDS = 180;
/** Jobs that GitHub accepts in one matrix. */
const MAX_JOBS = 256;

export interface Shard {
  shard: number;
  /** Of the job: e2e/proof.ts reads it with `playedBy`. */
  name: string;
  /** Comma-separated ids played whole, and stories whose places are touched in one language, such as `bac-endormi:fr`: the value of E2E_GAMES in the job. */
  games: string;
  /** The same for the short check, E2E_SHORT. */
  short: string;
  /** Games, or one of their views, such as `echecs:3D`: E2E_ERGONOMICS and E2E_FILMS. */
  ergonomics: string;
  films: string;
  count: number;
  /** Longest time that it should play, from cost.ts. */
  seconds: number;
}

export interface Selection {
  /** Played whole. */
  games: string[];
  /** Only by the short check. */
  short: string[];
  /** Those of `games` with the two reports, the ergonomics checker and the films: they take most of the time, and never stop a merge by what they measure. */
  reports: string[];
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

/** A game, with the view to play, null for a game with a single one. */
export interface Look { id: string; view: View | null }
/** The places of a story, in one language. */
export interface Told { id: string; language: Language }
/** The parts of a story in E2E_GAMES, beside its check: a job, or a proof, that has not both has not played its places. */
export const partsOf = (id: string): string[] => LANGUAGES.map((language) => `${id}:${language}`);
/**
 * What a job plays, from its variables. Without any of them, on a computer: every game, whole. `stories` are the games with places. E2E_GAMES names their
 * places apart: `bac-endormi,bac-endormi:fr,bac-endormi:en` is all of it.
 */
export function toPlay(env: Readonly<Record<string, string | undefined>>, ids: readonly string[], viewsOf: (id: string) => readonly (View | null)[], stories: readonly string[] = []) {
  const short = requested(env.E2E_SHORT, ids) ?? [];
  const parts = stories.flatMap(partsOf);
  const asked = requested(env.E2E_GAMES, [...ids, ...parts]) ?? (short.length > 0 ? [] : [...ids, ...parts]);
  const games = asked.filter((name) => !name.includes(':'));
  const told = asked.filter((name) => name.includes(':')).map((name): Told => {
    const [id, language] = name.split(':');
    return { id, language: language as Language };
  });
  const looks = (value: string | undefined): Look[] => {
    const all = (value === undefined ? games : ids).flatMap((id) => viewsOf(id).map((view) => ({ id, view })));
    if (value === undefined) return all;
    const names = value.split(',').filter(Boolean);
    const nameOfLook = ({ id, view }: Look) => (view ? `${id}:${view}` : id);
    const unknown = names.filter((name) => !all.some((look) => nameOfLook(look) === name));
    if (unknown.length > 0) throw new Error(`Unknown view: ${unknown.join(', ')}`);
    return all.filter((look) => names.includes(nameOfLook(look)));
  };
  return { games, short, told, ergonomics: looks(env.E2E_ERGONOMICS), films: looks(env.E2E_FILMS) };
}

export interface Change {
  file: string;
  /** The two versions of a file of VERSIONED. */
  before?: string;
  after?: string;
}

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
 * Games of a run, for the files that changed. A file counts for the games that use it, by the graph of the imports (graph.ts):
 * - a file of a game plays this game whole, and any other one that uses it;
 * - a file that some games share plays these games whole;
 * - a file behind every game, such as the shell, plays the REPRESENTATIVES whole;
 * - in these three cases, every other game gets the short check: the graph can miss a use;
 * - the reports are for the games whose own files changed, and for those of the REPRESENTATIVES that a shared file plays;
 * - what chooses or proves, a dependency, a workflow, a file that the graph does not reach, or no comparison: every game, whole. Only the files of UNSEEN
 *   are known to have no effect.
 * `changes` is null when there is no comparison. `users` holds the uses before the changes and after them: see compare in changes.ts.
 */
export function select(ids: readonly string[], changes: readonly Change[] | null, users: Users): Selection {
  const every = (why: string): Selection => ({ games: [...ids], short: [], reports: [...ids], reason: `every game: ${why}` });
  if (!changes?.length) return every('no comparison');
  const whole = new Set([WITNESS]);
  const reports = new Set<string>();
  const why: string[] = [];
  let common: string | null = null;
  let affected = false;
  for (const change of changes) {
    const { file } = change;
    if (onlyVersion(change)) continue;
    const id = gameOf(file);
    if (users.choosing.has(file) || (id !== undefined && !ids.includes(id))) return every(`${file} changed`);
    const own = ids.filter((game) => game === id || users.games.get(game)!.has(file));
    if (users.everywhere.has(file) || own.length === ids.length || file.startsWith('public/')) common ??= file;
    else if (own.length > 0) {
      affected = true;
      for (const game of own) {
        whole.add(game);
        if (game === id || (id === undefined && REPRESENTATIVES.includes(game))) reports.add(game);
      }
      const text = id && own.length === 1 ? id : `${file} for ${own.join(', ')}`;
      if (!why.includes(text)) why.push(text);
    } else if (!HARMLESS.test(file) && !users.once.has(file) && !UNSEEN.has(file)) return every(`${file} changed`);
  }
  if (common !== null) {
    for (const game of REPRESENTATIVES) {
      whole.add(game);
      reports.add(game);
    }
    why.push(`${common} for every game`);
  }
  const short = common !== null || affected ? ids.filter((id) => !whole.has(id)) : [];
  return {
    games: ids.filter((id) => whole.has(id)), short, reports: ids.filter((id) => reports.has(id)),
    reason: `changed: ${why.join('; ') || 'no game'}; and the witness${short.length > 0 ? '; the others by the short check' : ''}`,
  };
}

/** The value of E2E_GAMES, or of another list of games or views, in a job. */
const listOf = (units: readonly Unit[]) => units.map(({ game, view, language }) => [game, view ?? language].filter(Boolean).join(':')).join(',');

/** GitHub cuts the longer names. e2e/proof.ts reads the games in them. */
const MAX_NAME = 100;
const nameOf = (shard: number, { games, short, ergonomics, films }: Pick<Shard, 'games' | 'short' | 'ergonomics' | 'films'>) =>
  (games ? `play (${shard}, ${games})` : short ? `short (${shard}, ${short})` : `look (${shard}, ${[...new Set([...films.split(','), ...ergonomics.split(',')])].filter(Boolean).join(', ')})`.slice(0, MAX_NAME));
/** The games that a job plays, and the parts of stories, from its name. Null for the other jobs. */
export function playedBy(name: string): { games: string[]; short: boolean } | null {
  const [, kind, games] = /^(play|short) \(\d+, ([a-z0-9,:-]+)\)$/.exec(name) ?? [];
  return games ? { games: games.split(','), short: kind === 'short' } : null;
}

/**
 * Deals the work between parallel jobs: the heaviest unit first, each to the job with the least to do,
 * among those that can still end in time. There are as many jobs as needed for short
 * ones, up to `places`, what the account runs at once. Past that, they grow to their limit, and only then come more jobs, which wait.
 * A unit that is long by itself has its own job, and does not multiply the others.
 */
function deal(units: readonly Unit[], places: number): Unit[][] {
  if (units.length === 0) return [];
  const heaviest = [...units].sort((a, b) => sum(b.tests) - sum(a.tests));
  const share = (count: number) => {
    // The sum of the tests of each step and the longest one are kept: a large catalogue has thousands of units to deal.
    const nothing = () => ({ total: 0, longest: 0 });
    const jobs = Array.from({ length: count }, () => ({ weight: 0, own: [] as Unit[], check: nothing(), ergonomics: nothing(), film: nothing() }));
    for (const unit of heaviest) {
      const [weight, longest] = [sum(unit.tests), Math.max(...unit.tests)];
      const able = jobs.filter((job) => job.own.length === 0 || wallOf(job[unit.step].total + weight, Math.max(job[unit.step].longest, longest)) <= STEP_LIMITS[unit.step]);
      const lightest = (able.length > 0 ? able : jobs).reduce((least, job) => (job.weight < least.weight ? job : least));
      lightest.own.push(unit);
      lightest.weight += weight;
      lightest[unit.step].total += weight;
      lightest[unit.step].longest = Math.max(lightest[unit.step].longest, longest);
    }
    return jobs.map(({ own }) => own);
  };
  const long = (own: readonly Unit[]) => own.length > 1 && (playSeconds(own) > QUICK_SECONDS || nameOf(PARALLEL, listsOf(own)).length > MAX_NAME);
  let count = 1;
  let jobs = share(count);
  while (count < Math.min(places, units.length) && jobs.some(long)) jobs = share(++count);
  while (count < units.length && count <= MAX_JOBS && !jobs.every(fits)) {
    count = Math.min(units.length, count < places ? count + 1 : count + places);
    jobs = share(count);
  }
  return jobs;
}

function listsOf(units: readonly Unit[]) {
  const some = (step: Step, short?: true) => listOf(units.filter((unit) => unit.step === step && unit.short === short));
  return { games: some('check'), short: some('check', true), ergonomics: some('ergonomics'), films: some('film') };
}

/**
 * The jobs of a run: `games` whole, `short` by the short check alone, which has its own jobs. The check, the ergonomics and the films of a game can be in
 * several jobs at once, and so can its two views in a report: a heavy game does not hold the run alone. `steps` are the parts that the jobs run.
 */
export function split(games: readonly GameShape[], { short = [], reports = games, steps = STEPS }: { short?: readonly GameShape[]; reports?: readonly GameShape[]; steps?: readonly Step[] } = {}): Shard[] {
  const quick = deal(short.map((game) => checkOf(game, true)), PARALLEL);
  const units = [...games.map((game) => checkOf(game)), ...[...games, ...short].flatMap(placesUnits), ...reports.flatMap(reportsOf)].filter(({ step }) => steps.includes(step));
  const whole = deal(units, Math.max(1, PARALLEL - quick.length));
  const jobs = [...whole, ...quick];
  if (jobs.length > MAX_JOBS) throw new Error(`${games.length + short.length} games need ${jobs.length} jobs, and GitHub accepts ${MAX_JOBS}: see "Duration" in docs/VISUAL_QA.md`);
  return jobs.map((units, i) => {
    const lists = listsOf(units);
    return { shard: i + 1, name: nameOf(i + 1, lists), ...lists, count: new Set(units.map(({ game }) => game)).size, seconds: Math.ceil(playSeconds(units)) };
  });
}
