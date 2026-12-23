// What the browser tests of a game cost, and the limits that they must respect. selection.ts sizes the parallel jobs with it.
// Node runs it without any dependency. docs/VISUAL_QA.md shows the sums; cost.unit.ts checks them.

/** What the cost of a game depends on. */
export interface GameShape {
  id: string;
  /** 2 for a game with a 3D view. */
  views: number;
  /** It has a play.e2e.ts. */
  script: boolean;
  /** Seconds of its full round, when it is a long one: see LONG_ROUNDS. */
  long?: number;
  /** Its job also runs the tests that are needed once: see ONCE. */
  once?: Partial<Record<Step, number[]>>;
}

/** The parts of a browser job. The release workflow only runs the first one. */
export const STEPS = ['check', 'ergonomics', 'film'] as const;
export type Step = (typeof STEPS)[number];

/**
 * Seconds of each test: the slowest one seen in the CI runs 51196232278 (every step), 51198079241, 51199920886, 51203003122 and 51203292249
 * (game check), rounded up. The summary of each run compares its jobs with their plan: raise a value when a job goes past it.
 */
export const COST = {
  /** For each view, then the full round of a script. */
  check: { phone: 31, desktop: 19, script: 20 },
  /** What the 3D view of a game adds to its checks. */
  solid: { phone: 19, desktop: 9, ergonomics: 5 },
  /** For each view. */
  ergonomics: 80,
  /** For each view. A script plays on the two touch screens. */
  film: { phone: 60, desktop: 50, small: 25, script: 30 },
};

/**
 * Full rounds that last longer than COST.check.script, in seconds, by game. The film and the ergonomics checker cut them at their own limits.
 * A script that raises its time limit (`setTimeout`) and is not here counts for LONG_ROUND: a new game needs no edit.
 * Only the kart race was timed in the CI. The others are estimates, opening included, to replace after their first run: the limit of the
 * script for petit-saut, the time of the round in the rules or in the unit tests for the others. In a slow browser, a game goes more slowly.
 */
<<<<<<< HEAD
export const LONG_ROUNDS: Record<string, number> = { asteroides: 35, course: 115, envahisseurs: 35, labyrinthe: 50, 'petit-saut': 40, verger: 30 };
=======
export const LONG_ROUNDS: Record<string, number> = { course: 115, envahisseurs: 35, labyrinthe: 90, 'petit-saut': 40, verger: 30 };
>>>>>>> origin/main
export const LONG_ROUND = 200;

/** Seconds of the tests that a whole run needs once, by file of e2e/. The job that plays the first game of the fixed set runs them. */
export const ONCE: Record<string, number[]> = {
  'catalogue.spec.ts': [6, 3, 2],
  'ergonomics.spec.ts': [2, 3],
  'games.spec.ts': [5, 2],
  'learning.spec.ts': [14, 1],
  'ratings.spec.ts': [19, 3, 2, 1, 1],
};
/** For a new file of shared tests, until its times are written above. */
export const NEW_SPEC = 30;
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
/** Server start, opening of the browsers and reports. */
const SPARE_SECONDS = 60;
/** No film starts later than this after the start of its step: the last one still ends within the limit of the step. */
export const LAST_FILM_MS = MINUTES.film * 60_000 - FILM.testMs - 30_000;

const repeat = (times: number, seconds: number[]) => Array.from({ length: times }, () => seconds).flat();

/** Seconds of each test of a game, in each step. */
export function testsOf({ views, script, long, once }: GameShape): Record<Step, number[]> {
  const { check, solid, ergonomics, film } = COST;
  // With a long round, a film lasts until the script is cut, and the ergonomics checker until its own limit.
  const ending = long ? FILM.scriptMs / 1000 + 10 : script ? film.script : 0;
  const checker = long ? FILM.limitMs / 1000 + 5 : ergonomics;
  return {
    check: [
      check.phone, check.desktop, ...(views > 1 ? [check.phone + solid.phone, check.desktop + solid.desktop] : []), ...(script ? [long ?? check.script] : []),
      ...(once?.check ?? []),
    ],
    ergonomics: [checker, ...(views > 1 ? [long ? checker : checker + solid.ergonomics] : []), ...(once?.ergonomics ?? [])],
    film: [...repeat(views, [film.phone + ending, film.desktop, film.small + ending]), ...(once?.film ?? [])],
  };
}

export const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0);

/** Sum of all the tests of a game. */
export const weightOf = (game: GameShape, steps: readonly Step[] = STEPS) => sum(steps.flatMap((step) => testsOf(game)[step]));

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
export const playSeconds = (games: readonly GameShape[], steps: readonly Step[] = STEPS) => sum(steps.map((step) => stepSeconds(games)[step]));

/** Even on the slowest runner seen, each step ends before its limit, and every film starts. */
export function fits(games: readonly GameShape[], steps: readonly Step[] = STEPS): boolean {
  const seconds = stepSeconds(games);
  const limits = { check: MINUTES.check * 60 - SPARE_SECONDS, ergonomics: MINUTES.ergonomics * 60 - SPARE_SECONDS, film: LAST_FILM_MS / 1000 };
  return steps.every((step) => seconds[step] * SLOW <= limits[step]);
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
