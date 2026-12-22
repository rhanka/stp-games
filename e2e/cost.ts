// What the browser tests of a game cost, and the limits that they must respect. selection.ts sizes the parallel jobs with it.
// Node runs it without any dependency. docs/VISUAL_QA.md shows the sums; cost.unit.ts checks them.

/** What the cost of a game depends on. */
export interface GameShape {
  id: string;
  /** 2 for a game with a 3D view. */
  views: number;
  /** It has a play.e2e.ts. */
  script: boolean;
}

/**
 * Seconds of each test: the slowest one seen in the CI runs 51182217416, 51186119215 and 51186868947, rounded up. The summary of
 * each run compares its jobs with their plan: raise a value when a job goes past it.
 */
export const COST = {
  /** For each view, then the full round of a script. */
  check: { phone: 28, desktop: 19, script: 14 },
  /** Once for each game: the 3D view is one of its options. */
  ergonomics: 60,
  /** For each view. A script was cut after 30 s on the phone, and can last 60 s: hence the 30 s more. */
  film: { phone: 60, desktop: 41, small: 22, script: 30 },
};
/** Before the first test: installation, build, browser. */
export const SETUP_SECONDS = 50;
/** The first and the last job of a run, together. */
export const AROUND_SECONDS = 60;
/** The slowest runner seen took 36 s where the usual one takes 23 s (runs 51181087084 and 51179885993). */
export const SLOW = 1.6;

/** Tests that run at the same time in a job. */
export const WORKERS = 2;
/** Jobs that a GitHub Free account runs at the same time. The others wait. */
export const PARALLEL = 20;

/** Limits of the parts of a browser job, in minutes. Together they stay within `timeout-minutes` in .github/workflows/ci.yml. */
export const MINUTES = { setup: 3, check: 10, ergonomics: 10, film: 15, upload: 2 };

/** Milliseconds. A film ends by itself, and says what it leaves out: no limit of Playwright is ever reached because it is slow. */
export const FILM = {
  /** A full-round script may take 60 s to end the round (docs/VISUAL_QA.md), after it has chosen its options and started. */
  scriptMs: 70_000,
  /** One film: a slow runner needs 75 s before the end of the round, then the script. */
  limitMs: 150_000,
  /** Limit of Playwright for the same test, with the opening of the browser. */
  testMs: 180_000,
};
/** Server start, and the few tests that run once for the whole catalogue. */
const SPARE_SECONDS = 60;
/** No film starts later than this after the start of its step: the last one still ends within the limit of the step. */
export const LAST_FILM_MS = MINUTES.film * 60_000 - FILM.testMs - 30_000;

type Step = 'check' | 'ergonomics' | 'film';

const repeat = (times: number, seconds: number[]) => Array.from({ length: times }, () => seconds).flat();

/** Seconds of each test of a game, in each step. */
export function testsOf({ views, script }: GameShape): Record<Step, number[]> {
  const { check, ergonomics, film } = COST;
  return {
    check: [...repeat(views, [check.phone, check.desktop]), ...(script ? [check.script] : [])],
    ergonomics: [ergonomics],
    film: repeat(views, [film.phone + (script ? film.script : 0), film.desktop, film.small]),
  };
}

export const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

/** Sum of all the tests of a game. */
export const weightOf = (game: GameShape) => sum(Object.values(testsOf(game)).flat());

/**
 * Longest time that each step can take: with tests given in turn to the free worker, the last one starts at the latest when the others
 * are shared evenly.
 */
export function stepSeconds(games: readonly GameShape[]): Record<Step, number> {
  const tests = games.map(testsOf);
  const wall = (step: Step) => {
    const own = tests.flatMap((game) => game[step]);
    const longest = Math.max(0, ...own);
    return (sum(own) - longest) / WORKERS + longest;
  };
  return { check: wall('check'), ergonomics: wall('ergonomics'), film: wall('film') };
}

/** Longest time that a job plays, without its installation. */
export const playSeconds = (games: readonly GameShape[]) => sum(Object.values(stepSeconds(games)));

/** Even on the slowest runner seen, each step ends before its limit, and every film starts. */
export function fits(games: readonly GameShape[]): boolean {
  const { check, ergonomics, film } = stepSeconds(games);
  return check * SLOW <= MINUTES.check * 60 - SPARE_SECONDS
    && ergonomics * SLOW <= MINUTES.ergonomics * 60 - SPARE_SECONDS
    && film * SLOW <= LAST_FILM_MS / 1000;
}

/** Time of a whole run: each job goes to the first free place, after the installation. `pace` is 1 at the cost of the table. */
export function runSeconds(jobs: readonly { seconds: number }[], pace = 1): number {
  const places = Array.from({ length: PARALLEL }, () => 0);
  for (const { seconds } of jobs) {
    const first = places.indexOf(Math.min(...places));
    places[first] += SETUP_SECONDS + seconds * pace;
  }
  return AROUND_SECONDS + Math.max(...places);
}
